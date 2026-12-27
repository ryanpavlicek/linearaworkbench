import { expect, it } from "vitest";
import {
  agreement,
  packet,
  palaeography,
  crop,
  compareShapes,
  trace,
  validatePacket,
  type Case,
  type Report,
} from "./palaeography";
import type { Proposal } from "./review";
function image(cross: boolean) {
  const data = new Uint8ClampedArray(64 * 64 * 4).fill(255);
  for (let y = 10; y <= 50; y++)
    for (let x = 10; x <= 50; x++)
      if (Math.abs(x - 32) < 2 || (cross && Math.abs(y - 32) < 2))
        data.fill(0, (y * 64 + x) * 4, (y * 64 + x) * 4 + 3);
  return crop({ data, width: 64, height: 64 }, [0, 0, 1, 1]);
}
const cases: Case[] = ["HT86a", "HT86b", "HT13", "HT119"].map((id, i) => ({
  code: "0000000" + i,
  hand: i === 3 ? "b" : "a",
  pixels: image(i !== 3),
  record: { id, reading: "secret", image: "site.jpg" } as Proposal,
}));
it("registers and compares skeletons without reusing another face", () => {
  const a = trace(image(true)),
    b = trace(image(false));
  expect(a.ends).toBe(4);
  expect(compareShapes(a, a, false)?.distance).toBe(0);
  expect(compareShapes(a, b, true)!.distance).toBeGreaterThan(0);
  expect(compareShapes(a, trace(Array(4096).fill(255)), false)).toBeNull();
  expect(palaeography(cases, true, false, false)[0].best.object).toBe("HT13");
  expect(palaeography(cases, true, true, true)[0].best.object).toBe("HT119");
});
it("keeps the key private and binds the assignments to complete independent reports", () => {
  const p = packet(cases);
  expect(JSON.stringify(p)).not.toMatch(/secret|site|HT86/);
  const response = (reviewer: string, labels: string[]): Report => ({
    kind: "blind-report-1",
    batch: p.batch,
    reviewer,
    answers: labels.map((reading, i) => ({ code: cases[i].code, reading, notes: "", confidence: 0.5 })),
  });
  const a = response("A", ["X", "Y", "X", "?"]),
    b = response("B", ["X", "Y", "Y", "Z"]);
  expect(agreement(p, a, b)).toMatchObject({ matches: 2, n: 3, abstained: 1 });
  expect(agreement(p, a, b).kappa).toBeCloseTo(0.4);
  expect(() => agreement(p, a, a)).toThrow();
  expect(() => agreement(p, a, { ...b, batch: "changed" })).toThrow();
  expect(() => agreement(p, a, { ...b, answers: b.answers.slice(1) })).toThrow();
  const altered = structuredClone(p);
  altered.items[0].pixels[22] = 12;
  expect(() => validatePacket(altered)).toThrow();
});
