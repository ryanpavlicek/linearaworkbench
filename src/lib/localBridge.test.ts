// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BACKUP_KIND, type BackupFile } from "./backup";
import {
  canAutoSave,
  discardLocalNotesForNewFile,
  getLocalBridgeState,
  hydrateLocalState,
  isLocalStateEnabled,
  overwriteRemoteLocalFile,
  pushLocalNotesToNewFile,
  pushLocalState,
  reloadFromLocalFile,
  resetLocalBridgeForTests,
  retryLocalSave,
  scheduleLocalSave,
} from "./localBridge";

const PREFIX = "linear-a-workbench:";

function setLocation(url: string) {
  window.history.replaceState({}, "", url);
}

function makeBackup(
  data: Record<string, unknown>,
  exportedAt = "2026-06-01T00:00:00.000Z",
): BackupFile {
  return {
    kind: BACKUP_KIND,
    version: 1,
    exportedAt,
    app: { name: "Linear A Research Workbench" },
    data,
  };
}

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  const h = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: h,
    json: async () => body,
  } as unknown as Response;
}

function emptyResponse(
  status: number,
  headers: Record<string, string> = {},
): Response {
  const h = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: h,
    json: async () => {
      throw new SyntaxError("Unexpected end of JSON input");
    },
  } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  resetLocalBridgeForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setLocation("/?localState=1");
});

afterEach(() => {
  resetLocalBridgeForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("isLocalStateEnabled", () => {
  it("enables only on loopback with ?localState=1", () => {
    // jsdom defaults to http://localhost/
    setLocation("/?localState=1");
    expect(isLocalStateEnabled()).toBe(true);

    setLocation("/");
    expect(isLocalStateEnabled()).toBe(false);

    setLocation("/?localState=0");
    expect(isLocalStateEnabled()).toBe(false);
  });
});

describe("hydrateLocalState typed initialization & failure isolation", () => {
  it("returns disabled when ?localState=1 is absent and makes zero requests", async () => {
    setLocation("/");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await hydrateLocalState();
    expect(res).toEqual({ status: "disabled" });
    expect(canAutoSave()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats HTTP 500 as failed, preserves existing browser storage, and blocks all PUTs", async () => {
    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "n1", title: "Local" }]));
    const fetchMock = vi.fn(async () => jsonResponse(500, { error: "disk error" }));
    vi.stubGlobal("fetch", fetchMock);

    const init = await hydrateLocalState();
    expect(init.status).toBe("failed");
    if (init.status === "failed") {
      expect(init.reason).toBe("http-error");
      expect(init.httpStatus).toBe(500);
    }
    expect(canAutoSave()).toBe(false);
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Local");

    // Attempting to schedule or push emits zero PUT requests.
    vi.useFakeTimers();
    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "n1", title: "Edited" }]));
    scheduleLocalSave(600);
    await vi.advanceTimersByTimeAsync(1200);
    const pushRes = await pushLocalState();
    expect(pushRes).toEqual({ status: "skipped", reason: "not-ready" });
    expect(fetchMock).toHaveBeenCalledTimes(1); // GET only
  });

  it("treats network errors, invalid JSON, schema errors, skipped keys, and quota errors as failed", async () => {
    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "good", title: "Last Good" }]));

    // 1. Network error
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    let res = await hydrateLocalState();
    expect(res).toMatchObject({ status: "failed", reason: "network-error" });
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Last Good");

    // 2. Malformed JSON
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => emptyResponse(200)),
    );
    res = await hydrateLocalState();
    expect(res).toMatchObject({ status: "failed", reason: "invalid-json" });
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Last Good");

    // 3. Invalid backup schema
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(200, { kind: "wrong", version: 1, data: {} })),
    );
    res = await hydrateLocalState();
    expect(res).toMatchObject({ status: "failed", reason: "invalid-backup" });
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Last Good");

    // 4. Forbidden / skipped key in backup payload
    const poisoned = JSON.parse(
      `{"kind":"${BACKUP_KIND}","version":1,"exportedAt":"2026-01-01T00:00:00Z","app":{"name":"Test"},"data":{"__proto__":1,"notes":[]}}`,
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(200, poisoned, { ETag: '"v1"' })),
    );
    res = await hydrateLocalState();
    expect(res).toMatchObject({ status: "failed", reason: "restore-failed" });
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Last Good");

    // 5. QuotaExceededError during restore rolls back cleanly
    const origSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      k: string,
      v: string,
    ) {
      if (k === PREFIX + "oversized") {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      }
      return origSetItem.call(this, k, v);
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          200,
          makeBackup({ notes: [{ id: "new" }], oversized: "too-big" }),
          { ETag: '"v2"' },
        ),
      ),
    );
    res = await hydrateLocalState();
    expect(res).toMatchObject({ status: "failed", reason: "restore-failed" });
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Last Good");
    expect(canAutoSave()).toBe(false);
  });

  it("handles HTTP 204 cleanly when browser storage is empty and sends If-None-Match: * on first edit", async () => {
    // Ephemeral navigation/housekeeping keys must not be mistaken for stale notes.
    localStorage.setItem(PREFIX + "active-module", '"home"');
    localStorage.setItem(PREFIX + "last-seen-version", '"2.1.0"');

    const calls: { method: string; headers: Record<string, string>; body?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        const headers = (init?.headers as Record<string, string>) ?? {};
        calls.push({ method, headers, body: init?.body as string | undefined });
        if (method === "GET") return emptyResponse(204);
        return jsonResponse(200, { ok: true }, { ETag: '"rev-1"' });
      }),
    );

    const init = await hydrateLocalState();
    expect(init).toEqual({ status: "absent", hasLocalData: false, etag: null });
    expect(canAutoSave()).toBe(true);

    // Navigation & version keys cause zero PUTs.
    vi.useFakeTimers();
    localStorage.setItem(PREFIX + "active-module", '"arith"');
    scheduleLocalSave(600);
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);

    // Real research edit triggers a single PUT with If-None-Match: *.
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "n1", title: "First", body: "KU-RO" }]),
    );
    scheduleLocalSave(600);
    await vi.advanceTimersByTimeAsync(650);
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0].headers["If-None-Match"]).toBe("*");
    expect(puts[0].headers["If-Match"]).toBeUndefined();
    expect(getLocalBridgeState().etag).toBe('"rev-1"');
    expect(getLocalBridgeState().fileExistsOnServer).toBe(true);

    // Second edit sends If-Match: "rev-1".
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "n1", title: "Second", body: "KU-RO" }]),
    );
    scheduleLocalSave(600);
    await vi.advanceTimersByTimeAsync(650);
    const putsAfter = calls.filter((c) => c.method === "PUT");
    expect(putsAfter).toHaveLength(2);
    expect(putsAfter[1].headers["If-Match"]).toBe('"rev-1"');
    expect(putsAfter[1].headers["If-None-Match"]).toBeUndefined();
  });

  it("never silently seeds a 204 file with pre-existing browser notes until the user explicitly chooses", async () => {
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "stale", title: "Stale browser note" }]),
    );

    const calls: { method: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        calls.push({
          method,
          headers: (init?.headers as Record<string, string>) ?? {},
        });
        if (method === "GET") return emptyResponse(204);
        return jsonResponse(200, { ok: true }, { ETag: '"created-1"' });
      }),
    );

    const init = await hydrateLocalState();
    expect(init).toEqual({ status: "absent", hasLocalData: true, etag: null });
    expect(getLocalBridgeState().conflict).toBe("stale-local-on-absent");
    expect(canAutoSave()).toBe(false);

    vi.useFakeTimers();
    scheduleLocalSave(600);
    await vi.advanceTimersByTimeAsync(1200);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
    expect(await pushLocalState()).toEqual({ status: "skipped", reason: "conflict" });

    // Explicit push sends If-None-Match: * and enables normal sync.
    const pushRes = await pushLocalNotesToNewFile();
    expect(pushRes).toEqual({ status: "saved", etag: '"created-1"' });
    expect(calls[1].headers["If-None-Match"]).toBe("*");
    expect(getLocalBridgeState().conflict).toBeNull();
    expect(canAutoSave()).toBe(true);
  });

  it("discardLocalNotesForNewFile clears stale browser notes with zero PUTs", async () => {
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "stale", title: "Old" }]),
    );
    const fetchMock = vi.fn(async () => emptyResponse(204));
    vi.stubGlobal("fetch", fetchMock);

    await hydrateLocalState();
    expect(getLocalBridgeState().conflict).toBe("stale-local-on-absent");

    discardLocalNotesForNewFile();
    expect(localStorage.getItem(PREFIX + "notes")).toBeNull();
    expect(getLocalBridgeState().conflict).toBeNull();
    expect(canAutoSave()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1); // GET only, zero PUTs
  });
});

describe("ETag revision guards, write serialization, retries, and 412 conflicts", () => {
  it("tolerates legacy servers that omit ETag headers on GET/PUT", async () => {
    const putHeaders: Record<string, string>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET") === "GET") {
          return jsonResponse(200, makeBackup({ notes: [{ id: "n1", title: "A" }] }));
        }
        putHeaders.push((init?.headers as Record<string, string>) ?? {});
        return jsonResponse(200, { ok: true });
      }),
    );

    const init = await hydrateLocalState();
    expect(init).toMatchObject({ status: "loaded", etag: null });

    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "n1", title: "B" }]));
    const res = await pushLocalState();
    expect(res).toEqual({ status: "saved", etag: null });
    expect(putHeaders[0]["If-Match"]).toBeUndefined();
    expect(putHeaders[0]["If-None-Match"]).toBeUndefined();
  });

  it("serializes overlapping writes and never drops edits made while a PUT is in flight", async () => {
    let activePuts = 0;
    let maxConcurrentPuts = 0;
    const putBodies: BackupFile[] = [];
    const putIfMatch: (string | undefined)[] = [];
    let releaseFirstPut: (() => void) | null = null;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET") === "GET") {
          return jsonResponse(
            200,
            makeBackup({ notes: [{ id: "n1", title: "Start" }] }),
            { ETag: '"v1"' },
          );
        }
        activePuts++;
        maxConcurrentPuts = Math.max(maxConcurrentPuts, activePuts);
        const headers = (init?.headers as Record<string, string>) ?? {};
        putIfMatch.push(headers["If-Match"]);
        putBodies.push(JSON.parse(String(init?.body)) as BackupFile);
        const idx = putBodies.length;
        if (idx === 1) {
          await new Promise<void>((resolve) => {
            releaseFirstPut = resolve;
          });
        }
        activePuts--;
        return jsonResponse(200, { ok: true }, { ETag: `"v${idx + 1}"` });
      }),
    );

    await hydrateLocalState();

    // Edit 1 starts PUT #1
    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "n1", title: "Edit 1" }]));
    const firstPromise = pushLocalState();

    // Wait a microtask so PUT #1 is in flight, then make Edit 2
    await Promise.resolve();
    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "n1", title: "Edit 2" }]));
    const secondPromise = pushLocalState();

    expect(releaseFirstPut).not.toBeNull();
    releaseFirstPut!();

    await Promise.all([firstPromise, secondPromise]);

    expect(maxConcurrentPuts).toBe(1);
    expect(putBodies).toHaveLength(2);
    expect(putIfMatch).toEqual(['"v1"', '"v2"']);
    expect((putBodies[0].data.notes as { title: string }[])[0].title).toBe("Edit 1");
    expect((putBodies[1].data.notes as { title: string }[])[0].title).toBe("Edit 2");
    expect(getLocalBridgeState().etag).toBe('"v3"');
    expect(getLocalBridgeState().hasUnsavedChanges).toBe(false);
  });

  it("retains unsaved changes on rejected PUT and retry sends newer local edits too", async () => {
    let failNextPut = true;
    const putPayloads: BackupFile[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET") === "GET") {
          return jsonResponse(
            200,
            makeBackup({ notes: [{ id: "n1", title: "Loaded" }] }),
            { ETag: '"v1"' },
          );
        }
        putPayloads.push(JSON.parse(String(init?.body)) as BackupFile);
        if (failNextPut) {
          failNextPut = false;
          return jsonResponse(500, { error: "disk full" });
        }
        return jsonResponse(200, { ok: true }, { ETag: '"v2"' });
      }),
    );

    await hydrateLocalState();
    localStorage.setItem(PREFIX + "notes", JSON.stringify([{ id: "n1", title: "Edit A" }]));
    const failed = await pushLocalState();
    expect(failed.status).toBe("failed");
    expect(getLocalBridgeState().saveState).toBe("error");
    expect(getLocalBridgeState().hasUnsavedChanges).toBe(true);
    expect(getLocalBridgeState().etag).toBe('"v1"'); // unchanged after rejected PUT

    // User makes a newer edit before clicking Retry
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "n1", title: "Edit A + B" }]),
    );
    const retried = await retryLocalSave();
    expect(retried).toEqual({ status: "saved", etag: '"v2"' });
    expect((putPayloads[1].data.notes as { title: string }[])[0].title).toBe(
      "Edit A + B",
    );
    expect(getLocalBridgeState().hasUnsavedChanges).toBe(false);
  });

  it("surfaces HTTP 412 conflict, preserves both versions, and supports reload or explicit overwrite", async () => {
    let serverData = makeBackup({ notes: [{ id: "n1", title: "Initial" }] });
    let serverEtag = '"v1"';
    const seenIfMatch: (string | undefined)[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return jsonResponse(200, serverData, { ETag: serverEtag });
        }
        const headers = (init?.headers as Record<string, string>) ?? {};
        seenIfMatch.push(headers["If-Match"]);
        if (headers["If-Match"] !== serverEtag) {
          return jsonResponse(
            412,
            { error: "revision mismatch", etag: serverEtag },
            { ETag: serverEtag },
          );
        }
        serverData = JSON.parse(String(init?.body)) as BackupFile;
        serverEtag = '"v3"';
        return jsonResponse(200, { ok: true }, { ETag: serverEtag });
      }),
    );

    await hydrateLocalState();

    // Another writer updates the server file out-of-band.
    serverData = makeBackup({ notes: [{ id: "n1", title: "Other Writer" }] });
    serverEtag = '"v2"';

    // Local writer edits and tries to save with stale ETag "v1".
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "n1", title: "My Local Edit" }]),
    );
    const conflictRes = await pushLocalState();
    expect(conflictRes).toMatchObject({
      status: "conflict",
      httpStatus: 412,
      remoteEtag: '"v2"',
    });
    expect(getLocalBridgeState().conflict).toBe("remote-changed");
    expect(canAutoSave()).toBe(false);
    // Both versions preserved: localStorage still has My Local Edit, server still has Other Writer.
    expect(localStorage.getItem(PREFIX + "notes")).toContain("My Local Edit");
    expect((serverData.data.notes as { title: string }[])[0].title).toBe(
      "Other Writer",
    );

    // Explicit overwrite sends If-Match: "v2" and succeeds cleanly.
    const overwriteRes = await overwriteRemoteLocalFile();
    expect(overwriteRes).toEqual({ status: "saved", etag: '"v3"' });
    expect(seenIfMatch).toEqual(['"v1"', '"v2"']);
    expect((serverData.data.notes as { title: string }[])[0].title).toBe(
      "My Local Edit",
    );
    expect(getLocalBridgeState().conflict).toBeNull();

    // Reload path also works cleanly on a subsequent 412.
    serverData = makeBackup({ notes: [{ id: "n1", title: "Disk Wins" }] });
    serverEtag = '"v4"';
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "n1", title: "Another Local Edit" }]),
    );
    expect((await pushLocalState()).status).toBe("conflict");
    const reloaded = await reloadFromLocalFile();
    expect(reloaded).toMatchObject({ status: "loaded", etag: '"v4"' });
    expect(localStorage.getItem(PREFIX + "notes")).toContain("Disk Wins");
    expect(getLocalBridgeState().conflict).toBeNull();
  });
});

describe("persistence write subscriber auto-save (M02)", () => {
  it("schedules PUTs when saving, renaming, and deleting saved queries via saveJson with no store changes", async () => {
    const putBodies: BackupFile[] = [];
    let rev = 1;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET") === "GET") {
          return jsonResponse(200, makeBackup({}), { ETag: '"rev-1"' });
        }
        putBodies.push(JSON.parse(String(init?.body)) as BackupFile);
        rev += 1;
        return jsonResponse(200, { ok: true }, { ETag: `"rev-${rev}"` });
      }),
    );

    const init = await hydrateLocalState();
    expect(init).toMatchObject({ status: "loaded", etag: '"rev-1"' });

    const { KEYS, onPersistenceWrite, saveJson } = await import("./persistence");
    const { RESEARCH_IGNORED_KEYS } = await import("./backup");
    const unsub = onPersistenceWrite((key) => {
      if (RESEARCH_IGNORED_KEYS.has(key)) return;
      scheduleLocalSave(600);
    });

    try {
      vi.useFakeTimers();

      // Ignored navigation/housekeeping writes produce zero PUTs.
      saveJson(KEYS.activeModule, "query");
      saveJson("last-seen-version", "2.1.1");
      await vi.advanceTimersByTimeAsync(1000);
      expect(putBodies).toHaveLength(0);

      // 1. Save a query.
      const q1 = {
        id: "q1",
        name: "HT KU-RO",
        filters: [{ rid: "1", field: "site-is", value: "Haghia Triada" }],
        output: "inscriptions" as const,
      };
      saveJson(KEYS.savedQueries, [q1]);
      await vi.advanceTimersByTimeAsync(650);
      expect(putBodies).toHaveLength(1);
      expect(putBodies[0].data[KEYS.savedQueries]).toEqual([q1]);

      // Writing identical canonical data triggers zero PUTs.
      saveJson(KEYS.savedQueries, [{ ...q1 }]);
      await vi.advanceTimersByTimeAsync(1000);
      expect(putBodies).toHaveLength(1);

      // 2. Rename the saved query.
      const q1Renamed = { ...q1, name: "HT KU-RO renamed" };
      saveJson(KEYS.savedQueries, [q1Renamed]);
      await vi.advanceTimersByTimeAsync(650);
      expect(putBodies).toHaveLength(2);
      expect(putBodies[1].data[KEYS.savedQueries]).toEqual([q1Renamed]);

      // 3. Delete the saved query.
      saveJson(KEYS.savedQueries, []);
      await vi.advanceTimersByTimeAsync(650);
      expect(putBodies).toHaveLength(3);
      expect(putBodies[2].data[KEYS.savedQueries]).toEqual([]);

      // 4. Other non-store persisted research keys (scope presets, report layout, sidebar, sign trainer) also sync.
      saveJson(KEYS.signTrainer, { boxes: { AB01: 2 }, seen: 1, correct: 1 });
      await vi.advanceTimersByTimeAsync(650);
      expect(putBodies).toHaveLength(4);
      expect(putBodies[3].data[KEYS.signTrainer]).toEqual({
        boxes: { AB01: 2 },
        seen: 1,
        correct: 1,
      });
    } finally {
      unsub();
    }
  });

  it("emits zero PUTs on saveJson(KEYS.savedQueries) after a failed load or invalid backup (H01)", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { kind: "not-a-backup", version: 1, data: {} }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const init = await hydrateLocalState();
    expect(init).toMatchObject({ status: "failed", reason: "invalid-backup" });

    const { KEYS, onPersistenceWrite, saveJson } = await import("./persistence");
    const { RESEARCH_IGNORED_KEYS } = await import("./backup");
    const unsub = onPersistenceWrite((key) => {
      if (RESEARCH_IGNORED_KEYS.has(key)) return;
      scheduleLocalSave(600);
    });

    try {
      vi.useFakeTimers();
      saveJson(KEYS.savedQueries, [
        { id: "q1", name: "Should not overwrite", filters: [], output: "inscriptions" },
      ]);
      await vi.advanceTimersByTimeAsync(1200);
      expect(fetchMock).toHaveBeenCalledTimes(1); // initial GET only; zero PUTs
      expect(getLocalBridgeState().hasUnsavedChanges).toBe(true);
    } finally {
      unsub();
    }
  });
});
