import { describe, it, expect } from "vitest";
import {
  buildCitations,
  buildInscriptionCitation,
  DEFAULT_CITATION_OPTIONS,
  WORKBENCH_VERSION,
  CITATION_STYLE_LABEL,
  type CitationStyle,
} from "./citations";
import { makeCustomProvenance } from "./corpusProvenance";

const ALL_STYLES = Object.keys(CITATION_STYLE_LABEL) as CitationStyle[];

describe("buildCitations", () => {
  it("includes only the sources that are toggled on", () => {
    const out = buildCitations({
      style: "apa",
      includeGorila: true,
      includeMwenge: false,
      includeYounger: false,
      includeSigla: false,
      includeWorkbench: false,
    });
    expect(out).toContain("Godart");
    expect(out).not.toContain("lineara.xyz");
    expect(out).not.toContain("Younger");
  });

  it("separates multiple entries with a blank line", () => {
    const out = buildCitations({
      style: "apa",
      includeGorila: true,
      includeMwenge: true,
      includeYounger: false,
      includeSigla: false,
      includeWorkbench: false,
    });
    expect(out.split("\n\n")).toHaveLength(2);
  });

  it("pins the workbench version and the supplied snapshot date", () => {
    const out = buildCitations({
      style: "apa",
      snapshotDate: "2026-06-07",
      includeGorila: false,
      includeMwenge: false,
      includeYounger: false,
      includeSigla: false,
      includeWorkbench: true,
    });
    expect(out).toContain(`Version ${WORKBENCH_VERSION}`);
    expect(out).toContain("Pavlicek, R.");
  });

  it("emits a BibTeX entry with an @software key for the workbench", () => {
    const out = buildCitations({
      style: "bibtex",
      snapshotDate: "2026-06-07",
      includeGorila: false,
      includeMwenge: false,
      includeYounger: false,
      includeSigla: false,
      includeWorkbench: true,
    });
    expect(out).toContain("@software{linear_a_research_workbench,");
    expect(out).toContain("Accessed: 2026-06-07");
  });

  it("defaults cover all five sources", () => {
    const out = buildCitations({
      ...DEFAULT_CITATION_OPTIONS,
      snapshotDate: "2026-06-07",
    });
    expect(out.split("\n\n")).toHaveLength(5);
  });

  it("emits every source in every style without throwing or leaving blanks", () => {
    for (const style of ALL_STYLES) {
      const out = buildCitations({
        ...DEFAULT_CITATION_OPTIONS,
        style,
        snapshotDate: "2026-06-07",
      });
      const entries = out.split("\n\n");
      expect(entries).toHaveLength(5);
      for (const entry of entries) expect(entry.trim().length).toBeGreaterThan(0);
      // Each style should still name the canonical sources.
      expect(out).toContain("Godart");
      expect(out).toContain("Younger");
      expect(out).toContain("SigLA");
      // SigLA must credit its authors, not just the database title.
      expect(out).toContain("Salgarella");
      expect(out).toContain("Castellan");
    }
  });

  it("falls back to today's date when no snapshotDate is given", () => {
    const out = buildCitations({
      style: "chicago",
      includeGorila: false,
      includeMwenge: false,
      includeYounger: false,
      includeSigla: false,
      includeWorkbench: true,
    });
    const today = new Date().toISOString().slice(0, 10);
    expect(out).toContain(today);
  });
});

describe("buildInscriptionCitation", () => {
  it("escapes the permalink's # in the BibTeX note", () => {
    const out = buildInscriptionCitation(
      { id: "HT13", site: "Haghia Triada" },
      "bibtex",
      "2026-07-01",
    );
    expect(out).toContain(
      "https://linearaworkbench.xyz/\\#/i/HT13, accessed 2026-07-01.",
    );
    // No unescaped # anywhere in the entry — it would break LaTeX.
    expect(out).not.toMatch(/(?<!\\)#/);
  });

  it("escapes a percent-encoded id in the BibTeX permalink", () => {
    // encodeURIComponent("HT42+59") === "HT42%2B59" — % starts a BibTeX
    // comment, so it needs the same escaping as the CEFAEL URL.
    const out = buildInscriptionCitation({ id: "HT42+59" }, "bibtex", "2026-07-01");
    expect(out).toContain("\\#/i/HT42\\%2B59");
    expect(out).not.toMatch(/(?<!\\)%/);
  });

  it("keeps the raw permalink in the non-BibTeX styles", () => {
    for (const style of ["apa", "chicago", "mla"] as const) {
      const out = buildInscriptionCitation(
        { id: "HT13", site: "Haghia Triada" },
        style,
        "2026-07-01",
      );
      expect(out).toContain("https://linearaworkbench.xyz/#/i/HT13");
      expect(out).not.toContain("\\#");
    }
  });

  it("suppresses GORILA/mwenge/hosted permalinks for custom Linear A, Linear B, Cypriot, Cypro-Minoan, and unlabelled corpora", () => {
    const cases = [
      {
        name: "custom Linear A (SigLA)",
        prov: makeCustomProvenance({
          script: "lineara",
          bundled: false,
          datasetId: "sigla",
          datasetName: "SigLA: The Signs of Linear A",
          edition: "Salgarella & Castellan",
          rights: "CC BY-SA 4.0",
          sourceUrl: "https://sigla.phis.me/",
        }),
        ins: { id: "HT13", site: "Haghia Triada" },
        expectContain: ["Linear A inscription HT13", "SigLA", "CC BY-SA 4.0"],
      },
      {
        name: "Linear B (DAMOS)",
        prov: makeCustomProvenance({
          script: "linearb",
          datasetId: "damos",
          datasetName: "DAMOS",
          corpusSource: "Database of Mycenaean at Oslo",
          rights: "CC BY-NC-SA 4.0",
          sourceUrl: "https://damos.hf.uio.no/",
        }),
        ins: { id: "PY_Ta_641", site: "Pylos" },
        expectContain: ["Linear B inscription PY_Ta_641", "DAMOS", "CC BY-NC-SA 4.0"],
      },
      {
        name: "Cypriot Syllabic",
        prov: makeCustomProvenance({
          script: "cypriot",
          datasetName: "ICS Cypriot Syllabic",
          edition: "Masson (1983)",
        }),
        ins: { id: "ICS_217", site: "Idalion" },
        expectContain: ["Cypriot Syllabic inscription ICS_217", "Masson (1983)"],
      },
      {
        name: "Cypro-Minoan",
        prov: makeCustomProvenance({
          script: "cyprominoan",
          datasetName: "HoChyMin",
          edition: "Olivier (2007)",
        }),
        ins: { id: "ENK_1", site: "Enkomi" },
        expectContain: ["Cypro-Minoan inscription ENK_1", "Olivier (2007)"],
      },
      {
        name: "unlabelled array",
        prov: makeCustomProvenance({ script: "custom" }),
        ins: { id: "X1" },
        expectContain: ["Inscription X1", "Source unspecified"],
      },
    ];

    for (const c of cases) {
      for (const style of ALL_STYLES) {
        const out = buildInscriptionCitation(c.ins, style, "2026-07-01", c.prov);
        expect(out, `${c.name} (${style})`).not.toContain("Godart");
        expect(out, `${c.name} (${style})`).not.toContain("GORILA");
        expect(out, `${c.name} (${style})`).not.toContain("cefael.efa.gr");
        expect(out, `${c.name} (${style})`).not.toContain("linearaworkbench.xyz/#/i/");
        for (const snippet of c.expectContain) {
          expect(out, `${c.name} (${style})`).toContain(snippet);
        }
        if (style === "bibtex") {
          expect(out).not.toMatch(/(?<!\\)[#%]/);
        }
      }

      // buildCitations also suppresses GORILA/mwenge/Younger/SigLA defaults for custom corpora.
      const reportCites = buildCitations({
        ...DEFAULT_CITATION_OPTIONS,
        style: "apa",
        snapshotDate: "2026-07-01",
        corpusProvenance: c.prov,
      });
      expect(reportCites).not.toContain("Godart");
      expect(reportCites).not.toContain("mwenge/lineara.xyz");
      expect(reportCites).not.toContain("Younger");
      expect(reportCites).toContain("Pavlicek, R.");
    }
  });

  it("never leaks local filesystem paths, credentials, or URL query strings into citations", () => {
    const hostile = makeCustomProvenance({
      script: "linearb",
      corpusSource:
        "Export from /Users/alice/private/damos.json and C:\\Users\\Alice\\damos.json (https://alice:hunter2@example.org/damos.json?token=secret)",
      edition: "file:///home/alice/edition.pdf",
      sourceUrl: "https://bob:pass@example.org/corpus/damos.json?api_key=999#sec",
      exportFilename: "/Users/alice/private/damos.json",
    });

    for (const style of ALL_STYLES) {
      const insCite = buildInscriptionCitation(
        { id: "PY_1", site: "Pylos" },
        style,
        "2026-07-01",
        hostile,
      );
      const listCite = buildCitations({
        ...DEFAULT_CITATION_OPTIONS,
        style,
        snapshotDate: "2026-07-01",
        corpusProvenance: hostile,
      });
      for (const out of [insCite, listCite]) {
        expect(out).not.toContain("/Users/alice");
        expect(out).not.toContain("C:\\Users\\Alice");
        expect(out).not.toContain("file://");
        expect(out).not.toContain("/home/alice");
        expect(out).not.toContain("alice:hunter2");
        expect(out).not.toContain("bob:pass");
        expect(out).not.toContain("token=secret");
        expect(out).not.toContain("api_key=999");
        expect(out).toContain("https://example.org/corpus/damos.json");
      }
    }
  });
});
