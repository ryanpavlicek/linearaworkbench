import { useMemo, useState } from "react";
import {
  heldAccounts,
  evaluateAccounts,
  compareChecks,
  jointFractions,
  fractionExamples,
  rules,
} from "./reconciliation";
import type { Inscription } from "../lib/types";
import { Table, Export, pct } from "./common";

export default function Accounts({ rows, bundled }: { rows: Inscription[]; bundled: boolean }) {
  const [erased, include] = useState(true),
    [estimates, allow] = useState(false);
  const [filter, choose] = useState("All");
  const checks = useMemo(
    () => evaluateAccounts(rows, bundled, erased, estimates),
    [rows, bundled, erased, estimates],
  );
  const summary = useMemo(() => compareChecks(checks), [checks]);
  const folds = useMemo(
    () => ({ objects: heldAccounts(checks, "object"), sites: heldAccounts(checks, "site") }),
    [checks],
  );
  const visible = checks.filter(
    (c) => filter === "All" || c.rule === filter || (filter === "Examples" && c.development),
  );
  const [text, edit] = useState("A X Y = 1/2\nB X X = 1/2\nC Y 1/4 = 1/2");
  const [domain, set] = useState("1/2 1/3 1/4 1/6"),
    [error, noise] = useState("0.1");
  const study = useMemo(() => {
    try {
      return jointFractions(text, domain, Number(error));
    } catch (e) {
      return String(e);
    }
  }, [text, domain, error]);
  return (
    <>
      <h3>Predict stated totals</h3>
      <p>
        Each rule sees preceding quantities and face and commodity context. The test selects labelled
        totals, then hides the target amount and operator. Roll-up substitutes subtotals for their detail
        across faces. Carry includes the last subtotal on this face. Deficit also restarts after a
        standalone KI-RO.
      </p>
      <div className="lab-line">
        <label>
          <input type="checkbox" checked={erased} onChange={(e) => include(e.target.checked)} /> Include
          the erased 14 on HT127b (Younger)
        </label>
        <label>
          <input type="checkbox" checked={estimates} onChange={(e) => allow(e.target.checked)} /> Accept
          estimated fractions
        </label>
        <Export name="account-rules" data={{ erased, estimates, checks, summary, folds }} />
      </div>
      <Table
        headers={[
          "Rule",
          "Exact / tested",
          "Skipped",
          "Matched objects",
          "Exact / null mean",
          "Adjusted p",
        ]}
        rows={summary.map((s) => [
          s.rule,
          s.exact + " / " + s.scored,
          s.eligible - s.scored,
          s.objects,
          s.paired + " / " + s.expected.toFixed(2),
          s.adjusted?.toFixed(3) ?? "—",
        ])}
      />
      <p>
        HT122 and HT127 are worked examples, excluded above. The null permutes totals across distinct
        objects matched by site, input count band and commodity mixing. 199 draws, five-rule Bonferroni
        correction. Rare layouts can be untestable. A match does not establish an accounting convention.
      </p>
      <details>
        <summary>Withhold an object or a site</summary>
        <p>
          Choose the rule with the most exact matches on all other objects. Ties follow table order. All
          targets, including skipped cases, remain in the denominator.
        </p>
        {Object.entries(folds).map(([name, fold]) => (
          <article key={name}>
            <b>
              {name} · {fold.reduce((n, x) => n + x.exact, 0)} exact of{" "}
              {fold.reduce((n, x) => n + x.targets, 0)}
            </b>
            <Table
              headers={["Withheld", "Rule", "Exact", "Skipped", "Targets"]}
              rows={fold.map((c) => [
                c.key || "Unknown",
                c.rule ?? "No training data",
                c.exact,
                c.skipped,
                c.targets,
              ])}
            />
          </article>
        ))}
      </details>
      <label>
        Inspect predictions{" "}
        <select value={filter} onChange={(e) => choose(e.target.value)}>
          {["All", "Examples", ...rules].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <Table
        headers={["Target", "Rule", "Contributions", "Predicted", "Stated", "Gap", "Result"]}
        rows={visible.map((c) => [
          c.target + " " + c.term,
          c.rule,
          c.inputs.join(" · "),
          c.prediction ?? "—",
          c.stated ?? "—",
          c.residual ?? "—",
          [
            c.status,
            c.erasure && "erasure",
            c.estimate && "estimate",
            c.mixed && "mixed goods",
            c.development && "example",
          ]
            .filter(Boolean)
            .join(" · "),
        ])}
      />
      <h3>Shared fraction hypotheses</h3>
      <p>
        Start with the synthetic example or copy exact sections from this scope. F1_2 groups all
        conventional halves as one variable. Check that the signs really are comparable. Edit the object
        identifiers to group related equations. One inconsistent equation marks its entire object
        inconsistent.
      </p>
      <button onClick={() => edit(fractionExamples(rows, bundled))}>Use scoped sections</button>
      <label>
        Object and additive equation, one per line
        <textarea rows={5} value={text} onChange={(e) => edit(e.target.value)} />
      </label>
      <div className="lab-line">
        <label>
          Candidate fractions <input value={domain} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          Balance error{" "}
          <input
            type="number"
            step=".01"
            min=".01"
            max=".49"
            value={error}
            onChange={(e) => noise(e.target.value)}
          />
        </label>
      </div>
      {typeof study === "string" ? (
        <p role="status">{study}</p>
      ) : (
        <>
          <div className="lab-grid">
            <article>
              <b>Uniform prior over {study.cases.length} assignments</b>
              <Table
                headers={["Assignment", "Objects fit", "Posterior"]}
                rows={study.cases.map((c) => [
                  Object.entries(c.assignment)
                    .map(([k, v]) => k + " = " + v)
                    .join(", "),
                  c.matches,
                  pct(c.probability),
                ])}
              />
            </article>
            <article>
              <b>Leave one object out</b>
              <p>Posterior mass on assignments that exactly fit the withheld equations.</p>
              <Table
                headers={["Omitted object", "Mass"]}
                rows={study.heldOut.map((c) => [c.object, pct(c.probability)])}
              />
            </article>
          </div>
          <Export name="shared-fractions" data={{ text, domain, error, study }} />
        </>
      )}
    </>
  );
}
