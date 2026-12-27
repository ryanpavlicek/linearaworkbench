import {observePersistence,storageStatus,whenCommitted} from "../lib/persistence";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Info } from "lucide-react";
import { Toaster, toast as sonnerToast } from "sonner";
import { useWorkbench } from "../store/workbench";
import { GORILA_CEFAEL_URL } from "../lib/citations";
import { formatCorpusSourceLabel } from "../lib/corpusProvenance";
import {
  getLocalBridgeState,
  subscribeLocalBridge,
} from "../lib/localBridge";
import { AboutCorpus } from "./AboutCorpus";

export function FooterBar() {
  const storage=useSyncExternalStore(observePersistence,storageStatus);
  const toast = useWorkbench((s) => s.toast);
  const clear = useWorkbench((s) => s.toast_clear);
  const theme = useWorkbench((s) => s.settings.theme ?? "dark");
  const corpusProvenance = useWorkbench((s) => s.corpusProvenance);
  const localState = useSyncExternalStore(
    subscribeLocalBridge,
    getLocalBridgeState,
  );
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    if (toast.tone === "error") {
      sonnerToast.error(toast.message, { duration: 3200 });
    } else {
      void whenCommitted().then(ok=>{if(ok&&useWorkbench.getState().toast===toast)sonnerToast(toast.message, { duration: 2400 })});
    }
    const t = setTimeout(clear, 2500);
    return () => clearTimeout(t);
  }, [toast, clear]);

  let statusText = "Ready";
  let statusColor: string | undefined;
  if(storage==="unsent"){statusText="Unsent research edits";statusColor="var(--rd)"}
  else if(storage==="saving")statusText="Saving research…";
  else if (localState.enabled) {
    if (localState.initStatus === "failed") {
      statusText = "Local file: sync paused (load failed)";
      statusColor = "var(--rd)";
    } else if (localState.conflict === "remote-changed") {
      statusText = "Local file: conflict (412)";
      statusColor = "var(--rd)";
    } else if (localState.conflict === "stale-local-on-absent") {
      statusText = "Local file: awaiting import choice";
      statusColor = "var(--am)";
    } else if (localState.saveState === "error") {
      statusText = "Local file: unsaved changes (save failed)";
      statusColor = "var(--rd)";
    } else if (localState.saveState === "saving") {
      statusText = "Local file: saving…";
    } else if (localState.hasUnsavedChanges) {
      statusText = "Local file: unsaved changes";
      statusColor = "var(--am)";
    } else if (localState.initStatus === "absent") {
      statusText = "Local file: ready (new file)";
    } else if (localState.initStatus === "loaded") {
      statusText = "Local file: synced";
      statusColor = "var(--gn)";
    }
  }

  return (
    <>
      <footer className="footer">
        <span
          className="footer-status"
          data-testid="footer-status"
          style={statusColor ? { color: statusColor } : undefined}
        >
          {statusText}
        </span>
        <span className="footer-spacer" style={{ flex: 1 }} />
        <span className="footer-attribution">
          Corpus:{" "}
          {corpusProvenance.bundled ? (
            <>
              <a
                href="https://github.com/mwenge/lineara.xyz"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--text-dim)" }}
              >
                mwenge/lineara.xyz
              </a>{" "}
              ·{" "}
              <a
                href={GORILA_CEFAEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--text-dim)" }}
                title="The print edition, digitized — read the five GORILA volumes at CEFAEL (École française d'Athènes)"
              >
                GORILA (Godart &amp; Olivier)
              </a>
            </>
          ) : (
            <span style={{ color: "var(--text-dim)" }}>
              {corpusProvenance.sourceUrl ? (
                <a
                  href={corpusProvenance.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "var(--text-dim)" }}
                >
                  {formatCorpusSourceLabel(corpusProvenance)}
                </a>
              ) : (
                formatCorpusSourceLabel(corpusProvenance)
              )}
              {corpusProvenance.rights ? ` · ${corpusProvenance.rights}` : ""}
            </span>
          )}{" "}
          ·{" "}
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              background: "none",
              border: 0,
              padding: 0,
              color: "var(--ac)",
              cursor: "pointer",
              font: "inherit",
              verticalAlign: "middle",
            }}
            title="Corpus provenance, counts, and citations"
          >
            <Info size={12} aria-hidden="true" />
            <span>About</span>
          </button>
        </span>
        <span className="footer-spacer" style={{ flex: 1 }} />
        <span className="footer-shortcuts">
          Ctrl+K commands · Ctrl+/ search · Ctrl+Z undo · ? help · Esc close
        </span>
      </footer>
      <Toaster
        position="bottom-right"
        theme={theme === "light" ? "light" : "dark"}
        offset={{ bottom: 38, right: 16 }}
        closeButton
      />
      {toast && (toast.tone==="error"||storage==="ready") && (
        <div
          className="sr-only"
          role={toast.tone === "error" ? "alert" : "status"}
          aria-live={toast.tone === "error" ? "assertive" : "polite"}
        >
          {toast.message}
        </div>
      )}
      <AboutCorpus open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </>
  );
}
