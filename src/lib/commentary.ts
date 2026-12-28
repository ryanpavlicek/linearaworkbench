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
import { readingInfo } from "./youngerEntries";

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

/** Keep every face and fragment attached to the parent commentary. Exact
 *  matches come first, even when the input is a single-use Map iterator. */
export function buildCommentaryInscriptionMap(
  inscriptionIds: Iterable<string>,
  documents: readonly Pick<CommentaryDoc, "id">[] = [],
): Map<string, string[]> {
  const ids = Array.from(inscriptionIds);
  const byDocId = new Map<string, string[]>();
  for (const id of ids) byDocId.set(id, [id]);
  for (const id of ids) {
    const canonical = canonicalCommentaryId(id);
    const alias = COMMENTARY_ID_ALIASES[canonical] ?? canonical;
    for (const key of new Set([canonical, alias, sanitizeLocalMirrorPath(alias)])) {
      const members = byDocId.get(key) ?? [];
      if (!members.includes(id)) members.push(id);
      byDocId.set(key, members);
    }
  }
  // The bundled archive repeats some joint readings under each component
  // number. Only link verified duplicates when there is no exact record.
  const jointReadings: Record<string, string> = {
    APZa3: "APZa_3_",
    CRZf1: "CR(_)Zf1",
    HT42: "HT42+59",
    HT59: "HT42+59",
    HT62: "HT62+73",
    HT73: "HT62+73",
    HT79: "HT79+83",
    HT83: "HT79+83",
    HT123: "HT123+124",
    HT124: "HT123+124",
  };
  const nodules = ids.filter((id) => /^HTWa\d+$/.test(id));
  const exactIds = new Set(ids);
  for (const { id } of documents) {
    if (byDocId.has(id)) continue;
    const info = readingInfo(id);
    if (info?.records || info?.group) {
      const records = info.group
        ? ids.filter(info.group)
        : info.records!.filter((item) => exactIds.has(item));
      if (records.length) byDocId.set(id, records);
      continue;
    }
    const joint = byDocId.get(jointReadings[id]);
    if (joint) byDocId.set(id, joint);
    if (id === "HTZd155,156,157") {
      // Younger's overview covers HM 52 and the joined HM 54 + 53.
      const graffiti = ["HTZd155", "HTZd157+156"].filter((item) => byDocId.has(item));
      if (graffiti.length) byDocId.set(id, graffiti);
    }
    // A range entry describes multiple numbered nodules. Never fill gaps
    // with a neighbouring record or attach the group to individual entries.
    const range = /^HTWa(\d+)-(\d+)$/.exec(id);
    if (!range) continue;
    const start = Number(range[1]);
    const end = Number(range[2]);
    const members = nodules.filter((item) => {
      const n = Number(item.slice(4));
      return n >= start && n <= end;
    });
    if (members.length) byDocId.set(id, members);
  }
  return byDocId;
}

export function commentaryFileUrl(filename: string): string {
  return COMMENTARY_BASE + "/" + encodeUrlPathSegment(filename);
}

// Older service workers intercept bare mirror paths. A query on a retry
// reaches the same static file directly, including on subpath deployments.
// Never modify signed, custom or third-party URLs.
export function directReadingUrl(src: string, attempt = 1): string {
  const url = new URL(src, document.baseURI);
  if (url.origin !== location.origin || url.search || !url.pathname.includes("/upstream/"))
    return src;
  url.searchParams.set("reading", String(attempt));
  return url.href;
}

const commentaryCache = new Map<string, string>();
/** Both reader surfaces cache only successfully sanitized bodies. A temporary
 *  network failure must not poison an entire session. */
export async function fetchCommentaryHtml(url: string): Promise<string | null> {
  const cached = commentaryCache.get(url);
  if (cached !== undefined) return cached;
  for (const src of new Set([url, directReadingUrl(url)])) {
    try {
      const response = await fetch(src, src === url ? undefined : { cache: "reload" });
      if (!response.ok) continue;
      const raw = await response.text();
      // Some static hosts answer a missing file with the app shell and HTTP 200.
      if (!raw.trim() || /<div\s+id=["']root["']/i.test(raw)) continue;
      const cleaned = sanitizeCommentaryHtml(raw);
      if (!cleaned.trim()) continue;
      commentaryCache.set(url, cleaned);
      return cleaned;
    } catch {
      // Try the direct URL once, then let the reader retry explicitly.
    }
  }
  return null;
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
        if (!r.ok) throw new Error(`commentary-index.json fetch failed: ${r.status}`);
        return r.json() as Promise<CommentaryIndex>;
      })
      .then((index) => ({
        ...index,
        docs: index.docs.map((doc) => {
          const site = readingInfo(doc.id)?.site;
          return site ? { ...doc, site } : doc;
        }),
      }))
      .catch((err) => {
        cachedIndex = null;
        throw err;
      });
  }
  return cachedIndex;
}
