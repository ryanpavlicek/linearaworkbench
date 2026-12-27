import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import { realCorpus } from "../test/corpusFixture";
import {
  falsify,
  lockStudy,
  protocol,
  holm,
  matchProfiles,
  repeatControls,
  unpaired,
} from "./validation";
import { soundLaws, lexicalScreen, comparisonData } from "./history";
import { PHONETIC_MAP } from "../data/phoneticMap";
import { isLexicalWord } from "../data/commodities";
import type { Dictionary } from "./control";
const rows = realCorpus().inscriptions;
it("refutes the universal claim independently of enrichment and binds the input", () => {
  const plan = lockStudy(rows, true, protocol.family);
  const result = falsify(rows, plan);
  expect(result.results[0]).toMatchObject({
    term: "KU-RO",
    eligible: 7,
    exact: 2,
    universal: "Counterexample",
    association: "Unsupported",
  });
  expect(new Set(result.observations.map((c) => c.object)).size).toBe(result.observations.length);
  expect(result.results[1].association).toBe("Insufficient");
  expect(() => falsify(rows.slice(1), plan)).toThrow();
  expect(() => falsify(rows, { ...plan, minimum: 1 })).toThrow();
  expect(holm([0.03, 0.01, 0.8])).toEqual([0.06, 0.03, 0.8]);
});
it("withholds complete families on the shared and disjoint benchmarks", () => {
  expect(
    matchProfiles(
      [["A", "B"]],
      [
        ["1", "2"],
        ["3", "4"],
      ],
    ),
  ).toEqual([]);
  for (const [lang, hits, held] of [
    ["linearb", 9, 597],
    ["cypriot", 5, 212],
  ] as const) {
    const d: Dictionary = JSON.parse(readFileSync("public/controls/" + lang + ".json", "utf-8"));
    const r = unpaired(d, true);
    const source = new Set(r.training.map((w) => d.lexicon[w].lemma)),
      other = new Set(r.referenceWords.map((w) => d.lexicon[w].lemma));
    expect(
      r.predictions.some(
        (p) => source.has(d.lexicon[p.word].lemma) || other.has(d.lexicon[p.word].lemma),
      ),
    ).toBe(false);
    expect([...source].some((k) => other.has(k))).toBe(false);
    expect(r.correct).toBe(hits);
    expect(repeatControls(d, true)).toMatchObject({ held, exact: 0 });
    expect(unpaired(d, false).exact).toBeGreaterThan(0);
  }
});
it("requires repeated independent support and reports untestable directions", () => {
  expect(comparisonData.entries).toHaveLength(947);
  const r = soundLaws("173", "110");
  expect(r).toMatchObject({ pairs: 33, correct: 34 });
  expect(r.predictions).toHaveLength(43);
  for (const p of r.predictions) {
    expect(p.witnesses).not.toContain(p.meaning);
    expect(p.witnesses.length).toBeGreaterThanOrEqual(2);
  }
  expect(soundLaws("80", "133").predictions).toHaveLength(0);
  expect(() => soundLaws("110", "110")).toThrow();
  const screen = lexicalScreen(
    rows.flatMap((r) => r.words.filter(isLexicalWord)),
    PHONETIC_MAP,
  );
  expect(screen.results).toHaveLength(7);
  expect(screen.results.every((r) => r.adjusted > 0.05)).toBe(true);
});
