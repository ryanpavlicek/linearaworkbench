import { type Q, numberOf, plus, diff, label, zero } from "./ledger";
import { objectId } from "./units";
import { random, shuffled } from "./structure";
import type { Inscription } from "../lib/types";

export const rules = ["Section", "Carry", "Roll-up", "Commodity", "Deficit"] as const;
type Entry = {
  ref: string;
  face: string;
  object: string;
  site: string;
  goods: string;
  tokens: string[];
  value: Q | null;
  estimated: boolean;
  damaged: boolean;
  erased: boolean;
  role: string;
};
const good = /^(?:GRA|VIN|OLE|OLIV|FIC|CYP|CAP[mf]?|OVIS[mf]?|BOS[mf]?|VIR|MUL|\*21[FM])(?:\+|$)/;
const operators = new Set(["KU-RO", "KU-RA", "PO-TO-KU-RO"]);
const development = new Set(["HT122", "HT127"]);
function parse(rows: Inscription[], bundled: boolean) {
  const groups = new Map<string, Entry[]>();
  for (const row of rows) {
    const object = objectId(row.id, bundled);
    const entries = groups.get(object) ?? [];
    let header = "";
    row.lines.forEach((tokens, i) => {
      const amounts = tokens.map(numberOf).filter((n): n is Q => !!n);
      const goods = tokens.find((t) => good.test(t)) ?? "";
      const role = tokens.find((t) => operators.has(t)) ?? (tokens.includes("KI-RO") ? "KI-RO" : "");
      if (!amounts.length && !role && goods) header = goods;
      if (!amounts.length && !role) return;
      const ref = row.id + "#" + (i + 1);
      entries.push({
        object,
        face: row.id,
        ref,
        site: row.site,
        tokens,
        goods: goods || header,
        role,
        value: amounts.length ? amounts.reduce(plus, zero) : null,
        estimated: tokens.some((t) => t.includes("≈")),
        damaged: tokens.some((t) => /[\u{1076b}]|^\.\d|^\?$|^—$/u.test(t)),
        erased: bundled && ref === "HT127b#9" && tokens.includes("14"),
      });
      if (operators.has(role)) header = "";
    });
    groups.set(object, entries);
  }
  return groups;
}
function lastIndex(xs: Entry[], predicate: (e: Entry) => boolean) {
  for (let i = xs.length - 1; i >= 0; i--) if (predicate(xs[i])) return i;
  return -1;
}
// No access to the target value or its operator. Only previous entries and the
// target's face and commodity fields are visible to a prediction rule.
function select(history: Entry[], target: Pick<Entry, "face" | "goods">, rule: (typeof rules)[number]) {
  const face = history.filter((x) => x.face === target.face);
  const total = (x: Entry) => operators.has(x.role);
  const latest = lastIndex(face, total);
  if (rule === "Carry") return face.slice(Math.max(0, latest));
  if (rule === "Section") return face.slice(latest + 1);
  if (rule === "Deficit")
    return face.slice(lastIndex(face, (x) => total(x) || (x.role === "KI-RO" && !x.value)) + 1);
  const prior = history.slice(lastIndex(history, (x) => x.role === "PO-TO-KU-RO") + 1);
  if (rule === "Commodity") {
    if (!target.goods) return [];
    const subset = prior.filter((x) => x.goods === target.goods);
    return subset.slice(lastIndex(subset, total) + 1);
  }
  // Replace item detail by its stated subtotal on each face. Never add both.
  const result: Entry[] = [];
  let pending: Entry[] = [];
  for (const item of prior) {
    if (pending.length && pending[0].face !== item.face) {
      result.push(...pending);
      pending = [];
    }
    if (total(item)) {
      result.push(item);
      pending = [];
    } else pending.push(item);
  }
  return result.concat(pending);
}
export function evaluateAccounts(
  rows: Inscription[],
  bundled: boolean,
  includeErased = true,
  includeEstimates = false,
) {
  const checks = [];
  for (const [object, entries] of parse(rows, bundled)) {
    const history: Entry[] = [];
    for (const target of entries) {
      if (target.erased && !includeErased) continue;
      if (operators.has(target.role)) {
        for (const rule of rules) {
          const chosen = select(history, { face: target.face, goods: target.goods }, rule);
          const items = chosen.filter((e) => e.value);
          const goods = [...new Set(items.flatMap((x) => (x.goods ? [x.goods] : [])))];
          const sum = items.reduce((q, e) => plus(q, e.value!), zero);
          const estimate = target.estimated || items.some((e) => e.estimated);
          const status = !target.value
            ? "Missing target"
            : !items.length
              ? "No inputs"
              : chosen.some((x) => !x.value && operators.has(x.role))
                ? "Missing subtotal"
                : [target, ...items].some((x) => x.damaged)
                  ? "Partial amount"
                  : estimate && !includeEstimates
                    ? "Approximate"
                    : diff(sum, target.value)[0] === 0n
                      ? "Exact"
                      : "Mismatch";
          checks.push({
            object,
            site: target.site,
            target: target.ref,
            term: target.role,
            rule,
            goods,
            development: bundled && development.has(object),
            estimate,
            erasure: items.some((x) => x.erased),
            mixed: goods.length > 1,
            inputs: items.map((e) => e.ref + "=" + label(e.value!)),
            prediction: items.length ? label(sum) : null,
            stated: target.value ? label(target.value) : null,
            residual: target.value && items.length ? label(diff(target.value, sum)) : null,
            status,
          });
        }
      }
      history.push(target);
    }
  }
  return checks;
}

export function compareChecks(checks: ReturnType<typeof evaluateAccounts>, seed = 271828, draws = 199) {
  return rules.map((rule) => {
    const eligible = checks.filter((c) => c.rule === rule && !c.development);
    const rows = eligible.filter((c) => ["Mismatch", "Exact"].includes(c.status));
    const blocks = new Map<string, typeof rows>();
    for (const c of rows) {
      const key = [c.site, c.inputs.length <= 3 ? "short" : "long", c.mixed].join("|");
      if (!blocks.has(key)) blocks.set(key, []);
      blocks.get(key)!.push(c);
    }
    // Keep one prediction per object across strata. Exclude singleton strata.
    const seen = new Set<string>();
    const strata = [...blocks.values()]
      .map((block) =>
        block.filter((c) => {
          if (seen.has(c.object)) return false;
          seen.add(c.object);
          return true;
        }),
      )
      .filter((block) => block.length > 1);
    const exact = (cs: typeof rows) => cs.filter((c) => c.status === "Exact").length;
    const paired = exact(strata.flat()),
      rng = random(seed);
    let tail = 0,
      sum = 0;
    for (let d = 0; d < draws; d++) {
      let matches = 0;
      for (const block of strata) {
        const target = shuffled(
          block.map((b) => b.stated),
          rng,
        );
        matches += block.filter((b, i) => b.prediction === target[i]).length;
      }
      sum += matches;
      tail += +(matches >= paired);
    }
    return {
      rule,
      eligible: eligible.length,
      scored: rows.length,
      exact: exact(rows),
      paired,
      objects: strata.flat().length,
      expected: sum / draws,
      adjusted: strata.length ? Math.min(1, (rules.length * (1 + tail)) / (draws + 1)) : null,
      seed,
      draws,
    };
  });
}

// Translate the edition's *conventional* fractions into replaceable variables.
// Grouping by written value is an explicit assumption, not a glyph identity.
export function fractionExamples(rows: Inscription[], bundled: boolean) {
  const examples: string[] = [];
  for (const [object, entries] of parse(rows, bundled)) {
    const prior: Entry[] = [];
    for (const entry of entries) {
      if (!operators.has(entry.role)) {
        prior.push(entry);
        continue;
      }
      const items = prior.splice(0).filter((x) => x.face === entry.face && x.value);
      if (
        !items.length ||
        !entry.value ||
        [entry, ...items].some((e) => e.damaged || e.estimated || e.erased)
      )
        continue;
      const terms = (e: Entry) =>
        e.tokens
          .flatMap((t) => {
            const q = numberOf(t);
            if (!q) return [];
            return [q[1] === 1n ? label(q) : "F" + q[0] + "_" + q[1]];
          })
          .join(" ");
      const left = items.map(terms).join(" "),
        right = terms(entry);
      if ((left + " " + right).includes("F")) examples.push(object + " " + left + " = " + right);
    }
  }
  return examples.join("\n");
}

export function jointFractions(text: string, domain: string, error = 0.1) {
  if (!(error > 0 && error < 0.5) || text.length > 12000 || domain.length > 300)
    throw Error("Check error rate and study size.");
  const keys = new Set<string>();
  function parseTerm(s: string) {
    const q = numberOf(s);
    if (q) return q;
    if (!/^[A-Z][A-Za-z0-9_]{0,18}$/.test(s))
      throw Error("Use positive amounts or variables such as X.");
    keys.add(s);
    return s;
  }
  const groups = new Map<string, Array<(string | Q)[][]>>();
  for (const line of text.trim().split(/\n+/)) {
    const [obj, ...rest] = line.trim().split(/\s+/);
    const i = rest.indexOf("=");
    if (i <= 0 || i === rest.length - 1) throw Error("Enter one object and one equation per line.");
    if (!groups.has(obj)) groups.set(obj, []);
    groups.get(obj)!.push([rest.slice(0, i).map(parseTerm), rest.slice(i + 1).map(parseTerm)]);
  }
  const values = new Map<string, Q>();
  for (const token of domain.trim().split(/\s+/)) {
    const q = numberOf(token);
    if (!q || !q[0] || q[0] >= q[1]) throw Error("Supply proper positive fractions.");
    values.set(label(q), q);
  }
  const count = values.size ** keys.size;
  if (!keys.size || keys.size > 8 || count > 8000 || text.length * count > 2500000)
    throw Error("Choose a smaller set of unknowns and candidate fractions.");
  const cases: {assignment:Record<string,string>;ok:boolean[];matches:number}[] = [];
  for (let n = 0; n < count; n++) {
    const map = new Map(
      [...keys].map((k, i) => [k, [...values.values()][Math.floor(n / values.size ** i) % values.size]]),
    );
    const total = (ts: (string | Q)[]) =>
      ts.reduce<Q>((q, t) => plus(q, typeof t === "string" ? map.get(t)! : t), zero);
    const ok = [...groups.values()].map((g) =>
      g.every(([left, right]) => !diff(total(left), total(right))[0]),
    );
    cases.push({
      assignment: Object.fromEntries([...map].map(([k, q]) => [k, label(q)])),
      ok,
      matches: ok.filter(Boolean).length,
    });
  }
  const weights = (scores: number[]) => {
    const peak = Math.max(...scores);
    const ws = scores.map((x) => (error / (1 - error)) ** (peak - x)),
      sum = ws.reduce((a, b) => a + b, 0);
    return ws.map((w) => w / sum);
  };
  const probabilities = weights(cases.map((c) => c.matches));
  const heldOut = [...groups.keys()].map((object, i) => {
    const ws = weights(cases.map((c) => c.matches - Number(c.ok[i])));
    return { object, probability: cases.reduce((m, c, j) => m + ws[j] * Number(c.ok[i]), 0) };
  });
  return {
    heldOut,
    cases: cases
      .map((c, i) => ({ ...c, probability: probabilities[i] }))
      .sort((a, b) => b.probability - a.probability),
  };
}

// Freeze a single rule by the number of training successes, including
// abstentions in the denominator. Rule order is the fixed tie breaker.
export function heldAccounts(checks: ReturnType<typeof evaluateAccounts>, by: "site" | "object") {
  const cases = checks.filter((c) => !c.development);
  return [...new Set(cases.map((c) => c[by]))].map((key) => {
    const held = new Set(cases.filter((c) => c[by] === key).map((c) => c.object));
    const training = cases.filter((c) => !held.has(c.object));
    const scores = rules.map(
      (rule) => training.filter((c) => c.rule === rule && c.status === "Exact").length,
    );
    const best = rules[scores.indexOf(Math.max(...scores))];
    const selected = cases.filter((c) => c[by] === key && c.rule === best);
    const test = training.length ? selected : [];
    return {
      key,
      rule: training.length ? best : null,
      targets: selected.length,
      exact: test.filter((c) => c.status === "Exact").length,
      skipped: selected.length - test.filter((c) => ["Mismatch", "Exact"].includes(c.status)).length,
      predictions: test.map((c) => ({
        target: c.target,
        predicted: c.prediction,
        stated: c.stated,
        status: c.status,
      })),
    };
  });
}
