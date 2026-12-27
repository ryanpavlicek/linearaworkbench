import { useState, useMemo, useEffect } from "react";
import { Export, json, Table, pct } from "./common";
import { falsify, lockStudy, protocol, repeatControls, unpaired } from "./validation";
import { comparisonData as data, languages, lexicalScreen, soundLaws } from "./history";
import type { Dictionary } from "./control";
import type { Inscription } from "../lib/types";
import { useWorkbench } from "../store/workbench";
import { isLexicalWord } from "../data/commodities";
import { getActivePhoneticMap } from "../lib/signKeys";
import { digest } from "../lib/workspace";

type Props = { rows: Inscription[]; bundled: boolean };
function BlindControls() {
  const [sets, put] = useState<Dictionary[]>([]),
    [message, say] = useState("");
  const names = ["Linear B", "Cypriot"];
  useEffect(() => {
    const ac = new AbortController();
    Promise.all(
      ["linearb", "cypriot"].map(async (name) => {
        const r = await fetch(import.meta.env.BASE_URL + "controls/" + name + ".json", {
          signal: ac.signal,
        });
        if (!r.ok) throw Error("Missing control dictionary.");
        return r.json();
      }),
    )
      .then((x) => {
        if (!ac.signal.aborted) put(x);
      })
      .catch((e) => {
        if (!ac.signal.aborted) say(String(e));
      });
    return () => ac.abort();
  }, []);
  const results = useMemo(
    () =>
      sets.flatMap((dict, i) =>
        [false, true].map((disjoint) => ({
          script: i ? "Cypriot" : "Linear B",
          dictionary: dict.source,
          licence: dict.licence,
          ...unpaired(dict, disjoint),
          repeated: repeatControls(dict, disjoint),
        })),
      ),
    [sets],
  );
  return (
    <>
      <h3>Unpaired known-script controls</h3>
      <p>
        The estimator receives sign sequences and an unordered inventory of sound sequences. It matches
        occurrence profiles by word length and position. Tied assignments abstain. The test holds back
        whole lemma groups. Shared vocabulary is an optimistic control. Separate vocabulary also
        withholds the reference lemmas from the source.
      </p>
      {results.length ? (
        <>
          <Table
            headers={[
              "Script",
              "Vocabulary",
              "Sign hits",
              "Coverage",
              "Majority hits",
              "Whole words",
              "20 splits · words",
            ]}
            rows={results.map((r) => [
              r.script,
              r.disjoint ? "Separate" : "Shared",
              r.correct + " / " + r.positions,
              pct(r.covered / r.positions),
              r.baseline,
              r.exact + " / " + r.held,
              r.repeated.exact + " / " + r.repeated.held,
            ])}
          />
          <p>
            Seed {protocol.seed}. The 20 splits reuse observations and measure sensitivity. They are not
            independent samples.
          </p>
          {results.map((r) => (
            <details key={r.script + String(r.disjoint)}>
              <summary>
                {r.script} · {r.disjoint ? "separate" : "shared"} · {r.source} forms / {r.reference}{" "}
                references
              </summary>
              <p>
                {r.licence} · Sign hits against permuted assignments, unadjusted tail {r.tail.toFixed(3)}
              </p>
              <Table
                headers={["Withheld form", "Predicted", "Observed"]}
                rows={r.predictions.map((p) => [
                  p.word,
                  p.guess.map((x) => x ?? "—").join(" "),
                  p.truth.join(" "),
                ])}
              />
            </details>
          ))}
          <Export name="unpaired-controls" data={results} />
        </>
      ) : (
        <p role="status">{message || "Reading local controls…"}</p>
      )}
      <small>See Controls for the paired {names.join(" and ")} baselines.</small>
    </>
  );
}

function Challenge({ rows, bundled }: Props) {
  const [terms, edit] = useState(protocol.family.join(", "));
  const [plan, freeze] = useState<ReturnType<typeof lockStudy> | null>(null);
  const [run, reveal] = useState(false),
    [error, warn] = useState("");
  const prepare = () => lockStudy(rows, bundled, terms.split(","));
  const valid = useMemo(
    () => plan && plan.lock === lockStudy(rows, bundled, plan.family).lock,
    [plan, rows, bundled],
  );
  const report = useMemo(
    () => (plan && valid && run ? falsify(rows, plan) : null),
    [rows, plan, run, valid],
  );
  return (
    <>
      <h3>Try to refute a total-marker claim</h3>
      <p>
        Claim one is that every marked final amount equals the sum of the preceding amounts on that face.
        Claim two is that the marker is enriched on exact balances. The first eligible face per object is
        chosen before revealing markers. HT122, HT127, explicit gaps and approximate quantities are
        excluded.
      </p>
      <label>
        Marker family{" "}
        <input
          value={terms}
          maxLength={500}
          onChange={(e) => {
            edit(e.target.value);
            freeze(null);
            reveal(false);
          }}
        />
      </label>
      <div className="lab-line">
        <button
          onClick={() => {
            try {
              freeze(prepare());
              warn("");
              reveal(false);
            } catch (e) {
              warn(String(e));
            }
          }}
        >
          Freeze validation plan
        </button>
        <label>
          Reopen plan{" "}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                if (f.size > 500000) throw Error("Unexpected size.");
                const p = JSON.parse(await f.text());
                if (digest(lockStudy(rows, bundled, p.family)) !== digest(p))
                  throw Error("Plan or scope differs.");
                edit(p.family.join(", "));
                freeze(p);
                reveal(false);
                warn("");
              } catch (err) {
                warn(String(err));
              }
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {plan &&
        (valid ? (
          <>
            <div className="lab-line">
              <button onClick={() => json("frozen-plan", plan)}>Save frozen plan</button>
              <button onClick={() => reveal(true)}>Reveal evidence</button>
              <code>{plan.lock.slice(0, 16)}</code>
            </div>
          </>
        ) : (
          <p>Scope changed. Freeze a new plan.</p>
        ))}
      {report && (
        <>
          <p>
            {report.observations.length} eligible objects · 199 permutations within site and input count
            band · Holm correction across all submitted markers · minimum five observations for an
            association test.
          </p>
          <Table
            headers={["Term", "Exact / eligible", "Universal claim", "Enrichment", "Adjusted p"]}
            rows={report.results.map((r) => [
              r.term,
              r.exact + " / " + r.eligible,
              r.universal,
              r.association,
              r.adjusted.toFixed(3),
            ])}
          />
          <h4>Counterexamples</h4>
          <Table
            headers={["Marker", "Object", "Face and line", "Predicted", "Stated"]}
            rows={report.results.flatMap((r) =>
              r.failures.map((c) => [r.term, c.object, c.id + " #" + c.line, c.predicted, c.stated]),
            )}
          />
          <p>
            This test addresses a strict arithmetic rule. Exceptions can include mixed commodities or
            losses. Freezing a local file cannot guarantee prospective registration.
          </p>
          <Export name="marker-challenge" data={report} />
        </>
      )}
    </>
  );
}

function History({ rows }: Props) {
  const [source, from] = useState("173"),
    [target, to] = useState("110"),
    [stem, restrict] = useState(false);
  const [show, inspect] = useState("80");
  const choices = Object.entries(languages).map(([id, name]) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));
  const hypothesis = useWorkbench((s) => s.hypothesis);
  const [snapshot, save] = useState<{
    rows: Inscription[];
    hypothesis: typeof hypothesis;
    data: ReturnType<typeof lexicalScreen>;
  } | null>(null);
  const [error, warn] = useState("");
  const screen = snapshot?.rows === rows && snapshot.hypothesis === hypothesis ? snapshot.data : null;
  const study = useMemo(
    () => (source === target ? null : soundLaws(source, target, stem)),
    [source, target, stem],
  );
  return (
    <>
      <h3>Historical sound correspondences</h3>
      <p>
        {data.credit} <a href={data.doi}>Dataset DOI</a> · <a href={data.source}>CLDF sources</a> ·{" "}
        <a href={data.licence}>CC BY 4.0</a>
      </p>
      <details>
        <summary>Inspect {data.entries.length} attributed reference forms</summary>
        <label>
          Language{" "}
          <select value={show} onChange={(e) => inspect(e.target.value)}>
            {choices}
          </select>
        </label>
        <Table
          headers={["Source ID", "Form", "Meaning", "Segments", "Flags", "Expert sets"]}
          rows={data.entries
            .filter((e) => e.language === show)
            .map((e) => [
              e.id,
              e.form,
              e.meaning,
              e.segments.join(" "),
              e.flags.join(", "),
              e.judgments.map((g) => g.set + (g.doubt ? "?" : "")).join(", "),
            ])}
        />
      </details>
      <p>
        Withhold one meaning. Predict its first and last segments using recurring correspondences from
        other expert-linked cognates. Require two supporting meanings and a unique most frequent match.
        These are comparisons of known languages. Choose the direction with chronology in mind. The test
        does not establish ancestry.
      </p>
      <div className="lab-line">
        <label>
          Source variety{" "}
          <select value={source} onChange={(e) => from(e.target.value)}>
            {choices}
          </select>
        </label>
        <label>
          Target variety{" "}
          <select value={target} onChange={(e) => to(e.target.value)}>
            {choices}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={stem} onChange={(e) => restrict(e.target.checked)} /> Stems
          ending in a hyphen only
        </label>
      </div>
      {study ? (
        <>
          <p>
            {study.pairs} cognate pairs ·{" "}
            {study.phones ? "published segmentation" : "transliteration proxy only"} · {study.correct}{" "}
            correct of {study.predictions.length} attempted / {study.pairs * 2} possible ·{" "}
            {study.predictions.length
              ? "shuffle tail " + study.tail.toFixed(3)
              : "insufficient repeated evidence"}
          </p>
          <Table
            headers={["Meaning", "Position", "Source", "Prediction", "Observed", "Other meanings"]}
            rows={study.predictions.map((p) => [
              p.meaning,
              p.edge,
              p.sourceSound,
              p.predicted,
              p.observed,
              p.witnesses.join(", "),
            ])}
          />
          <Export name="historical-test" data={{ doi: data.doi, study }} />
        </>
      ) : (
        <p>Choose two different varieties.</p>
      )}
      <h3>Challenge the active readings</h3>
      <p>
        Count exact normalized spelling overlaps of at least three letters with each reference
        vocabulary. Use the active reading overrides and only simple vowel or consonant–vowel mappings.
        Each draw permutes onsets and vowels across the whole corpus and repeats all seven searches.
        Similar spelling alone provides no semantic or genealogical identification.
      </p>
      <button
        onClick={() => {
          try {
            save({
              rows,
              hypothesis,
              data: lexicalScreen(
                rows.flatMap((r) => r.words.filter(isLexicalWord)),
                { ...getActivePhoneticMap(), ...hypothesis },
              ),
            });
            warn("");
          } catch (e) {
            save(null);
            warn(String(e));
          }
        }}
      >
        Run seven vocabulary tests
      </button>
      {error && <p role="status">{error}</p>}
      {screen && (
        <>
          <p>
            {screen.eligible} eligible word types · {protocol.draws} draws · Holm correction
          </p>
          <Table
            headers={["Vocabulary", "Matching types", "Adjusted p", "Screen"]}
            rows={screen.results.map((r) => [
              languages[r.language],
              r.observed,
              r.adjusted.toFixed(3),
              r.adjusted <= 0.05 ? "Inspect" : "Unsupported",
            ])}
          />
          <details>
            <summary>Inspect overlaps</summary>
            <Table
              headers={["Input", "Source", "Comparison", "Meaning"]}
              rows={screen.matches.map((m) => [m.word, m.id, m.form, m.meaning])}
            />
          </details>
          <Export name="seven-vocabularies" data={{ doi: data.doi, screen }} />
        </>
      )}
    </>
  );
}
export default function ValidationLab(props: Props) {
  return (
    <>
      <Challenge {...props} />
      <BlindControls />
      <History {...props} />
    </>
  );
}
