import { useEffect, useMemo, useRef, useState } from "react";
import {
  Layers,
  MapPin,
  ScrollText,
  Search,
  Shuffle,
  Type,
} from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { useFocusTrap } from "../lib/useFocusTrap";
import { MODULE_GROUPS } from "../modules/registry";
import type { ModuleId } from "../lib/types";

interface FlatModule {
  id: ModuleId;
  name: string;
  group: string;
  keywords?: string;
}

const ALL: FlatModule[] = MODULE_GROUPS.flatMap((g) =>
  g.items.map((i) => ({
    id: i.id,
    name: i.name,
    group: g.group,
    keywords: i.keywords,
  })),
);

// One palette result: a module to open, or a corpus entity to jump to —
// an inscription (opens its detail), a word (opens its detail), or a site
// (becomes the global scope).
type PaletteResult =
  | { kind: "module"; module: FlatModule; name: string; tag: string }
  | { kind: "inscription" | "word" | "site"; value: string; name: string; tag: string }
  | { kind: "command"; command: "random"; name: string; tag: string };

// Fuzzy-ish matching for modules: substring + initials, ranked so prefix
// matches come first.
function score(query: string, m: FlatModule): number | null {
  const q = query.toLowerCase();
  const name = m.name.toLowerCase();
  const group = m.group.toLowerCase();
  if (!q) return 0;
  if (name.startsWith(q)) return 100;
  if (name.includes(q)) return 60;
  // initials, e.g. "cc" → "Co-occurrence" / "sc" → "Sign Concordance"
  const initials = m.name
    .split(/[\s()/-]+/)
    .map((w) => w[0]?.toLowerCase() ?? "")
    .join("");
  if (initials.startsWith(q)) return 50;
  if (m.keywords?.toLowerCase().includes(q)) return 40;
  if (group.includes(q)) return 30;
  return null;
}

// Cap per category so the corpus (1,721 ids, thousands of words) can't
// swamp the list; exact matches always surface first.
function matchKeys(
  keys: Iterable<string>,
  q: string,
  cap: number,
): string[] {
  const exact: string[] = [];
  const partial: string[] = [];
  for (const k of keys) {
    const K = k.toUpperCase();
    if (K === q) exact.push(k);
    else if (K.includes(q)) {
      if (partial.length < cap) partial.push(k);
    }
    if (exact.length + partial.length >= cap && exact.length > 0) break;
  }
  return [...exact, ...partial].slice(0, cap);
}

function ResultIcon({ kind }: { kind: PaletteResult["kind"] }) {
  const props = { size: 14, className: "cmd-row-icon", "aria-hidden": true as const };
  if (kind === "inscription") return <ScrollText {...props} />;
  if (kind === "word") return <Type {...props} />;
  if (kind === "site") return <MapPin {...props} />;
  if (kind === "command") return <Shuffle {...props} />;
  return <Layers {...props} />;
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const setActive = useWorkbench((s) => s.setActiveModule);
  const showInscription = useWorkbench((s) => s.showInscription);
  const showWord = useWorkbench((s) => s.showWord);
  const setScope = useWorkbench((s) => s.setScope);
  const corpus = useWorkbench((s) => s.corpus);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useFocusTrap(open, boxRef);

  useEffect(() => {
    if (open) {
      setQuery("");
      setHighlight(0);
    }
  }, [open]);

  const results = useMemo<PaletteResult[]>(() => {
    const scored: { m: FlatModule; s: number }[] = [];
    for (const m of ALL) {
      const s = score(query, m);
      if (s !== null) scored.push({ m, s });
    }
    scored.sort((a, b) => b.s - a.s || a.m.name.localeCompare(b.m.name));
    const out: PaletteResult[] = scored.map((x) => ({
      kind: "module",
      module: x.m,
      name: x.m.name,
      tag: x.m.group,
    }));
    // "Surprise me" for explorers — listed when idle or when typed for.
    if (!query.trim() || "random tablet".includes(query.trim().toLowerCase())) {
      out.push({
        kind: "command",
        command: "random",
        name: "Random tablet",
        tag: "Command",
      });
    }
    // Corpus entities join in once the query is specific enough.
    if (query.trim().length >= 2) {
      const q = query.trim().toUpperCase();
      for (const id of matchKeys(corpus.byId.keys(), q, 6)) {
        out.push({ kind: "inscription", value: id, name: id, tag: "Tablet" });
      }
      for (const w of matchKeys(corpus.wordIndex.keys(), q, 6)) {
        out.push({ kind: "word", value: w, name: w, tag: "Word" });
      }
      for (const s of matchKeys(corpus.siteIndex.keys(), q, 4)) {
        out.push({ kind: "site", value: s, name: s, tag: "Site → scope" });
      }
    }
    return out;
  }, [query, corpus]);

  // Keep highlight in range
  useEffect(() => {
    if (highlight >= results.length) setHighlight(0);
  }, [results.length, highlight]);

  if (!open) return null;

  function choose(r: PaletteResult | undefined) {
    if (!r) return;
    if (r.kind === "module") setActive(r.module.id);
    else if (r.kind === "inscription") showInscription(r.value);
    else if (r.kind === "word") showWord(r.value);
    else if (r.kind === "command") {
      const ids = [...corpus.byId.keys()];
      if (ids.length) {
        showInscription(ids[Math.floor(Math.random() * ids.length)]);
      }
    } else setScope({ site: r.value });
    onClose();
  }

  return (
    <div
      className="modal-scrim"
      onClick={onClose}
      style={{ alignItems: "flex-start", paddingTop: "12vh" }}
    >
      <div
        ref={boxRef}
        className="cmd-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmd-header">
          <Search size={16} className="cmd-header-icon" aria-hidden="true" />
          <input
            className="cmd-input"
            autoFocus
            value={query}
            placeholder="Jump to a module, tablet, word, or site…"
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlight(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlight((h) => Math.min(h + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlight((h) => Math.max(h - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(results[highlight]);
              } else if (e.key === "Escape") {
                onClose();
              }
            }}
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div ref={listRef} className="cmd-list" role="listbox">
          {results.length === 0 ? (
            <div
              className="dim"
              style={{ padding: "24px 14px", textAlign: "center", fontSize: 12 }}
            >
              No matching module, tablet, word, or site.
            </div>
          ) : (
            results.map((r, idx) => {
              const key =
                r.kind === "module"
                  ? `m:${r.module.id}`
                  : r.kind === "command"
                    ? `c:${r.command}`
                    : `${r.kind}:${r.value}`;
              const isAct = idx === highlight;
              const tagClass =
                r.kind === "inscription"
                  ? "tag tag-accent"
                  : r.kind === "site"
                    ? "tag tag-site"
                    : r.kind === "word"
                      ? "tag tag-warn"
                      : "tag tag-domain";
              return (
                <button
                  key={key}
                  type="button"
                  role="option"
                  aria-selected={isAct}
                  className={`cmd-row${isAct ? " active" : ""}`}
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => choose(r)}
                >
                  <ResultIcon kind={r.kind} />
                  <span
                    className="cmd-row-name"
                    style={
                      r.kind === "inscription" || r.kind === "word"
                        ? { fontFamily: "var(--mono)" }
                        : undefined
                    }
                  >
                    {r.name}
                  </span>
                  <span className={tagClass}>{r.tag}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="cmd-footer">
          <span className="cmd-footer-item">
            <kbd className="kbd">↑↓</kbd> navigate
          </span>
          <span className="cmd-footer-item">
            <kbd className="kbd">↵</kbd> open
          </span>
          <span className="cmd-footer-item">
            <kbd className="kbd">Esc</kbd> close
          </span>
          <span style={{ flex: 1 }} />
          <span className="mono" style={{ fontSize: 10 }}>
            {results.length} item{results.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>
    </div>
  );
}
