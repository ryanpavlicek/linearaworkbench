import {currentEdition,whenCommitted,unresolved,storageStatus} from "./persistence";
let bridgeEdition:string|null=null;
// Optional loopback bridge for `aegean workbench --state <workspace.json>`.
// Active only when the page is served from localhost / 127.0.0.1 / ::1 and
// opened with `?localState=1`. Never runs on deployed public origins.
//
// Safety invariants:
// 1. Initialization returns an explicit typed result (`disabled`, `absent`,
//    `loaded`, or `failed`) and never replaces browser storage until the
//    payload is parsed, validated, and strictly staged.
// 2. Automatic PUTs are permitted ONLY after successful initialization
//    (`loaded`, or `absent` with no conflicting pre-existing browser notes)
//    AND only when canonical persisted research data (excluding `exportedAt`
//    and navigation/housekeeping keys) actually changed.
// 3. Writes are serialized (single-flight), send conditional revision headers
//    (`If-Match: <etag>` on updates, `If-None-Match: *` on first creation
//    after 204), check HTTP status, preserve unsaved changes on failure, and
//    surface `412 Precondition Failed` conflicts without clobbering either
//    the browser copy or the file on disk.

import {
  restoreBackup,
  buildBackup,
  clearAllWorkbenchData,
  getResearchDataSnapshot,
  hasPersistedResearchData,
  isBackupFile,
} from "./backup";

export type LocalStateInitStatus = "disabled" | "absent" | "loaded" | "failed";

export type LocalStateInitFailureReason =
  | "http-error"
  | "network-error"
  | "invalid-json"
  | "invalid-backup"
  | "restore-failed";

export type LocalStateInitResult =
  | { status: "disabled" }
  | {
      status: "absent";
      hasLocalData: boolean;
      etag: null;
    }
  | {
      status: "loaded";
      etag: string | null;
      applied: number;
      cleared: number;
    }
  | {
      status: "failed";
      reason: LocalStateInitFailureReason;
      httpStatus?: number;
      message: string;
    };

export type LocalSaveState =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"
  | "conflict";

export type LocalStateConflict =
  | null
  | "stale-local-on-absent"
  | "remote-changed";

export interface LocalBridgeState {
  enabled: boolean;
  initStatus: LocalStateInitStatus;
  initReason: LocalStateInitFailureReason | null;
  initHttpStatus: number | null;
  initError: string | null;
  saveState: LocalSaveState;
  saveError: string | null;
  saveHttpStatus: number | null;
  conflict: LocalStateConflict;
  hasUnsavedChanges: boolean;
  etag: string | null;
  remoteEtag: string | null;
  fileExistsOnServer: boolean;
  lastSavedAt: string | null;
}

export type PushLocalStateResult =
  | { status: "disabled" }
  | { status: "skipped"; reason: "not-ready" | "no-changes" | "conflict" }
  | { status: "saved"; etag: string | null }
  | { status: "conflict"; httpStatus: 412; remoteEtag: string | null; message: string }
  | { status: "failed"; httpStatus?: number; message: string };

export interface PushLocalStateOptions {
  /** Force a PUT even if local diff matches `lastSyncedSnapshot` (used by explicit Retry). */
  force?: boolean;
  /** Explicitly resolve a `stale-local-on-absent` (204 + stale browser storage) state by creating the file. */
  allowCreateFromLocal?: boolean;
  /** Explicitly resolve a `412` remote conflict by fetching the current remote ETag and overwriting. */
  overwriteRemote?: boolean;
}

const DEFAULT_DEBOUNCE_MS = 600;

function initialState(): LocalBridgeState {
  return {
    enabled: false,
    initStatus: "disabled",
    initReason: null,
    initHttpStatus: null,
    initError: null,
    saveState: "idle",
    saveError: null,
    saveHttpStatus: null,
    conflict: null,
    hasUnsavedChanges: false,
    etag: null,
    remoteEtag: null,
    fileExistsOnServer: false,
    lastSavedAt: null,
  };
}

let bridgeState: LocalBridgeState = initialState();
let lastSyncedSnapshot: string | null = null;
let bootSnapshot: string | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightPush: Promise<PushLocalStateResult> | null = null;
let pendingFollowUp: PushLocalStateOptions | null = null;

const stateListeners = new Set<() => void>();

function emitState(): void {
  for (const listener of stateListeners) {
    try {
      listener();
    } catch {
      // keep bridge resilient to UI subscriber failures
    }
  }
}

function updateState(patch: Partial<LocalBridgeState>): void {
  bridgeState = { ...bridgeState, ...patch };
  emitState();
}

export function getLocalBridgeState(): LocalBridgeState {
  return bridgeState;
}

export function subscribeLocalBridge(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

function normalizeEtag(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readHeader(res: Response, name: string): string | null {
  if (!res.headers || typeof res.headers.get !== "function") return null;
  return normalizeEtag(res.headers.get(name));
}

async function readJsonSafely(res: Response): Promise<Record<string, unknown> | null> {
  if (typeof res.json !== "function") return null;
  try {
    const parsed: unknown = await res.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Non-JSON or empty response body is fine.
  }
  return null;
}

function safeSnapshot(): string | null {
  try {
    return getResearchDataSnapshot();
  } catch {
    return null;
  }
}

function cancelDebounce(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

export function isLocalStateEnabled(): boolean {
  try {
    const host = window.location.hostname;
    if (
      host !== "127.0.0.1" &&
      host !== "localhost" &&
      host !== "::1" &&
      host !== "[::1]"
    ) {
      return false;
    }
    return new URLSearchParams(window.location.search).get("localState") === "1";
  } catch {
    return false;
  }
}

/** True only when automatic debounced PUTs are safe to send. */
export function canAutoSave(): boolean {
  if (!isLocalStateEnabled() || unresolved() || (bridgeEdition!==null && bridgeEdition!==currentEdition())) return false;
  if (bridgeState.conflict !== null) return false;
  return (
    bridgeState.initStatus === "loaded" || bridgeState.initStatus === "absent"
  );
}

/**
 * Hydrate localStorage from the local Python server's `/api/local/backup`
 * endpoint before React mounts the store.
 *
 * Returns a typed initialization result distinguishing `disabled`, `absent`
 * (HTTP 204), `loaded` (HTTP 200 with valid JSON and complete restore), and
 * `failed` (HTTP error, network error, malformed JSON, schema error, skipped
 * keys, or storage quota failure). Never overwrites existing browser storage
 * on failure.
 */
export async function hydrateLocalState(): Promise<LocalStateInitResult> {
  bridgeEdition=currentEdition();
  cancelDebounce();
  pendingFollowUp = null;

  if (!isLocalStateEnabled()) {
    lastSyncedSnapshot = null;
    bootSnapshot = null;
    bridgeState = initialState();
    emitState();
    return { status: "disabled" };
  }

  let res: Response;
  try {
    res = await fetch("/api/local/backup", { cache: "no-store" });
  } catch (err) {
    const message = `Could not reach local state server: ${err instanceof Error ? err.message : String(err)}`;
    lastSyncedSnapshot = null;
    bootSnapshot = safeSnapshot();
    updateState({
      enabled: true,
      initStatus: "failed",
      initReason: "network-error",
      initHttpStatus: null,
      initError: message,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return { status: "failed", reason: "network-error", message };
  }

  if (res.status === 204) {
    let hasLocalData = false;
    let currentSnap: string | null = null;
    try {
      hasLocalData = hasPersistedResearchData();
      currentSnap = getResearchDataSnapshot();
    } catch (err) {
      const message = `Could not inspect browser storage: ${err instanceof Error ? err.message : String(err)}`;
      lastSyncedSnapshot = null;
      bootSnapshot = null;
      updateState({
        enabled: true,
        initStatus: "failed",
        initReason: "restore-failed",
        initHttpStatus: null,
        initError: message,
        saveState: "idle",
        saveError: null,
        saveHttpStatus: null,
        conflict: null,
        hasUnsavedChanges: false,
        etag: null,
        remoteEtag: null,
        fileExistsOnServer: false,
      });
      return { status: "failed", reason: "restore-failed", message };
    }

    bootSnapshot = currentSnap;
    if (hasLocalData) {
      // Never silently seed a brand-new state file with pre-existing browser notes.
      lastSyncedSnapshot = null;
      updateState({
        enabled: true,
        initStatus: "absent",
        initReason: null,
        initHttpStatus: null,
        initError: null,
        saveState: "conflict",
        saveError: null,
        saveHttpStatus: null,
        conflict: "stale-local-on-absent",
        hasUnsavedChanges: true,
        etag: null,
        remoteEtag: null,
        fileExistsOnServer: false,
      });
      return { status: "absent", hasLocalData: true, etag: null };
    }

    lastSyncedSnapshot = currentSnap;
    updateState({
      enabled: true,
      initStatus: "absent",
      initReason: null,
      initHttpStatus: null,
      initError: null,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return { status: "absent", hasLocalData: false, etag: null };
  }

  if (res.status !== 200) {
    const message = `Local state server returned HTTP ${res.status} while loading workspace state.`;
    lastSyncedSnapshot = null;
    bootSnapshot = safeSnapshot();
    updateState({
      enabled: true,
      initStatus: "failed",
      initReason: "http-error",
      initHttpStatus: res.status,
      initError: message,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return {
      status: "failed",
      reason: "http-error",
      httpStatus: res.status,
      message,
    };
  }

  const etag = readHeader(res, "etag");

  let raw: unknown;
  try {
    raw = await res.json();
  } catch (err) {
    const message = `Workspace state file is not valid JSON: ${err instanceof Error ? err.message : String(err)}`;
    lastSyncedSnapshot = null;
    bootSnapshot = safeSnapshot();
    updateState({
      enabled: true,
      initStatus: "failed",
      initReason: "invalid-json",
      initHttpStatus: 200,
      initError: message,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return { status: "failed", reason: "invalid-json", httpStatus: 200, message };
  }

  if (!isBackupFile(raw)) {
    const message = "Workspace state file does not match the workbench backup schema.";
    lastSyncedSnapshot = null;
    bootSnapshot = safeSnapshot();
    updateState({
      enabled: true,
      initStatus: "failed",
      initReason: "invalid-backup",
      initHttpStatus: 200,
      initError: message,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return {
      status: "failed",
      reason: "invalid-backup",
      httpStatus: 200,
      message,
    };
  }

  const report = bridgeEdition===currentEdition() ? await restoreBackup(raw,"replace") :
    {ok:false,skipped:0,applied:0,cleared:0,error:"The corpus changed during the request."};
  if (!report.ok || report.skipped > 0) {
    const message =
      report.error ??
      `Workspace state restore failed (${report.skipped} keys skipped).`;
    lastSyncedSnapshot = null;
    bootSnapshot = safeSnapshot();
    updateState({
      enabled: true,
      initStatus: "failed",
      initReason: "restore-failed",
      initHttpStatus: 200,
      initError: message,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return {
      status: "failed",
      reason: "restore-failed",
      httpStatus: 200,
      message,
    };
  }

  const syncedSnap = safeSnapshot();
  if (syncedSnap === null) {
    const message = "Could not verify browser storage after restoring state.";
    lastSyncedSnapshot = null;
    bootSnapshot = null;
    updateState({
      enabled: true,
      initStatus: "failed",
      initReason: "restore-failed",
      initHttpStatus: 200,
      initError: message,
      saveState: "idle",
      saveError: null,
      saveHttpStatus: null,
      conflict: null,
      hasUnsavedChanges: false,
      etag: null,
      remoteEtag: null,
      fileExistsOnServer: false,
    });
    return {
      status: "failed",
      reason: "restore-failed",
      httpStatus: 200,
      message,
    };
  }

  lastSyncedSnapshot = syncedSnap;
  bootSnapshot = syncedSnap;
  updateState({
    enabled: true,
    initStatus: "loaded",
    initReason: null,
    initHttpStatus: null,
    initError: null,
    saveState: "idle",
    saveError: null,
    saveHttpStatus: null,
    conflict: null,
    hasUnsavedChanges: false,
    etag,
    remoteEtag: null,
    fileExistsOnServer: true,
  });
  return {
    status: "loaded",
    etag,
    applied: report.applied,
    cleared: report.cleared,
  };
}

async function executeSinglePush(
  opts: PushLocalStateOptions,
): Promise<PushLocalStateResult> {
  if (!isLocalStateEnabled()) return { status: "disabled" };

  const allowCreate = Boolean(opts.allowCreateFromLocal);
  const overwriteRemote = Boolean(opts.overwriteRemote);
  const force = Boolean(opts.force);

  if (bridgeState.conflict === "stale-local-on-absent" && !allowCreate) {
    return { status: "skipped", reason: "conflict" };
  }
  if (bridgeState.conflict === "remote-changed" && !overwriteRemote) {
    return { status: "skipped", reason: "conflict" };
  }
  if (
    !allowCreate &&
    !overwriteRemote &&
    bridgeState.initStatus !== "loaded" &&
    bridgeState.initStatus !== "absent"
  ) {
    return { status: "skipped", reason: "not-ready" };
  }

  if(bridgeEdition!==null&&bridgeEdition!==currentEdition())return {status:"skipped",reason:"not-ready"};
  // Start the first PUT synchronously if no write is pending. This pins its
  // snapshot before a subsequent edit can enqueue the follow-up PUT.
  if(storageStatus()!=="ready"&&!await whenCommitted())return {status:"skipped",reason:"not-ready"};
  // Always build the backup fresh right before sending so retries or queued
  // pushes NEVER overwrite newer local edits with a stale snapshot.
  let backup: ReturnType<typeof buildBackup>;
  let sentSnapshot: string;
  try {
    backup = buildBackup();
    sentSnapshot = getResearchDataSnapshot();
  } catch (err) {
    const message = `Could not read browser storage for save: ${err instanceof Error ? err.message : String(err)}`;
    updateState({
      saveState: "error",
      saveError: message,
      saveHttpStatus: null,
      hasUnsavedChanges: true,
    });
    return { status: "failed", message };
  }

  if (
    !force &&
    !allowCreate &&
    !overwriteRemote &&
    lastSyncedSnapshot !== null &&
    sentSnapshot === lastSyncedSnapshot
  ) {
    updateState({
      hasUnsavedChanges: false,
      saveState: bridgeState.saveState === "dirty" ? "idle" : bridgeState.saveState,
    });
    return { status: "skipped", reason: "no-changes" };
  }

  updateState({
    saveState: "saving",
    saveError: null,
    saveHttpStatus: null,
    hasUnsavedChanges: true,
  });

  // For explicit remote overwrite after a 412 conflict, read the current
  // remote revision first (without mutating localStorage) so we still send
  // a valid conditional header to servers that require If-Match / If-None-Match.
  let targetFileExists = bridgeState.fileExistsOnServer;
  let targetEtag = bridgeState.etag;
  if (overwriteRemote) {
    if (bridgeState.remoteEtag) {
      targetFileExists = true;
      targetEtag = bridgeState.remoteEtag;
    } else {
      try {
        const probe = await fetch("/api/local/backup", { cache: "no-store" });
        if (probe.status === 204) {
          targetFileExists = false;
          targetEtag = null;
        } else if (probe.status === 200) {
          targetFileExists = true;
          targetEtag = readHeader(probe, "etag");
        } else {
          const message = `Could not check current remote revision (HTTP ${probe.status}).`;
          updateState({
            saveState: "error",
            saveError: message,
            saveHttpStatus: probe.status,
            hasUnsavedChanges: true,
          });
          return { status: "failed", httpStatus: probe.status, message };
        }
      } catch (err) {
        const message = `Could not reach local state server: ${err instanceof Error ? err.message : String(err)}`;
        updateState({
          saveState: "error",
          saveError: message,
          saveHttpStatus: null,
          hasUnsavedChanges: true,
        });
        return { status: "failed", message };
      }
    }
    // Re-snapshot after the async GET probe in case the user typed during it.
    try {
      backup = buildBackup();
      sentSnapshot = getResearchDataSnapshot();
    } catch (err) {
      const message = `Could not read browser storage for save: ${err instanceof Error ? err.message : String(err)}`;
      updateState({
        saveState: "error",
        saveError: message,
        saveHttpStatus: null,
        hasUnsavedChanges: true,
      });
      return { status: "failed", message };
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (!targetFileExists) {
    headers["If-None-Match"] = "*";
  } else if (targetEtag) {
    headers["If-Match"] = targetEtag;
  }

  let res: Response;
  try {
    if(bridgeEdition!==null&&bridgeEdition!==currentEdition())return {status:"skipped",reason:"not-ready"};
    res = await fetch("/api/local/backup", {
      method: "PUT",
      headers,
      body: JSON.stringify(backup),
    });
  } catch (err) {
    const message = `Could not save to local state file: ${err instanceof Error ? err.message : String(err)}`;
    updateState({
      saveState: "error",
      saveError: message,
      saveHttpStatus: null,
      hasUnsavedChanges: true,
    });
    return { status: "failed", message };
  }

  if (res.status === 412) {
    const body = await readJsonSafely(res);
    const remoteEtag =
      readHeader(res, "etag") ??
      normalizeEtag(typeof body?.etag === "string" ? body.etag : null);
    const message =
      "The state file on disk changed outside this tab. Both your browser edits and the file on disk have been preserved.";
    pendingFollowUp = null;
    updateState({
      saveState: "conflict",
      saveError: message,
      saveHttpStatus: 412,
      conflict: "remote-changed",
      hasUnsavedChanges: true,
      remoteEtag,
      fileExistsOnServer: true,
    });
    return { status: "conflict", httpStatus: 412, remoteEtag, message };
  }

  if (!res.ok) {
    const body = await readJsonSafely(res);
    const serverMsg =
      typeof body?.error === "string" && body.error.trim()
        ? body.error.trim()
        : `HTTP ${res.status}`;
    const message = `Save failed (${serverMsg}). Your changes remain in browser storage.`;
    updateState({
      saveState: "error",
      saveError: message,
      saveHttpStatus: res.status,
      hasUnsavedChanges: true,
    });
    return { status: "failed", httpStatus: res.status, message };
  }

  const body = await readJsonSafely(res);
  const newEtag =
    readHeader(res, "etag") ??
    normalizeEtag(typeof body?.etag === "string" ? body.etag : null) ??
    (targetFileExists ? targetEtag : null);

  lastSyncedSnapshot = sentSnapshot;
  bootSnapshot = sentSnapshot;
  const currentAfter = safeSnapshot();
  const stillDirty =
    currentAfter !== null && currentAfter !== lastSyncedSnapshot;

  updateState({
    initStatus: "loaded",
    initReason: null,
    initHttpStatus: null,
    initError: null,
    saveState: stillDirty ? "dirty" : "saved",
    saveError: null,
    saveHttpStatus: null,
    conflict: null,
    hasUnsavedChanges: stillDirty,
    etag: newEtag,
    remoteEtag: null,
    fileExistsOnServer: true,
    lastSavedAt: new Date().toISOString(),
  });

  if (stillDirty && !pendingFollowUp) {
    pendingFollowUp = {};
  }

  return { status: "saved", etag: newEtag };
}

/**
 * Push the current workbench backup to the local Python server.
 * Writes are strictly serialized (at most one PUT in flight at a time);
 * concurrent callers wait and coalesce into a single fresh follow-up PUT.
 */
export function pushLocalState(
  opts: PushLocalStateOptions = {},
): Promise<PushLocalStateResult> {
  if (!isLocalStateEnabled()) {
    return Promise.resolve({ status: "disabled" });
  }
  cancelDebounce();

  if (inFlightPush) {
    pendingFollowUp = {
      force: Boolean(pendingFollowUp?.force || opts.force),
      allowCreateFromLocal: Boolean(
        pendingFollowUp?.allowCreateFromLocal || opts.allowCreateFromLocal,
      ),
      overwriteRemote: Boolean(
        pendingFollowUp?.overwriteRemote || opts.overwriteRemote,
      ),
    };
    return inFlightPush.then((res) => {
      if (pendingFollowUp) {
        const nextOpts = pendingFollowUp;
        pendingFollowUp = null;
        return pushLocalState(nextOpts);
      }
      return res;
    });
  }

  const run = (async (): Promise<PushLocalStateResult> => {
    let lastResult = await executeSinglePush(opts);
    while (pendingFollowUp) {
      const nextOpts = pendingFollowUp;
      pendingFollowUp = null;
      if (bridgeState.conflict !== null && !nextOpts.overwriteRemote && !nextOpts.allowCreateFromLocal) {
        break;
      }
      lastResult = await executeSinglePush(nextOpts);
    }
    return lastResult;
  })();

  inFlightPush = run;
  void run.finally(() => {
    if (inFlightPush === run) {
      inFlightPush = null;
    }
  });
  return run;
}

/**
 * Inspect whether persisted research data changed since the last synced
 * snapshot, and if auto-save is active, debounce a single serialized PUT.
 * Corpus loading, navigation, mounting, and unrelated store changes produce
 * identical research snapshots and schedule zero PUTs.
 */
export function scheduleLocalSave(delayMs = DEFAULT_DEBOUNCE_MS): void {
  if (!isLocalStateEnabled()) return;

  const currentSnap = safeSnapshot();
  if (currentSnap === null) return;

  if (!canAutoSave()) {
    // Track local edits while paused (init failed or conflict) so the UI
    // truthfully warns the researcher before they discard or retry.
    const editedSinceBoot = bootSnapshot !== null && currentSnap !== bootSnapshot;
    if (editedSinceBoot && !bridgeState.hasUnsavedChanges) {
      updateState({ hasUnsavedChanges: true });
    }
    return;
  }

  if (lastSyncedSnapshot !== null && currentSnap === lastSyncedSnapshot) {
    cancelDebounce();
    if (bridgeState.hasUnsavedChanges && bridgeState.saveState === "dirty") {
      updateState({ hasUnsavedChanges: false, saveState: "idle" });
    }
    return;
  }

  if (!bridgeState.hasUnsavedChanges || bridgeState.saveState === "idle" || bridgeState.saveState === "saved") {
    updateState({
      hasUnsavedChanges: true,
      saveState: inFlightPush ? "saving" : "dirty",
    });
  }

  if (inFlightPush) {
    pendingFollowUp = { ...(pendingFollowUp ?? {}) };
    return;
  }

  cancelDebounce();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void pushLocalState();
  }, delayMs);
}

/** Retry initial load after a boot failure (`initStatus === "failed"`). */
export function retryLocalInit(): Promise<LocalStateInitResult> {
  return hydrateLocalState();
}

/** Retry saving the latest local browser state after a save error. */
export function retryLocalSave(): Promise<PushLocalStateResult> {
  return pushLocalState({ force: true });
}

/** Explicitly seed a new (`204`) state file with pre-existing browser notes. */
export function pushLocalNotesToNewFile(): Promise<PushLocalStateResult> {
  return pushLocalState({ allowCreateFromLocal: true });
}

/**
 * Explicitly discard stale pre-existing browser notes on a `204` (`absent`)
 * state file so the researcher starts fresh without seeding the new file.
 * Emits zero PUTs; future edits will create the file with `If-None-Match: *`.
 */
export function discardLocalNotesForNewFile(alreadyCleared=false): number {
  cancelDebounce();
  pendingFollowUp = null;
  const cleared = alreadyCleared?0:clearAllWorkbenchData();
  const emptySnap = safeSnapshot();
  lastSyncedSnapshot = emptySnap;
  bootSnapshot = emptySnap;
  updateState({
    enabled: isLocalStateEnabled(),
    initStatus: "absent",
    initReason: null,
    initHttpStatus: null,
    initError: null,
    saveState: "idle",
    saveError: null,
    saveHttpStatus: null,
    conflict: null,
    hasUnsavedChanges: false,
    etag: null,
    remoteEtag: null,
    fileExistsOnServer: false,
  });
  return cleared;
}

/** Resolve a `412` remote conflict by reloading the file currently on disk. */
export function reloadFromLocalFile(): Promise<LocalStateInitResult> {
  return hydrateLocalState();
}

/** Resolve a `412` remote conflict by overwriting disk with the latest local state. */
export function overwriteRemoteLocalFile(): Promise<PushLocalStateResult> {
  return pushLocalState({ overwriteRemote: true });
}

/** Reset internal module state and timers — intended for unit tests only. */
export function resetLocalBridgeForTests(): void {
  bridgeEdition=null;
  cancelDebounce();
  pendingFollowUp = null;
  inFlightPush = null;
  lastSyncedSnapshot = null;
  bootSnapshot = null;
  bridgeState = initialState();
  emitState();
}
