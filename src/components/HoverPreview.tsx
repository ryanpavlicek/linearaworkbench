import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useWorkbench } from "../store/workbench";
import { wordToPhonetic } from "../lib/algorithms";
import { normalizeSignLabel } from "../lib/helpers";
import { useFloatingPosition } from "../lib/popover";

interface Props {
  kind: "word" | "inscription";
  value: string;
  children: ReactNode;
  delay?: number;
}

const HOVER_DELAY = 300;

// Lightweight hover tooltip-card for words and inscriptions. Uses Floating UI
// via portal so cards escape table overflow clipping and flip cleanly away
// from all viewport edges.
export function HoverPreview({
  kind,
  value,
  children,
  delay = HOVER_DELAY,
}: Props) {
  const enabled = useWorkbench((s) => s.settings.hoverPreviews);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const pos = useFloatingPosition(open, wrapRef, cardRef, {
    placement: "bottom-start",
    gap: 6,
  });

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function onEnter() {
    if (!enabled) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (wrapRef.current) setOpen(true);
    }, delay);
  }
  function onLeave() {
    if (timer.current) clearTimeout(timer.current);
    setOpen(false);
  }

  return (
    <span
      ref={wrapRef}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      style={{ display: "inline" }}
    >
      {children}
      {open &&
        createPortal(
          <div
            ref={cardRef}
            className="popover-surface"
            style={{
              position: "fixed",
              left: pos.left,
              top: pos.top,
              zIndex: 200,
              width: 288,
              padding: 12,
              pointerEvents: "none",
              font: "12px var(--sans)",
              visibility: pos.ready ? "visible" : "hidden",
            }}
          >
            {kind === "word" ? (
              <WordPreviewBody word={value} />
            ) : (
              <InscriptionPreviewBody id={value} />
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}

function WordPreviewBody({ word }: { word: string }) {
  const entry = useWorkbench((s) => s.corpus.wordIndex.get(word));
  const byId = useWorkbench((s) => s.corpus.byId);
  const hypothesis = useWorkbench((s) => s.hypothesis);
  const signsByLabel = useWorkbench((s) => s.corpus.signsByLabel);
  if (!entry) {
    return <div className="dim">No data for {word}</div>;
  }
  const phonetic = wordToPhonetic(word, hypothesis);
  const glyphs = word
    .split("-")
    .map((p) => signsByLabel.get(normalizeSignLabel(p))?.glyph ?? "")
    .join("");
  const cooc = new Map<string, number>();
  for (const id of entry.inscriptionIds.slice(0, 50)) {
    const ins = byId.get(id);
    if (!ins) continue;
    for (const w of ins.words) {
      if (w === word || !w.includes("-")) continue;
      cooc.set(w, (cooc.get(w) ?? 0) + 1);
    }
  }
  const top = [...cooc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

  return (
    <>
      {glyphs && (
        <div
          style={{
            fontFamily: "var(--glyph)",
            fontSize: 24,
            marginBottom: 4,
            color: "var(--text)",
            lineHeight: 1.2,
          }}
        >
          {glyphs}
        </div>
      )}
      <div style={{ fontWeight: 600, marginBottom: 2, fontFamily: "var(--mono)" }}>
        {word}
      </div>
      <div className="dim" style={{ fontSize: 11, marginBottom: 6 }}>
        /{phonetic}/ · ×{entry.count} · {entry.sites.size} site
        {entry.sites.size === 1 ? "" : "s"}
      </div>
      {top.length > 0 && (
        <>
          <div className="popover-heading" style={{ marginBottom: 3, fontSize: 9 }}>
            Top co-occurrences
          </div>
          <div className="dim" style={{ fontFamily: "var(--mono)", fontSize: 11 }}>
            {top.map(([w, c]) => `${w} ×${c}`).join(" · ")}
          </div>
        </>
      )}
    </>
  );
}

function InscriptionPreviewBody({ id }: { id: string }) {
  const ins = useWorkbench((s) => s.corpus.byId.get(id));
  if (!ins) return <div className="dim">No data for {id}</div>;
  return (
    <>
      {ins.glyphs && (
        <div
          style={{
            fontFamily: "var(--glyph)",
            fontSize: 19,
            marginBottom: 6,
            color: "var(--text)",
            whiteSpace: "pre-wrap",
            maxHeight: 80,
            overflow: "hidden",
            lineHeight: 1.35,
          }}
        >
          {ins.glyphs}
        </div>
      )}
      <div style={{ fontWeight: 600, marginBottom: 2, fontFamily: "var(--mono)" }}>
        {ins.id}
      </div>
      <div className="dim" style={{ fontSize: 11 }}>
        {ins.site}
        {ins.context && ` · ${ins.context}`}
        {ins.scribe && ` · ${ins.scribe}`}
      </div>
      <div className="dim" style={{ fontSize: 11, marginTop: 4 }}>
        {ins.words.filter((w) => w.includes("-")).length} multi-sign words ·{" "}
        {ins.support || "unknown support"}
      </div>
    </>
  );
}
