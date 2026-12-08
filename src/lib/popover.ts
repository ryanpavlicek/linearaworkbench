import { useEffect, useState, type RefObject } from "react";
import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  type Placement,
} from "@floating-ui/dom";

// Position a popover anchored under a trigger element, clamped to the viewport.
//
// The popover is rendered with `position: fixed` and these JS-computed coords.
// That matters: the app's `.main` content column sets `overflow-y: auto`, which
// makes the browser compute `overflow-x: auto` too — so a `position: absolute`
// popover that extends past the column edge gets *clipped* and slides under the
// sidebar. A fixed popover is clipped only by the viewport (no transformed
// ancestors create a containing block here), so it escapes that and can sit
// above the sidebar.
export function anchoredPopoverPos(
  trigger: HTMLElement,
  width: number,
  estHeight: number,
  opts: { align?: "left" | "right"; gap?: number } = {},
): { top: number; left: number } {
  const r = trigger.getBoundingClientRect();
  const gap = opts.gap ?? 6;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const align = opts.align ?? "left";
  // "left" aligns the popover's left edge to the trigger; "right" aligns the
  // popover's right edge to the trigger's right edge.
  let left = align === "right" ? r.right - width : r.left;
  left = Math.max(8, Math.min(left, vw - width - 8));
  // Prefer below the trigger; flip above if it would overflow the bottom and
  // there's room above.
  let top = r.bottom + gap;
  if (top + estHeight > vh - 8 && r.top - estHeight - gap > 8) {
    top = r.top - estHeight - gap;
  }
  top = Math.max(8, top);
  return { top, left };
}

/**
 * Viewport-aware fixed positioning powered by Floating UI (`offset` + `flip` +
 * `shift` + `autoUpdate`). Automatically tracks scroll/resize while open and
 * falls back gracefully in non-layout test environments (jsdom).
 */
export function useFloatingPosition(
  open: boolean,
  referenceRef: RefObject<HTMLElement | null>,
  floatingRef: RefObject<HTMLElement | null>,
  opts: { placement?: Placement; gap?: number; padding?: number } = {},
): { top: number; left: number; ready: boolean } {
  const { placement = "bottom-start", gap = 6, padding = 8 } = opts;
  const [coords, setCoords] = useState({ top: 0, left: 0, ready: false });

  useEffect(() => {
    if (!open) {
      setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      return;
    }
    const refEl = referenceRef.current;
    const floatEl = floatingRef.current;
    if (!refEl || !floatEl) return;

    let cancelled = false;
    const update = () => {
      void computePosition(refEl, floatEl, {
        strategy: "fixed",
        placement,
        middleware: [offset(gap), flip({ padding }), shift({ padding })],
      }).then(({ x, y }) => {
        if (!cancelled) {
          setCoords({ top: Math.round(y), left: Math.round(x), ready: true });
        }
      });
    };

    const cleanup = autoUpdate(refEl, floatEl, update);
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [open, referenceRef, floatingRef, placement, gap, padding]);

  return coords;
}
