import { useMemo } from "react";
import { useWorkbench } from "../store/workbench";
import { useScopedCorpus } from "../store/scope";
import { wordToPhonetic } from "./algorithms";
import type { Inscription, PhoneticOverrides, WordEntry } from "./types";

export interface MultiWordEntry {
  word: string;
  entry: WordEntry;
}

function toMultiWordList(
  wordIndex: Map<string, WordEntry>,
): MultiWordEntry[] {
  const list: MultiWordEntry[] = [];
  for (const [word, entry] of wordIndex) {
    if (word.includes("-")) list.push({ word, entry });
  }
  list.sort((a, b) => b.entry.count - a.entry.count);
  return list;
}

// Multi-sign words only (sign-1-sign-2-…) — these are the linguistic units
// of interest. Whole-corpus: use for inputs/autocomplete, where suggestions
// shouldn't shrink with the Scope.
export function useMultiWords() {
  const wordIndex = useWorkbench((s) => s.corpus.wordIndex);
  return useMemo(() => toMultiWordList(wordIndex), [wordIndex]);
}

// Scope-aware variant — analysis surfaces must respect the global Scope.
export function useScopedMultiWords() {
  const wordIndex = useScopedCorpus().wordIndex;
  return useMemo(() => toMultiWordList(wordIndex), [wordIndex]);
}

export function useInscriptionList() {
  return useWorkbench((s) => s.corpus.inscriptions);
}

export function useHypothesis(): PhoneticOverrides {
  return useWorkbench((s) => s.hypothesis);
}

export function w2p(word: string, overrides: PhoneticOverrides): string {
  return wordToPhonetic(word, overrides);
}

// Truncate large rendered lists with a friendly message.
export const MAX_ROWS = 300;

export function classifyToken(
  word: string,
): "word" | "numeral" | "ideogram" | "separator" | "text" {
  if (word === "𐄁") return "separator";
  // Includes the U+2044 fraction slash so built-up fractions ("¹⁄₂") — the
  // form every corpus fraction actually uses — classify as numerals.
  if (/^[0-9¹²³⁴⁵⁶⁷⁸⁹⁰⅟⁄₁₂₃₄₅₆₇₈₉₀≈]+$/.test(word)) return "numeral";
  if (
    !word.includes("-") &&
    ["OLE", "GRA", "VIN", "FIC", "AES", "AUR", "ARG"].includes(word)
  )
    return "ideogram";
  if (word.includes("-")) return "word";
  return "text";
}

export function downloadFile(
  name: string,
  content: string | Blob,
  type = "text/csv",
) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// True when the user has asked the OS/browser to minimize motion. Used to
// skip JS-driven animations (smooth map pan/zoom, force-graph settling)
// that CSS reduced-motion rules can't reach.
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function describeInscription(i: Inscription): string {
  const parts = [i.support, i.scribe, i.findspot].filter(Boolean);
  return parts.join(" · ");
}

// Subscript digits (₂₃₄) in transliteration tokens are distinct Unicode
// codepoints. The build script normalizes them to ASCII digits in signs.json,
// so we mirror that normalization at lookup time.
export function normalizeSignLabel(label: string): string {
  return label.replace(/[₂₃₄]/g, (c) =>
    ({ "₂": "2", "₃": "3", "₄": "4" })[c] ?? c,
  );
}

// Base paths for upstream auxiliary content (commentary HTML, facsimile
// images, GORILA PDFs). The actual inscription corpus + sign data live in
// public/corpus/ and are always bundled — these paths are only used by
// the click-through Commentary ↗ link, the facsimile/photograph viewer,
// and the GORILA image-rights link.
//
// Default: local mirror under public/upstream/, which is committed to the
// repo and shipped with the GitHub Pages build. Makes the deployment
// completely self-contained — zero dependency on third-party hosting at
// runtime.
//
// To save repo size and fall back to upstream CDNs instead:
//   - Gitignore `public/upstream/` so it doesn't get committed
//   - Override via env var at build time:
//       VITE_ASSET_BASE=https://raw.githubusercontent.com/mwenge/lineara.xyz/master npm run build
//       VITE_COMMENTARY_BASE=https://lineara.xyz/commentary npm run build
const LOCAL_ASSETS = (() => {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");
  return `${base}/upstream`;
})();
const LOCAL_COMMENTARY = `${LOCAL_ASSETS}/commentary`;

export const ASSET_BASE: string =
  (import.meta.env.VITE_ASSET_BASE as string | undefined) ?? LOCAL_ASSETS;
export const COMMENTARY_BASE: string =
  (import.meta.env.VITE_COMMENTARY_BASE as string | undefined) ??
  LOCAL_COMMENTARY;

// Local mirror filenames sanitize Windows-illegal path characters (<, >, ?)
// to underscores so git checkouts and static builds stay portable across OSes.
// Mirrors the naming already used by public/upstream/commentary/ (e.g.
// APZa<3> -> APZa_3_.html, CR(?)Zf1 -> CR(_)Zf1.html, PKZb? -> PKZb_.html).
export function sanitizeLocalMirrorPath(relative: string): string {
  return relative.replace(/[<>?]/g, "_");
}

function isRemoteBase(base: string): boolean {
  return /^https?:\/\//i.test(base);
}

// Percent-encode a single URL path segment while preserving RFC 3986
// path sub-delims `+` and `,`. Standard encodeURIComponent turns `+` into
// `%2B`, which decodeURI-based static servers (e.g. vite preview / sirv)
// leave un-decoded and fail to resolve against files like HT42+59-Facsimile.jpg.
export function encodeUrlPathSegment(segment: string): string {
  return encodeURIComponent(segment)
    .replace(/%2B/gi, "+")
    .replace(/%2C/gi, ",");
}

function encodePathSegments(relative: string): string {
  return relative.split("/").map(encodeUrlPathSegment).join("/");
}

// Upstream commentary filenames that don't follow a mechanical ID transform.
export const COMMENTARY_ID_ALIASES: Readonly<Record<string, string>> = {
  HTWa1019: "HTWe1019",
  HTWa1020: "HTWe1020",
  HTWa1021: "HTWe1021",
  HTWa1023: "HTWe1023",
  HTWa1024: "HTWe1024",
  HTWc3021: "HTWg3021",
  MAZb15: "MAZbno.unknown",
  KH79: "KH79+89",
  "HTWc3022(?)": "HT(_)Wc3022",
  "HT42+59": "HT42[+]59",
  "HT62+73": "HT62[+]73",
  "HT79+83": "HT79[+]83",
  "HTWa1845+1733": "HTWa1845+1733q.v.",
  HTWa1021bis: "HTWa_1021bis_",
  KHWa1001: "KHWa1001,1002",
  KHWa1002: "KHWa1001,1002",
  KHWa1003: "KHWa1003,1004",
  KHWa1004: "KHWa1003,1004",
  KHWa1006: "KHWa1006-1008",
  KHWa1007: "KHWa1006-1008",
  KHWa1008: "KHWa1006-1008",
  KHWa1009: "KHWa1009,1010",
  KHWa1010: "KHWa1009,1010",
  KHWa1014: "KHWa1014,1015",
  KHWa1015: "KHWa1014,1015",
  KHWc2029: "KHWc2029,2030",
  KHWc2030: "KHWc2029,2030",
  KHWc2044: "KHWc2044+2096",
  KHWc2096: "KHWc2044+2096",
  KHWc2059: "KHWc2059+2091+2092",
  KHWc2091: "KHWc2059+2091+2092",
  KHWc2092: "KHWc2059+2091+2092",
  KHWc2088: "KHWc2088+2089+fr",
  KHWc2089: "KHWc2088+2089+fr",
  PH29: "PH_29_",
  "THEfr.1": "THEsmalltabletfragment1",
  "THEfr.2": "THEsmalltabletfragment2",
  "THEfr.3": "THEsmalltabletfragment3",
  "THEtab.4": "THEtablet4",
  "THEtab.5": "THEtablet5",
  "THEtab.6": "THEtablet6",
  ZOZa1: "ZOZA1",
};

// The upstream commentary files are keyed by parent-tablet ID, not the
// per-fragment inscription ID. e.g. HT6a and HT6b both resolve to HT6.html,
// HT127fr.1 to HT127.html. This helper derives the canonical parent ID.
export function canonicalCommentaryId(inscriptionId: string): string {
  // Some complete archive IDs contain a suffix which normally denotes a face.
  if (Object.prototype.hasOwnProperty.call(COMMENTARY_ID_ALIASES, inscriptionId)) {
    return inscriptionId;
  }
  // HT 154 (HM 1370) and HT 154A (HM 1322) have separate entries.
  // The two sides of HT 154J share their own entry.
  if (inscriptionId === "HT154.") return "HT154";
  if (/^HT154(?:[abcegklmn]|j[ab])$/.test(inscriptionId)) {
    return inscriptionId.slice(0, 6).toUpperCase();
  }
  let id = inscriptionId;
  // Strip ".fr.N", "fr.N", ".tab.N", "tab.N" fragment indicators
  id = id.replace(/\.?(?:fr|tab)\.\d+$/i, "");
  // Strip ".bis" / "bis" annotations
  id = id.replace(/\.?bis$/i, "");
  // Strip trailing single lowercase letter that follows a digit
  // (HT6a → HT6, KH11b → KH11)
  id = id.replace(/(\d)[a-z]$/, "$1");
  return id;
}

export function commentaryUrl(inscriptionId: string): string {
  const canonical = canonicalCommentaryId(inscriptionId);
  const resolved = isRemoteBase(COMMENTARY_BASE)
    ? canonical.replace(/\?$/, "")
    : sanitizeLocalMirrorPath(COMMENTARY_ID_ALIASES[canonical] ?? canonical);
  return `${COMMENTARY_BASE}/${encodeUrlPathSegment(resolved)}.html`;
}

// SigLA (https://sigla.phis.me/) keys its documents by space-separated IDs
// like "HT 1", "HT Wa 1001", "ARKH 1a". Our corpus IDs are collapsed
// ("HT1", "HTWa1001", "ARKH1a"). Insert spaces at the right transitions:
//   - between an uppercase letter and a following Title-case word
//     (HT|Wa → "HT Wa")
//   - between letters and digits (HT|1 → "HT 1")
// Verified against SigLA's published document index format.
export function siglaDocumentId(inscriptionId: string): string {
  return inscriptionId
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2");
}

export function siglaUrl(inscriptionId: string): string {
  return `https://sigla.phis.me/document/${encodeURIComponent(
    siglaDocumentId(inscriptionId),
  )}/`;
}

// SigLA's sign list (https://sigla.phis.me/sign-list.html) shows every sign
// with per-scribe variant drawings. The list uses SigLA's own codes
// (AB##/phon for AB-shared, A### for A-only) but rows look like "AB01/da" so
// the GORILA Linear-B value (`da`) and the SigLA code both appear. We don't
// maintain a GORILA-label → AB-number map (too brittle), so the link opens
// the sign list with a modern-browser "scroll to text" fragment for the
// sign's phonetic value — most browsers (Chrome, Edge, Safari 17+) will
// jump straight to the row. On older browsers it just lands at the top of
// the list and the user can Ctrl+F. Honest fallback rather than fragile
// guessed-at deep links.
export function siglaSignListUrl(signLabel?: string): string {
  const base = "https://sigla.phis.me/sign-list.html";
  if (!signLabel) return base;
  // Strip workbench-internal subscripts, lowercase to match SigLA's row format
  // ("AB01/da" — the bit after the slash is what we want to match against).
  const cleaned = signLabel
    .replace(/[₂₃₄]/g, (c) => ({ "₂": "2", "₃": "3", "₄": "4" })[c] ?? c)
    .replace(/^\*/, "") // *301 → 301 (matches "A301" in SigLA when prefixed below)
    .toLowerCase();
  // For star-prefixed A-only signs, SigLA codes them "A###" so the text
  // fragment should target that pattern.
  const isAOnly = /^\*?\d/.test(signLabel);
  const fragment = isAOnly ? `A${cleaned}` : `/${cleaned}`;
  return `${base}#:~:text=${encodeURIComponent(fragment)}`;
}

// Resolve any relative upstream path (e.g. "images/HT1-Facsimile.jpg",
// "papers/GORILA-Vol1.pdf#page=38") to a usable URL. Preserves fragments,
// maps local mirror paths through sanitizeLocalMirrorPath so <, >, ? work
// on every OS and URL parser, and passes through absolute URLs unchanged.
export function upstreamAsset(relative: string): string {
  if (!relative) return "";
  if (/^https?:\/\//i.test(relative)) return relative;
  const hashIdx = relative.indexOf("#");
  const rawPath = hashIdx >= 0 ? relative.slice(0, hashIdx) : relative;
  const fragment = hashIdx >= 0 ? relative.slice(hashIdx) : "";
  const stripped = rawPath.replace(/^\/+/, "");
  const normalized = isRemoteBase(ASSET_BASE)
    ? stripped
    : sanitizeLocalMirrorPath(stripped);
  return `${ASSET_BASE}/${encodePathSegments(normalized)}${fragment}`;
}
