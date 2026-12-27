import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookmarkPlus } from "lucide-react";
import {whenCommitted} from "../lib/persistence";
import {studyContext, useWorkbench } from "../store/workbench";
import type { ModuleId } from "../lib/types";
import { useFloatingPosition } from "../lib/popover";

interface Props {
  module: ModuleId;
  moduleLabel: string;
  /** Pre-filled, editable title for the finding. */
  defaultTitle: string;
  /** Human-readable snapshot of the current result (shown + stored). */
  summary: string;
  /** Optional JSON-serializable data the module can use to restore the view. */
  payload?: unknown;
  /**
   * Just-in-time payload builder. Called at save time (sync or async). When
   * present, its return value is used instead of `payload` — useful when the
   * payload depends on live DOM (e.g. an SVG snapshot).
   */
  payloadFn?: () => unknown | Promise<unknown>;
  /**
   * Optional just-in-time builder for a *report-renderable* representation of
   * the current result (HTML + optional Markdown). When provided, the research
   * report renders this in place of the bare summary text, so the report shows
   * the full table / list / visual the user saw at save time — not just the
   * one-line summary.
   */
  reportFn?: () =>
    | { html: string; markdown?: string }
    | Promise<{ html: string; markdown?: string }>;
  disabled?: boolean;
  label?: string;
}

/**
 * Drop-in "save this result" control for any analysis module. Opens a compact
 * Floating UI popover (editable title + optional note + a preview of the
 * summary) and writes a Finding to the store.
 */
export function SaveFindingButton({
  module,
  moduleLabel,
  defaultTitle,
  summary,
  payload,
  payloadFn,
  reportFn,
  disabled,
  label = "Save to findings",
}: Props) {
  const addFinding = useWorkbench((s) => s.addFinding);
  const toast = useWorkbench((s) => s.toast_show);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(defaultTitle);
  const [notes, setNotes] = useState("");
  const ref = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const pos = useFloatingPosition(open, triggerRef, popoverRef, {
    placement: "bottom-end",
    gap: 6,
  });

  // Re-seed the title from the current view whenever the popover is closed.
  useEffect(() => {
    if (!open) setName(defaultTitle);
  }, [defaultTitle, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    inputRef.current?.select();
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !popoverRef.current?.contains(t))
        setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function save() {
    const t = name.trim() || defaultTitle;
    setBusy(true);
    try {
      const state=useWorkbench.getState();
      const before=studyContext(state,module,payload);
      const resolvedPayload=payloadFn?await payloadFn():payload;
      const report=reportFn?await reportFn():undefined;
      const after=useWorkbench.getState();
      if(after.activeModule!==state.activeModule||after.moduleIntent!==state.moduleIntent||
         JSON.stringify(before)!==JSON.stringify(studyContext(after,module,payload))) {
        toast("Inputs changed while the result was being captured. Review the result and try again.","error");
        return;
      }
      addFinding({
        module,
        moduleLabel,
        title: t,
        summary,
        payload: resolvedPayload,
        report,
        notes: notes.trim() || undefined,
      });
      if(!await whenCommitted()){toast("Finding has unsent edits. Review the recovery copy.","error");return}
      toast(`Saved “${t}” to findings`);
      setNotes("");
      setOpen(false);
    } catch {
      toast("Could not capture this result. Please retry.","error");
    } finally {
      setBusy(false);
    }
  }

  const cleanLabel = label.replace(/^💾\s*/, "");

  return (
    <span className="inline-annot" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-sm"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        title="Save this result to your findings — tracked, exportable, and added to the research report"
      >
        <BookmarkPlus size={13} aria-hidden="true" />
        <span>{cleanLabel}</span>
      </button>
      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="popover-surface"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: 320,
              padding: 12,
              zIndex: 1000,
              visibility: pos.ready ? "visible" : "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="popover-heading">Save finding · {moduleLabel}</div>
            <input
              ref={inputRef}
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Title"
              style={{ width: "100%", fontSize: 12 }}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
              }}
            />
            <div
              style={{
                fontSize: 11,
                margin: "8px 0",
                whiteSpace: "pre-wrap",
                maxHeight: 90,
                overflowY: "auto",
                background: "var(--surface-1)",
                border: "1px solid var(--border)",
                borderRadius: 5,
                padding: 8,
                color: "var(--text-dim)",
              }}
            >
              {summary}
            </div>
            <textarea
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)…"
              rows={2}
              style={{
                width: "100%",
                resize: "vertical",
                fontFamily: "var(--serif)",
                fontSize: 12.5,
              }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: 10,
              }}
            >
              <button
                type="button"
                className="btn btn-sm"
                onClick={save}
                disabled={busy}
              >
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
