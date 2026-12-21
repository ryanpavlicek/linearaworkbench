import { describe, expect, it } from "vitest";
import { inscriptionSnippet, querySnippet } from "./pyaegean";
import {
  BUNDLED_CORPUS_PROVENANCE,
  makeCustomProvenance,
} from "./corpusProvenance";
import type { FilterRow } from "./queryEngine";

describe("inscriptionSnippet", () => {
  it("loads the bundled Linear A corpus shortcut only when bundled === true", () => {
    const py = inscriptionSnippet("HT13");
    expect(py).toContain('aegean.load("lineara")');
    expect(py).toContain('corpus.get("HT13")');

    const explicitBundled = inscriptionSnippet("HT13", BUNDLED_CORPUS_PROVENANCE);
    expect(explicitBundled).toContain('aegean.load("lineara")');
  });

  it("emits from_workbench_export for custom Linear A, Linear B, Cypriot, Cypro-Minoan, and unlabelled corpora", () => {
    const cases = [
      {
        prov: makeCustomProvenance({
          script: "lineara",
          bundled: false,
          datasetId: "sigla",
          exportFilename: "sigla_linear_a.json",
        }),
        id: "HT13",
        expectedFile: "sigla_linear_a.json",
      },
      {
        prov: makeCustomProvenance({
          script: "linearb",
          datasetId: "damos",
          exportFilename: "damos_pylos.json",
        }),
        id: "PY_Ta_641",
        expectedFile: "damos_pylos.json",
      },
      {
        prov: makeCustomProvenance({ script: "cypriot" }),
        id: "ICS_217",
        expectedFile: "export.json",
      },
      {
        prov: makeCustomProvenance({
          script: "cyprominoan",
          exportFilename: "cm_corpus.json",
        }),
        id: "ENK_1",
        expectedFile: "cm_corpus.json",
      },
      {
        prov: makeCustomProvenance({ script: "custom" }),
        id: "X1",
        expectedFile: "export.json",
      },
    ];

    for (const c of cases) {
      const py = inscriptionSnippet(c.id, c.prov);
      expect(py).not.toContain('aegean.load("lineara")');
      expect(py).toContain("from aegean.io.workbench import from_workbench_export");
      expect(py).toContain(`corpus = from_workbench_export("${c.expectedFile}")`);
      expect(py).toContain(`corpus.get(${JSON.stringify(c.id)})`);
    }
  });

  it("strips local paths, credentials, query strings, and internal bridge paths from snippet filenames", () => {
    const posix = makeCustomProvenance({
      script: "linearb",
      exportFilename: "/Users/alice/private/damos_subset.json",
    });
    expect(inscriptionSnippet("PY_1", posix)).toContain(
      'from_workbench_export("damos_subset.json")',
    );
    expect(inscriptionSnippet("PY_1", posix)).not.toContain("/Users/alice");

    const win = makeCustomProvenance({
      script: "cyprominoan",
      exportFilename: "C:\\Users\\Bob\\Documents\\cm_export.json",
    });
    expect(inscriptionSnippet("ENK_1", win)).toContain(
      'from_workbench_export("cm_export.json")',
    );
    expect(inscriptionSnippet("ENK_1", win)).not.toContain("C:\\Users\\Bob");

    const urlWithSecrets = makeCustomProvenance({
      script: "lineara",
      bundled: false,
      exportFilename: "https://user:pass@example.org/dir/sigla.json?token=secret",
    });
    const pyUrl = inscriptionSnippet("HT13", urlWithSecrets);
    expect(pyUrl).toContain('from_workbench_export("sigla.json")');
    expect(pyUrl).not.toContain("user:pass");
    expect(pyUrl).not.toContain("token=secret");

    const loopback = makeCustomProvenance({
      script: "cypriot",
      exportFilename: "/api/local/corpus.json",
    });
    expect(inscriptionSnippet("ICS_217", loopback)).toContain(
      'from_workbench_export("export.json")',
    );
  });
});

describe("querySnippet", () => {
  it("maps rows to FilterRow calls with identical field ids", () => {
    const filters: FilterRow[] = [
      { rid: "1", field: "site-is", value: "Haghia Triada" },
      {
        rid: "2",
        field: "word-sign-pattern",
        value: "KU-*-RO",
        connector: "and",
      },
    ];
    const py = querySnippet(filters, "inscriptions");
    expect(py).toContain("from aegean.analysis import FilterRow");
    expect(py).toContain('FilterRow("site-is", "Haghia Triada"),');
    // "and" is the default connector on both sides — not emitted.
    expect(py).toContain('FilterRow("word-sign-pattern", "KU-*-RO"),');
    expect(py).toContain('output="inscriptions"');
    expect(py).toContain("results.inscriptions");
  });

  it("renders or/negate/number/boolean values in Python form", () => {
    const filters: FilterRow[] = [
      { rid: "1", field: "has-image", value: true },
      {
        rid: "2",
        field: "word-min-syllables",
        value: 3,
        connector: "or",
        negate: true,
      },
    ];
    const py = querySnippet(filters, "words");
    expect(py).toContain('FilterRow("has-image", True),');
    expect(py).toContain(
      'FilterRow("word-min-syllables", 3, connector="or", negate=True),',
    );
    expect(py).toContain("for word, count in results.words:");
  });

  it("drops workbench-local has-annotation rows with a note", () => {
    const filters: FilterRow[] = [
      { rid: "1", field: "has-annotation", value: true },
      { rid: "2", field: "site-is", value: "Zakros", connector: "and" },
    ];
    const py = querySnippet(filters, "inscriptions");
    expect(py).not.toContain('FilterRow("has-annotation"');
    expect(py).toContain("workbench-local annotations");
    expect(py).toContain('FilterRow("site-is", "Zakros"');
  });

  it("uses from_workbench_export instead of aegean.load('lineara') for custom corpora", () => {
    const filters: FilterRow[] = [
      { rid: "1", field: "site-is", value: "Pylos" },
    ];
    const customProv = makeCustomProvenance({
      script: "linearb",
      exportFilename: "/Users/alice/damos_pylos.json",
    });
    const py = querySnippet(filters, "inscriptions", customProv);
    expect(py).not.toContain('aegean.load("lineara")');
    expect(py).toContain("from aegean.io.workbench import from_workbench_export");
    expect(py).toContain('corpus = from_workbench_export("damos_pylos.json")');
    expect(py).not.toContain("/Users/alice");

    const customLA = makeCustomProvenance({ script: "lineara", bundled: false });
    const pyLA = querySnippet(filters, "words", customLA);
    expect(pyLA).not.toContain('aegean.load("lineara")');
    expect(pyLA).toContain('corpus = from_workbench_export("export.json")');
  });
});
