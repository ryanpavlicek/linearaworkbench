// Lightweight namespaced localStorage helpers. All researcher-generated
// content (annotations, saved queries) goes through here.

export const PREFIX = "linear-a-workbench:";

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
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
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    notifyWrite(key);
    return true;
  } catch (err) {
    console.warn("localStorage save failed:", err);
    return false;
  }
}

export function clearKey(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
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
