import {whenCommitted} from "../lib/persistence";
import { useEffect, useRef, useState } from "react";
import type { Confidence, MatchResult } from "../lib/types";
import { languageLabel } from "../data/languages";
import { annotationFor, useWorkbench } from "../store/workbench";

export interface ComparisonCandidate {
  target: string;
  match: Pick<MatchResult, "word" | "meaning" | "lang" | "dist">;
  method: string;
}

// A distance is a property of two forms. Only a researcher can judge a meaning.
export function ReviewComparison({ candidate, close }: {
  candidate: ComparisonCandidate; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { match, method } = candidate;
  const target = { kind: "word" as const, value: candidate.target };
  const existing = useWorkbench(s => annotationFor(s.annotations, target));
  const [confidence, setConfidence] = useState<Confidence | "">("");
  const [replace, setReplace] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal?.();
    return () => el?.close?.();
  }, []);
  const note = `Comparison with ${languageLabel(match.lang)} “${match.word}” (${match.meaning}), ${((1-match.dist)*100).toFixed(0)}% phonetic similarity. ${method}`;
  async function commit(append: boolean) {
    const s = useWorkbench.getState();
    if (existing !== annotationFor(s.annotations, target)) return;
    const notes = [existing?.notes, note].filter(Boolean).join("\n");
    if (append && existing) s.upsertAnnotation(target, { notes });
    else if (confidence && (!existing || replace)) {
      s.upsertAnnotation(target, { proposedMeaning: match.meaning, confidence, notes });
    } else return;
    close();
    if(!await whenCommitted())s.toast_show("Comparison has unsent edits. Keep a recovery copy.","error");
  }
  return (
    <dialog className="card comparison-review" aria-label="Review comparison" ref={dialog} onCancel={close}>
      <h3>Review comparison for {target.value}</h3>
      <p>{note}</p>
      <p>Sound similarity alone cannot establish meaning. Choose confidence from your other evidence.</p>
      {existing && <>
        <p>Current proposal · {existing.proposedMeaning || "No gloss"} ({existing.confidence})</p>
        <button className="btn" onClick={() => commit(true)}>Append evidence only</button>
        <label><input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} />
          Replace the proposed meaning and keep existing notes</label>
      </>}
      <label>Confidence in “{match.meaning}”{" "}
        <select className="select" value={confidence} onChange={e => setConfidence(e.target.value as Confidence)}>
          <option value="">Choose confidence…</option>
          <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
        </select>
      </label>
      <div className="toolbar">
        <button className="btn" disabled={!confidence || (!!existing && !replace)} onClick={() => commit(false)}>Save proposal</button>
        <button className="btn btn-outline" onClick={close}>Cancel</button>
      </div>
    </dialog>
  );
}
