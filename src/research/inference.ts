import { isLexicalWord, commodityHead } from "../data/commodities";
import type { Inscription } from "../lib/types";
import { objectId } from "./units";
import { random, shuffled } from "./structure";
import { numberOf, label } from "./ledger";
import type { Proposal } from "./review";

export type Option = { form: string; prior: number; likelihood: Map<string, number> };
export function alternatives(raw: string) {
  if (raw.length > 20000) throw Error("Split the study into smaller families.");
  const rows = raw
    .trim()
    .split(/\n+/)
    .map((line) => {
      const [form, p, ...evidence] = line.trim().split(/\s+/);
      const likelihood = new Map<string, number>();
      for (const token of evidence) {
        const [key, value, ...extra] = token.split("=");
        if (!key || !value || extra.length || likelihood.has(key) || !(+value >= 0 && +value <= 1))
          throw Error("Use one probability per independent source.");
        likelihood.set(key, +value);
      }
      return { form, prior: Number(p), likelihood };
    });
  if (
    rows.length < 2 ||
    rows.length > 200 ||
    new Set(rows.map((r) => r.form)).size !== rows.length ||
    rows.some(
      (r) =>
        !r.form ||
        !(r.prior > 0 && r.prior <= 1) ||
        !r.likelihood.size ||
        r.likelihood.size !== rows[0].likelihood.size ||
        [...r.likelihood.keys()].some((k) => !rows[0].likelihood.has(k)),
    )
  )
    throw Error(
      "Enter distinct readings, positive prior weights up to 1 and the same source names on each row.",
    );
  if (rows[0].likelihood.size > 32) throw Error("Group related sources into at most 32 observations.");
  return rows;
}

export function posterior(rows: Option[]) {
  const groups = [...rows[0].likelihood.keys()];
  function weights(skip?: string, uniform = false) {
    const log = rows.map(
      (r) =>
        (uniform ? 0 : Math.log(r.prior)) +
        groups.reduce((s, g) => s + (g === skip ? 0 : Math.log(r.likelihood.get(g)!)), 0),
    );
    const peak = Math.max(...log);
    if (!Number.isFinite(peak))
      throw Error("All readings have zero likelihood. Review conflicting sources.");
    const mass = log.map((x) => Math.exp(x - peak)),
      sum = mass.reduce((a, b) => a + b, 0);
    return mass.map((x) => x / sum);
  }
  const full = weights(),
    flat = weights(undefined, true),
    prior = rows.reduce((s, r) => s + r.prior, 0);
  const omitted = groups.map((g) => weights(g));
  const ranked = rows
    .map((row, i) => ({
      form: row.form,
      prior: row.prior / prior,
      probability: full[i],
      uniform: flat[i],
      without: Object.fromEntries(groups.map((g, k) => [g, omitted[k][i]])),
    }))
    .sort((a, b) => b.probability - a.probability);
  let mass = 0;
  const credible = ranked
    .filter((row) => {
      if (mass >= 0.95) return false;
      mass += row.probability;
      return true;
    })
    .map((r) => r.form);
  return { ranked, credible, entropy: -full.reduce((s, v) => s + (v ? v * Math.log2(v) : 0), 0) };
}

// Reviews at exactly the same occurrence. Never interpret a missing vote as a rejection.
export function fromProposals(samples: Proposal[], rows: Inscription[]) {
  const data = new Map(rows.map((r) => [r.id, r]));
  const loci = new Map<string, Proposal[]>();
  for (const p of samples) {
    if (!data.has(p.id)) continue;
    const key = [p.id, p.line, p.token, p.position].join(":");
    if (!loci.has(key)) loci.set(key, []);
    loci.get(key)!.push(p);
  }
  return [...loci].flatMap(([key, list]) => {
    const first = list[0],
      row = data.get(first.id)!;
    const token = (row.lines.length ? row.lines : [row.words])[first.line - 1][first.token - 1];
    const readings = [...new Set(list.map((p) => p.reading))],
      sources = [...new Set(list.map((p) => p.source))];
    if (readings.length < 2) return [];
    const text = readings
      .map((sign) => {
        const word = token.split("-");
        word[first.position - 1] = sign;
        return [
          word.join("-"),
          "1",
          ...sources.map((source, i) => {
            const p = list.find((x) => x.source === source && x.reading === sign);
            return "S" + (i + 1) + "=" + (p?.probability ?? "?");
          }),
        ].join(" ");
      })
      .join("\n");
    return [{ key, text, sources }];
  });
}

const vocab = (rows: Inscription[]) => new Set(rows.flatMap((r) => r.words.filter(isLexicalWord)));
function inventory(forms: string[][], prefix: boolean) {
  const stems = new Map<string, Set<string>>(),
    affixes = new Map<string, Set<string>>();
  const splits = forms.map((signs) => {
    const word = signs.join("-");
    return signs.slice(1).map((_, i) => {
      const left = signs.slice(0, i + 1).join("-"),
        right = signs.slice(i + 1).join("-");
      const [stem, affix] = prefix ? [right, left] : [left, right];
      if (!stems.has(stem)) stems.set(stem, new Set());
      if (!affixes.has(affix)) affixes.set(affix, new Set());
      stems.get(stem)!.add(affix);
      affixes.get(affix)!.add(stem);
      return { word, stem, affix };
    });
  });
  // Code length in sign units. Each segment pays its dictionary length
  // amortized over distinct uses, plus one pointer. Keep the unsplit fallback.
  return splits.flatMap((options, j) => {
    const proposals = options
      .map((o) => {
        const degree = stems.get(o.stem)!.size,
          types = affixes.get(o.affix)!.size;
        const cost = o.stem.split("-").length / degree + o.affix.split("-").length / types + 2;
        return { ...o, degree, types, gain: forms[j].length + 1 - cost };
      })
      .filter(
        (o) =>
          o.affix.split("-").length <= o.stem.split("-").length &&
          o.gain > 0 &&
          o.degree >= 2 &&
          o.types >= 2,
      )
      .sort((a, b) => b.gain - a.gain);
    return proposals.slice(0, 1);
  });
}
export function morphology(
  training: Inscription[],
  test: Inscription[],
  prefix: boolean,
  seed = 271828,
  draws = 39,
) {
  const known = vocab(training),
    held = [...vocab(test)].filter((w) => !known.has(w));
  const forms = [...known].map((w) => w.split("-"));
  const ranked = inventory(forms, prefix).sort((a, b) => b.gain - a.gain);
  const selectedStems = new Set(ranked.map((o) => o.stem)),
    selectedAffixes = new Set(ranked.map((o) => o.affix));
  const hits = held.filter((word) => {
    const a = word.split("-");
    return a.slice(1).some((_, i) => {
      const left = a.slice(0, i + 1).join("-"),
        right = a.slice(i + 1).join("-");
      if ((prefix ? i + 1 : a.length - i - 1) > a.length / 2) return false;
      return selectedStems.has(prefix ? right : left) && selectedAffixes.has(prefix ? left : right);
    });
  });
  const gain = ranked.reduce((s, o) => s + o.gain, 0),
    rng = random(seed),
    nulls = [];
  const pool = forms.flat();
  for (let i = 0; i < draws; i++) {
    const stream = shuffled(pool, rng);
    let k = 0;
    const shuffledWords = forms.map((w) => stream.slice(k, (k += w.length)));
    nulls.push(inventory(shuffledWords, prefix).reduce((s, o) => s + o.gain, 0));
  }
  return {
    prefix,
    seed,
    draws,
    ranked,
    known: known.size,
    held,
    hits,
    gain,
    nulls,
    tail: (1 + nulls.filter((v) => v >= gain).length) / (draws + 1),
  };
}

export type Edge = { from: string; to: string; kind: string; object: string; id: string; line: number };
export function contextGraph(rows: Inscription[], bundled: boolean) {
  const edges: Edge[] = [];
  for (const row of rows) {
    const object = objectId(row.id, bundled);
    let offset = 0;
    (row.lines.length ? row.lines : [row.words]).forEach((line, i) => {
      const transaction = "Line · " + row.id + " #" + (i + 1);
      const edge = (from: string, to: string, kind: string) =>
        edges.push({ from, to, kind, object, id: row.id, line: i + 1 });
      let useful = false;
      line.forEach((word, k) => {
        const head = commodityHead(word),
          q = numberOf(word);
        if (isLexicalWord(word)) {
          useful = true;
          const form = "Form · " + word;
          edge(form, transaction, "occurs");
          const gloss = row.translations[offset + k];
          if (
            bundled &&
            row.words[offset + k] === word &&
            gloss &&
            /(a place|^Phaistos$|^name\?$)/i.test(gloss)
          ) {
            edge(
              form,
              gloss === "name?" ? "Name candidate · " + word : "Place candidate · " + gloss,
              "editorial suggestion",
            );
          }
        } else if (head) {
          useful = true;
          edge(transaction, "Commodity · " + word, "records");
        } else if (q) edge(transaction, "Quantity · " + label(q), "amount");
      });
      offset += line.length;
      if (!useful) return;
      for (const field of ["site", "context", "findspot", "support", "scribe"] as const)
        if (row[field] && !(bundled && row.id === "ZA17" && field === "site"))
          edge(transaction, field + " · " + row[field], "context");
      edge(transaction, "Object · " + object, "on");
    });
  }
  return edges;
}

// Project a form through its own transaction lines only. Distinct objects
// count once per endpoint. This avoids multiplying witness counts across faces.
export function neighbours(edges: Edge[], form: string) {
  const start = "Form · " + form;
  const lines = new Set(edges.filter((e) => e.from === start && e.kind === "occurs").map((e) => e.to));
  const result = new Map<string, Set<string>>();
  for (const e of edges) {
    const endpoint = lines.has(e.from)
      ? e.to
      : lines.has(e.to) && e.from !== start
        ? e.from
        : e.from === start && e.kind === "editorial suggestion"
          ? e.to
          : null;
    if (!endpoint) continue;
    if (!result.has(endpoint)) result.set(endpoint, new Set());
    result.get(endpoint)!.add(e.object);
  }
  return [...result]
    .map(([node, objects]) => ({ node, objects: [...objects] }))
    .sort((a, b) => b.objects.length - a.objects.length);
}

export function marginalContexts(edges: Edge[], readings: { form: string; probability: number }[]) {
  const result = new Map<string, number>();
  for (const { form, probability } of readings)
    for (const { node, objects } of neighbours(edges, form))
      result.set(node, (result.get(node) ?? 0) + objects.length * probability);
  return [...result].map(([node, mass]) => ({ node, mass })).sort((a, b) => b.mass - a.mass);
}
