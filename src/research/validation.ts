import type { Dictionary } from "./control";
import type { Inscription } from "../lib/types";
import { random, shuffled } from "./structure";
import { objectId } from "./units";
import { numberOf, plus, diff, label, zero } from "./ledger";
import { digest } from "../lib/workspace";

export const protocol = {
  method: "validation-1",
  seed: 271828,
  draws: 199,
  minimum: 5,
  family: ["KU-RO", "KI-RO", "PO-TO-KU-RO", "KU-RA"],
  alpha: 0.05,
};

export function holm(values: number[]) {
  const ordered = values.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  const adjusted = values.slice();
  let maximum = 0;
  ordered.forEach(({ p, i }, rank) => {
    maximum = Math.max(maximum, Math.min(1, (values.length - rank) * p));
    adjusted[i] = maximum;
  });
  return adjusted;
}

function profiles(words: string[][]) {
  const counts = new Map<string, number[]>(),
    n = words.reduce((s, w) => s + w.length, 0);
  for (const word of words)
    word.forEach((sign, i) => {
      const row = counts.get(sign) ?? Array<number>(10).fill(0);
      row[0]++;
      row[1 + Math.min(2, word.length - 2) * 3 + (i === 0 ? 0 : i === word.length - 1 ? 2 : 1)]++;
      counts.set(sign, row);
    });
  return [...counts].map(([sign, v]) => ({ sign, v: v.map((x) => Math.sqrt(x / n)) }));
}
// The estimator receives only two independent bags of sequences. It never
// sees source lemmas, aligned pairs, the held-out forms or the answer map.
export function matchProfiles(x: string[][], y: string[][]) {
  const targets = profiles(y);
  return profiles(x).flatMap((a) => {
    const ranked = targets
      .map((b) => ({ sound: b.sign, distance: a.v.reduce((n, v, i) => n + (v - b.v[i]) ** 2, 0) }))
      .sort((u, v) => u.distance - v.distance);
    if (!ranked.length || (ranked[1] && Math.abs(ranked[0].distance - ranked[1].distance) < 1e-12))
      return [];
    return [{ symbol: a.sign, ...ranked[0] }];
  });
}

export function unpaired(dict: Dictionary, disjoint: boolean, seed = protocol.seed) {
  const rng = random(seed);
  const labels = shuffled(Object.keys(dict.sounds).sort(), rng);
  const ids = new Map(labels.map((k, i) => [k, "s" + i]));
  const words = Object.keys(dict.lexicon)
    .sort()
    .filter((w) => w.includes("-") && w.split("-").every((k) => ids.has(k)));
  const groups = shuffled([...new Set(words.map((w) => dict.lexicon[w].lemma))].sort(), rng);
  const fold = (w: string) => groups.indexOf(dict.lexicon[w].lemma) % 5;
  const test = words.filter((w) => !fold(w));
  const signs = words.filter((w) => fold(w) > 0 && (!disjoint || fold(w) < 3));
  const refs = words.filter((w) => fold(w) > 0 && (!disjoint || fold(w) >= 3));
  const x = (w: string) => w.split("-").map((k) => ids.get(k)!);
  const y = (w: string) => w.split("-").map((k) => dict.sounds[k]);
  const source = shuffled(signs.map(x), rng),
    target = shuffled(refs.map(y), rng);
  const fitted = matchProfiles(source, target);
  const choices = new Map(fitted.map((v) => [v.symbol, v.sound]));
  const majority = profiles(target).sort((a, b) => b.v[0] - a.v[0])[0]?.sign;
  const predictions = test.map((word) => ({
    word,
    guess: x(word).map((k) => choices.get(k) ?? null),
    truth: y(word),
  }));
  let positions = 0,
    correct = 0,
    covered = 0,
    exact = 0,
    baseline = 0;
  for (const { guess, truth } of predictions) {
    exact += +truth.every((v, i) => guess[i] === v);
    truth.forEach((v, i) => {
      positions++;
      correct += +(guess[i] === v);
      covered += +(guess[i] !== null);
      baseline += +(majority === v);
    });
  }
  const nulls = [];
  const assigned = fitted.map((o) => o.sound);
  for (let t = 0; t < protocol.draws; t++) {
    const permuted = shuffled(assigned, rng);
    const noise = new Map(fitted.map(({ symbol }, i) => [symbol, permuted[i]]));
    nulls.push(test.reduce((n, w) => n + x(w).filter((s, i) => noise.get(s) === y(w)[i]).length, 0));
  }
  return {
    seed,
    disjoint,
    eligible: words.length,
    source: signs.length,
    reference: refs.length,
    held: test.length,
    positions,
    correct,
    covered,
    exact,
    baseline,
    predictions,
    nulls,
    training: signs,
    referenceWords: refs,
    tail: (1 + nulls.filter((x) => x >= correct).length) / (1 + nulls.length),
  };
}

export function lockStudy(rows: Inscription[], bundled: boolean, terms: string[]) {
  const names = [...new Set(terms.map((t) => t.trim()).filter(Boolean))];
  if (!names.length || names.length > 25 || names.some((s) => s.length > 60))
    throw Error("Supply 1–25 marker hypotheses.");
  const inputs = rows.map((r) => [r.id, objectId(r.id, bundled), r.site, r.lines]);
  const plan = {
    ...protocol,
    family: names,
    bundled,
    records: rows.map((r) => r.id),
    fingerprint: digest(inputs),
  };
  return { ...plan, lock: digest(plan) };
}

export function falsify(rows: Inscription[], plan: ReturnType<typeof lockStudy>) {
  const expected = lockStudy(rows, plan.bundled, plan.family);
  if (expected.lock !== plan.lock || digest(plan) !== digest(expected))
    throw Error("The corpus, hypotheses or protocol changed. Freeze a new plan.");
  // Fixed first eligible terminal face per physical object. No term is used
  // to construct the arithmetic outcome or to select representative faces.
  const seen = new Set<string>();
  const observations = rows.flatMap((r) => {
    const object = objectId(r.id, plan.bundled);
    if (seen.has(object) || (plan.bundled && ["HT122", "HT127"].includes(object))) return [];
    const lines = r.lines
      .map((tokens, i) => ({
        tokens,
        i,
        value: tokens.reduce((q, t) => plus(q, numberOf(t) ?? zero), zero),
      }))
      .filter((x) => x.value[0] > 0n);
    if (lines.length < 3 || r.words.some((t) => /≈|^\.\d|^\?$|^\u{1076b}$/u.test(t))) return [];
    const last = lines[lines.length - 1];
    const sum = lines.slice(0, -1).reduce((q, x) => plus(q, x.value), zero);
    seen.add(object);
    return [
      {
        object,
        id: r.id,
        site: r.site,
        line: last.i + 1,
        terms: last.tokens,
        inputs: lines.length - 1,
        predicted: label(sum),
        stated: label(last.value),
        exact: !diff(sum, last.value)[0],
      },
    ];
  });
  const blocks = new Map<string, number[]>();
  observations.forEach((o, i) => {
    const key = o.site + "|" + (o.inputs > 3 ? "long" : "short");
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key)!.push(i);
  });
  const rng = random(plan.seed);
  const outcomes = observations.map((o) => o.exact);
  const permutations = Array.from({ length: plan.draws }, () => {
    const sim = outcomes.slice();
    for (const ids of blocks.values()) {
      const values = shuffled(
        ids.map((i) => outcomes[i]),
        rng,
      );
      ids.forEach((i, j) => {
        sim[i] = values[j];
      });
    }
    return sim;
  });
  const results = plan.family.map((term) => {
    const ids = observations.flatMap((o, i) => (o.terms.includes(term) ? [i] : []));
    const failures = ids.filter((i) => !outcomes[i]).map((i) => observations[i]);
    const exact = ids.length - failures.length;
    const nulls = permutations.map((s) => ids.filter((i) => s[i]).length);
    const tail = (1 + nulls.filter((x) => x >= exact).length) / (1 + plan.draws);
    return { term, eligible: ids.length, failures, exact, tail, nulls };
  });
  const adjusted = holm(results.map((r) => r.tail));
  return {
    plan,
    observations,
    results: results.map((r, i) => ({
      ...r,
      adjusted: adjusted[i],
      universal: r.failures.length
        ? "Counterexample"
        : r.eligible < plan.minimum
          ? "Insufficient"
          : "No exception observed",
      association:
        r.eligible < plan.minimum
          ? "Insufficient"
          : adjusted[i] <= plan.alpha
            ? "Enriched"
            : "Unsupported",
    })),
  };
}

export function repeatControls(dict: Dictionary, disjoint: boolean, runs = 20) {
  const splits = Array.from({ length: runs }, (_, i) => {
    const { seed, positions, correct, covered, held, exact, baseline } = unpaired(
      dict,
      disjoint,
      protocol.seed + i,
    );
    return { seed, positions, correct, covered, held, exact, baseline };
  });
  const sum = (k: keyof (typeof splits)[number]) => splits.reduce((s, row) => s + row[k], 0);
  return {
    splits,
    positions: sum("positions"),
    correct: sum("correct"),
    covered: sum("covered"),
    held: sum("held"),
    exact: sum("exact"),
    baseline: sum("baseline"),
  };
}
