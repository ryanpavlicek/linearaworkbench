// Generate runnable pyaegean code from workbench state, so a browser
// exploration can continue as a scripted, citable analysis. pyaegean
// (pip install pyaegean) ports this workbench's Linear A analysis layer —
// same bundled corpus, same query field ids, parity-tested against shared
// expected values — which is what makes this translation mechanical.
//
// Bundled shortcut (`aegean.load("lineara")`) is emitted ONLY when the active
// corpus is the bundled Linear A dataset (`provenance.bundled === true`). For
// any custom corpus (including a different Linear A dataset, Linear B,
// Cypriot, Cypro-Minoan, or an unlabelled array), snippets load the exported
// JSON via `from_workbench_export("<safe-filename>")` without leaking local
// filesystem paths, credentials, or URL query strings.
import type { FilterRow } from "./queryEngine";
import {
  BUNDLED_CORPUS_PROVENANCE,
  defaultExportFilename,
  type CorpusProvenance,
} from "./corpusProvenance";

function pyValue(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "boolean") return v ? "True" : "False";
  return JSON.stringify(String(v ?? ""));
}

/** Python that loads the active corpus and fetches one inscription. */
export function inscriptionSnippet(
  id: string,
  provenance?: CorpusProvenance,
): string {
  const prov = provenance ?? BUNDLED_CORPUS_PROVENANCE;
  if (prov.bundled) {
    return [
      "import aegean",
      "",
      'corpus = aegean.load("lineara")',
      `ins = corpus.get(${JSON.stringify(id)})`,
      "print(ins.id, ins.meta.site, len(ins.words))",
    ].join("\n");
  }
  const filename = defaultExportFilename(prov);
  return [
    "from aegean.io.workbench import from_workbench_export",
    "",
    `corpus = from_workbench_export(${JSON.stringify(filename)})`,
    `ins = corpus.get(${JSON.stringify(id)})`,
    "print(ins.id, ins.meta.site, len(ins.words))",
  ].join("\n");
}

/**
 * Python that reproduces a Query Builder query via pyaegean's ported
 * predicate engine. Field ids and connector/negate semantics are identical
 * on both sides; `has-annotation` rows are workbench-local user state and
 * are dropped with a note.
 */
export function querySnippet(
  filters: FilterRow[],
  output: "inscriptions" | "words",
  provenance?: CorpusProvenance,
): string {
  const prov = provenance ?? BUNDLED_CORPUS_PROVENANCE;
  const rows: string[] = [];
  let droppedAnnotation = false;
  filters.forEach((f, i) => {
    if (f.field === "has-annotation") {
      droppedAnnotation = true;
      return;
    }
    const args = [JSON.stringify(f.field), pyValue(f.value)];
    if (i > 0 && f.connector === "or") args.push('connector="or"');
    if (f.negate) args.push("negate=True");
    rows.push(`        FilterRow(${args.join(", ")}),`);
  });

  const lines = prov.bundled
    ? [
        "import aegean",
        "from aegean.analysis import FilterRow",
        "",
        'corpus = aegean.load("lineara")',
      ]
    : [
        "from aegean.analysis import FilterRow",
        "from aegean.io.workbench import from_workbench_export",
        "",
        `corpus = from_workbench_export(${JSON.stringify(defaultExportFilename(prov))})`,
      ];
  if (droppedAnnotation) {
    lines.push(
      "# 'has-annotation' rows are workbench-local annotations and were omitted.",
    );
  }
  lines.push("results = corpus.query(", "    [", ...rows, "    ],");
  lines.push(`    output=${JSON.stringify(output)},`, ")");
  if (output === "words") {
    lines.push("for word, count in results.words:", "    print(word, count)");
  } else {
    lines.push(
      "for doc in results.inscriptions:",
      "    print(doc.id, doc.meta.site)",
    );
  }
  return lines.join("\n");
}
