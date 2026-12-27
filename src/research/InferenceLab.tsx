import { useMemo, useState } from "react";
import { loadJson } from "../lib/persistence";
import { useWorkbench } from "../store/workbench";
import type { Inscription } from "../lib/types";
import { validate } from "./review";
import {
  alternatives,
  contextGraph,
  fromProposals,
  marginalContexts,
  morphology,
  neighbours,
  posterior,
} from "./inference";
import { partition, type Split } from "./structure";
import { Export, pct, Table } from "./common";
import { stratified, units } from "./units";
const example = "KU-NI-SU 0.5 witness=0.6 traces=0.75\nPA-I-TO 0.5 witness=0.4 traces=0.25";
export default function InferenceLab({
  rows,
  focus,
  bundled,
}: {
  rows: Inscription[];
  focus: Inscription;
  bundled: boolean;
}) {
  const corpus = useWorkbench((s) => s.corpus.inscriptions);
  const [text, edit] = useState(example),
    [form, select] = useState("KU-NI-SU"),
    [show, expand] = useState(false);
  const [split, choose] = useState<Split>("object"),
    [prefix, flip] = useState(false);
  const [origin, setOrigin] = useState<{ key: string; sources: string[] } | null>(null);
  const [error, warn] = useState("");
  const options = useMemo(() => {
    try {
      return fromProposals(validate(loadJson("reading-proposals", []), corpus), rows);
    } catch {
      return [];
    }
  }, [corpus, rows]);
  const edges = useMemo(() => contextGraph(rows, bundled), [rows, bundled]);
  const forms = useMemo(
    () => [...new Set(edges.filter((e) => e.kind === "occurs").map((e) => e.from.slice(7)))].sort(),
    [edges],
  );
  const word = forms.includes(form) ? form : (forms[0] ?? "");
  const context = useMemo(() => neighbours(edges, word), [edges, word]);
  const grouped = useMemo(() => units(rows, bundled), [rows, bundled]);
  const [job, setJob] = useState<{
    key: string;
    data: ReturnType<typeof morphology>;
    source: Inscription[];
  } | null>(null);
  const key = [focus.id, split, prefix, bundled].join(":");
  const result = job && job.source === rows && job.key === key ? job.data : null;
  const study = useMemo(() => {
    try {
      const estimate = posterior(alternatives(text));
      return { ...estimate, contexts: marginalContexts(edges, estimate.ranked) };
    } catch (e) {
      return String(e);
    }
  }, [text, edges]);
  return (
    <>
      <h3>Reading uncertainty</h3>
      <p>
        Each line gives a form, its prior weight and likelihoods for independent evidence groups. Group
        dependent copies together. The starter numbers illustrate the calculation and have no evidential
        weight.
      </p>
      <div className="lab-line">
        <label>
          Saved competing reviews{" "}
          <select
            value={origin?.key ?? ""}
            onChange={(e) => {
              const item = options.find((v) => v.key === e.target.value);
              setOrigin(item ?? null);
              edit(item?.text ?? example);
            }}
          >
            <option value="">Illustrative example</option>
            {options.map((v) => (
              <option key={v.key}>{v.key}</option>
            ))}
          </select>
        </label>
        {origin && (
          <span>{origin.sources.map((source, i) => "S" + (i + 1) + " " + source).join(" · ")}</span>
        )}
      </div>
      <label>
        Alternative forms and source assumptions
        <textarea rows={3} maxLength={20000} value={text} onChange={(e) => edit(e.target.value)} />
      </label>
      <p>
        Replace each missing (?) value and check any imported review weights before treating them as
        likelihoods.
      </p>
      {typeof study === "string" ? (
        <p role="status">{study}</p>
      ) : (
        <>
          <Table
            headers={["Reading", "Prior", "Posterior", "Uniform prior", "Omitting one group"]}
            rows={study.ranked.map((c) => [
              c.form,
              pct(c.prior),
              pct(c.probability),
              pct(c.uniform),
              Object.entries(c.without)
                .map(([g, p]) => g + " " + pct(p))
                .join(" · "),
            ])}
          />
          <p>
            95% credible set · {study.credible.join(", ")} · entropy {study.entropy.toFixed(2)} bits
          </p>
          <details>
            <summary>Contexts weighted by reading uncertainty</summary>
            <p>
              Expected number of objects linked to the selected form. This descriptive projection
              includes all records in scope.
            </p>
            <Table
              headers={["Context", "Expected objects"]}
              rows={study.contexts.map((e) => [e.node, e.mass.toFixed(2)])}
            />
          </details>
          <Export name="reading-posterior" data={{ text, origin, study }} />
        </>
      )}
      <h3>Context network</h3>
      <p>
        Follow a form through its line to amounts, commodities, other words and archaeological context.
        Name and place candidates come from editorial glosses. A shared line does not prove a transaction
        or identify a person.
      </p>
      <div className="lab-line">
        <label>
          Form{" "}
          <select value={word} onChange={(e) => select(e.target.value)}>
            {forms.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button onClick={() => expand(!show)}>{show ? "Hide paths" : "Inspect source lines"}</button>
        <Export name="context-network" data={{ word, context, edges }} />
      </div>
      {context.length > 0 && <ContextMap context={context} word={word} choose={select} />}
      <Table
        headers={[
          "Connected node",
          "Independent objects",
          "Witnesses",
          "Observed anywhere¹",
          "Expected by site / period¹",
        ]}
        rows={context.map((e) => {
          const other = e.node.startsWith("Form · ") ? e.node.slice(7) : "";
          return [
            other ? <button onClick={() => select(other)}>{other} →</button> : e.node,
            e.objects.length,
            e.objects.join(", "),
            other
              ? grouped.filter((g) => g.words.includes(word) && g.words.includes(other)).length
              : "—",
            other
              ? (["site", "context"] as const)
                  .map((field) => stratified(grouped, word, other, field).expected.toFixed(2))
                  .join(" / ")
              : "—",
          ];
        })}
      />
      <small>
        ¹ Expected co-occurrence anywhere on an object under independence within each stratum. The
        observed network uses the stricter same-line relation.
      </small>
      {show && (
        <Table
          headers={["Object", "Face", "Line", "Tokens"]}
          rows={rows.flatMap((r) =>
            r.lines.flatMap((l, i) =>
              l.includes(word)
                ? [[grouped.find((o) => o.members.includes(r.id))?.id, r.id, i + 1, l.join(" ")]]
                : [],
            ),
          )}
        />
      )}
      <h3>Unsupervised segmentation</h3>
      <p>
        Compare internal boundaries with affixes at most half the form length. A split must reuse both
        parts across distinct forms and reduce the estimated storage cost. Withhold {focus.id} and
        related records before discovering segments.
      </p>
      <div className="lab-line">
        <label>
          Exclude by{" "}
          <select value={split} onChange={(e) => choose(e.target.value as Split)}>
            {["object", "site", "scribe", "formula"].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={prefix} onChange={(e) => flip(e.target.checked)} /> Prefix
          analysis
        </label>
        <button
          onClick={() => {
            const { training, test } = partition(rows, focus, split, bundled);
            warn("");
            if (!training.length || !test.length) {
              setJob(null);
              warn("Widen the scope for a disjoint split.");
              return;
            }
            setJob({ key, source: rows, data: morphology(training, test, prefix) });
          }}
        >
          Discover boundaries
        </button>
      </div>
      {error && <p role="status">{error}</p>}
      {result && (
        <>
          <p>
            {result.ranked.length} of {result.known} types split · {result.hits.length} of{" "}
            {result.held.length} new types recombinable · cost reduction {result.gain.toFixed(1)} sign
            units · shuffle tail {result.tail.toFixed(3)}
          </p>
          <p>Held-out recombinations · {result.hits.join(", ") || "none"}</p>
          <Table
            headers={["Form", "Stem", "Affix", "Stem variants", "Affix hosts", "Savings"]}
            rows={result.ranked.map((r) => [
              r.word,
              r.stem,
              r.affix,
              r.degree,
              r.types,
              r.gain.toFixed(2),
            ])}
          />
          <Export name="morphology" data={{ key, result }} />
        </>
      )}
    </>
  );
}

function ContextMap({
  context,
  word,
  choose,
}: {
  context: ReturnType<typeof neighbours>;
  word: string;
  choose: (word: string) => void;
}) {
  const forms = context.filter((n) => n.node.startsWith("Form · ")).slice(0, 5);
  const others = context
    .filter((n) => !n.node.startsWith("Form · ") && !n.node.startsWith("Object · "))
    .slice(0, 5);
  const total = Math.max(forms.length, others.length);
  if (!total) return null;
  const height = total * 46 + 40;
  return (
    <figure className="lab-map">
      <svg viewBox={`0 0 740 ${height}`} role="group" aria-label={"Leading contexts of " + word}>
        {[forms, others].map((group, k) =>
          group.map((n, i) => {
            const x = k ? 508 : 8,
              y = 34 + 46 * i;
            const label = k ? n.node : n.node.slice(7);
            const visit = () => {
              if (!k) choose(label);
            };
            return (
              <g key={n.node}>
                <path
                  d={`M370 ${height / 2} Q ${k ? 458 : 282} ${y + 16} ${k ? x : x + 224} ${y + 16}`}
                  stroke="var(--ac)"
                  strokeOpacity=".5"
                  strokeWidth={Math.min(7, Math.sqrt(n.objects.length) + 0.5)}
                  fill="none"
                />
                <g
                  role={k ? undefined : "button"}
                  tabIndex={k ? undefined : 0}
                  style={{ cursor: k ? "default" : "pointer" }}
                  onClick={visit}
                  onKeyDown={(e) => {
                    if (!k && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      visit();
                    }
                  }}
                >
                  <title>{n.node + " · " + n.objects.join(", ")}</title>
                  <rect
                    x={x}
                    y={y}
                    width={224}
                    height={32}
                    rx={6}
                    fill="var(--surface-1)"
                    stroke={k ? "currentColor" : "var(--ac)"}
                    strokeOpacity=".55"
                  />
                  <text x={x + 10} y={y + 21}>
                    {label.length > 23 ? label.slice(0, 22) + "…" : label}
                  </text>
                  <text x={x + 214} y={y + 21} textAnchor="end" fill="var(--ac)">
                    {n.objects.length}
                  </text>
                </g>
              </g>
            );
          }),
        )}
        <rect
          x={283}
          y={height / 2 - 21}
          width={174}
          height={42}
          rx={9}
          fill="var(--bg)"
          stroke="var(--ac)"
          strokeWidth={2}
        />
        <text x={370} y={height / 2 + 5} textAnchor="middle" fontWeight="bold">
          {word.length > 17 ? word.slice(0, 16) + "…" : word}
        </text>
        <text x={8} y={20}>
          Related forms
        </text>
        <text x={508} y={20}>
          Context
        </text>
      </svg>
      <figcaption>
        Leading neighbours by object count. Select a related form to follow its links. The table includes
        all witnesses.
      </figcaption>
    </figure>
  );
}
