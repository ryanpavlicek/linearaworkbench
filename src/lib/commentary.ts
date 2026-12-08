// Shared helpers for the bundled Younger commentary HTML.
//
// The CommentaryPanel (inline render inside each inscription detail modal)
// and the CommentaryBrowser module (standalone search/browse surface) both
// fetch the same vetted HTML files from public/upstream/commentary/ and need
// the same sanitization pass and the same canonical academia.edu pointer.
// Anything that ought to behave identically across both surfaces lives here.

import {
  canonicalCommentaryId,
  COMMENTARY_BASE,
  COMMENTARY_ID_ALIASES,
  encodeUrlPathSegment,
  sanitizeLocalMirrorPath,
} from "./helpers";
import { sanitizeHtmlFragment } from "./sanitizeHtml";

export const YOUNGER_ACADEMIA_URL =
  "https://www.academia.edu/117949722/Younger_JG_Linear_A_folder_introduction";

export const COMMENTARY_INDEX_URL = (() => {
  // Mirror the BASE_URL trick used in helpers.ts so dev/prod/GH-Pages all
  // resolve to the right path under the deployed sub-directory.
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");
  return `${base}/corpus/commentary-index.json`;
})();

/** Rewrite relative inline image paths inside Younger's commentary HTML
 *  (e.g. `./commentary/images/A402_VAS.jpg`) so they resolve under
 *  `${COMMENTARY_BASE}/images/` regardless of base path or host. */
function rewriteCommentaryImageUrls(sanitizedHtml: string): string {
  if (typeof document === "undefined" || !sanitizedHtml.includes("<img")) {
    return sanitizedHtml;
  }
  const tpl = document.createElement("template");
  tpl.innerHTML = sanitizedHtml;
  const imgs = tpl.content.querySelectorAll("img");
  for (const img of imgs) {
    const raw = img.getAttribute("src")?.trim() ?? "";
    const m = raw.match(/^(?:\.\/)?(?:commentary\/)?images\/(.+)$/i);
    if (m) {
      const encoded = m[1].split("/").map(encodeUrlPathSegment).join("/");
      img.setAttribute("src", `${COMMENTARY_BASE}/images/${encoded}`);
    }
    if (!img.hasAttribute("loading")) {
      img.setAttribute("loading", "lazy");
    }
  }
  return tpl.innerHTML;
}

/** Belt-and-suspenders sanitizer for the bundled commentary HTML. The source
 *  files are our own vetted mirror so this is defense-in-depth, not the
 *  primary trust boundary. Strips scripts, styles, event handlers, and the
 *  outer <html>/<body> wrappers via the DOM (see sanitizeHtmlFragment), then
 *  rewrites relative commentary image paths to `${COMMENTARY_BASE}/images/`. */
export function sanitizeCommentaryHtml(html: string): string {
  return rewriteCommentaryImageUrls(sanitizeHtmlFragment(html));
}

/** Build a lookup from bundled commentary doc IDs (including Windows-safe
 *  sanitized filenames such as `APZa_3_` -> `APZa<3>`, `CR(_)Zf1` ->
 *  `CR(?)Zf1`, `HT(_)Wc3022` -> `HTWc3022(?)`) to a matching corpus
 *  inscription ID. */
export function buildCommentaryInscriptionMap(
  inscriptionIds: Iterable<string>,
): Map<string, string> {
  const byDocId = new Map<string, string>();
  for (const id of inscriptionIds) {
    // Exact id always wins over derived canonical aliases.
    byDocId.set(id, id);
  }
  for (const id of inscriptionIds) {
    const canonical = canonicalCommentaryId(id);
    const aliased = COMMENTARY_ID_ALIASES[canonical] ?? canonical;
    const sanitized = sanitizeLocalMirrorPath(aliased);
    if (!byDocId.has(canonical)) byDocId.set(canonical, id);
    if (!byDocId.has(aliased)) byDocId.set(aliased, id);
    if (!byDocId.has(sanitized)) byDocId.set(sanitized, id);
  }
  return byDocId;
}

/** Fetch the raw HTML of a commentary file by its bundled filename
 *  (e.g. "HT1.html", "APZa1.html"). Returns sanitized HTML, or null on
 *  miss. Differs from helpers.commentaryUrl() in that this takes a
 *  filename directly rather than mapping an inscription id to a parent
 *  tablet id — the Browser is keyed by file, not by inscription. */
export async function fetchCommentaryFile(
  filename: string,
): Promise<string | null> {
  try {
    const r = await fetch(`${COMMENTARY_BASE}/${encodeUrlPathSegment(filename)}`);
    if (!r.ok) return null;
    return sanitizeCommentaryHtml(await r.text());
  } catch {
    return null;
  }
}

export interface CommentaryDoc {
  /** Filename without .html, e.g. "HT1" or "APZa1" or "HT(_)Wc3022". */
  id: string;
  /** Leading site code: HT, ARKH, ZA, AP, CR, ... */
  site: string;
  /** Secondary classifier code (Za, Zb, Wc, ...) if the id encodes one. */
  type: string | null;
  /** Trailing numeric part as a Number for natural sort; null if absent. */
  num: number | null;
  /** Raw filename including .html — what fetch() needs. */
  filename: string;
  /** Pre-stripped, lowercased text content for full-text search. */
  text: string;
}

export interface CommentaryIndex {
  _meta: {
    generated: string;
    source: string;
    count: number;
    maxTextChars: number;
    note: string;
  };
  docs: CommentaryDoc[];
}

let cachedIndex: Promise<CommentaryIndex> | null = null;
/** Load and cache the commentary search index. Subsequent calls hit the cache. */
export function loadCommentaryIndex(): Promise<CommentaryIndex> {
  if (!cachedIndex) {
    cachedIndex = fetch(COMMENTARY_INDEX_URL)
      .then((r) => {
        if (!r.ok)
          throw new Error(`commentary-index.json fetch failed: ${r.status}`);
        return r.json() as Promise<CommentaryIndex>;
      })
      .catch((err) => {
        cachedIndex = null;
        throw err;
      });
  }
  return cachedIndex;
}
