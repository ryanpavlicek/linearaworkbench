import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FolderPlus, Plus } from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { useFloatingPosition } from "../lib/popover";

interface Props {
  kind: "word" | "inscription";
  value: string;
}

export function CollectionPicker({ kind, value }: Props) {
  const collections = useWorkbench((s) => s.collections);
  const create = useWorkbench((s) => s.createCollection);
  const add = useWorkbench((s) => s.addToCollection);
  const remove = useWorkbench((s) => s.removeFromCollection);
  const toast = useWorkbench((s) => s.toast_show);

  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const pos = useFloatingPosition(open, triggerRef, popRef, {
    placement: "bottom-end",
    gap: 5,
  });

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !popRef.current?.contains(target)
      )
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

  const member = (cid: string) =>
    collections
      .find((c) => c.id === cid)
      ?.items.some((i) => i.kind === kind && i.value === value) ?? false;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => setOpen((o) => !o)}
        title="Add to collection"
        aria-expanded={open}
      >
        <FolderPlus size={12} aria-hidden="true" />
        <span>Collection</span>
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
              padding: 10,
              minWidth: 236,
              zIndex: 1000,
              visibility: pos.ready ? "visible" : "hidden",
            }}
          >
            {collections.length === 0 ? (
              <div className="dim" style={{ fontSize: 11.5, marginBottom: 6 }}>
                No collections yet.
              </div>
            ) : (
              collections.map((c) => {
                const isMember = member(c.id);
                return (
                  <label key={c.id} className="switch-row" style={{ gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={isMember}
                      onChange={() => {
                        if (isMember) {
                          remove(c.id, { kind, value });
                          toast(`Removed from "${c.name}"`);
                        } else {
                          add(c.id, { kind, value });
                          toast(`Added to "${c.name}"`);
                        }
                      }}
                    />
                    <span style={{ flex: 1, fontSize: 12 }}>{c.name}</span>
                    <span className="dim mono" style={{ fontSize: 10 }}>
                      {c.items.length}
                    </span>
                  </label>
                );
              })
            )}
            <div
              style={{
                display: "flex",
                gap: 4,
                marginTop: 8,
                paddingTop: 8,
                borderTop: "1px solid var(--border)",
              }}
            >
              <input
                className="input"
                placeholder="New collection"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                style={{ flex: 1, fontSize: 11, padding: "4px 8px" }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newName.trim()) {
                    const id = create(newName.trim());
                    add(id, { kind, value });
                    toast(`Created "${newName.trim()}"`);
                    setNewName("");
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={!newName.trim()}
                aria-label="Create collection"
                onClick={() => {
                  const id = create(newName.trim());
                  add(id, { kind, value });
                  toast(`Created "${newName.trim()}"`);
                  setNewName("");
                }}
              >
                <Plus size={12} aria-hidden="true" />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
