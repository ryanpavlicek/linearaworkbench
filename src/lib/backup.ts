// One-file backup / restore for everything the researcher creates in the
// workbench. All persistent state is namespaced under a single localStorage
// prefix, so the backup is a faithful round-trip — annotations, collections,
// findings, saved hypotheses, queries, pin rail, tablet reclassifications,
// settings (including theme + display toggles), the sidebar layout, the
// report builder layout, and any future keys added under the same prefix.
//
// Format is intentionally simple JSON so it can be inspected, hand-edited,
// or migrated by anything that reads JSON.

import {PRIOR_EDITION,LEGACY_EDITION,PUBLISHED_EDITION,storagePrefix} from "./workspace";
import { PREFIX,currentEdition,checkpoint,oldCustomPrefix,previousEdition,whenCommitted,restoreChanges } from "./persistence";

const BACKUP_VERSION = 1;
export const BACKUP_KIND = "linear-a-workbench-backup";
const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

/**
 * Keys under the workbench prefix that reflect ephemeral navigation, install
 * housekeeping, or derived remote caches rather than researcher-authored state.
 * Excluded from automatic loopback-sync diffing and stale-storage detection so
 * corpus loads, version bumps, and tab navigation never trigger PUTs.
 */
export const RESEARCH_IGNORED_KEYS: ReadonlySet<string> = new Set([
  "workspace-id",
  "active-module",
  "last-seen-version",
  "lb-sign-frequencies",
]);

export interface BackupFile {
  edition?: string;
  workspaceId?: string;
  kind: typeof BACKUP_KIND;
  version: number;
  exportedAt: string; // ISO timestamp
  app: { name: string; url?: string };
  // Map of namespaced key (without the prefix) → the JSON-parsed value held
  // under that key. We parse here so the file is human-readable, not just
  // strings-of-JSON-inside-JSON.
  data: Record<string, unknown>;
}

/** Snapshot every prefixed key into a versioned backup object. */
export function backupId(){
  return currentEdition()==="bundled"?PUBLISHED_EDITION:currentEdition();
}
export function buildBackup(){return fromStorage(PREFIX,backupId())}

export function olderCustomBackup(preview=false):BackupFile|null {
  const recovered=previousEdition();
  const prefix=preview && recovered ? storagePrefix(recovered):oldCustomPrefix();
  if(!prefix || (preview&&!recovered))return null;
  const result=fromStorage(prefix,preview?recovered!:prefix.slice("linear-a-workbench-".length,-1));
  return Object.keys(result.data).some(key=>key!=="workspace-id")?result:null;
}
function markers(file:BackupFile) {
  return [file.edition,file.workspaceId,file.data["workspace-id"]].filter(id=>id!==undefined);
}
function belongsHere(file:BackupFile){
  const ids=markers(file);
  if(!ids.length)return currentEdition()==="bundled";
  const id=ids[0];
  return ids.every(value=>value===id) && (id===backupId() || id===currentEdition());
}
// Only manual imports may explicitly reassign a matching older backup.
export function isRelatedLegacy(file:BackupFile){
  const prior=oldCustomPrefix()?.slice("linear-a-workbench-".length,-1);
  const ids=markers(file);
  return typeof ids[0]==="string" && ids[0].length>0 && ids.every(value=>value===ids[0]) &&
    (currentEdition()==="bundled"?ids[0]===LEGACY_EDITION||ids[0]===PRIOR_EDITION:ids[0]===prior||ids[0]===previousEdition());
}

function fromStorage(prefix:string,edition:string): BackupFile {
  const data = Object.create(null) as Record<string, unknown>;
  for (let i = 0; i < localStorage.length; i++) {
    const fullKey = localStorage.key(i);
    if (!fullKey || !fullKey.startsWith(prefix)) continue;
    const key = fullKey.slice(prefix.length);
    if (!key || FORBIDDEN_KEYS.has(key)) continue;
    const raw = localStorage.getItem(fullKey);
    if (raw === null) continue;
    let value: unknown = raw;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "string" && JSON.stringify(parsed) === raw) {
        value = parsed;
      }
    } catch {
      // Not valid JSON: keep the raw string (value already === raw).
    }
    data[key] = value;
  }
  if(edition!==PUBLISHED_EDITION)data["workspace-id"]=edition;
  return {
    kind: BACKUP_KIND,
    edition,
    workspaceId: edition,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    app: { name: "Linear A Research Workbench" },
    data,
  };
}

/** Deterministic JSON serialization with recursively sorted object keys. */
export function canonicalSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalSerialize(item)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const entries: string[] = [];
  for (const k of keys) {
    const v = obj[k];
    if (v === undefined) continue;
    entries.push(`${JSON.stringify(k)}:${canonicalSerialize(v)}`);
  }
  return "{" + entries.join(",") + "}";
}

function extractBackupData(
  source: BackupFile | Record<string, unknown>,
): Record<string, unknown> {
  if (isBackupFile(source)) return source.data;
  return source as Record<string, unknown>;
}

/**
 * Canonical serialization of a backup's `data` map, excluding `exportedAt`
 * and independent of object/localStorage key iteration order. Pass
 * `excludeKeys` (e.g. `RESEARCH_IGNORED_KEYS`) to ignore navigation and
 * housekeeping keys.
 */
export function serializeBackupData(
  source: BackupFile | Record<string, unknown>,
  opts?: { excludeKeys?: ReadonlySet<string> },
): string {
  const raw = extractBackupData(source);
  const exclude = opts?.excludeKeys;
  const filtered = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(raw).sort()) {
    if (!key || FORBIDDEN_KEYS.has(key)) continue;
    if (exclude?.has(key)) continue;
    const val = raw[key];
    if (val === undefined) continue;
    filtered[key] = val;
  }
  return canonicalSerialize(filtered);
}

/** Compare two backups' persisted data canonically, ignoring `exportedAt`. */
export function backupDataEquals(
  a: BackupFile | Record<string, unknown>,
  b: BackupFile | Record<string, unknown>,
  opts?: { excludeKeys?: ReadonlySet<string> },
): boolean {
  return serializeBackupData(a, opts) === serializeBackupData(b, opts);
}

/** Canonical snapshot of persisted research data in localStorage (excluding navigation/housekeeping). */
export function getResearchDataSnapshot(): string {
  return serializeBackupData(buildBackup(), {
    excludeKeys: RESEARCH_IGNORED_KEYS,
  });
}

function isNonEmptyResearchValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value as object).length > 0;
  return true;
}

/**
 * Return true when browser localStorage currently holds any non-empty
 * researcher-persisted data under the workbench prefix (ignoring ephemeral
 * navigation and install-housekeeping keys).
 */
export function hasPersistedResearchData(): boolean {
  const backup = buildBackup();
  for (const [key, value] of Object.entries(backup.data)) {
    if (!key || FORBIDDEN_KEYS.has(key) || RESEARCH_IGNORED_KEYS.has(key)) {
      continue;
    }
    if (isNonEmptyResearchValue(value)) return true;
  }
  return false;
}

export interface RestoreReport {
  applied: number; // keys written
  skipped: number; // keys ignored (e.g. malformed or failed)
  cleared: number; // pre-existing keys removed in replace mode
  ok: boolean; // true only when all keys staged and applied without skips or storage errors
  error?: string;
}

export type RestoreMode = "merge" | "replace";

export interface RestoreOptions {
  /**
   * When true, any invalid/forbidden/unserializable key aborts before
   * mutating browser storage, and any write error rolls back all writes.
   */
  strict?: boolean;
}

/**
 * Validate that an arbitrary parsed object looks like a backup file. Any
 * positive integer version ≤ current is accepted so older exports restore
 * cleanly after the format evolves.
 */
export function isBackupFile(x: unknown): x is BackupFile {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const o = x as Partial<BackupFile>;
  return (
    o.kind === BACKUP_KIND &&
    typeof o.version === "number" &&
    Number.isInteger(o.version) &&
    o.version >= 1 &&
    o.version <= BACKUP_VERSION &&
    !!o.data &&
    typeof o.data === "object" &&
    !Array.isArray(o.data)
  );
}

/**
 * Apply a backup to localStorage. Stages and validates all entries before
 * mutating browser storage. In `replace` mode (or `strict: true`), existing
 * prefixed keys are snapshotted in memory first so a mid-restore
 * QuotaExceededError or validation error rolls back cleanly instead of
 * leaving user data wiped. In non-strict `merge` mode, only the keys present
 * in the backup are overwritten.
 */
export function applyBackup(
  file: BackupFile,
  mode: RestoreMode,
  opts?: RestoreOptions,
): RestoreReport {
  const strict = opts?.strict ?? false;
  if (!isBackupFile(file)) {
    return {
      applied: 0,
      skipped: 0,
      cleared: 0,
      ok: false,
      error: "Backup payload failed schema validation.",
    };
  }

  if (!belongsHere(file)) {
    return {ok:false,applied:0,skipped:0,cleared:0,error:"Backup belongs to a different corpus edition. Open its source workspace before restoring."};
  }
  // Stage and validate every entry BEFORE touching localStorage.
  const staged: [string, string][] = [];
  let skipped = 0;
  for (const key of Object.keys(file.data)) {
    if(key==="workspace-id")continue;
    if (typeof key !== "string" || !key || FORBIDDEN_KEYS.has(key)) {
      skipped++;
      continue;
    }
    const value = file.data[key];
    try {
      const encoded = typeof value === "string" ? value : JSON.stringify(value);
      if (typeof encoded !== "string") {
        skipped++;
        continue;
      }
      staged.push([PREFIX + key, encoded]);
    } catch {
      skipped++;
    }
  }

  if (strict && skipped > 0) {
    return {
      applied: 0,
      skipped,
      cleared: 0,
      ok: false,
      error: `Backup contained ${skipped} invalid or skipped key${skipped === 1 ? "" : "s"}.`,
    };
  }

  // Snapshot existing storage before any mutation so failures roll back atomically.
  const previous = new Map<string, string>();
  const priorForMerge = new Map<string, string | null>();
  try {
    if (mode === "replace") {
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i);
        if (fullKey && fullKey.startsWith(PREFIX)) {
          const val = localStorage.getItem(fullKey);
          if (val !== null) previous.set(fullKey, val);
        }
      }
    } else if (strict) {
      for (const [fullKey] of staged) {
        priorForMerge.set(fullKey, localStorage.getItem(fullKey));
      }
    }
  } catch (err) {
    return {
      applied: 0,
      skipped: staged.length + skipped,
      cleared: 0,
      ok: false,
      error: `Could not read browser storage before restore: ${String(err)}`,
    };
  }

  let cleared = 0;
  if (mode === "replace") {
    try {
      for (const k of previous.keys()) localStorage.removeItem(k);
      cleared = previous.size;
    } catch (err) {
      for (const [k, v] of previous) {
        try {
          localStorage.setItem(k, v);
        } catch {
          // best effort
        }
      }
      return {
        applied: 0,
        skipped: staged.length + skipped,
        cleared: 0,
        ok: false,
        error: `Could not clear browser storage before restore: ${String(err)}`,
      };
    }
  }

  let applied = 0;
  let writeErrors = 0;
  const written: string[] = [];
  for (const [fullKey, encoded] of staged) {
    try {
      localStorage.setItem(fullKey, encoded);
      written.push(fullKey);
      applied++;
    } catch (err) {
      writeErrors++;
      if (mode === "replace") {
        // Roll back partial replace so pre-existing researcher data is not lost.
        for (const k of written) {
          try {
            localStorage.removeItem(k);
          } catch {
            // best effort
          }
        }
        for (const [k, v] of previous) {
          try {
            localStorage.setItem(k, v);
          } catch {
            // best effort
          }
        }
        return {
          applied: 0,
          skipped: staged.length + skipped,
          cleared: 0,
          ok: false,
          error: `Browser storage write failed (quota or access error): ${String(err)}`,
        };
      }
      if (strict) {
        for (const k of written) {
          try {
            const oldVal = priorForMerge.get(k);
            if (oldVal === null || oldVal === undefined) {
              localStorage.removeItem(k);
            } else {
              localStorage.setItem(k, oldVal);
            }
          } catch {
            // best effort
          }
        }
        return {
          applied: 0,
          skipped: staged.length + skipped,
          cleared: 0,
          ok: false,
          error: `Browser storage write failed (quota or access error): ${String(err)}`,
        };
      }
      skipped++;
    }
  }
  const ok = skipped === 0 && writeErrors === 0;
  if(ok){
    const final=new Map(staged);
    for(const k of new Set([...previous.keys(),...final.keys()]))
      checkpoint(k.slice(PREFIX.length),final.get(k)??null);
  }
  return {
    applied,
    skipped,
    cleared,
    ok,
    ...(ok
      ? {}
      : {
          error: `Restore skipped ${skipped} key${skipped === 1 ? "" : "s"}.`,
        }),
  };
}

/**
 * Factory reset: remove every workbench-namespaced localStorage key, wiping
 * all researcher-generated state and preferences back to a clean install.
 */
export function clearAllWorkbenchData(): number {
  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(PREFIX)) toRemove.push(k);
  }
  for (const k of toRemove){ localStorage.removeItem(k);checkpoint(k.slice(PREFIX.length),null); }
  return toRemove.length;
}

/** Browser restores and resets run in one transaction. Keep the synchronous
 * API for environments with no IndexedDB and old callers. */
export async function restoreBackup(file:BackupFile,mode:RestoreMode):Promise<RestoreReport>{
  const fail=(error:string):RestoreReport=>({ok:false,error,applied:0,skipped:0,cleared:0});
  const prefix=PREFIX;
  if(!await whenCommitted(prefix))return fail("Resolve unsaved work before restoring this backup.");
  if(typeof indexedDB==="undefined")return applyBackup(file,mode,{strict:true});
  if(!isBackupFile(file))return fail("Backup payload failed schema validation.");
  if(!belongsHere(file))
    return fail("Backup belongs to a different corpus edition.");
  try{
    const incoming=new Map<string,string|null>();
    for(const [key,value] of Object.entries(file.data)){
      if(key==="workspace-id")continue;
      if(!key||FORBIDDEN_KEYS.has(key))return fail("Invalid backup key.");
      const raw=typeof value==="string"?value:JSON.stringify(value);
      if(typeof raw!=="string")return fail("Invalid backup value.");
      incoming.set(key,raw);
    }
    const applied=incoming.size;
    let cleared=0;
    if(mode==="replace")for(let i=0;i<localStorage.length;i++){
      const full=localStorage.key(i);
      if(full?.startsWith(prefix)){
        cleared++;
        const key=full.slice(prefix.length);
        if(!incoming.has(key))incoming.set(key,null);
      }
    }
    const changes=[...incoming].map(([key,raw])=>({key,raw,baseline:localStorage.getItem(prefix+key)}));
    await restoreChanges(changes);
    return {ok:true,applied,cleared,skipped:0};
  }catch(err){return fail("Restore failed. Check available storage and other open tabs. "+String(err))}
}

export async function resetWorkspace(){
  return restoreBackup({...buildBackup(),data:{}},"replace");
}

/** Summarize what a backup contains, for the confirm-before-restore UI. */
export function summarizeBackup(file: BackupFile): {
  keys: number;
  bytes: number;
  highlights: { label: string; count: number }[];
} {
  const json = JSON.stringify(file);
  const d = file.data as Record<string, unknown>;
  const len = (k: string) => {
    const v = d[k];
    return Array.isArray(v)
      ? v.length
      : v && typeof v === "object"
        ? Object.keys(v as object).length
        : v
          ? 1
          : 0;
  };
  return {
    keys: Object.keys(d).length,
    bytes: json.length,
    highlights: [
      { label: "annotations", count: len("annotations") },
      { label: "notes", count: len("notes") },
      { label: "collections", count: len("collections") },
      { label: "findings", count: len("findings") },
      { label: "saved hypotheses", count: len("saved-hypotheses") },
      { label: "saved queries", count: len("saved-queries") },
      { label: "custom wordlists", count: len("custom-languages") },
      { label: "pinned items", count: len("pins") },
      { label: "reclassified tablets", count: len("tablet-categories") },
    ].filter((h) => h.count > 0),
  };
}
