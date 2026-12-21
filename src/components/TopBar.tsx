import { useMemo } from "react";
import {
  ExternalLink,
  HelpCircle,
  Menu,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { getScriptProfile } from "../data/scripts";
import { SettingsPopover } from "./SettingsPopover";
import { ScopeControl } from "./ScopeControl";

interface TopBarProps {
  onToggleMobileNav?: () => void;
  mobileNavOpen?: boolean;
  onOpenPalette?: () => void;
}

export function TopBar({
  onToggleMobileNav,
  mobileNavOpen = false,
  onOpenPalette,
}: TopBarProps = {}) {
  const loaded = useWorkbench((s) => s.loaded);
  const corpus = useWorkbench((s) => s.corpus);
  const corpusSource = useWorkbench((s) => s.corpusSource);
  const corpusProvenance = useWorkbench((s) => s.corpusProvenance);
  const scriptId = useWorkbench((s) => s.scriptId);
  const annotations = useWorkbench((s) => s.annotations);
  const theme = useWorkbench((s) => s.settings.theme ?? "dark");
  const updateSettings = useWorkbench((s) => s.updateSettings);
  const setActive = useWorkbench((s) => s.setActiveModule);
  const scriptProfile = getScriptProfile(scriptId);

  const nWords = useMemo(() => {
    let count = 0;
    for (const w of corpus.wordIndex.keys()) {
      if (w.includes("-")) count++;
    }
    return count;
  }, [corpus.wordIndex]);

  let meta = <>Loading…</>;
  if (loaded) {
    meta = (
      <>
        <b>{corpus.inscriptions.length.toLocaleString()}</b> inscriptions ·{" "}
        <b>{nWords.toLocaleString()}</b> words ·{" "}
        <b>{corpus.signs.length}</b> signs ·{" "}
        <b>{corpus.siteIndex.size}</b> sites
        {scriptId !== "lineara" && (
          <span
            className="tag tag-accent"
            style={{ marginLeft: 8, fontSize: 9 }}
            title={`${scriptProfile.label} (${scriptProfile.status} — ${scriptProfile.language})`}
          >
            {scriptProfile.label}
          </span>
        )}
        {!corpusProvenance.bundled && (
          <span
            className="tag tag-domain"
            style={{ marginLeft: 8, fontSize: 9 }}
            title={`Browsing a custom corpus${corpusSource ? ` (${corpusSource})` : ""}. Reload without ?corpus= to return to the bundled corpus.`}
          >
            custom corpus
          </span>
        )}
      </>
    );
  }

  return (
    <header className="topbar">
      <button
        type="button"
        className="mobile-nav-toggle"
        onClick={onToggleMobileNav}
        aria-label="Toggle module menu"
        aria-expanded={mobileNavOpen}
        title="Open module menu"
      >
        <Menu size={16} aria-hidden="true" />
      </button>

      <div
        className="brand-lockup"
        onClick={() => setActive("home")}
        title="Return to Home"
        style={{ cursor: "pointer" }}
      >
        <span className="brand-mark" aria-hidden="true">
          𐘀
        </span>
        <h1>Linear A Research Workbench</h1>
      </div>

      <div className="meta">{meta}</div>

      <div className="actions">
        {onOpenPalette && (
          <button
            type="button"
            className="cmd-trigger"
            onClick={onOpenPalette}
            title="Open command palette (Ctrl+K)"
            aria-label="Open command palette"
          >
            <Search size={13} aria-hidden="true" />
            <span>Search</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
        )}

        {loaded && <ScopeControl />}

        {annotations.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setActive("annot")}
            title="Open Annotations module"
          >
            <span
              style={{
                display: "inline-block",
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "var(--gn)",
              }}
            />
            {annotations.length} annotation{annotations.length === 1 ? "" : "s"}
          </button>
        )}

        <SettingsPopover />

        <span className="topbar-divider" aria-hidden="true" />

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={() =>
            updateSettings({ theme: theme === "dark" ? "light" : "dark" })
          }
          title={
            theme === "dark"
              ? "Switch to light theme"
              : "Switch to dark theme"
          }
          aria-label={
            theme === "dark"
              ? "Switch to light theme"
              : "Switch to dark theme"
          }
        >
          {theme === "dark" ? (
            <Sun size={15} aria-hidden="true" />
          ) : (
            <Moon size={15} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={() => setActive("help")}
          title="How to use this workbench (?)"
          aria-label="How to use"
        >
          <HelpCircle size={15} aria-hidden="true" />
        </button>

        {corpusProvenance.bundled ? (
          <a
            className="btn btn-sm btn-ghost"
            href="https://github.com/mwenge/lineara.xyz"
            target="_blank"
            rel="noopener noreferrer"
            title="Upstream transcription repository (mwenge/lineara.xyz)"
          >
            <span>Corpus</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : corpusProvenance.sourceUrl ? (
          <a
            className="btn btn-sm btn-ghost"
            href={corpusProvenance.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Custom corpus source"
          >
            <span>Source</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </header>
  );
}
