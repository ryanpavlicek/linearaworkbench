import { expect, it } from "vitest";
import { evaluateAccounts, compareChecks, jointFractions, fractionExamples } from "./reconciliation";
import { realCorpus } from "../test/corpusFixture";
const rows = realCorpus().inscriptions;
it("exposes carries and missing input without laundering the item checks", () => {
  const a = evaluateAccounts(rows, true);
  const get = (r: string, t: string) => a.find((c) => c.rule === r && c.target === t);
  expect(get("Carry", "HT127b#10")).toMatchObject({
    prediction: "292",
    status: "Exact",
    development: true,
  });
  expect(
    evaluateAccounts(rows, true, false).find((c) => c.rule === "Carry" && c.target === "HT127b#10")
      ?.prediction,
  ).toBe("278");
  expect(get("Roll-up", "HT122b#8")).toMatchObject({ prediction: "97", status: "Exact" });
  expect(get("Section", "HT122a#18")?.status).toBe("Mismatch");
  expect(get("Deficit", "HT88#11")?.prediction).toBe("6");
  expect(get("Commodity", "HT123+124a#13")?.prediction).toBe("187/2");
  expect(get("Section", "HT40#3")?.status).toBe("Missing target");
  expect(compareChecks(a)).toEqual(compareChecks(a.filter((c) => !c.development)));
  expect(evaluateAccounts(rows, false).some((c) => c.development || c.erasure)).toBe(false);
});
it("groups repeated equations, holds out whole tablets and recovers a joint assignment", () => {
  const eq = "A X X = 1/2\nB X Y = 1/2";
  const result = jointFractions(eq, "1/4 1/3");
  expect(result.cases[0].assignment).toEqual({ X: "1/4", Y: "1/4" });
  expect(result).toEqual(jointFractions(eq + "\nA X X = 1/2", "1/4 1/3 1/3"));
  expect(result.heldOut[0].probability).toBeLessThan(1);
  expect(() => jointFractions("A X = 0/0", "1/2")).toThrow();
  expect(fractionExamples(rows, true)).toContain("HT13");
});
