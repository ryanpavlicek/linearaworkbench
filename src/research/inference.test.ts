import { expect, it } from "vitest";
import {
  alternatives,
  posterior,
  contextGraph,
  morphology,
  neighbours,
  marginalContexts,
  fromProposals,
} from "./inference";
import { realCorpus } from "../test/corpusFixture";
import type { Proposal } from "./review";
const rows = realCorpus().inscriptions;
it("normalizes once per witness and exposes prior dependence", () => {
  const r = posterior(alternatives("a .5 copy=.6 trace=.75\nb .5 trace=.25 copy=.4"));
  expect(r.ranked[0].probability).toBeCloseTo(9 / 11);
  expect(r.ranked[0].without.trace).toBeCloseTo(0.6);
  expect(() => alternatives("a 1 x=1 x=1\nb 1 x=.2")).toThrow();
  expect(() => posterior(alternatives("a 1 x=0\nb 1 x=0"))).toThrow();
  const samples = ["PA", "KA"].map(
    (reading) =>
      ({
        id: "HT13",
        line: 1,
        token: 1,
        position: 1,
        source: "A",
        reading,
        probability: 0.5,
      }) as Proposal,
  );
  expect(fromProposals(samples, rows)[0].text).toContain("PA-U-DE-TA");
});
it("retains object-level witnesses and separates imported editions", () => {
  const g = contextGraph(rows, true);
  expect(
    neighbours(g, "KU-NI-SU").find((e) => e.node.includes("Place candidate"))?.objects,
  ).toHaveLength(3);
  expect(
    marginalContexts(g, [{ form: "KU-NI-SU", probability: 0.5 }]).find((e) =>
      e.node.includes("Place candidate"),
    )?.mass,
  ).toBe(1.5);
  expect(contextGraph(rows, false).some((e) => e.kind === "editorial suggestion")).toBe(false);
});
it("discovers reusable units without exposing held-out forms", () => {
  const a = {
    ...rows[0],
    words: ["KA-TA-SE", "KA-TA-MI", "KU-SA-SE", "KU-SA-MI", "NA-ME-MI", "NA-ME-RO", "KU-SA-RO"],
  };
  const b = { ...a, words: ["KA-TA-RO", "KA-TA-SE"] };
  const result = morphology([a], [b], false);
  expect(result.hits).toEqual(["KA-TA-RO"]);
  expect(result.ranked).toEqual(morphology([a], [], false).ranked);
});
