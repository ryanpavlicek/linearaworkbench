import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Moon, SlidersHorizontal, Sun } from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { useFloatingPosition } from "../lib/popover";
import type { DisplaySettings } from "../lib/types";

interface ToggleDef {
  key: keyof DisplaySettings;
  label: string;
  hint: string;
}

const TOGGLES: ToggleDef[] = [
  {
    key: "showGlyphsInline",
    label: "Glyphs inline",
    hint: "Show Linear A glyphs next to every word transliteration",
  },
  {
    key: "showPhoneticInline",
    label: "Phonetic inline",
    hint: "Show /phon/ reading next to every word",
  },
  {
    key: "showAnnotationChips",
    label: "Annotation chips",
    hint: "Colored dot next to annotated words / inscriptions",
  },
  {
    key: "inlineWordTools",
    label: "Inline word tools",
    hint: "Show the inline edit control on every word — annotate, add to a collection, and pin in place. Turn off for a cleaner read-only view.",
  },
  {
    key: "hoverPreviews",
    label: "Hover previews",
    hint: "Tooltip card on word/inscription hover",
  },
  {
    key: "compactTables",
    label: "Compact tables",
    hint: "Tighter row padding in data tables",
  },
  {
    key: "pinRailVisible",
    label: "Pin rail visible",
    hint: "Show the right-side pin rail (shows a hint when empty)",
  },
];

export function SettingsPopover() {
  const settings = useWorkbench((s) => s.settings);
  const update = useWorkbench((s) => s.updateSettings);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const pos = useFloatingPosition(open, triggerRef, popRef, {
    placement: "bottom-end",
    gap: 6,
  });

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        popRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      )
        return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-sm btn-outline"
        onClick={() => setOpen((o) => !o)}
        title="Display settings"
        aria-expanded={open}
        style={
          open
            ? { borderColor: "var(--ac)", color: "var(--text)" }
            : undefined
        }
      >
        <SlidersHorizontal size={13} aria-hidden="true" />
        <span>Display</span>
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            className="popover-surface"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              padding: 12,
              width: 296,
              zIndex: 1000,
              visibility: pos.ready ? "visible" : "hidden",
            }}
          >
            <div className="popover-heading">Theme</div>
            <div
              role="radiogroup"
              aria-label="Theme"
              className="segmented-control"
              style={{ marginBottom: 14 }}
            >
              {(["dark", "light"] as const).map((mode) => {
                const active = (settings.theme ?? "dark") === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`segmented-opt${active ? " active" : ""}`}
                    onClick={() => update({ theme: mode })}
                    title={`Switch to ${mode} theme`}
                  >
                    {mode === "dark" ? (
                      <>
                        <Moon size={13} aria-hidden="true" />
                        <span>Dark</span>
                      </>
                    ) : (
                      <>
                        <Sun size={13} aria-hidden="true" />
                        <span>Light</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="popover-heading">Display density &amp; overlays</div>
            {TOGGLES.map((t) => (
              <label key={t.key} className="switch-row" title={t.hint}>
                <input
                  type="checkbox"
                  className="switch-input"
                  checked={Boolean(settings[t.key])}
                  onChange={(e) => update({ [t.key]: e.target.checked })}
                />
                <span style={{ flex: 1, fontSize: 12.5 }}>{t.label}</span>
              </label>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
