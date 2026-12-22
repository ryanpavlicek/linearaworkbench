import { describe, it, expect } from "vitest";
import {
  defaultValue,
  inscriptionMatches,
  wordMatches,
  evalQuery,
  summarizeFilters,
  type FilterRow,
} from "./queryEngine";
import type { Inscription, WordEntry } from "./types";
import { realCorpus } from "../test/corpusFixture";

function ins(
  id: string,
  site: string,
  words: string[],
  extra: Partial<Inscription> = {},
): Inscription {
  return {
    id,
    site,
    support: "tablet",
    scribe: "S1",
    findspot: "",
    context: "LMIB",
    name: id,
    words,
    translations: [],
    lines: [],
    glyphs: "",
    transcription: "",
    facsimileImages: [],
    images: [],
    imageRights: "",
    imageRightsURL: "",
    ...extra,
  };
}

const row = (field: FilterRow["field"], value: unknown, extra: Partial<FilterRow> = {}): FilterRow =>
  ({ rid: field + JSON.stringify(value), field, value, ...extra });

describe("defaultValue", () => {
  it("defaults by field kind", () => {
    expect(defaultValue("word-min-syllables")).toBe(2); // number
    expect(defaultValue("has-image")).toBe(true); // boolean
    expect(defaultValue("id-contains")).toBe(""); // text
  });
});

describe("inscriptionMatches — predicates and AND/OR/NOT", () => {
  const ht1 = ins("HT1", "HT", ["KU-RO"], { facsimileImages: ["img.jpg"] });

  it("matches single-field predicates and is vacuously true when empty", () => {
    expect(inscriptionMatches(ht1, [], new Set())).toBe(true);
    expect(inscriptionMatches(ht1, [row("site-is", "HT")], new Set())).toBe(true);
    expect(inscriptionMatches(ht1, [row("site-is", "ZA")], new Set())).toBe(false);
  });

  it("NOT flips a row's own test", () => {
    expect(
      inscriptionMatches(ht1, [row("site-is", "ZA", { negate: true })], new Set()),
    ).toBe(true);
  });

  it("AND requires all rows; OR requires any", () => {
    const andOk = [row("site-is", "HT"), row("scribe-is", "S1", { connector: "and" })];
    const andBad = [row("site-is", "HT"), row("scribe-is", "SX", { connector: "and" })];
    const orOk = [row("site-is", "ZA"), row("scribe-is", "S1", { connector: "or" })];
    expect(inscriptionMatches(ht1, andOk, new Set())).toBe(true);
    expect(inscriptionMatches(ht1, andBad, new Set())).toBe(false);
    expect(inscriptionMatches(ht1, orOk, new Set())).toBe(true);
  });

  it("boolean predicates: has-image and has-annotation", () => {
    expect(inscriptionMatches(ht1, [row("has-image", true)], new Set())).toBe(true);
    const noImg = ins("HT2", "HT", ["A-B"]);
    expect(inscriptionMatches(noImg, [row("has-image", true)], new Set())).toBe(false);
    expect(
      inscriptionMatches(ht1, [row("has-annotation", true)], new Set(["HT1"])),
    ).toBe(true);
  });

  it("ins-contains-word matches an exact token", () => {
    expect(inscriptionMatches(ht1, [row("ins-contains-word", "KU-RO")], new Set())).toBe(true);
    expect(inscriptionMatches(ht1, [row("ins-contains-word", "PA-I-TO")], new Set())).toBe(false);
  });
});

describe("wordMatches — word-scope predicates", () => {
  const cooc = new Map<string, Set<string>>([["KU-RO", new Set(["PA-I-TO"])]]);

  it("prefix / suffix / syllable-count predicates", () => {
    expect(wordMatches("KU-RO", [row("word-prefix", "KU")], cooc)).toBe(true);
    expect(wordMatches("PA-RO", [row("word-prefix", "KU")], cooc)).toBe(false);
    expect(wordMatches("KU-RO", [row("word-suffix", "RO")], cooc)).toBe(true);
    expect(wordMatches("KU-NE-RO", [row("word-min-syllables", 3)], cooc)).toBe(true);
    expect(wordMatches("KU-RO", [row("word-min-syllables", 3)], cooc)).toBe(false);
    expect(wordMatches("KU-RO", [row("word-max-syllables", 2)], cooc)).toBe(true);
  });

  it("contains-sign, sign-pattern, and co-occurs-with predicates", () => {
    expect(wordMatches("KU-NE-RO", [row("word-contains-sign", "NE")], cooc)).toBe(true);
    expect(wordMatches("KU-NE-RO", [row("word-sign-pattern", "KU-*-RO")], cooc)).toBe(true);
    expect(wordMatches("KU-RO", [row("word-cooccurs-with", "PA-I-TO")], cooc)).toBe(true);
    expect(wordMatches("KU-RO", [row("word-cooccurs-with", "ZZ")], cooc)).toBe(false);
  });

  it("contains-sign normalizes both sides with the shared sign key", () => {
    // The unread-label placeholder form matches its attested words whether
    // or not the query carries the "*" (the word side keeps its "*" too).
    expect(wordMatches("TE-*301", [row("word-contains-sign", "*301")], cooc)).toBe(true);
    expect(wordMatches("TE-*301", [row("word-contains-sign", "301")], cooc)).toBe(true);
    expect(wordMatches("KU-RO", [row("word-contains-sign", "*301")], cooc)).toBe(false);
    // The query side folds to the corpus's uppercase convention.
    expect(wordMatches("KU-NE-RO", [row("word-contains-sign", "ne")], cooc)).toBe(true);
  });

  it("contains-sign keeps subscripted signs distinct", () => {
    // RA₂ matches only RA₂-bearing words…
    expect(wordMatches("SA-RA₂", [row("word-contains-sign", "RA₂")], cooc)).toBe(true);
    expect(wordMatches("KU-RA", [row("word-contains-sign", "RA₂")], cooc)).toBe(false);
    // …and plain RA does not match RA₂-only words.
    expect(wordMatches("SA-RA₂", [row("word-contains-sign", "RA")], cooc)).toBe(false);
    expect(wordMatches("KU-RA", [row("word-contains-sign", "RA")], cooc)).toBe(true);
  });

  it("empty min/max-syllables values are neutral (no-op match), like the sibling predicates", () => {
    // A blank value must not filter — matching word-contains/prefix/suffix.
    // word-max-syllables was the dangerous case: Number("") is 0, so the old
    // `parts.length <= 0` rejected every real word; an empty value must match.
    expect(wordMatches("KU-NE-RO", [row("word-max-syllables", "")], cooc)).toBe(true);
    expect(wordMatches("KU-NE-RO", [row("word-min-syllables", "")], cooc)).toBe(true);
    // Whitespace-only and nullish values are blank too.
    expect(wordMatches("KU-NE-RO", [row("word-max-syllables", "  ")], cooc)).toBe(true);
    expect(wordMatches("KU-NE-RO", [row("word-min-syllables", null)], cooc)).toBe(true);
    // A real value still filters correctly: KU-NE-RO has 3 signs.
    expect(wordMatches("KU-NE-RO", [row("word-max-syllables", 2)], cooc)).toBe(false);
    expect(wordMatches("KU-RO", [row("word-max-syllables", 2)], cooc)).toBe(true);
    expect(wordMatches("KU-NE-RO", [row("word-min-syllables", 4)], cooc)).toBe(false);
    expect(wordMatches("KU-NE-RO", [row("word-min-syllables", 3)], cooc)).toBe(true);
  });
});

describe("evalQuery", () => {
  const corpus = [
    ins("HT1", "HT", ["KU-RO", "PA-I-TO"]),
    ins("HT2", "HT", ["KU-NE-RO"]),
    ins("ZA1", "ZA", ["PA-I-TO"]),
  ];
  const wordIndex = new Map<string, WordEntry>([
    ["KU-RO", { count: 1, inscriptionIds: ["HT1"], sites: new Set(["HT"]) }],
    ["PA-I-TO", { count: 2, inscriptionIds: ["HT1", "ZA1"], sites: new Set(["HT", "ZA"]) }],
    ["KU-NE-RO", { count: 1, inscriptionIds: ["HT2"], sites: new Set(["HT"]) }],
  ]);
  const empty = new Map<string, Set<string>>();

  it("returns inscriptions filtered by an inscription-scope predicate", () => {
    const { inscriptions } = evalQuery(
      [row("site-is", "HT")],
      "inscriptions",
      corpus,
      wordIndex,
      new Set(),
      empty,
    );
    expect(inscriptions.map((i) => i.id).sort()).toEqual(["HT1", "HT2"]);
  });

  it("intersects a word-scope predicate into the inscription results", () => {
    const { inscriptions } = evalQuery(
      [row("word-suffix", "RO")],
      "inscriptions",
      corpus,
      wordIndex,
      new Set(),
      empty,
    );
    // Only HT1 (KU-RO) and HT2 (KU-NE-RO) have a word ending in RO.
    expect(inscriptions.map((i) => i.id).sort()).toEqual(["HT1", "HT2"]);
  });

  it("word output mode returns [word, count] sorted by descending count", () => {
    const { words } = evalQuery(
      [row("word-suffix", "O")], // matches KU-RO? no (ends O). PA-I-TO ends O; KU-NE-RO ends O
      "words",
      corpus,
      wordIndex,
      new Set(),
      empty,
    );
    // PA-I-TO appears in 2 matched inscriptions, KU-NE-RO in 1 → sorted desc.
    expect(words[0][0]).toBe("PA-I-TO");
    expect(words[0][1]).toBe(2);
  });
});

describe("evalQuery — neutral/blank/whitespace filters on the full 1,721-inscription corpus", () => {
  const { inscriptions: realInscriptions } = realCorpus();
  const realWordIndex = new Map<string, WordEntry>();
  const realCooccur = new Map<string, Set<string>>();
  for (const doc of realInscriptions) {
    const hyphenated = doc.words.filter((w) => w.includes("-"));
    const seenInDoc = new Set<string>();
    for (const w of hyphenated) {
      if (seenInDoc.has(w)) continue;
      seenInDoc.add(w);
      const entry = realWordIndex.get(w) ?? {
        count: 0,
        inscriptionIds: [],
        sites: new Set<string>(),
      };
      entry.count++;
      entry.inscriptionIds.push(doc.id);
      if (doc.site) entry.sites.add(doc.site);
      realWordIndex.set(w, entry);
    }
    for (const w of hyphenated) {
      let peers = realCooccur.get(w);
      if (!peers) {
        peers = new Set();
        realCooccur.set(w, peers);
      }
      for (const other of hyphenated) if (other !== w) peers.add(other);
    }
  }

  it("keeps all 1,721 inscriptions for no filters, blank/whitespace/negated word-scope rows, and negated blank inscription rows", () => {
    const baseline = evalQuery(
      [],
      "inscriptions",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    );
    expect(baseline.inscriptions).toHaveLength(1721);

    const neutralCases: FilterRow[][] = [
      [row("word-prefix", "")],
      [row("word-prefix", "", { negate: true })],
      [row("word-prefix", "   ")],
      [row("word-prefix", " \t ", { negate: true })],
      [row("word-contains", "")],
      [row("word-contains", "   ")],
      [row("word-suffix", "")],
      [row("word-contains-sign", "  ")],
      [row("word-cooccurs-with", "")],
      [row("word-sign-pattern", "   ")],
      [row("word-min-syllables", "")],
      [row("word-max-syllables", "  ")],
      [row("word-min-syllables", Number.NaN)],
      [row("id-contains", "", { negate: true })],
      [row("id-contains", "   ", { negate: true })],
      [
        row("id-contains", "", { negate: true }),
        row("word-prefix", "  ", { connector: "and", negate: true }),
      ],
    ];

    for (const filters of neutralCases) {
      const res = evalQuery(
        filters,
        "inscriptions",
        realInscriptions,
        realWordIndex,
        new Set(),
        realCooccur,
      );
      expect(res.inscriptions).toHaveLength(1721);
    }
  });

  it("produces identical word-mode results for neutral word/inscription rows and no filters", () => {
    const baselineWords = evalQuery(
      [],
      "words",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    ).words;
    expect(baselineWords.length).toBeGreaterThan(0);

    for (const filters of [
      [row("word-prefix", "")],
      [row("word-prefix", "", { negate: true })],
      [row("word-prefix", "   ")],
      [row("id-contains", "", { negate: true })],
    ]) {
      const res = evalQuery(
        filters,
        "words",
        realInscriptions,
        realWordIndex,
        new Set(),
        realCooccur,
      );
      expect(res.words).toEqual(baselineWords);
    }
  });

  it("applies populated word/inscription filters, whitespace trimming, and OR/NOT combos consistently", () => {
    const kuClean = evalQuery(
      [row("word-prefix", "KU")],
      "inscriptions",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    );
    const kuPadded = evalQuery(
      [row("word-prefix", "  ku  ")],
      "inscriptions",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    );
    expect(kuClean.inscriptions.length).toBeGreaterThan(0);
    expect(kuClean.inscriptions.length).toBeLessThan(559);
    expect(kuPadded.inscriptions.map((i) => i.id)).toEqual(
      kuClean.inscriptions.map((i) => i.id),
    );

    // Mixing a neutral blank row before OR or after AND NOT must not distort results.
    const blankOrKu = evalQuery(
      [
        row("word-suffix", "   "),
        row("word-prefix", "KU", { connector: "or" }),
      ],
      "inscriptions",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    );
    expect(blankOrKu.inscriptions.map((i) => i.id)).toEqual(
      kuClean.inscriptions.map((i) => i.id),
    );

    const kuAndNotBlank = evalQuery(
      [
        row("word-prefix", "KU"),
        row("word-contains", "", { connector: "and", negate: true }),
      ],
      "inscriptions",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    );
    expect(kuAndNotBlank.inscriptions.map((i) => i.id)).toEqual(
      kuClean.inscriptions.map((i) => i.id),
    );

    // Populated OR + NOT combo narrows accurately.
    const kuOrRoNotKuRo = evalQuery(
      [
        row("word-prefix", "KU"),
        row("word-suffix", "RO", { connector: "or" }),
        row("word-contains", "KU-RO", { connector: "and", negate: true }),
      ],
      "words",
      realInscriptions,
      realWordIndex,
      new Set(),
      realCooccur,
    );
    expect(kuOrRoNotKuRo.words.length).toBeGreaterThan(0);
    expect(kuOrRoNotKuRo.words.some(([w]) => w === "KU-RO")).toBe(false);
    expect(
      kuOrRoNotKuRo.words.every(
        ([w]) =>
          (w.toUpperCase().startsWith("KU") || w.toUpperCase().endsWith("RO")) &&
          !w.toUpperCase().includes("KU-RO"),
      ),
    ).toBe(true);
  });
});

describe("summarizeFilters", () => {
  it("renders a readable label, with NOT and boolean values", () => {
    expect(summarizeFilters([row("site-is", "HT")])).toBe("Site is: HT");
    expect(summarizeFilters([row("has-image", true)])).toBe("Has facsimile image: yes");
    expect(summarizeFilters([row("site-is", "ZA", { negate: true })])).toBe(
      "NOT Site is: ZA",
    );
    expect(summarizeFilters([])).toBe("(no filters)");
  });
});
