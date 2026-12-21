// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  buildBackup,
  applyBackup,
  isBackupFile,
  clearAllWorkbenchData,
  canonicalSerialize,
  serializeBackupData,
  backupDataEquals,
  hasPersistedResearchData,
  getResearchDataSnapshot,
  RESEARCH_IGNORED_KEYS,
  BACKUP_KIND,
  type BackupFile,
} from "./backup";

const PREFIX = "linear-a-workbench:";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("buildBackup -> applyBackup round-trip", () => {
  it("restores a bare-string value and a JSON value byte-identically", () => {
    // The headline regression: a bare (non-JSON) string and a real JSON value
    // stored side by side must both come back exactly. The bare string "hello"
    // (no surrounding quotes) used to be JSON.parse-attempted, fall back to the
    // raw string, and survive — but the genuinely lossy partner case below is
    // the one that broke the contract.
    localStorage.setItem(PREFIX + "note", "hello"); // bare string
    localStorage.setItem(PREFIX + "collections", '[{"id":"c1"}]'); // JSON value

    const file = buildBackup();
    expect(isBackupFile(file)).toBe(true);
    // The JSON value is lifted into a real parsed value (human-readable file).
    expect(file.data["collections"]).toEqual([{ id: "c1" }]);
    // The bare string stays a string.
    expect(file.data["note"]).toBe("hello");

    // Wipe, then restore and assert localStorage matches the originals exactly.
    localStorage.clear();
    const report = applyBackup(file, "replace");
    expect(report.ok).toBe(true);
    expect(report.applied).toBe(2);
    expect(localStorage.getItem(PREFIX + "note")).toBe("hello");
    expect(localStorage.getItem(PREFIX + "collections")).toBe('[{"id":"c1"}]');
  });

  it("round-trips a bare string that is itself valid JSON (the lossy case)", () => {
    // A localStorage value whose RAW TEXT is a quoted JSON string, e.g. the 7
    // characters "hello" including the literal double-quotes. The old code
    // JSON.parsed it to `hello`, then applyBackup wrote `hello` back — dropping
    // the quotes. Likewise a raw value that is a JSON-encoded number/bool as
    // text. All must survive byte-for-byte.
    const cases: Record<string, string> = {
      quotedString: '"hello"', // raw text includes the quote characters
      numberText: "42",
      boolText: "true",
      nullText: "null",
      quotedNumber: '"42"',
      // Non-canonical JSON text must NOT be silently re-formatted on restore.
      spacedArray: "[1, 2]",
      floatText: "1.0",
      expText: "1e3",
      // Plainly non-JSON strings.
      plain: "12abc",
      truncated: "[broken",
      empty: "",
      whitespace: "  ",
    };
    for (const [k, v] of Object.entries(cases)) {
      localStorage.setItem(PREFIX + k, v);
    }

    const file = buildBackup();
    localStorage.clear();
    const report = applyBackup(file, "replace");

    expect(report.ok).toBe(true);
    expect(report.applied).toBe(Object.keys(cases).length);
    expect(report.skipped).toBe(0);
    for (const [k, v] of Object.entries(cases)) {
      expect(localStorage.getItem(PREFIX + k)).toBe(v);
    }
  });

  it("merge mode overwrites only backed-up keys and leaves others intact", () => {
    localStorage.setItem(PREFIX + "a", '"x"'); // quoted-string raw
    const file = buildBackup();

    localStorage.clear();
    localStorage.setItem(PREFIX + "a", "stale");
    localStorage.setItem(PREFIX + "b", "kept");

    const report = applyBackup(file, "merge");
    expect(report.ok).toBe(true);
    expect(report.cleared).toBe(0);
    expect(report.applied).toBe(1);
    expect(localStorage.getItem(PREFIX + "a")).toBe('"x"'); // restored exactly
    expect(localStorage.getItem(PREFIX + "b")).toBe("kept"); // untouched
  });

  it("only snapshots prefixed keys", () => {
    localStorage.setItem(PREFIX + "mine", "1");
    localStorage.setItem("other-app", "2");
    const file = buildBackup();
    expect(Object.keys(file.data)).toEqual(["mine"]);
  });
});

describe("applyBackup staging & atomic rollback", () => {
  it("strict mode rejects forbidden or unserializable keys BEFORE mutating existing browser storage", () => {
    localStorage.setItem(PREFIX + "notes", '[{"id":"keep","title":"Keep me"}]');
    const removeSpy = vi.spyOn(Storage.prototype, "removeItem");

    // JSON.parse creates an own `__proto__` property on `data`.
    const poisoned = JSON.parse(
      `{"kind":"${BACKUP_KIND}","version":1,"exportedAt":"2026-01-01T00:00:00Z","app":{"name":"Test"},"data":{"__proto__":{"polluted":true},"notes":[]}}`,
    ) as BackupFile;

    const report = applyBackup(poisoned, "replace", { strict: true });
    expect(report.ok).toBe(false);
    expect(report.applied).toBe(0);
    expect(report.skipped).toBe(1);
    expect(removeSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem(PREFIX + "notes")).toBe(
      '[{"id":"keep","title":"Keep me"}]',
    );
  });

  it("rolls back completely to the last good copy when QuotaExceededError occurs mid-restore", () => {
    localStorage.setItem(PREFIX + "notes", '[{"id":"orig","title":"Original"}]');
    localStorage.setItem(PREFIX + "pins", '[{"id":"p1","kind":"word","value":"KU-RO"}]');

    const incoming: BackupFile = {
      kind: BACKUP_KIND,
      version: 1,
      exportedAt: "2026-06-01T00:00:00Z",
      app: { name: "Linear A Research Workbench" },
      data: {
        notes: [{ id: "new", title: "New" }],
        hugeKey: "x".repeat(50),
      },
    };

    const origSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      k: string,
      v: string,
    ) {
      if (k === PREFIX + "hugeKey") {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      }
      return origSetItem.call(this, k, v);
    });

    const report = applyBackup(incoming, "replace", { strict: true });
    expect(report.ok).toBe(false);
    expect(report.applied).toBe(0);
    expect(report.error).toMatch(/quota|write failed/i);
    // Original keys must be restored intact and partial new key removed.
    expect(localStorage.getItem(PREFIX + "notes")).toBe(
      '[{"id":"orig","title":"Original"}]',
    );
    expect(localStorage.getItem(PREFIX + "pins")).toBe(
      '[{"id":"p1","kind":"word","value":"KU-RO"}]',
    );
    expect(localStorage.getItem(PREFIX + "hugeKey")).toBeNull();
  });
});

describe("canonical comparison & persisted research detection", () => {
  it("ignores exportedAt and object/key insertion order when comparing backup data", () => {
    const a: BackupFile = {
      kind: BACKUP_KIND,
      version: 1,
      exportedAt: "2026-01-01T00:00:00.000Z",
      app: { name: "Linear A Research Workbench" },
      data: { b: { y: 2, x: 1 }, a: [1, 2] },
    };
    const b: BackupFile = {
      kind: BACKUP_KIND,
      version: 1,
      exportedAt: "2026-12-31T23:59:59.999Z",
      app: { name: "Linear A Research Workbench" },
      data: { a: [1, 2], b: { x: 1, y: 2 } },
    };
    expect(backupDataEquals(a, b)).toBe(true);
    expect(canonicalSerialize({ z: 1, a: 2 })).toBe('{"a":2,"z":1}');

    const withNav: BackupFile = {
      ...b,
      data: { ...b.data, "active-module": "arith", "last-seen-version": "2.1.0" },
    };
    expect(
      backupDataEquals(a, withNav, { excludeKeys: RESEARCH_IGNORED_KEYS }),
    ).toBe(true);
    expect(serializeBackupData(a)).not.toBe(serializeBackupData(withNav));
  });

  it("distinguishes empty/ephemeral storage from genuine persisted research data", () => {
    expect(hasPersistedResearchData()).toBe(false);

    // Navigation + housekeeping keys do not count as research data.
    localStorage.setItem(PREFIX + "active-module", '"search"');
    localStorage.setItem(PREFIX + "last-seen-version", '"2.1.0"');
    localStorage.setItem(PREFIX + "notes", "[]");
    expect(hasPersistedResearchData()).toBe(false);
    const baseline = getResearchDataSnapshot();

    // Changing navigation does not change the research snapshot.
    localStorage.setItem(PREFIX + "active-module", '"arith"');
    expect(getResearchDataSnapshot()).toBe(baseline);

    // Adding an actual note flips detection and changes the snapshot.
    localStorage.setItem(
      PREFIX + "notes",
      JSON.stringify([{ id: "n1", title: "HT13", body: "total matches" }]),
    );
    expect(hasPersistedResearchData()).toBe(true);
    expect(getResearchDataSnapshot()).not.toBe(baseline);
  });
});

describe("isBackupFile", () => {
  it("accepts a well-formed backup and rejects malformed input", () => {
    const good = buildBackup();
    expect(isBackupFile(good)).toBe(true);
    expect(isBackupFile(null)).toBe(false);
    expect(isBackupFile({ kind: "wrong", version: 1, data: {} })).toBe(false);
    expect(isBackupFile({ kind: BACKUP_KIND, version: 999, data: {} })).toBe(
      false,
    );
    expect(isBackupFile({ kind: BACKUP_KIND, version: 1 })).toBe(false);
  });
});

describe("clearAllWorkbenchData", () => {
  it("removes only prefixed keys and returns the count", () => {
    localStorage.setItem(PREFIX + "a", "1");
    localStorage.setItem(PREFIX + "b", "2");
    localStorage.setItem("other-app", "keep");
    expect(clearAllWorkbenchData()).toBe(2);
    expect(localStorage.getItem(PREFIX + "a")).toBeNull();
    expect(localStorage.getItem("other-app")).toBe("keep");
  });
});
