import iecor from "./iecor.json";
import { random, shuffled } from "./structure";
import { holm, protocol } from "./validation";

export const comparisonData = iecor;
type Form = (typeof iecor.entries)[number];
export const languages: Record<string, string> = iecor.languages;
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/š/g, "s")
    .replace(/ḫ/g, "h")
    .replace(/ɡ/g, "g")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z]/g, "");
function independent(entries: Form[]) {
  const seen = new Set<string>();
  return entries.filter((x) => {
    if (x.flags.length || seen.has(x.concept) || !x.form) return false;
    seen.add(x.concept);
    return true;
  });
}
const ancestry = (x: Form) => x.judgments.filter((g) => !g.doubt).map((g) => g.set);

export function soundLaws(source: string, target: string, stemOnly = false) {
  if (source === target || !languages[source] || !languages[target])
    throw Error("Select two different languages.");
  const items = (id: string) =>
    independent(
      iecor.entries.filter((e) => e.language === id && (!stemOnly || e.morphology === "stem")),
    );
  const left = items(source),
    right = items(target);
  const phones = left.some((e) => e.segments.length) && right.some((e) => e.segments.length);
  // Keep segmented and unsegmented input separate within a comparison.
  const units = (e: Form) =>
    phones
      ? e.segments.map((s) => s.normalize("NFD").replace(/[\u0300\u0301\u0302\u0303]/g, ""))
      : fold(e.form).split("");
  const pairs = left.flatMap((x) => {
    const y = right.find((e) => e.concept === x.concept);
    if (!y || !ancestry(x).some((g) => ancestry(y).includes(g))) return [];
    const a = units(x),
      b = units(y);
    return a.length && b.length ? [{ x, y, a, b }] : [];
  });
  // Initial and final segments are the fixed alignment anchors. A vote must
  // recur across at least two distinct concepts outside the current fold.
  function trial(targets: string[][]) {
    const predictions = [];
    for (const edge of ["initial", "final"] as const) {
      const at = (a: string[]) => (edge === "initial" ? a[0] : a[a.length - 1]);
      for (const [i, pair] of pairs.entries()) {
        const sourceSound = at(pair.a);
        const support = new Map<string, string[]>();
        pairs.forEach((q, j) => {
          if (
            i === j ||
            pair.x.concept === q.x.concept ||
            pair.x.form === q.x.form ||
            at(q.a) !== sourceSound
          )
            return;
          const to = at(targets[j]);
          if (!support.has(to)) support.set(to, []);
          support.get(to)!.push(q.x.meaning);
        });
        const ranked = [...support].sort((a, b) => b[1].length - a[1].length);
        if ((ranked[0]?.[1].length ?? 0) < 2 || ranked[0][1].length === ranked[1]?.[1].length) continue;
        const [predicted, witnesses] = ranked[0],
          observed = at(targets[i]);
        predictions.push({
          meaning: pair.x.meaning,
          source: pair.x.id,
          target: pair.y.id,
          edge,
          sourceSound,
          predicted,
          observed,
          witnesses,
          correct: predicted === observed,
        });
      }
    }
    return predictions;
  }
  const actual = pairs.map((p) => p.b),
    predictions = trial(actual);
  const hits = (p: typeof predictions) => p.filter((x) => x.correct).length;
  const correct = hits(predictions),
    rng = random(protocol.seed);
  const nulls = Array.from({ length: protocol.draws }, () => {
    const shuffledTargets = actual.slice();
    for (const kind of ["stem", "other"]) {
      const ids = pairs.flatMap((p, i) => (p.y.morphology === kind ? [i] : []));
      const temp = shuffled(
        ids.map((i) => actual[i]),
        rng,
      );
      ids.forEach((i, j) => {
        shuffledTargets[i] = temp[j];
      });
    }
    return hits(trial(shuffledTargets));
  });
  return {
    source,
    target,
    stemOnly,
    phones,
    pairs: pairs.length,
    predictions,
    correct,
    nulls,
    tail: (1 + nulls.filter((n) => n >= correct).length) / (1 + nulls.length),
  };
}

export function lexicalScreen(words: string[], readings: Record<string, string>) {
  const inputs = [...new Set(words)]
    .map((word) => ({ word, keys: word.split("-").map((t) => t.replace(/\*/g, "")) }))
    .filter((x) =>
      x.keys.every(
        (k) =>
          Object.prototype.hasOwnProperty.call(readings, k) && /^[a-z]{0,2}[aeiou]$/.test(readings[k]),
      ),
    );
  if (!inputs.length) throw Error("No eligible syllabic forms in scope.");
  const index = new Map<string, Form[]>();
  for (const e of iecor.entries)
    if (!e.flags.length) {
      const key = fold(e.form);
      if (key.length < 3) continue;
      if (!index.has(key)) index.set(key, []);
      index.get(key)!.push(e);
    }
  const keys = [...new Set(inputs.flatMap((r) => r.keys))];
  const rng = random(protocol.seed);
  const scramble = () => {
    const permute = (values: string[]) => {
      const orig = [...new Set(values)].sort(),
        permuted = shuffled(orig, rng);
      return new Map(orig.map((v, i) => [v, permuted[i]]));
    };
    const onsets = permute(keys.map((k) => readings[k].slice(0, -1)).filter(Boolean));
    const vowels = permute(keys.map((k) => readings[k].slice(-1)));
    return Object.fromEntries(
      keys.map((k) => {
        const s = readings[k];
        return [k, (onsets.get(s.slice(0, -1)) ?? "") + vowels.get(s.slice(-1))!];
      }),
    );
  };
  const search = (map: Record<string, string>) =>
    inputs.flatMap(({ word, keys }) => {
      const form = keys.map((k) => map[k]).join("");
      return (index.get(form) ?? []).map((e) => ({
        word,
        id: e.id,
        language: e.language,
        form: e.form,
        meaning: e.meaning,
      }));
    });
  const matches = search(readings),
    nulls = Array.from({ length: protocol.draws }, () => search(scramble()));
  const result = Object.keys(languages).map((language) => {
    const count = (m: typeof matches) =>
      new Set(m.filter((e) => e.language === language).map((e) => e.word)).size;
    const observed = count(matches),
      samples = nulls.map(count);
    return {
      language,
      observed,
      samples,
      tail: (1 + samples.filter((x) => x >= observed).length) / (1 + samples.length),
    };
  });
  const adj = holm(result.map((r) => r.tail));
  return {
    seed: protocol.seed,
    eligible: inputs.length,
    matches,
    readings,
    results: result.map((r, i) => ({ ...r, adjusted: adj[i] })),
  };
}
