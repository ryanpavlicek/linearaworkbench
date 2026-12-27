import {resetWorkspace} from "../lib/backup";
import { useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Download,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";
import { buildBackup, summarizeBackup } from "../lib/backup";
import { downloadFile } from "../lib/helpers";
import {
  discardLocalNotesForNewFile,
  getLocalBridgeState,
  overwriteRemoteLocalFile,
  pushLocalNotesToNewFile,
  reloadFromLocalFile,
  retryLocalInit,
  retryLocalSave,
  subscribeLocalBridge,
} from "../lib/localBridge";
import { useWorkbench } from "../store/workbench";

function exportLocalBackup(toast: (msg: string, tone?: "info" | "error") => void) {
  const file = buildBackup();
  const stamp = file.exportedAt.replace(/[-:T]/g, "").slice(0, 13);
  downloadFile(
    `linear_a_workbench_backup_${stamp}.json`,
    JSON.stringify(file, null, 2),
    "application/json",
  );
  const s = summarizeBackup(file);
  toast(`Backup downloaded — ${s.keys} keys, ${Math.max(1, Math.round(s.bytes / 1024))} KB`);
}

export function LocalStateBanner() {
  const state = useSyncExternalStore(subscribeLocalBridge, getLocalBridgeState);
  const rehydrateFromStorage = useWorkbench((s) => s.rehydrateFromStorage);
  const toast = useWorkbench((s) => s.toast_show);
  const [busy, setBusy] = useState(false);

  if (!state.enabled) return null;

  const needsBanner =
    state.initStatus === "failed" ||
    state.conflict !== null ||
    state.saveState === "error";
  if (!needsBanner) return null;

  const isError =
    state.initStatus === "failed" ||
    state.saveState === "error" ||
    state.conflict === "remote-changed";

  async function onRetryInit() {
    setBusy(true);
    try {
      const res = await retryLocalInit();
      if (res.status === "loaded") {
        rehydrateFromStorage();
        toast("Local state loaded from file");
      } else if (res.status === "absent" && !res.hasLocalData) {
        toast("Local state ready (new file will be created on your first edit)");
      } else if (res.status === "failed") {
        toast(res.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function onRetrySave() {
    setBusy(true);
    try {
      const res = await retryLocalSave();
      if (res.status === "saved") {
        toast("Saved changes to local state file");
      } else if (res.status === "failed" || res.status === "conflict") {
        toast(res.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function onPushLocalToNewFile() {
    setBusy(true);
    try {
      const res = await pushLocalNotesToNewFile();
      if (res.status === "saved") {
        toast("Saved browser notes to the new local state file");
      } else if (res.status === "failed" || res.status === "conflict") {
        toast(res.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function onDiscardLocalForNewFile() {
    const result=await resetWorkspace();
    if(!result.ok){toast(result.error??"Clear failed.","error");return}
    discardLocalNotesForNewFile(true);
    rehydrateFromStorage();
    toast("Cleared browser notes — new edits will save to the local file");
  }

  async function onReloadFromFile() {
    setBusy(true);
    try {
      const res = await reloadFromLocalFile();
      if (res.status === "loaded") {
        rehydrateFromStorage();
        toast("Reloaded state from the local file on disk");
      } else if (res.status === "failed") {
        toast(res.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function onOverwriteRemote() {
    setBusy(true);
    try {
      const res = await overwriteRemoteLocalFile();
      if (res.status === "saved") {
        toast("Overwrote the local file with your browser edits");
      } else if (res.status === "failed" || res.status === "conflict") {
        toast(res.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  let title = "";
  let detail = "";
  if (state.initStatus === "failed") {
    title = "Local state file could not be loaded";
    detail =
      (state.initError ?? "Unable to load workspace state.") +
      " Automatic saving is paused to protect the file on disk." +
      (state.hasUnsavedChanges
        ? " You have unsaved local edits in this browser — export a backup before retrying load."
        : "");
  } else if (state.conflict === "stale-local-on-absent") {
    title = "New local state file — existing browser notes detected";
    detail =
      "The state file does not exist yet, and this browser already contains saved workbench data. Automatic saving is paused so stale browser notes are not written silently.";
  } else if (state.conflict === "remote-changed") {
    title = "Local state conflict (HTTP 412)";
    detail =
      state.saveError ??
      "The state file on disk changed outside this tab. Both versions have been preserved; automatic saving is paused.";
  } else {
    title = "Local state save failed — unsaved changes";
    detail =
      state.saveError ??
      "Could not write changes to the local state file. Your edits remain in browser storage.";
  }

  return (
    <div
      className={`local-state-banner ${isError ? "is-error" : "is-warn"}`}
      role="alert"
      aria-live="assertive"
      data-testid="local-state-banner"
    >
      <div className="local-state-banner-body">
        <AlertTriangle
          size={15}
          aria-hidden="true"
          className="local-state-banner-icon"
        />
        <div className="local-state-banner-text">
          <strong>{title}</strong>
          <span>{detail}</span>
        </div>
      </div>
      <div className="local-state-banner-actions">
        {state.initStatus === "failed" && (
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => void onRetryInit()}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry load</span>
          </button>
        )}

        {state.conflict === "stale-local-on-absent" && (
          <>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => void onPushLocalToNewFile()}
            >
              <Upload size={12} aria-hidden="true" />
              <span>Save browser notes to file</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busy}
              onClick={onDiscardLocalForNewFile}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>Start fresh</span>
            </button>
          </>
        )}

        {state.conflict === "remote-changed" && (
          <>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => void onReloadFromFile()}
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>Reload from file</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busy}
              onClick={() => void onOverwriteRemote()}
            >
              <Upload size={12} aria-hidden="true" />
              <span>Overwrite file with my edits</span>
            </button>
          </>
        )}

        {state.saveState === "error" && state.initStatus !== "failed" && (
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => void onRetrySave()}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry save</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={busy}
          onClick={() => exportLocalBackup(toast)}
        >
          <Download size={12} aria-hidden="true" />
          <span>Export backup</span>
        </button>
      </div>
    </div>
  );
}
