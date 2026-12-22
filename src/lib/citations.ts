// Pre-formatted citation strings for the canonical Linear A corpus sources
// and this workbench, across four common style families. Used by the
// Research Report's "Citation block" so a researcher can drop a properly-
// formatted references page into their report without having to look up
// or hand-format the entries.
//
// The workbench itself includes the export date so a citation pins the
// snapshot the analyses were run against — important for reproducibility
// since the workbench is updated frequently.

import { getScriptProfile } from "../data/scripts";
import {
  BUNDLED_CORPUS_PROVENANCE,
  sanitizeProvenanceText,
  sanitizePublicUrl,
  type CorpusProvenance,
} from "./corpusProvenance";

export type CitationStyle = "bibtex" | "apa" | "chicago" | "mla";

export const CITATION_STYLE_LABEL: Record<CitationStyle, string> = {
  bibtex: "BibTeX",
  apa: "APA (7th ed.)",
  chicago: "Chicago (author-date)",
  mla: "MLA (9th ed.)",
};

// Workbench version — kept here as a single source of truth alongside
// package.json so the self-citation pins a reproducible release. Bump
// version + year + date together on a release. Mirrored in CITATION.cff
// at the repo root (cff `version` + `date-released`) and in package.json.
export const WORKBENCH_VERSION = "2.1.2";
const WORKBENCH_RELEASE_YEAR = "2026";
const WORKBENCH_URL = "https://github.com/ryanpavlicek/linearaworkbench";

// Workbench self-citation — the date arg is the snapshot date the
// researcher pulls data against, formatted YYYY-MM-DD. Author + version
// are mandatory in all four styles; pinning the version is the whole
// point of citing software for reproducibility.
function workbenchCitation(style: CitationStyle, date: string): string {
  const v = WORKBENCH_VERSION;
  const y = WORKBENCH_RELEASE_YEAR;
  switch (style) {
    case "bibtex":
      return [
        "@software{linear_a_research_workbench,",
        "  author  = {Pavlicek, Ryan},",
        "  title   = {Linear A Research Workbench},",
        `  year    = {${y}},`,
        `  version = {${v}},`,
        `  url     = {${WORKBENCH_URL}},`,
        `  note    = {Accessed: ${date}}`,
        "}",
      ].join("\n");
    case "apa":
      return `Pavlicek, R. (${y}). *Linear A Research Workbench* (Version ${v}) [Computer software]. ${WORKBENCH_URL}`;
    case "chicago":
      return `Pavlicek, Ryan. ${y}. *Linear A Research Workbench*. Version ${v}. ${WORKBENCH_URL}. Accessed ${date}.`;
    case "mla":
      return `Pavlicek, Ryan. *Linear A Research Workbench*. Version ${v}, ${y}, ${WORKBENCH_URL}. Accessed ${date}.`;
  }
}

// GORILA — the printed edition every digital Linear A project derives from.
// The École française d'Athènes has digitized the five volumes in its CEFAEL
// library; this search URL lists them all for reading online.
export const GORILA_CEFAEL_URL =
  "https://cefael.efa.gr/result.php?serie_title_operator=con&volume_number_operator=%3D&issue_year_operator=%3D&section_title=Recueil+des+inscriptions+en+lin%C3%A9aire+A&section_title_operator=con&author_lastname_operator=con&publisher_name_operator=con&site_id=1&actionID=advanced&operator=AND";

function gorilaCitation(style: CitationStyle): string {
  // % starts a comment in BibTeX, so the percent-encoded URL needs escaping.
  const bibtexUrl = GORILA_CEFAEL_URL.replace(/%/g, "\\%");
  switch (style) {
    case "bibtex":
      return [
        "@book{gorila,",
        "  author    = {Godart, Louis and Olivier, Jean-Pierre},",
        "  title     = {Recueil des inscriptions en lin{\\'e}aire A},",
        "  publisher = {{\\'E}cole Fran{\\c{c}}aise d'Ath{\\`e}nes},",
        "  year      = {1976--1985},",
        "  series    = {{\\'E}tudes Cr{\\'e}toises 21},",
        "  volumes   = {5},",
        "  address   = {Paris},",
        `  note      = {Digitized at CEFAEL: ${bibtexUrl}},`,
        "}",
      ].join("\n");
    case "apa":
      return `Godart, L., & Olivier, J.-P. (1976–1985). *Recueil des inscriptions en linéaire A* (Études Crétoises 21, 5 vols.). École Française d'Athènes. Digitized at CEFAEL: ${GORILA_CEFAEL_URL}`;
    case "chicago":
      return `Godart, Louis, and Jean-Pierre Olivier. 1976–1985. *Recueil des inscriptions en linéaire A*. Études Crétoises 21. 5 vols. Paris: École Française d'Athènes. Digitized at CEFAEL: ${GORILA_CEFAEL_URL}.`;
    case "mla":
      return `Godart, Louis, and Jean-Pierre Olivier. *Recueil des inscriptions en linéaire A*. Études Crétoises 21, 5 vols., École Française d'Athènes, 1976–1985. CEFAEL, ${GORILA_CEFAEL_URL}.`;
  }
}

// mwenge/lineara.xyz — the digital transcription the workbench bundles.
function mwengeCitation(style: CitationStyle): string {
  switch (style) {
    case "bibtex":
      return [
        "@misc{mwenge_lineara,",
        "  title  = {lineara.xyz: a visual catalog of Linear A inscriptions},",
        "  author = {{mwenge contributors}},",
        "  url    = {https://github.com/mwenge/lineara.xyz},",
        "}",
      ].join("\n");
    case "apa":
      return "mwenge contributors. *lineara.xyz: a visual catalog of Linear A inscriptions*. https://github.com/mwenge/lineara.xyz";
    case "chicago":
      return "mwenge contributors. *lineara.xyz: a visual catalog of Linear A inscriptions*. https://github.com/mwenge/lineara.xyz.";
    case "mla":
      return "mwenge contributors. *lineara.xyz: a visual catalog of Linear A inscriptions*. https://github.com/mwenge/lineara.xyz.";
  }
}

// John Younger's Linear A material — the standard online scholarly reference.
// In 2024 Younger migrated off the KU secondary server (his prior host) and
// reorganized everything as PDFs on academia.edu. The academia URL is the
// current canonical location; the workbench bundles a mirror of the pre-2024
// KU-era HTML (via lineara.xyz) for inline commentary, but cite the academia
// folder for the live current material.
function youngerCitation(style: CitationStyle): string {
  switch (style) {
    case "bibtex":
      return [
        "@misc{younger_linear_a,",
        "  author = {Younger, John G.},",
        "  title  = {Linear A: introduction, syllabary, transliterated texts, lexicon},",
        "  year   = {2024},",
        "  url    = {https://www.academia.edu/117949722/Younger_JG_Linear_A_folder_introduction},",
        "  note   = {Folder of PDFs on academia.edu; previously hosted at people.ku.edu/~jyounger/LinearA/ (server retired 2024)}",
        "}",
      ].join("\n");
    case "apa":
      return "Younger, J. G. (2024). *Linear A: introduction, syllabary, transliterated texts, lexicon* [Folder of PDFs]. academia.edu. https://www.academia.edu/117949722/Younger_JG_Linear_A_folder_introduction";
    case "chicago":
      return "Younger, John G. 2024. *Linear A: introduction, syllabary, transliterated texts, lexicon*. Folder of PDFs. academia.edu. https://www.academia.edu/117949722/Younger_JG_Linear_A_folder_introduction.";
    case "mla":
      return "Younger, John G. *Linear A: introduction, syllabary, transliterated texts, lexicon*. 2024, https://www.academia.edu/117949722/Younger_JG_Linear_A_folder_introduction.";
  }
}

// SigLA — the paleographic database the workbench links out to per sign and
// per inscription. Cite when paleographic claims rest on per-scribe variants.
function siglaCitation(style: CitationStyle): string {
  switch (style) {
    case "bibtex":
      return [
        "@misc{sigla,",
        "  author = {Salgarella, Ester and Castellan, Simon},",
        "  title  = {SigLA: The Signs of Linear A},",
        "  url    = {https://sigla.phis.me/},",
        "}",
      ].join("\n");
    case "apa":
      return "Salgarella, E., & Castellan, S. *SigLA: The Signs of Linear A*. https://sigla.phis.me/";
    case "chicago":
      return "Salgarella, Ester, and Simon Castellan. *SigLA: The Signs of Linear A*. https://sigla.phis.me/.";
    case "mla":
      return "Salgarella, Ester, and Simon Castellan. *SigLA: The Signs of Linear A*. https://sigla.phis.me/.";
  }
}

function escapeBibtexText(s: string): string {
  return s.replace(/[{}]/g, "").replace(/[#%]/g, (c) => `\\${c}`);
}

function dedupeParts(parts: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    const norm = part.trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(part.trim());
  }
  return out;
}

function customCorpusCitation(
  prov: CorpusProvenance,
  style: CitationStyle,
  date: string,
): string {
  const scriptLabel =
    prov.script === "custom" ? "Custom" : getScriptProfile(prov.script).label;
  const dataset =
    sanitizeProvenanceText(prov.datasetName) ??
    sanitizeProvenanceText(prov.datasetId);
  const corpusSource = sanitizeProvenanceText(prov.corpusSource);
  const edition = sanitizeProvenanceText(prov.edition);
  const rights = sanitizeProvenanceText(prov.rights);
  const url = sanitizePublicUrl(prov.sourceUrl);

  const primaryTitle =
    dataset ??
    corpusSource ??
    edition ??
    (prov.script === "custom"
      ? "Custom corpus (source unspecified)"
      : `Custom ${scriptLabel} corpus (source unspecified)`);
  const extraParts = dedupeParts([
    corpusSource && corpusSource.toLowerCase() !== primaryTitle.toLowerCase()
      ? corpusSource
      : null,
    edition && edition.toLowerCase() !== primaryTitle.toLowerCase()
      ? `Edition: ${edition}`
      : null,
    rights ? `Rights: ${rights}` : null,
  ]);
  const noteText = [...extraParts, `Accessed: ${date}`].join(". ");

  switch (style) {
    case "bibtex": {
      const slug = (prov.datasetId ?? prov.script)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "custom";
      const lines = [
        `@misc{corpus_${slug},`,
        `  title = {${escapeBibtexText(primaryTitle)}},`,
      ];
      if (url) lines.push(`  url   = {${escapeBibtexText(url)}},`);
      lines.push(`  note  = {${escapeBibtexText(noteText)}}`, "}");
      return lines.join("\n");
    }
    case "apa": {
      const bits = [`*${primaryTitle}*`];
      if (extraParts.length) bits.push(extraParts.join(". "));
      if (url) bits.push(url);
      bits.push(`(Accessed ${date})`);
      return `${bits.join(". ")}.`;
    }
    case "chicago": {
      const bits = [`*${primaryTitle}*`];
      if (extraParts.length) bits.push(extraParts.join(". "));
      if (url) bits.push(url);
      bits.push(`Accessed ${date}`);
      return `${bits.join(". ")}.`;
    }
    case "mla": {
      const bits = [`*${primaryTitle}*`];
      if (extraParts.length) bits.push(extraParts.join(", "));
      if (url) bits.push(url);
      bits.push(`Accessed ${date}`);
      return `${bits.join(". ")}.`;
    }
  }
}

/**
 * Per-inscription citation — the unit a paper actually cites. For the bundled
 * Linear A corpus, GORILA is the printed edition of record and the workbench
 * permalink is the digital point of access. For custom corpora (whether custom
 * Linear A, Linear B, Cypriot, Cypro-Minoan, or an unlabelled dataset),
 * citations reflect the dataset's actual sanitized provenance or label the
 * source as unspecified — never fabricating GORILA or hosted permalinks, and
 * never leaking local filesystem paths, credentials, or URL query strings.
 */
export function buildInscriptionCitation(
  ins: { id: string; site?: string },
  style: CitationStyle,
  snapshotDate?: string,
  provenance?: CorpusProvenance,
): string {
  const date = snapshotDate || new Date().toISOString().slice(0, 10);
  const v = WORKBENCH_VERSION;
  const prov = provenance ?? BUNDLED_CORPUS_PROVENANCE;
  const site = ins.site ? `, ${ins.site}` : "";

  if (!prov.bundled) {
    const scriptPrefix =
      prov.script === "custom"
        ? "Inscription"
        : `${getScriptProfile(prov.script).label} inscription`;
    const dataset =
      sanitizeProvenanceText(prov.datasetName) ??
      sanitizeProvenanceText(prov.datasetId);
    const corpusSource = sanitizeProvenanceText(prov.corpusSource);
    const edition = sanitizeProvenanceText(prov.edition);
    const rights = sanitizeProvenanceText(prov.rights);
    const url = sanitizePublicUrl(prov.sourceUrl);

    const sourceParts = dedupeParts([dataset, corpusSource, edition]);
    const sourceText =
      sourceParts.length > 0
        ? sourceParts.join("; ")
        : "Source unspecified (custom corpus)";
    const rightsNote = rights ? `Rights: ${rights}.` : "";
    const urlNote = url ? `Source URL: ${url}.` : "";

    switch (style) {
      case "bibtex": {
        const key =
          ins.id.replace(/[^A-Za-z0-9]+/g, "") || "record";
        const noteBits = [
          rightsNote,
          urlNote,
          `Viewed in the Linear A Research Workbench v${v}, accessed ${date}.`,
        ]
          .filter(Boolean)
          .join(" ");
        return [
          `@misc{${prov.script}_${key},`,
          `  title        = {${escapeBibtexText(`${scriptPrefix} ${ins.id}${site}`)}},`,
          `  howpublished = {${escapeBibtexText(sourceText)}},`,
          `  note         = {${escapeBibtexText(noteBits)}}`,
          "}",
        ].join("\n");
      }
      case "apa": {
        const tail = [
          url,
          rightsNote,
          `Viewed in the Linear A Research Workbench (v${v}), accessed ${date}.`,
        ]
          .filter(Boolean)
          .join(" ");
        return `${scriptPrefix} ${ins.id}${site}. In *${sourceText}*. ${tail}`;
      }
      case "chicago": {
        const tail = [
          url ? `${url}.` : "",
          rightsNote,
          `Viewed in the Linear A Research Workbench, version ${v}, accessed ${date}.`,
        ]
          .filter(Boolean)
          .join(" ");
        return `${scriptPrefix} ${ins.id}${site}. In *${sourceText}*. ${tail}`;
      }
      case "mla": {
        const tail = [
          url ? `${url}.` : "",
          rightsNote,
          `*Linear A Research Workbench*, version ${v}. Accessed ${date}.`,
        ]
          .filter(Boolean)
          .join(" ");
        return `"${scriptPrefix} ${ins.id}${site}." *${sourceText}*. ${tail}`;
      }
    }
  }

  const link = `https://linearaworkbench.xyz/#/i/${encodeURIComponent(ins.id)}`;
  switch (style) {
    case "bibtex": {
      const key = ins.id.replace(/[^A-Za-z0-9]+/g, "");
      const bibtexCefael = GORILA_CEFAEL_URL.replace(/%/g, "\\%");
      // # is a parameter/concatenation character and % starts a comment in
      // LaTeX/BibTeX, so the permalink (hash route, plus any percent-encoded
      // id like HT42%2B59) needs escaping here; the other styles keep the
      // raw URL.
      const bibtexLink = link.replace(/[#%]/g, (c) => `\\${c}`);
      return [
        `@misc{lineara_${key},`,
        "  author       = {Godart, Louis and Olivier, Jean-Pierre},",
        `  title        = {Linear A inscription ${ins.id}${site}},`,
        "  howpublished = {Recueil des inscriptions en lin{\\'e}aire A",
        "                  ({\\'E}tudes Cr{\\'e}toises 21). Paris: {\\'E}cole",
        "                  Fran{\\c{c}}aise d'Ath{\\`e}nes, 1976--1985},",
        `  note         = {Viewed in the Linear A Research Workbench v${v},`,
        `                  ${bibtexLink}, accessed ${date}.`,
        `                  Edition digitized at CEFAEL: ${bibtexCefael}}`,
        "}",
      ].join("\n");
    }
    case "apa":
      return `Godart, L., & Olivier, J.-P. (1976–1985). Linear A inscription ${ins.id}${site}. In *Recueil des inscriptions en linéaire A* (Études Crétoises 21). École Française d'Athènes. Viewed in the Linear A Research Workbench (v${v}), ${link} (accessed ${date}). Edition digitized at CEFAEL: ${GORILA_CEFAEL_URL}`;
    case "chicago":
      return `Godart, Louis, and Jean-Pierre Olivier. 1976–1985. Linear A inscription ${ins.id}${site}. In *Recueil des inscriptions en linéaire A*, Études Crétoises 21. Paris: École Française d'Athènes. Viewed in the Linear A Research Workbench, version ${v}, ${link}, accessed ${date}. Edition digitized at CEFAEL: ${GORILA_CEFAEL_URL}.`;
    case "mla":
      return `Godart, Louis, and Jean-Pierre Olivier. "Linear A inscription ${ins.id}${site}." *Recueil des inscriptions en linéaire A*, École Française d'Athènes, 1976–1985. *Linear A Research Workbench*, version ${v}, ${link}. Accessed ${date}. Edition digitized at CEFAEL, ${GORILA_CEFAEL_URL}.`;
  }
}

export interface CitationOptions {
  style: CitationStyle;
  /** Snapshot date the researcher is citing — YYYY-MM-DD. Defaults to today. */
  snapshotDate?: string;
  includeGorila: boolean;
  includeMwenge: boolean;
  includeYounger: boolean;
  includeSigla: boolean;
  includeWorkbench: boolean;
  /** Active corpus provenance. When non-bundled, GORILA/mwenge/Younger/SigLA are suppressed in favor of the custom corpus's actual provenance. */
  corpusProvenance?: CorpusProvenance;
}

/** Build the formatted citation list as a single string. Each entry is on its
 *  own paragraph, separated by a blank line — paste-ready for the target
 *  style's typical document format. */
export function buildCitations(opts: CitationOptions): string {
  const date = opts.snapshotDate || new Date().toISOString().slice(0, 10);
  const parts: string[] = [];
  if (opts.corpusProvenance && !opts.corpusProvenance.bundled) {
    parts.push(customCorpusCitation(opts.corpusProvenance, opts.style, date));
    if (opts.includeWorkbench) parts.push(workbenchCitation(opts.style, date));
    return parts.join("\n\n");
  }
  if (opts.includeGorila) parts.push(gorilaCitation(opts.style));
  if (opts.includeMwenge) parts.push(mwengeCitation(opts.style));
  if (opts.includeYounger) parts.push(youngerCitation(opts.style));
  if (opts.includeSigla) parts.push(siglaCitation(opts.style));
  if (opts.includeWorkbench) parts.push(workbenchCitation(opts.style, date));
  return parts.join("\n\n");
}

export const DEFAULT_CITATION_OPTIONS: Omit<
  CitationOptions,
  "snapshotDate" | "corpusProvenance"
> = {
  style: "apa",
  includeGorila: true,
  includeMwenge: true,
  includeYounger: true,
  includeSigla: true,
  includeWorkbench: true,
};
