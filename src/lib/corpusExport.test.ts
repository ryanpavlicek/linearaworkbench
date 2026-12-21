import { describe, it, expect } from "vitest";
import {
  buildInscriptionExport,
  buildSingleInscriptionExport,
  buildCorpusExport,
  SCHEMA_VERSION,
} from "./corpusExport";
import { normalizeCorpusJson } from "./customCorpus";
import {
  BUNDLED_CORPUS_PROVENANCE,
  makeCustomProvenance,
} from "./corpusProvenance";
import type {
  Annotation,
  Collection,
  CorpusScope,
  Inscription,
  Pin,
  WordEntry,
} from "./types";

// A small balancing accounting tablet: GRA 10 + VIN 5 = KU-RO 15.
function accountingTablet(): Inscription {
  return {
    id: "HT1",
    site: "HT",
    support: "tablet",
    scribe: "S1",
    findspot: "Haghia Triada",
    context: "LMIB",
    name: "HT 1",
    words: ["GRA", "10", "VIN", "5", "KU-RO", "15"],
    translations: [],
    lines: [
      ["GRA", "10"],
      ["VIN", "5"],
      ["KU-RO", "15"],
    ],
    glyphs: "",
    transcription: "",
    facsimileImages: [],
    images: [],
    imageRights: "",
    imageRightsURL: "",
  };
}

const noUserState = {
  includeUserState: false as const,
  annotations: [] as Annotation[],
  collections: [] as Collection[],
  pins: [] as Pin[],
  tabletCategoryOverrides: {} as Record<string, string>,
};

describe("buildInscriptionExport — derived block", () => {
  it("counts multi-sign words, classifies, and reconciles the accounting", () => {
    const rec = buildInscriptionExport(accountingTablet(), noUserState);
    expect(rec.derived.multiSignWordCount).toBe(1); // only KU-RO has a hyphen
    expect(rec.derived.tabletStructureHeuristic).toBe("accounting");
    expect(rec.derived.tabletStructureCategory).toBe("accounting");
    expect(rec.derived.tabletStructureOverridden).toBe(false);

    const balance = rec.derived.balance!;
    expect(balance.hasTotal).toBe(true);
    expect(balance.totalsChecked).toBe(1);
    expect(balance.allBalance).toBe(true);
    expect(balance.checks[0].marker).toBe("KU-RO");
    expect(balance.checks[0].computedSum).toBe(15);
    expect(balance.checks[0].difference).toBe(0);
  });

  it("records a researcher override and flags it as overridden", () => {
    const rec = buildInscriptionExport(accountingTablet(), {
      ...noUserState,
      tabletCategoryOverrides: { HT1: "libation" },
    });
    expect(rec.derived.tabletStructureHeuristic).toBe("accounting");
    expect(rec.derived.tabletStructureCategory).toBe("libation");
    expect(rec.derived.tabletStructureOverridden).toBe(true);
  });

  it("ignores an invalid override value", () => {
    const rec = buildInscriptionExport(accountingTablet(), {
      ...noUserState,
      tabletCategoryOverrides: { HT1: "not-a-category" },
    });
    expect(rec.derived.tabletStructureCategory).toBe("accounting");
  });

  it("omits userState unless requested, and includes it when on", () => {
    const plain = buildInscriptionExport(accountingTablet(), noUserState);
    expect(plain.userState).toBeUndefined();

    const annotations: Annotation[] = [
      {
        id: "a1",
        target: { kind: "inscription", value: "HT1" },
        proposedMeaning: "ration list",
        confidence: "low",
        notes: "",
        evidenceIds: [],
        createdAt: "",
        updatedAt: "",
      },
    ];
    const collections: Collection[] = [
      {
        id: "c1",
        name: "My tablets",
        items: [{ kind: "inscription", value: "HT1" }],
        createdAt: "",
        updatedAt: "",
      },
    ];
    const pins: Pin[] = [
      { id: "p1", kind: "inscription", value: "HT1", pinnedAt: "" },
    ];
    const withState = buildInscriptionExport(accountingTablet(), {
      includeUserState: true,
      annotations,
      collections,
      pins,
      tabletCategoryOverrides: {},
    });
    expect(withState.userState).toBeDefined();
    expect(withState.userState!.annotations[0].proposedMeaning).toBe(
      "ration list",
    );
    expect(withState.userState!.collections).toEqual(["My tablets"]);
    expect(withState.userState!.pinned).toBe(true);
  });
});

describe("buildCorpusExport", () => {
  const scope: CorpusScope = {
    site: null,
    period: null,
    scribe: null,
    support: null,
    collectionId: null,
  };

  function baseOpts() {
    return {
      scope,
      scopeSummary: "whole corpus",
      includeUserState: false,
      includeSigns: false,
      includeWordFrequencies: false,
      hypothesis: {},
      annotations: [],
      collections: [],
      pins: [],
      tabletCategoryOverrides: {},
    };
  }

  it("wraps inscriptions with a versioned _meta block", () => {
    const out = buildCorpusExport([accountingTablet()], [], new Map(), baseOpts());
    expect(out._meta.schemaVersion).toBe(SCHEMA_VERSION);
    expect(out._meta.inscriptionCount).toBe(1);
    expect(out._meta.scopeSummary).toBe("whole corpus");
    expect(out.inscriptions).toHaveLength(1);
    expect(out.signs).toBeUndefined();
    expect(out.wordFrequencies).toBeUndefined();
  });

  it("emits word frequencies (multi-sign only) sorted by count when requested", () => {
    const wordIndex = new Map<string, WordEntry>([
      ["KU-RO", { count: 3, inscriptionIds: ["HT1"], sites: new Set(["HT"]) }],
      ["PA-I-TO", { count: 7, inscriptionIds: ["HT1"], sites: new Set(["HT"]) }],
      ["GRA", { count: 99, inscriptionIds: ["HT1"], sites: new Set(["HT"]) }], // no hyphen → excluded
    ]);
    const out = buildCorpusExport([accountingTablet()], [], wordIndex, {
      ...baseOpts(),
      includeWordFrequencies: true,
    });
    const freqs = out.wordFrequencies!;
    expect(freqs.map((f) => f.word)).toEqual(["PA-I-TO", "KU-RO"]); // sorted desc, GRA dropped
    expect(freqs[0].phonetic).toBe("paito");
  });

  it("preserves provenance and suppresses inapplicable Linear A accounting across all 6 corpus variants (bulk and single-record)", () => {
    const lbTablet: Inscription = {
      ...accountingTablet(),
      id: "PY_Ta_641",
      site: "Pylos",
      words: ["wa-na-ka", "10", "ra-wa-ke-ta", "5", "to-so", "15"],
      lines: [
        ["wa-na-ka", "10"],
        ["ra-wa-ke-ta", "5"],
        ["to-so", "15"],
      ],
    };
    const cmTablet: Inscription = {
      ...accountingTablet(),
      id: "ENK_1",
      site: "Enkomi",
      words: ["KU-RO", "10", "JA-SA-SA-RA-ME"],
      lines: [["KU-RO", "10"], ["JA-SA-SA-RA-ME"]],
    };

    // 1. Bundled Linear A
    const bundledBulk = buildCorpusExport([accountingTablet()], [], new Map(), {
      ...baseOpts(),
      scriptId: "lineara",
      provenance: BUNDLED_CORPUS_PROVENANCE,
    });
    expect(bundledBulk._meta.bundled).toBe(true);
    expect(bundledBulk._meta.corpusSource).toContain("GORILA");
    expect(bundledBulk.inscriptions[0].derived.balance?.hasTotal).toBe(true);

    // 2. Different Linear A corpus (custom Linear A — NEVER inherits GORILA or bundled: true)
    const customLAProv = makeCustomProvenance({
      script: "lineara",
      bundled: false,
      corpusSource: "SigLA: The Signs of Linear A",
      datasetId: "sigla",
      datasetName: "SigLA",
      edition: "Salgarella & Castellan",
      rights: "CC BY-SA 4.0",
    });
    const customLABulk = buildCorpusExport([accountingTablet()], [], new Map(), {
      ...baseOpts(),
      scriptId: "lineara",
      provenance: customLAProv,
    });
    const customLASingle = buildSingleInscriptionExport(accountingTablet(), {
      ...noUserState,
      scriptId: "lineara",
      provenance: customLAProv,
    });
    for (const exp of [customLABulk, customLASingle]) {
      expect(exp._meta.bundled).toBe(false);
      expect(exp._meta.script).toBe("lineara");
      expect(exp._meta.corpusSource).toBe("SigLA: The Signs of Linear A");
      expect(exp._meta.corpusSource).not.toContain("GORILA");
      expect(exp._meta.datasetId).toBe("sigla");
      expect(exp._meta.edition).toBe("Salgarella & Castellan");
      expect(exp._meta.rights).toBe("CC BY-SA 4.0");
      expect(exp.inscriptions[0].derived.balance?.hasTotal).toBe(true);
      const reimported = normalizeCorpusJson(JSON.parse(JSON.stringify(exp)));
      expect(reimported.scriptId).toBe("lineara");
      expect(reimported.meta.bundled).toBe(false);
      expect(reimported.meta.corpusSource).toBe("SigLA: The Signs of Linear A");
      expect(reimported.inscriptions[0].id).toBe("HT1");
    }

    // 3. Linear B — single-record AND bulk run Linear B to-so accounting
    const lbProv = makeCustomProvenance({
      script: "linearb",
      datasetId: "damos",
      datasetName: "DAMOS",
      corpusSource: "Database of Mycenaean at Oslo",
      rights: "CC BY-NC-SA 4.0",
    });
    const lbSingle = buildSingleInscriptionExport(lbTablet, {
      ...noUserState,
      scriptId: "linearb",
      provenance: lbProv,
    });
    expect(lbSingle._meta.script).toBe("linearb");
    expect(lbSingle._meta.bundled).toBe(false);
    expect(lbSingle._meta.corpusSource).toBe("Database of Mycenaean at Oslo");
    expect(lbSingle.inscriptions[0].derived.tabletStructureHeuristic).toBe("accounting");
    expect(lbSingle.inscriptions[0].derived.balance?.checks[0].marker).toBe("to-so");
    expect(normalizeCorpusJson(JSON.parse(JSON.stringify(lbSingle))).scriptId).toBe(
      "linearb",
    );

    // 4, 5, 6. Cypriot, Cypro-Minoan, and unlabelled ("custom") — suppress Linear A accounting & libation
    for (const script of ["cypriot", "cyprominoan", "custom"] as const) {
      const prov = makeCustomProvenance({
        script,
        corpusSource:
          script === "custom" ? null : `Scholarly ${script} corpus`,
      });
      const bulk = buildCorpusExport([cmTablet], [], new Map(), {
        ...baseOpts(),
        scriptId: script,
        provenance: prov,
      });
      const single = buildSingleInscriptionExport(cmTablet, {
        ...noUserState,
        scriptId: script,
        provenance: prov,
      });
      for (const exp of [bulk, single]) {
        expect(exp._meta.script).toBe(script);
        expect(exp._meta.bundled).toBe(false);
        expect(exp._meta.corpusSource).not.toContain("GORILA");
        expect(exp._meta.corpusSource).not.toContain("mwenge");
        expect(exp.inscriptions[0].derived.balance).toBeUndefined();
        expect(exp.inscriptions[0].derived.tabletStructureHeuristic).not.toBe(
          "accounting",
        );
        expect(exp.inscriptions[0].derived.tabletStructureHeuristic).not.toBe(
          "libation",
        );
        const reimported = normalizeCorpusJson(JSON.parse(JSON.stringify(exp)));
        expect(reimported.scriptId).toBe(script);
        expect(reimported.meta.bundled).toBe(false);
        expect(reimported.inscriptions[0].id).toBe("ENK_1");
      }
    }
  });

  it("strips private filesystem paths, credentials, and URL query strings from export _meta", () => {
    const prov = makeCustomProvenance({
      script: "cyprominoan",
      corpusSource: "/Users/alice/private/cm.json",
      edition: "C:\\Users\\Alice\\cm_edition.pdf",
      sourceUrl: "https://user:secret@example.org/cm.json?token=abc",
    });
    const out = buildSingleInscriptionExport(accountingTablet(), {
      ...noUserState,
      scriptId: "cyprominoan",
      provenance: prov,
    });
    const raw = JSON.stringify(out._meta);
    expect(raw).not.toContain("/Users/alice");
    expect(raw).not.toContain("C:\\Users\\Alice");
    expect(raw).not.toContain("user:secret");
    expect(raw).not.toContain("token=abc");
    expect(out._meta.sourceUrl).toBe("https://example.org/cm.json");
  });
});
