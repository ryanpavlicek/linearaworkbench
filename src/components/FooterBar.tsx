import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Toaster, toast as sonnerToast } from "sonner";
import { useWorkbench } from "../store/workbench";
import { GORILA_CEFAEL_URL } from "../lib/citations";
import { AboutCorpus } from "./AboutCorpus";

export function FooterBar() {
  const toast = useWorkbench((s) => s.toast);
  const clear = useWorkbench((s) => s.toast_clear);
  const theme = useWorkbench((s) => s.settings.theme ?? "dark");
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    if (toast.tone === "error") {
      sonnerToast.error(toast.message, { duration: 3200 });
    } else {
      sonnerToast(toast.message, { duration: 2400 });
    }
    const t = setTimeout(clear, 2500);
    return () => clearTimeout(t);
  }, [toast, clear]);

  return (
    <>
      <footer className="footer">
        <span className="footer-status">Ready</span>
        <span className="footer-spacer" style={{ flex: 1 }} />
        <span className="footer-attribution">
          Corpus:{" "}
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
          </a>{" "}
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
      {toast && (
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
