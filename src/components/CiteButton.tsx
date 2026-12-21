import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Quote } from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { useFloatingPosition } from "../lib/popover";
import {
  buildInscriptionCitation,
  CITATION_STYLE_LABEL,
  type CitationStyle,
} from "../lib/citations";

// "Cite this tablet" — the unit a paper actually cites, available at the
// moment the researcher is looking at it. Picking a style copies the
// citation (GORILA as the edition of record + the workbench permalink,
// version- and date-pinned) to the clipboard.
export function CiteButton({ id, site }: { id: string; site?: string }) {
  const toast = useWorkbench((s) => s.toast_show);
  const corpusProvenance = useWorkbench((s) => s.corpusProvenance);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const pos = useFloatingPosition(open, triggerRef, menuRef, {
    placement: "bottom-end",
    gap: 5,
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      )
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function copy(style: CitationStyle) {
    const text = buildInscriptionCitation(
      { id, site },
      style,
      undefined,
      corpusProvenance,
    );
    setOpen(false);
    if (!navigator.clipboard) {
      toast("Copying needs a secure (https) context", "error");
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => toast(`${CITATION_STYLE_LABEL[style]} citation copied`),
      () => toast("Couldn't copy the citation", "error"),
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={
          corpusProvenance.bundled
            ? "Copy a citation for this inscription — GORILA as the edition, plus this page's permalink pinned to version and access date"
            : "Copy a citation for this inscription using the loaded custom corpus's provenance"
        }
      >
        <Quote size={12} aria-hidden="true" />
        <span>Cite</span>
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="popover-surface"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              zIndex: 1000,
              minWidth: 148,
              padding: 4,
              visibility: pos.ready ? "visible" : "hidden",
            }}
          >
            {(Object.keys(CITATION_STYLE_LABEL) as CitationStyle[]).map((s) => (
              <button
                key={s}
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => copy(s)}
              >
                {CITATION_STYLE_LABEL[s]}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
