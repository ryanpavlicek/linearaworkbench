import { describe, expect, it } from "vitest";
import { realCorpus } from "../test/corpusFixture";
import { eligibleWord, table6Mask, wordIndex, wordParallels, type WordMetric } from "./wordParallels";

const rows = realCorpus().inscriptions;
const row = (id: string, ...words: string[]) => ({ ...rows[0], id, words, support: "Tablet" });
function look(index: ReturnType<typeof wordIndex>, id: string, metric: WordMetric = "cosine", drop: string[] = []) {
  return wordParallels(index, index.objects.find(o => o.id === id)!, metric, new Set(drop));
}

describe("word parallels", () => {
  it("keeps exact multi-sign strings including starred forms and subscripts", () => {
    expect(["*306-TU", "I-QA-*118", "PA₃-NI", "A-RU", "42", "GRA", "2-3",
      "PA-DE?", "[A-RU]", "ku-ro", "KU-RA", "KU-RO", "KI-RO", "PO-TO-KU-RO"]
      .filter(eligibleWord)).toEqual(["*306-TU", "I-QA-*118", "PA₃-NI", "A-RU"]);
  });
  it("counts a word once, includes empty documents, and re-normalizes both sides", () => {
    const idx = wordIndex([row("q", "A-B", "C-D", "A-B"), row("t", "A-B", "C-D", "E-F"),
      row("x", "GRA"), { ...row("z", "A-B"), support: "Vessel" }], false);
    expect(idx.documentCount).toBe(3);
    expect(idx.df.get("A-B")).toBe(2);
    const mass = 2 * Math.log(3 / 2) ** 2;
    expect(look(idx,"q").matches[0].score).toBeCloseTo(Math.sqrt(mass / (mass + Math.log(3) ** 2)), 11);
    expect(look(idx, "q", "cosine", ["E-F", "C-D"]).matches[0].score).toBe(1);
    expect(look(idx, "x").matches).toEqual([]);
    expect(wordIndex([row("q","A-B"),{...row("z","A-B"),support:"Vessel"}], false, false).documentCount).toBe(2);
  });
  it("preserves order for frequency ties, drops singletons and splits ties across fifth place", () => {
    const idx = wordIndex([row("q", "O-N", "B-D", "A-B"), row("t", "A-B", "B-D"),
      ...Array.from({length: 6}, (_, i) => row("t" + i, i < 3 ? "A-B" : "B-D"))], false);
    const shared = look(idx,"q","shared").matches;
    expect(shared[0]).toMatchObject({first:1,last:1,score:2,credit:1});
    expect(shared.slice(1).every(m => m.first === 2 && m.last === 7 && m.credit === 4/6)).toBe(true);
    expect(look(idx,"q","rarest").rarest).toBe("B-D");
    expect(look(idx,"q","rarest").matches).toHaveLength(4);
    expect(look(idx,"q","rarest",["B-D"]).rarest).toBe("A-B");
  });
  it("abstains on a zero norm and keeps imports and scoped faces independent", () => {
    const pair = [row("HT9a","A-B"), row("HT9b","A-B","X-Y")];
    const custom = wordIndex(pair,false);
    expect(custom.objects).toHaveLength(2);
    expect(look(custom,"HT9a").matches).toHaveLength(0);
    expect(look(custom,"HT9a","shared").matches).toHaveLength(1);
    expect(wordIndex(pair,true).objects[0].members).toEqual(["HT9a","HT9b"]);
    expect(wordIndex(pair.slice(0,1),true).objects[0].terms).toEqual(["A-B"]);
  });
  it("reproduces the bundled reciprocal search and single-word exclusions", () => {
    const idx = wordIndex(rows,true);
    expect([idx.faces.size,idx.documentCount,idx.objects.filter(o=>o.terms.length).length]).toEqual([437,348,222]);
    expect(look(idx,"HT9").matches[0]).toMatchObject({target:{id:"HT122"},score:0.19314826302,
      overlap:["*324-DI-RA","PA-DE","*306-TU"], first:1,last:1});
    for (const [mask, a, b] of [[[],1,1],[["PA-DE"],4,5],[["*324-DI-RA"],4,5],
      [["*306-TU"],3,5],[table6Mask,undefined,undefined]] as [string[],number?,number?][]) {
      expect(look(idx,"HT9","cosine",mask).matches.find(m=>m.target.id==="HT122")?.first).toBe(a);
      expect(look(idx,"HT122","cosine",mask).matches.find(m=>m.target.id==="HT9")?.first).toBe(b);
    }
    const faces = wordIndex(rows,true,true,true);
    expect(faces.df).toEqual(idx.df);
    expect(look(faces,"HT9a").matches.some(m=>m.target.id==="HT9b")).toBe(false);
    expect(look(faces,"HT9a").matches[0].target.id).toBe("HT122a");
  });
});
