import { useEffect, useMemo, useRef, useState } from "react";
import {
  agreement,
  checkReport,
  packet,
  palaeography,
  side,
  trace,
  validatePacket,
  type Answer,
  type Case,
  type Packet,
  type Report,
} from "./palaeography";
import type { Inscription } from "../lib/types";
import { validate } from "./review";
import { json, pct, Table } from "./common";

function Preview({ pixels, overlay = false }: { pixels: number[]; overlay?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const buf = ctx.createImageData(side, side),
      shape = overlay ? new Set(trace(pixels).points) : null;
    pixels.forEach((v, i) => buf.data.set(shape?.has(i) ? [225, 60, 5, 255] : [v, v, v, 255], i * 4));
    ctx.putImageData(buf, 0, 0);
  }, [pixels, overlay]);
  return (
    <canvas
      width={side}
      height={side}
      ref={ref}
      aria-label={overlay ? "Extracted stroke skeleton" : "Unlabelled sign"}
      style={{ width: "9rem", cursor: "default", imageRendering: "pixelated" }}
    />
  );
}
export function TracePreview({ pixels }: { pixels: number[] }) {
  const shape = useMemo(() => trace(pixels), [pixels]);
  return (
    <>
      <div className="lab-line">
        <Preview pixels={pixels} />
        <Preview pixels={pixels} overlay />
      </div>
      <p>
        {shape.points.length} centreline pixels · {shape.ends} endpoints · {shape.branches} junction
        pixels · {pct(shape.density)} ink. Check the mask for cracks and boundaries.
      </p>
    </>
  );
}
function Intake({ title, apply }: { title: string; apply: (x: unknown) => void }) {
  const [error, set] = useState("");
  return (
    <label>
      {title}{" "}
      <input
        type="file"
        accept=".json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            if (f.size > 4000000) throw Error("Maximum file size 4 MB.");
            apply(JSON.parse(await f.text()));
            set("");
          } catch (err) {
            set(String(err));
          }
        }}
      />
      {error && <span role="alert">{error}</span>}
    </label>
  );
}

function Reviewer({ p }: { p: Packet }) {
  const [answers, save] = useState<Answer[]>(() =>
    p.items.map((i) => ({ code: i.code, reading: "", confidence: 0.5, notes: "" })),
  );
  const [reviewer, name] = useState("");
  const [index, select] = useState(0);
  const item = answers[index];
  const update = (fields: Partial<Answer>) =>
    save(answers.map((a) => (a.code === item.code ? { ...a, ...fields } : a)));
  return (
    <article>
      <h4>
        Independent response · {index + 1} / {p.items.length}
      </h4>
      <label>
        Reviewer ID <input maxLength={100} value={reviewer} onChange={(e) => name(e.target.value)} />
      </label>
      <Preview pixels={p.items[index].pixels} />
      <label>
        Blind sign label or ? to abstain{" "}
        <input
          maxLength={100}
          value={item.reading}
          onChange={(e) => update({ reading: e.target.value })}
        />
      </label>
      <label>
        Confidence {item.confidence.toFixed(2)}{" "}
        <input
          type="range"
          min="0"
          max="1"
          step=".05"
          value={item.confidence}
          onChange={(e) => update({ confidence: Number(e.target.value) })}
        />
      </label>
      <label>
        Reviewer notes
        <textarea
          maxLength={2000}
          value={item.notes}
          onChange={(e) => update({ notes: e.target.value })}
        />
      </label>
      <div className="lab-line">
        <button disabled={!index} onClick={() => select(index - 1)}>
          Previous crop
        </button>
        <button disabled={index === answers.length - 1} onClick={() => select(index + 1)}>
          Next crop
        </button>
        <button
          disabled={!reviewer.trim() || answers.some((a) => !a.reading.trim())}
          onClick={() =>
            json(
              "blind-response",
              checkReport(p, { kind: "blind-report-1", batch: p.batch, reviewer, answers }),
            )
          }
        >
          Export response
        </button>
      </div>
    </article>
  );
}
function Coordinator({ cases, bundled, edition }: { cases: Case[]; bundled: boolean; edition: string }) {
  const p = useMemo(() => packet(cases), [cases]);
  const [damage, trim] = useState(false),
    [hand, exclude] = useState(false);
  const [reviews, put] = useState<(Report | null)[]>([null, null]);
  const [who, identify] = useState("");
  const [decisions, decide] = useState<
    Record<string, { reading: string; reason: string; confidence: number }>
  >({});
  const [a, b] = reviews;
  const result = a && b ? agreement(p, a, b) : null;
  const computed = useMemo(
    () => palaeography(cases, bundled, damage, hand),
    [cases, bundled, damage, hand],
  );
  const eligible = computed.filter((c) => c.correct !== null);
  const proposals = cases.map(({ code, record }) => ({
    ...record,
    code,
    reading: decisions[code]?.reading.trim() ?? "",
    probability: decisions[code]?.reading.trim() === "?" ? 0 : (decisions[code]?.confidence ?? 0.5),
    source: who.trim(),
    notes: decisions[code]?.reason.trim() ?? "",
  }));
  return (
    <>
      <h4>Stroke comparisons</h4>
      <p>
        Symmetric distance in pixels after translation. Matches exclude the same object. The crop labels
        are provisional. Every object contributes at most one neighbour. Background, damage and tracing
        style affect the result.
      </p>
      <div className="lab-line">
        <label>
          <input type="checkbox" checked={damage} onChange={(e) => trim(e.target.checked)} /> Trim the
          worst 15% of distances
        </label>
        <label>
          <input type="checkbox" checked={hand} onChange={(e) => exclude(e.target.checked)} /> Require
          different known hands
        </label>
      </div>
      <p>
        {eligible.filter((c) => c.correct).length} nearest labels agree · {eligible.length} eligible of{" "}
        {cases.length}
      </p>
      <Table
        headers={["Object", "Label", "Hand", "Ends / junctions", "Closest other object", "Distance"]}
        rows={computed.map((c) => [
          c.object,
          c.reading + " " + c.variant,
          c.hand || "—",
          c.ends + " / " + c.branches,
          c.best ? c.best.object + " · " + c.best.reading : "—",
          c.best?.distance.toFixed(2) ?? "—",
        ])}
      />
      <details>
        <summary>Within-sign variation by hand and variant</summary>
        <p>
          One row per pair of crops of the same proposed sign across objects. These pairs can share
          witnesses. Similarity does not assign a scribe.
        </p>
        <Table
          headers={["Sign", "Objects", "Hands", "Variants", "Distance"]}
          rows={computed.flatMap((c) =>
            c.sameLabel.map((m) => [
              c.reading,
              c.object + " / " + m.object,
              (c.hand || "—") + " / " + (m.hand || "—"),
              (c.variant || "—") + " / " + (m.variant || "—"),
              m.distance.toFixed(2),
            ]),
          )}
        />
      </details>
      <div className="lab-line">
        <button
          onClick={() => json("private-key-" + p.batch.slice(0, 8), { edition, cases, batch: p.batch })}
        >
          Save private crop key
        </button>
        <button onClick={() => json("blind-crops", p)}>Export blind pack</button>
        <button
          onClick={() => json("stroke-distances", { edition, batch: p.batch, damage, hand, computed })}
        >
          Export distances
        </button>
      </div>
      <p>
        Keep the key private. Use the same pack for two independent reviewers. The pack contains cropped
        pixels, random IDs and a checksum. Share only where rights permit. Reviewer identities are
        self-reported.
      </p>
      <div className="lab-grid">
        {reviews.map((r, i) => (
          <article key={i}>
            <Intake
              title={"Response " + (i + 1)}
              apply={(x) => {
                const report = checkReport(p, x as Report);
                if (reviews[1 - i]) agreement(p, report, reviews[1 - i]!);
                put(reviews.map((old, k) => (i === k ? report : old)));
                decide({});
              }}
            />
            {r?.reviewer}
          </article>
        ))}
      </div>
      {result && (
        <>
          <p>
            {result.matches} of {result.n} agree · {result.abstained} abstentions · Cohen’s κ{" "}
            {result.kappa?.toFixed(3) ?? "undefined"}
          </p>
          <label>
            Adjudicator ID{" "}
            <input maxLength={100} value={who} onChange={(e) => identify(e.target.value)} />
          </label>
          {result.pairs.map(({ code, x, y }, i) => {
            const rec = cases[i].record,
              d = decisions[code] ?? { reading: "", reason: "", confidence: 0.5 };
            return (
              <article key={code}>
                <b>
                  {rec.id} · {[rec.line, rec.token, rec.position].join(".")}
                </b>
                <Preview pixels={cases[i].pixels} />
                {[x, y].map((r, k) => (
                  <p key={k}>
                    {reviews[k]?.reviewer} · {r.reading} ({pct(r.confidence)}) {r.notes}
                  </p>
                ))}
                <label>
                  Decision or ?{" "}
                  <input
                    maxLength={100}
                    value={d.reading}
                    onChange={(e) => decide({ ...decisions, [code]: { ...d, reading: e.target.value } })}
                  />
                </label>
                <label>
                  Adjudicator confidence {pct(d.confidence)}{" "}
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step=".05"
                    value={d.confidence}
                    onChange={(e) =>
                      decide({ ...decisions, [code]: { ...d, confidence: Number(e.target.value) } })
                    }
                  />
                </label>
                <label>
                  Rationale{" "}
                  <input
                    maxLength={2000}
                    value={d.reason}
                    onChange={(e) => decide({ ...decisions, [code]: { ...d, reason: e.target.value } })}
                  />
                </label>
              </article>
            );
          })}
          <button
            disabled={
              !who.trim() ||
              reviews.some((r) => r?.reviewer.trim().toLowerCase() === who.trim().toLowerCase()) ||
              proposals.some((p) => !p.reading || !p.notes)
            }
            onClick={() =>
              json("adjudication", {
                edition,
                batch: p.batch,
                coordinates: cases.map(({ code, record: { id, line, token, position } }) => ({
                  code,
                  id,
                  line,
                  token,
                  position,
                })),
                reviews,
                result,
                adjudicator: who,
                decisions,
                proposals: proposals.filter((v) => v.reading !== "?"),
              })
            }
          >
            Export adjudication and accepted proposals
          </button>
        </>
      )}
    </>
  );
}
export default function BlindLab({
  cases,
  replace,
  rows,
  bundled,
  edition,
}: {
  cases: Case[];
  replace: (v: Case[]) => void;
  rows: Inscription[];
  bundled: boolean;
  edition: string;
}) {
  const [incoming, set] = useState<Packet | null>(null);
  return (
    <details>
      <summary>Blind review and palaeography · {cases.length} queued</summary>
      <p>
        Use a separate session to read an unlabelled pack. Avoid opening source records before recording
        your response. Work here is in memory. Export before leaving this tab, changing the batch or
        reloading.
      </p>
      <Intake title="Open blind pack" apply={(x) => set(validatePacket(x as Packet))} />
      {incoming && <Reviewer key={incoming.batch} p={incoming} />}
      <h4>Coordinator workspace</h4>
      <Intake
        title="Restore private crop key"
        apply={(x) => {
          const data = x as { edition: string; cases: Case[]; batch: string };
          if (
            data.edition !== edition ||
            !Array.isArray(data.cases) ||
            !data.cases.length ||
            data.cases.length > 60
          )
            throw Error("Wrong edition or batch size.");
          validate(
            data.cases.map((c) => c.record),
            rows,
          );
          const restored = data.cases.map((c) => ({
            ...c,
            hand: rows.find((r) => r.id === c.record.id)!.scribe,
          }));
          if (validatePacket(packet(restored)).batch !== data.batch) throw Error("Changed batch.");
          if (!cases.length || window.confirm("Replace the in-memory batch and responses?"))
            replace(restored);
        }}
      />
      {cases.length > 0 ? (
        <>
          <Coordinator key={packet(cases).batch} cases={cases} edition={edition} bundled={bundled} />
          <button
            onClick={() => {
              if (window.confirm("Clear this in-memory batch and responses?")) replace([]);
            }}
          >
            Clear review batch
          </button>
        </>
      ) : (
        <p>Mark a sign, supply a source and add the crop to a batch below.</p>
      )}
    </details>
  );
}
