import { describe, expect, it } from "vitest";
import { normalizeCorpusJson } from "./customCorpus";
import { buildCorpusExport } from "./corpusExport";
import { realCorpus } from "../test/corpusFixture";

describe("normalizeCorpusJson", () => {
  it("accepts a plain array and fills defaults for missing fields", () => {
    const { inscriptions, skipped, source } = normalizeCorpusJson([
      { id: "X1", words: ["A-B", "C"] },
    ]);
    expect(source).toBe("array");
    expect(skipped).toBe(0);
    const ins = inscriptions[0];
    expect(ins.id).toBe("X1");
    expect(ins.site).toBe("Unknown");
    expect(ins.support).toBe("unknown");
    expect(ins.name).toBe("X1");
    expect(ins.words).toEqual(["A-B", "C"]);
    expect(ins.lines).toEqual([["A-B", "C"]]);
    expect(ins.translations).toEqual(["", ""]);
    expect(ins.facsimileImages).toEqual([]);
    expect(ins.images).toEqual([]);
  });

  it("unwraps a schema-v1 corpus export object", () => {
    const { inscriptions, source } = normalizeCorpusJson({
      _meta: { schemaVersion: 1 },
      inscriptions: [{ id: "X1", words: ["A"] }],
    });
    expect(source).toBe("export");
    expect(inscriptions).toHaveLength(1);
  });

  it("derives words from lines when words are absent", () => {
    const { inscriptions } = normalizeCorpusJson([
      { id: "X1", lines: [["A-B"], ["C", "D"]] },
    ]);
    expect(inscriptions[0].words).toEqual(["A-B", "C", "D"]);
    expect(inscriptions[0].lines).toEqual([["A-B"], ["C", "D"]]);
  });

  it("pads or truncates translations to stay aligned with words", () => {
    const { inscriptions } = normalizeCorpusJson([
      { id: "X1", words: ["A", "B"], translations: ["one"] },
      { id: "X2", words: ["A"], translations: ["one", "two"] },
    ]);
    expect(inscriptions[0].translations).toEqual(["one", ""]);
    expect(inscriptions[1].translations).toEqual(["one"]);
  });

  it("keeps empty-text records with a valid id while skipping non-objects, missing/blank ids, and duplicates", () => {
    const { inscriptions, skipped } = normalizeCorpusJson([
      { id: "X1", words: ["A"] },
      null, // non-object
      "bad-entry", // non-object
      ["array-entry"], // non-object
      { words: ["B"] }, // no id
      { id: "   ", words: ["B"] }, // blank id
      { id: "X1", words: ["C"] }, // duplicate
      { id: "X3", site: "Haghia Triada", images: ["photo.jpg"] }, // empty text with metadata
      { id: "X4", transcription: "A-B" }, // transcription alone
    ]);
    expect(inscriptions.map((i) => i.id)).toEqual(["X1", "X3", "X4"]);
    expect(skipped).toBe(6);
    const emptyRec = inscriptions.find((i) => i.id === "X3")!;
    expect(emptyRec.words).toEqual([]);
    expect(emptyRec.lines).toEqual([]);
    expect(emptyRec.translations).toEqual([]);
    expect(emptyRec.site).toBe("Haghia Triada");
    expect(emptyRec.images).toEqual(["photo.jpg"]);
  });

  it("resolves conflicting words and non-empty lines cleanly to lines.flat()", () => {
    const { inscriptions, skipped } = normalizeCorpusJson([
      {
        id: "CONFLICT1",
        words: ["STALE-A", "STALE-B"],
        lines: [["KU-RO", "10"], ["PA-I-TO"]],
        translations: ["total", "ten", "Phaistos", "extra"],
      },
      {
        id: "EMPTY-LINES",
        words: ["A-B", "C-D"],
        lines: [[], []],
      },
      {
        id: "NO-TEXT",
        words: [],
        lines: [],
      },
    ]);
    expect(skipped).toBe(0);
    expect(inscriptions[0].words).toEqual(["KU-RO", "10", "PA-I-TO"]);
    expect(inscriptions[0].lines).toEqual([["KU-RO", "10"], ["PA-I-TO"]]);
    expect(inscriptions[0].translations).toEqual(["total", "ten", "Phaistos"]);

    // Empty `lines` falls back to `words`.
    expect(inscriptions[1].words).toEqual(["A-B", "C-D"]);
    expect(inscriptions[1].lines).toEqual([["A-B", "C-D"]]);

    // Empty `lines` + empty `words` keeps `lines: []` rather than `[[]]`.
    expect(inscriptions[2].words).toEqual([]);
    expect(inscriptions[2].lines).toEqual([]);
  });

  it("rejects input that isn't a corpus at all", () => {
    expect(() => normalizeCorpusJson({ foo: 1 })).toThrow(/Expected a JSON array/);
    expect(() => normalizeCorpusJson("nope")).toThrow(/Expected a JSON array/);
    expect(() => normalizeCorpusJson([{ name: "no id" }])).toThrow(
      /No usable inscriptions/,
    );
  });

  it("ignores non-string junk inside arrays instead of crashing", () => {
    const { inscriptions } = normalizeCorpusJson([
      { id: "X1", words: ["A", 5, null, "B"], images: [1, "img.jpg"] },
    ]);
    expect(inscriptions[0].words).toEqual(["A", "B"]);
    expect(inscriptions[0].images).toEqual(["img.jpg"]);
  });

  it("reads the export schema's `period` and nested `images` block", () => {
    const { inscriptions } = normalizeCorpusJson({
      _meta: { schemaVersion: 1 },
      inscriptions: [
        {
          id: "HT1",
          period: "LMIB",
          words: ["KU-RO", "15"],
          images: {
            facsimile: ["images/HT1-Facsimile.jpg"],
            photograph: ["images/HT1-Inscription.jpg"],
            rights: "© École Française d'Athènes",
            rightsUrl: "papers/GORILA-Vol1.pdf#page=38",
          },
        },
      ],
    });
    const ins = inscriptions[0];
    expect(ins.context).toBe("LMIB");
    expect(ins.facsimileImages).toEqual(["images/HT1-Facsimile.jpg"]);
    expect(ins.images).toEqual(["images/HT1-Inscription.jpg"]);
    expect(ins.imageRights).toBe("© École Française d'Athènes");
    expect(ins.imageRightsURL).toBe("papers/GORILA-Vol1.pdf#page=38");
  });

  it("preserves all 1,721 records from public/corpus/inscriptions.json with zero skips, including the 9 empty-text records and their media", () => {
    const rawBundled = realCorpus().inscriptions;
    expect(rawBundled).toHaveLength(1721);

    const { inscriptions, skipped, source } = normalizeCorpusJson(rawBundled);
    expect(source).toBe("array");
    expect(skipped).toBe(0);
    expect(inscriptions).toHaveLength(1721);

    const byId = new Map(inscriptions.map((i) => [i.id, i]));
    const rawById = new Map(rawBundled.map((i) => [i.id, i]));
    const previouslyDropped = [
      "HTWc3023",
      "MOZb2?",
      "MOZb3?",
      "PETSWc",
      "ZAZb39",
      "KNsceau",
      "KE6",
      "ZOZa1",
      "KNZg58",
    ];
    for (const id of previouslyDropped) {
      const normalized = byId.get(id);
      const original = rawById.get(id)!;
      expect(normalized, `expected ${id} to be preserved`).toBeDefined();
      expect(normalized!.site).toBe(original.site);
      expect(normalized!.support).toBe(original.support);
      expect(normalized!.images).toEqual(original.images);
      expect(normalized!.facsimileImages).toEqual(original.facsimileImages);
      expect(normalized!.words).toEqual([]);
      expect(normalized!.lines).toEqual([]);
    }
  });
});

describe("schema-v1 export round-trip", () => {
  it("re-imports the workbench's own full-corpus export losslessly", () => {
    const all = realCorpus().inscriptions;
    expect(all).toHaveLength(1721);
    // Confirm the full corpus exercises metadata, imagery, and empty-text records.
    expect(all.some((i) => i.context !== "")).toBe(true);
    expect(all.some((i) => i.facsimileImages.length > 0)).toBe(true);
    expect(all.some((i) => i.images.length > 0)).toBe(true);
    expect(all.some((i) => i.imageRights !== "")).toBe(true);
    expect(all.some((i) => i.words.length === 0 && !i.transcription)).toBe(true);

    const exported = buildCorpusExport(all, [], new Map(), {
      scope: {
        site: null,
        period: null,
        scribe: null,
        support: null,
        collectionId: null,
      },
      scopeSummary: "full round-trip",
      includeUserState: false,
      includeSigns: false,
      includeWordFrequencies: false,
      hypothesis: {},
      annotations: [],
      collections: [],
      pins: [],
      tabletCategoryOverrides: {},
    });
    // Through JSON, exactly like a saved export file coming back in.
    const { inscriptions, skipped, source, meta } = normalizeCorpusJson(
      JSON.parse(JSON.stringify(exported)),
    );
    expect(source).toBe("export");
    expect(skipped).toBe(0);
    expect(inscriptions).toHaveLength(1721);
    expect(inscriptions).toEqual(
      all.map((i) => ({ ...i, site: i.site || "Unknown" })),
    );
    expect(meta.bundled).toBe(true);
  });
});

describe("custom corpus provenance extraction & sanitization", () => {
  it("never infers bundled: true from script === 'lineara' alone", () => {
    const customLinearA = normalizeCorpusJson({
      _meta: {
        schemaVersion: 1,
        script: "lineara",
        corpusSource: "SigLA: The Signs of Linear A",
        datasetId: "sigla",
        datasetName: "SigLA Linear A",
        edition: "Salgarella & Castellan",
        rights: "CC BY-SA 4.0",
        sourceUrl: "https://sigla.phis.me/corpus.json?token=secret",
        exportFilename: "/Users/alice/private/sigla_export.json",
      },
      inscriptions: [{ id: "HT13", words: ["KA-U-DE-TA"] }],
    });
    expect(customLinearA.scriptId).toBe("lineara");
    expect(customLinearA.meta.bundled).toBe(false);
    expect(customLinearA.meta.corpusSource).toBe("SigLA: The Signs of Linear A");
    expect(customLinearA.meta.datasetId).toBe("sigla");
    expect(customLinearA.meta.datasetName).toBe("SigLA Linear A");
    expect(customLinearA.meta.edition).toBe("Salgarella & Castellan");
    expect(customLinearA.meta.rights).toBe("CC BY-SA 4.0");
    // Query string stripped from sourceUrl, local directory stripped from exportFilename.
    expect(customLinearA.meta.sourceUrl).toBe("https://sigla.phis.me/corpus.json");
    expect(customLinearA.meta.exportFilename).toBe("sigla_export.json");
  });

  it("preserves bundled: true only for explicitly bundled Linear A, never for other scripts", () => {
    const bundled = normalizeCorpusJson({
      _meta: { schemaVersion: 1, script: "lineara", bundled: true },
      inscriptions: [{ id: "HT1", words: ["KU-RO"] }],
    });
    expect(bundled.meta.bundled).toBe(true);

    for (const script of ["linearb", "cypriot", "cyprominoan"] as const) {
      const nonLA = normalizeCorpusJson({
        _meta: {
          schemaVersion: 1,
          script,
          bundled: true, // must be ignored for non-Linear A
          corpusSource: `Custom ${script} edition`,
          license: "CC BY 4.0",
        },
        inscriptions: [{ id: "DOC1", words: ["PA-SI"] }],
      });
      expect(nonLA.scriptId).toBe(script);
      expect(nonLA.meta.bundled).toBe(false);
      expect(nonLA.meta.rights).toBe("CC BY 4.0");
    }
  });

  it("handles legacy unlabelled arrays with bundled: false and null provenance", () => {
    const unlabelled = normalizeCorpusJson([{ id: "U1", words: ["A-B"] }]);
    expect(unlabelled.source).toBe("array");
    expect(unlabelled.scriptId).toBeUndefined();
    expect(unlabelled.meta).toEqual({
      bundled: false,
      corpusSource: null,
      datasetId: null,
      datasetName: null,
      edition: null,
      rights: null,
      sourceUrl: null,
      exportFilename: null,
    });
  });

  it("strips local filesystem paths, credentials, and URL query strings from _meta fields", () => {
    const parsed = normalizeCorpusJson({
      _meta: {
        schemaVersion: 1,
        script: "cyprominoan",
        corpusSource:
          "Loaded from /Users/alice/secret/cm.json and C:\\Users\\Alice\\cm.json (https://user:pass@example.org/cm.json?api_key=xyz)",
        edition: "file:///home/bob/private/editions.json",
        datasetName: "../private/dataset",
        sourceUrl: "https://alice:secret@example.org/data/cm.json?token=abc#top",
        exportFilename: "C:\\Users\\Alice\\Documents\\cm_tablets.json",
      },
      inscriptions: [{ id: "ENK1", words: ["CM001-CM002"] }],
    });
    const serialized = JSON.stringify(parsed.meta);
    expect(serialized).not.toContain("/Users/alice");
    expect(serialized).not.toContain("C:\\Users\\Alice");
    expect(serialized).not.toContain("file://");
    expect(serialized).not.toContain("/home/bob");
    expect(serialized).not.toContain("user:pass");
    expect(serialized).not.toContain("alice:secret");
    expect(serialized).not.toContain("api_key");
    expect(serialized).not.toContain("token=abc");
    expect(serialized).not.toContain("../private");
    expect(parsed.meta.sourceUrl).toBe("https://example.org/data/cm.json");
    expect(parsed.meta.exportFilename).toBe("cm_tablets.json");
    expect(parsed.meta.edition).toBeNull();
    expect(parsed.meta.datasetName).toBeNull();
  });
});
