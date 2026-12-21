// Provenance model and private-path / credential / query-string sanitizers
// for custom vs. bundled Aegean corpora.
//
// Invariant: `bundled === true` is reserved exclusively for the workbench's
// bundled Linear A corpus (mwenge/lineara.xyz derived from GORILA). It is
// never inferred from `script === "lineara"` alone.

import { getScriptProfile, type ScriptId } from "../data/scripts";

export interface CorpusProvenance {
  /** True ONLY for the workbench's bundled Linear A (mwenge/GORILA) corpus. */
  bundled: boolean;
  /** Active script identifier for the loaded corpus. */
  script: ScriptId;
  /** Human-readable corpus source string (sanitized), or null when unknown. */
  corpusSource: string | null;
  /** Short dataset identifier (e.g. "lineara", "sigla", "damos"), if known. */
  datasetId: string | null;
  /** Human-readable dataset name, if known. */
  datasetName: string | null;
  /** Scholarly edition / print reference, if known. */
  edition: string | null;
  /** Rights / license notice for the corpus, if known. */
  rights: string | null;
  /** Public canonical source URL (no credentials, no query string, no loopback/file URLs). */
  sourceUrl: string | null;
  /** Safe basename-only JSON filename for Python `from_workbench_export(...)` snippets, if known. */
  exportFilename: string | null;
}

export const BUNDLED_CORPUS_SOURCE =
  "mwenge/lineara.xyz, transcribed from GORILA (Godart & Olivier, 1976–1985)";

export const BUNDLED_CORPUS_PROVENANCE: CorpusProvenance = {
  bundled: true,
  script: "lineara",
  corpusSource: BUNDLED_CORPUS_SOURCE,
  datasetId: "lineara",
  datasetName: "Linear A (mwenge/lineara.xyz)",
  edition: "GORILA (Godart & Olivier, 1976–1985)",
  rights: "MIT (transcription); imagery rights per inscription",
  sourceUrl: "https://github.com/mwenge/lineara.xyz",
  exportFilename: null,
};

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]+/g;
const INTERNAL_LOCAL_PATHS = new Set([
  "/api/local/corpus.json",
  "/api/local/damos-corpus.json",
  "/api/local/backup",
]);

function isLoopbackOrLocalHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h === "[::1]" ||
    h === "0.0.0.0" ||
    h.endsWith(".local") ||
    h.endsWith(".localhost")
  );
}

/**
 * Sanitize a public URL for citations and metadata.
 * Accepts only non-loopback `https:` / `http:` URLs and strips credentials,
 * query strings, and fragments so tokens or secrets never leak.
 */
export function sanitizePublicUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.replace(CONTROL_CHARS_RE, "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (isLoopbackOrLocalHost(parsed.hostname)) {
      return null;
    }
    // Reconstruct origin + pathname only — explicitly drops username, password,
    // search (?query), and hash (#fragment).
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

/**
 * Extract a safe basename-only JSON filename for Python `from_workbench_export`
 * snippets. Strips directory paths (POSIX & Windows), URL origins, credentials,
 * query strings, and internal loopback API paths.
 */
export function sanitizeExportFilename(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.replace(CONTROL_CHARS_RE, "").trim();
  if (!trimmed) return null;

  let pathPart = trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      pathPart = parsed.pathname;
    } catch {
      return null;
    }
  } else {
    // Strip any query string or fragment from a relative URL/path.
    pathPart = trimmed.split(/[?#]/, 1)[0] ?? "";
  }

  const normalizedSlashes = pathPart.replace(/\\/g, "/");
  if (
    !normalizedSlashes ||
    normalizedSlashes.endsWith("/") ||
    INTERNAL_LOCAL_PATHS.has(normalizedSlashes) ||
    normalizedSlashes.startsWith("/api/local/")
  ) {
    return null;
  }

  const segments = normalizedSlashes.split("/").filter(Boolean);
  const last = segments[segments.length - 1];
  if (!last || last === "." || last === ".." || last.includes("..")) {
    return null;
  }

  let safe = last
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^\.+/, "")
    .replace(/^_+|_+$/g, "");

  if (!safe || safe.toLowerCase() === ".json" || safe.toLowerCase() === "json") {
    return null;
  }
  if (!safe.toLowerCase().endsWith(".json")) {
    safe = `${safe}.json`;
  }
  if (safe.length > 120) {
    safe = `${safe.slice(0, 115)}.json`;
  }
  return safe;
}

/**
 * Sanitize free-form provenance text (dataset name, corpus source, edition,
 * rights) so local filesystem paths, `file://` URIs, relative traversal paths,
 * embedded credentials, and URL query strings never appear in citations,
 * exports, or UI badges.
 */
export function sanitizeProvenanceText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let text = raw.replace(CONTROL_CHARS_RE, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;

  // Strip file:// URLs outright.
  text = text.replace(/\bfile:\/\/[^\s<>")'\]]*/gi, "");

  // Sanitize embedded http(s) URLs (strip credentials, query strings, loopback).
  text = text.replace(/https?:\/\/[^\s<>")'\]]+/gi, (match) => {
    const trailing = match.match(/[.,;:!?)\]]+$/)?.[0] ?? "";
    const core = trailing ? match.slice(0, -trailing.length) : match;
    const clean = sanitizePublicUrl(core);
    return clean ? `${clean}${trailing}` : "";
  });

  // Strip Windows drive paths (C:\..., D:/...) and UNC paths (\\server\share\...).
  text = text.replace(/(?:^|(?<=[\s(\["',;:=]))[A-Za-z]:[\\/][^\s,;)"'\]]*/g, "");
  text = text.replace(/(?:^|(?<=[\s(\["',;:=]))\\\\[^\s,;)"'\]]+/g, "");

  // Strip POSIX local filesystem paths (/Users/..., /home/..., /tmp/..., or any
  // standalone multi-segment absolute path not preceded by a URL scheme).
  text = text.replace(
    /(?:^|(?<=[\s(\["',;:=]))\/(?:Users|home|tmp|var|private|etc|opt|mnt|Volumes|workspace|root|srv|media|proc|sys|dev|usr|bin)\b[^\s,;)"'\]]*/gi,
    "",
  );
  text = text.replace(
    /(?:^|(?<=[\s(\["',;:=]))\/[^\s/]+(?:\/[^\s,;)"'\]]*)+/g,
    "",
  );

  // Strip relative traversal paths (../..., ./...).
  text = text.replace(
    /(?:^|(?<=[\s(\["',;:=]))(?:\.\.?[/\\])+[^\s,;)"'\]]*/g,
    "",
  );

  // Strip bare credential tokens (user:pass@host).
  text = text.replace(/[^\s/@]+:[^\s/@]+@[^\s,;)"'\]]+/g, "");

  // Clean empty parentheses / brackets and dangling punctuation left behind.
  text = text
    .replace(/\(\s*\)/g, "")
    .replace(/\[\s*\]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;·\-–—:|]+|[\s,;·\-–—:|]+$/g, "")
    .trim();

  return text.length > 0 ? text : null;
}

/** Return the safe filename to show in `from_workbench_export("<name>")`. */
export function defaultExportFilename(prov: CorpusProvenance): string {
  const safe = sanitizeExportFilename(prov.exportFilename);
  return safe ?? "export.json";
}

/** Human-readable, sanitized corpusSource string for exports and UI badges. */
export function formatCorpusSourceLabel(prov: CorpusProvenance): string {
  if (prov.bundled) {
    return sanitizeProvenanceText(prov.corpusSource) ?? BUNDLED_CORPUS_SOURCE;
  }
  const explicit =
    sanitizeProvenanceText(prov.corpusSource) ??
    sanitizeProvenanceText(prov.datasetName) ??
    sanitizeProvenanceText(prov.edition) ??
    sanitizeProvenanceText(prov.datasetId);
  if (explicit) return explicit;
  if (prov.script !== "custom") {
    return `Custom ${getScriptProfile(prov.script).label} corpus (source unspecified)`;
  }
  return "Custom corpus (source unspecified)";
}

/** Build a custom (non-bundled) CorpusProvenance with sanitized fields. */
export function makeCustomProvenance(
  fields: Partial<Omit<CorpusProvenance, "bundled">> & {
    script: ScriptId;
    bundled?: boolean;
  },
): CorpusProvenance {
  // Never infer bundled: true from script === "lineara" alone.
  const bundled = Boolean(fields.bundled === true && fields.script === "lineara");
  if (bundled) {
    return {
      ...BUNDLED_CORPUS_PROVENANCE,
      corpusSource:
        sanitizeProvenanceText(fields.corpusSource) ?? BUNDLED_CORPUS_SOURCE,
      datasetId:
        sanitizeProvenanceText(fields.datasetId) ??
        BUNDLED_CORPUS_PROVENANCE.datasetId,
      datasetName:
        sanitizeProvenanceText(fields.datasetName) ??
        BUNDLED_CORPUS_PROVENANCE.datasetName,
      edition:
        sanitizeProvenanceText(fields.edition) ??
        BUNDLED_CORPUS_PROVENANCE.edition,
      rights:
        sanitizeProvenanceText(fields.rights) ??
        BUNDLED_CORPUS_PROVENANCE.rights,
      sourceUrl:
        sanitizePublicUrl(fields.sourceUrl) ??
        BUNDLED_CORPUS_PROVENANCE.sourceUrl,
      exportFilename: sanitizeExportFilename(fields.exportFilename),
    };
  }
  return {
    bundled: false,
    script: fields.script,
    corpusSource: sanitizeProvenanceText(fields.corpusSource),
    datasetId: sanitizeProvenanceText(fields.datasetId),
    datasetName: sanitizeProvenanceText(fields.datasetName),
    edition: sanitizeProvenanceText(fields.edition),
    rights: sanitizeProvenanceText(fields.rights),
    sourceUrl: sanitizePublicUrl(fields.sourceUrl),
    exportFilename: sanitizeExportFilename(fields.exportFilename),
  };
}
