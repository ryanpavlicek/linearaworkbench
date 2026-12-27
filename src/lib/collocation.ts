import { chiSquared2x2, cooccurrencePairs, fishersExact, logLikelihoodRatio2x2, pmiInterval } from "./algorithms";

export type Pair = ReturnType<typeof computePairs>["pairs"][number];

// Define eligibility before applying any pair, frequency or display filter.
// Sparse zero-joint pairs belong to the family even though they aren't rendered.
export function computePairs(inscriptions: { words: string[] }[]) {
  const vocabulary = new Set<string>();
  for (const ins of inscriptions)
    for (const word of ins.words) if (word.includes("-")) vocabulary.add(word);
  const familySize = vocabulary.size * (vocabulary.size - 1) / 2;
  const { pairs, total } = cooccurrencePairs(inscriptions);
  return {
    total, familySize, vocabulary: vocabulary.size,
    pairs: pairs.map((p) => {
      const { joint, countA: a, countB: b } = p;
      const [pmiLow, pmiHigh] = pmiInterval(joint, a, b, total);
      return {
        ...p, pmiLow, pmiHigh,
        expected: a * b / total,
        minExpected: Math.min(a, total - a) * Math.min(b, total - b) / total,
        loglik: logLikelihoodRatio2x2(joint, a, b, total),
        chi2: chiSquared2x2(joint, a, b, total),
        pValue: fishersExact(joint, a, b, total),
      };
    }),
  };
}

export function adjustedProbability(p: number, multiplier: number | null) {
  return Math.min(1, p * (multiplier ?? 1));
}
