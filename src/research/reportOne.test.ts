import { describe, expect, it } from "vitest";
import { realCorpus } from "../test/corpusFixture";
import { experiment, studyGroup } from "./reportOne";
import snapshot from "./reportOne.json";
import { table6Mask, wordIndex } from "./wordParallels";

describe("Technical Report No. 1", () => {
  it("matches the bundled study edition and includes empty tablets", () => {
    const current = wordIndex(realCorpus().inscriptions, true);
    expect(current.objects).toHaveLength(348);
    expect(Object.fromEntries(current.objects.map(o => [o.id, o.terms]))).toEqual(
      Object.fromEntries(Object.entries(snapshot.words).map(([id, w]) => [id, [...new Set(w)]])),
    );
    expect(studyGroup.size).toBe(11);
  });

  it("reproduces both directions of Table 4, including the missing matches", () => {
    const a = "PA-DE", b = "*306-TU", c = "*324-DI-RA";
    const cases: [string[], number?, number?, number?][] = [
      [[], 1, 1, 0.19314826302],
      [[a], 4, 5, 0.13477585065], [[b], 3, 5, 0.144143798084], [[c], 4, 5, 0.13477585065],
      [[a,b], 8, 12, 0.077884134664], [[a,c], 9, 14, 0.066940722247], [[b,c], 8, 12, 0.077884134664],
      [[a,b,c]],
    ];
    for (const [exclusions, first, second, score] of cases) {
      const { directions } = experiment(new Set(exclusions));
      expect(directions.map(d => d.partner?.first)).toEqual([first, second]);
      expect(directions.map(d => d.partner?.last)).toEqual([first, second]);
      expect(directions.map(d => d.partner?.score)).toEqual([score, score]);
    }
  });

  it("repeats the group control across the eleven queries", () => {
    expect(experiment(new Set()).hits).toBe(10);
    expect(experiment(new Set(table6Mask)).hits).toBe(3);
  });
});
