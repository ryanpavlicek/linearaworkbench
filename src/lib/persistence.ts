// Lightweight namespaced localStorage helpers. All researcher-generated
// content (annotations, saved queries) goes through here.

import {digest,journal,keep,mergeRecords} from "../research/journal";
const root="linear-a-workbench:";
export let PREFIX = root;
const protectedKeys=new Set(["annotations","notes","saved-hypotheses","saved-queries","collections","findings","pins","custom-languages","reading-proposals","tablet-categories"]);
const baseline=new Map<string,string|null>();
export function selectEdition(input?:unknown){
  const next=input===undefined?root:"linear-a-workbench-"+digest(input)+":";
  if(next===PREFIX)return false;
  PREFIX=next;
  baseline.clear();
  return true;
}
export function checkpoint(key:string,raw:string|null,previous:string|null){
  baseline.set(PREFIX+key,raw);
  if(protectedKeys.has(key))journal(PREFIX+key,raw,previous);
}
export function currentEdition(){return PREFIX===root?"bundled":PREFIX.slice("linear-a-workbench-".length,-1)}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if(protectedKeys.has(key))baseline.set(PREFIX+key,raw);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    if (parsed === null && fallback !== null) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

type PersistenceListener = (key: string) => void;
const listeners = new Set<PersistenceListener>();

/** Subscribe to successful workbench-prefixed localStorage writes/clears. */
export function onPersistenceWrite(listener: PersistenceListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyWrite(key: string): void {
  for (const listener of listeners) {
    try {
      listener(key);
    } catch {
      // keep storage writes resilient to listener errors
    }
  }
}

export function saveJson<T>(key: string, value: T): boolean {
  try {
    const full=PREFIX+key;
    const raw=JSON.stringify(value);
    if (protectedKeys.has(key)){
      const before=localStorage.getItem(full);
      const result=mergeRecords(baseline.has(full)?baseline.get(full)!:before,before,raw);
      if(result.conflict){keep(full,raw);return false}
      localStorage.setItem(full,result.raw);
      baseline.set(full,raw);
      journal(full,result.raw,before);
    }else localStorage.setItem(full,raw);
    notifyWrite(key);
    return true;
  } catch (err) {
    try { if(protectedKeys.has(key))keep(PREFIX+key,JSON.stringify(value)) }catch{ /* cyclic input */ }
    console.warn("localStorage save failed:", err);
    return false;
  }
}

export function clearKey(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
    checkpoint(key,null,null);
    notifyWrite(key);
  } catch {
    // ignore
  }
}

export const KEYS = {
  annotations: "annotations",
  savedQueries: "saved-queries",
  savedHypotheses: "saved-hypotheses",
  settings: "settings",
  pins: "pins",
  collections: "collections",
  tabletCategories: "tablet-categories",
  customLanguages: "custom-languages",
  scopePresets: "scope-presets",
  findings: "findings",
  sidebarCollapsed: "sidebar-collapsed",
  reportLayout: "report-layout",
  notes: "notes",
  activeModule: "active-module",
  signTrainer: "sign-trainer",
} as const;
