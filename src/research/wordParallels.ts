import type { Inscription } from "../lib/types";
import { objectId, units } from "./units";

const totals = new Set(["KU-RO", "KI-RO", "KU-RA", "PO-TO-KU-RO"]);

export function eligibleWord(word: string) {
  return word.includes("-") && /[A-Z*]/.test(word) &&
    /^[A-Z0-9*₀-₉-]+$/u.test(word) && !totals.has(word);
}

// Davis & Valério (2020), table 6. This optional sensitivity check removes
// variants and the possible joined form too. Never use it to choose candidates.
export const table6Mask = [
  "DA-RI-DA", "PA₃-NI", "PA₃-NI-NA", "U-*325-ZA", "U-DE-ZA", "DA-SI-*118",
  "KU-ZU-NI", "TE-KI", "TE-KE", "DA-RE", "TE-TU", "ME-ZA", "RA-TI-SE",
  "RE-DI-SE", "WA-DU-NU-MI", "WA-DU-NI-MI", "MA-DI", "QA-*310-I", "PA-DE",
  "*306-TU", "*324-DI-RA", "TA-I-*123", "TA-I-AROM", "A-RU", "KU-PA₃-NU",
  "A-RA-JU-U-DE-ZA",
];

export const methods = {
  cosine: "Rarity-weighted cosine",
  shared: "Distinct shared words",
  rarest: "Rarest repeated word",
};
export type WordMetric = keyof typeof methods;

export function wordStatistics(documents: string[][]) {
  const df = new Map<string, number>();
  for (const words of documents) {
    for (const term of new Set(words)) df.set(term, (df.get(term) ?? 0) + 1);
  }
  // Even objects without a usable transcription belong in N.
  const weights = new Map([...df].map(([word, n]) => [word, Math.log(documents.length / n) ** 2]));
  return { df, weights, documentCount: documents.length };
}

export function wordIndex(rows: Inscription[], bundled: boolean, tabletsOnly = true, single = false) {
  const records = tabletsOnly ? rows.filter(r => r.support === "Tablet") : rows;
  const faces = new Map(records.map(r => [r.id, r.words.filter(eligibleWord)]));
  const documents = units(records, bundled);
  // Face controls keep the object frequencies and exclude the entire query object.
  const objects = (single ? units(records, false) : documents).map(({ id, members, site, words }) => {
    // Set preserves first occurrence, including across the two faces.
    const terms = [...new Set(words.filter(eligibleWord))];
    return { id, members, site, terms, parent: objectId(members[0], bundled) };
  });
  return { objects, faces, ...wordStatistics(documents.map(doc => doc.words.filter(eligibleWord))) };
}

type Index = ReturnType<typeof wordIndex>;
export type WordObject = Index["objects"][number];

type Match = {
  target: WordObject;
  overlap: string[];
  score: number;
  first: number;
  last: number;
  credit: number;
};

export function wordParallels(index: Pick<Index, "objects" | "df" | "weights">, query: WordObject, method: WordMetric, mask: Set<string>) {
  const active = (obj: WordObject) => obj.terms.filter(w => !mask.has(w));
  const mass = (words: string[]) => words.reduce((sum, w) => sum + index.weights.get(w)!, 0);
  const terms = active(query);
  const known = new Set(terms);
  const queryNorm = Math.sqrt(mass(terms));
  let rarest: string | undefined;
  for (const word of terms) {
    const count = index.df.get(word)!;
    if (count > 1 && (!rarest || count < index.df.get(rarest)!)) rarest = word;
  }
  const matches: Match[] = [];
  for (const target of index.objects) {
    if (query.parent === target.parent) continue;
    const words = active(target);
    const overlap = words.filter(w => known.has(w));
    if (!overlap.length) continue;
    let score = overlap.length;
    if (method === "rarest") {
      if (!rarest || !overlap.includes(rarest)) continue;
      score = 1;
    } else if (method === "cosine") {
      const denominator = queryNorm * Math.sqrt(mass(words));
      if (!denominator) continue;
      score = Number((mass(overlap) / denominator).toFixed(12));
    }
    // A zero score carries no evidence, e.g. only ubiquitous words in a small scope.
    if (score > 0) matches.push({ target, overlap, score, first: 0, last: 0, credit: 0 });
  }
  matches.sort((a, b) => b.score - a.score || a.target.id.localeCompare(b.target.id, "en", { numeric: true }));
  for (let i = 0; i < matches.length;) {
    let end = i + 1;
    while (end < matches.length && matches[end].score === matches[i].score) end++;
    const credit = Math.min(1, Math.max(0, (5 - i) / (end - i)));
    for (let k = i; k < end; k++) {
      matches[k].first = i + 1;
      matches[k].last = end;
      matches[k].credit = credit;
    }
    i = end;
  }
  return { matches, terms, rarest, queryNorm };
}
