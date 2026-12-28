import {Recovery} from "./research/Recovery";
import { Suspense, useEffect, useRef, useState } from "react";
import { useWorkbench } from "./store/workbench";
import { initUrlSync } from "./store/urlSync";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { FooterBar } from "./components/FooterBar";
import { DetailModal } from "./components/DetailModal";
import { PinRail } from "./components/PinRail";
import { CommandPalette } from "./components/CommandPalette";
import { CategoryBadge } from "./components/CategoryBadge";
import { LocalStateBanner } from "./components/LocalStateBanner";
import { ModuleErrorBoundary } from "./components/ModuleErrorBoundary";
import { EmbedCard } from "./components/EmbedCard";
import { MODULE_COMPONENTS } from "./modules/registry";
import { loadJson, onPersistenceWrite, saveJson } from "./lib/persistence";
import { RESEARCH_IGNORED_KEYS } from "./lib/backup";
import { WORKBENCH_VERSION } from "./lib/citations";
import { parsePermalink } from "./lib/permalink";
import {
  isLocalStateEnabled,
  scheduleLocalSave,
  type LocalStateInitResult,
} from "./lib/localBridge";

// ?embed=1#/i/<id> renders a chromeless single-tablet card for iframes.
// Resolved once at boot — an embed never becomes the full app or vice versa.
const EMBED_ID: string | null = (() => {
  if (!new URLSearchParams(window.location.search).has("embed")) return null;
  const p = parsePermalink(window.location.hash);
  return p?.detail?.kind === "inscription" ? p.detail.value : null;
})();

export interface AppProps {
  localStateInit?: LocalStateInitResult;
}

export function App({ localStateInit: _localStateInit }: AppProps = {}) {
  const loaded = useWorkbench((s) => s.loaded);
  const loadError = useWorkbench((s) => s.loadError);
  const activeModule = useWorkbench((s) => s.activeModule);
  const intentSeq = useWorkbench((s) => s.intentSeq);
  const storageGeneration = useWorkbench((s) => s.storageGeneration);
  const loadCorpus = useWorkbench((s) => s.loadCorpusFromUrl);
  const setActive = useWorkbench((s) => s.setActiveModule);
  const closeDetail = useWorkbench((s) => s.closeDetail);
  const undoLast = useWorkbench((s) => s.undoLast);
  const settings = useWorkbench((s) => s.settings);
  // Apply the chosen theme by setting data-theme on <html> and keeping the
  // PWA <meta name="theme-color"> synchronized. Defaults to dark.
  useEffect(() => {
    const theme = settings.theme ?? "dark";
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (meta) meta.content = theme === "light" ? "#f6f2ea" : "#171411";
  }, [settings.theme]);
  // Honor the toggle literally: if the rail is set visible, reserve its
  // grid column. The PinRail component renders a hint when there are no
  // pins, and subscribes to `pins` itself, so App needn't watch them.
  const showRail = settings.pinRailVisible;
  // Mobile slide-in nav drawer. Ephemeral UI state — kept local.
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const main = useRef<HTMLElement>(null);
  // Close the mobile nav whenever the active module changes (i.e. a
  // sidebar item was tapped). Avoids the drawer hanging open after nav.
  useEffect(() => {
    setMobileNavOpen(false);
    if (main.current) main.current.scrollTop = 0;
  }, [activeModule]);

  const loadCustomCorpus = useWorkbench((s) => s.loadCorpusFromCustomUrl);
  useEffect(() => {
    if (!loaded) {
      const base = import.meta.env.BASE_URL || "/";
      // ?corpus=<url> swaps in someone else's inscription JSON for this
      // session (a pyaegean dump, a colleague's export). Optional ?script= and
      // ?signs= configure multi-script Linear B / Cypriot / Cypro-Minoan loads.
      const params = new URLSearchParams(window.location.search);
      const custom = params.get("corpus");
      const script = params.get("script");
      const customSignsUrl = params.get("signs");
      if (custom)
        loadCustomCorpus(custom, `${base}corpus/signs.json`, {
          script,
          customSignsUrl,
        });
      else loadCorpus(`${base}corpus/`);
    }
  }, [loaded, loadCorpus, loadCustomCorpus]);

  // URL ↔ store sync: module / detail / scope are shareable permalinks.
  // Embeds skip it — the card is read-only and owns no navigation.
  useEffect(() => {
    if (EMBED_ID) return;
    return initUrlSync();
  }, []);

  // Optional loopback workspace persistence (`aegean workbench --state`).
  // Only schedules debounced PUTs after successful initialization AND when
  // canonical persisted research data (excluding exportedAt & navigation/
  // housekeeping keys) actually changes.
  useEffect(() => {
    if (EMBED_ID || !isLocalStateEnabled()) return;
    const unsubPersist = onPersistenceWrite((key) => {
      if (RESEARCH_IGNORED_KEYS.has(key)) return;
      scheduleLocalSave(600);
    });
    const unsubStore = useWorkbench.subscribe((state, prev) => {
      if (
        state.annotations !== prev.annotations ||
        state.collections !== prev.collections ||
        state.findings !== prev.findings ||
        state.notes !== prev.notes ||
        state.pins !== prev.pins ||
        state.savedHypotheses !== prev.savedHypotheses ||
        state.customLanguages !== prev.customLanguages ||
        state.tabletCategories !== prev.tabletCategories ||
        state.settings !== prev.settings
      ) {
        scheduleLocalSave(600);
      }
    });
    return () => {
      unsubPersist();
      unsubStore();
    };
  }, []);

  // One-shot what's-new note when the version changes underneath a
  // returning user. A fresh install stays quiet — it lands on the Home
  // page — so the toast only fires when a previous version was seen.
  const toastShow = useWorkbench((s) => s.toast_show);
  useEffect(() => {
    if (!loaded) return;
    const KEY = "last-seen-version";
    const prev = loadJson<string | null>(KEY, null);
    if (prev && prev !== WORKBENCH_VERSION) {
      toastShow(
        `Updated to v${WORKBENCH_VERSION} — the changelog lists what's new`,
      );
    }
    if (prev !== WORKBENCH_VERSION) saveJson(KEY, WORKBENCH_VERSION);
  }, [loaded, toastShow]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (e.key === "Escape" && !e.defaultPrevented) {
        if (paletteOpen) {
          setPaletteOpen(false);
          return;
        }
        if (mobileNavOpen) {
          setMobileNavOpen(false);
          return;
        }
        closeDetail();
        return;
      }
      // Command palette — works from anywhere, including inputs (the chord
      // doesn't conflict with text editing).
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "/" && !inField) {
        e.preventDefault();
        setActive("search");
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !inField) {
        e.preventDefault();
        undoLast();
      }
      // Help opens on either "?" (Shift+/) or "/" alone — most ergonomic.
      // Ctrl+/ already routes to Corpus Search above, so this only fires
      // when the modifier is absent.
      if (
        !inField &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.key === "?" || e.key === "/")
      ) {
        e.preventDefault();
        setActive("help");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setActive, closeDetail, undoLast, paletteOpen, mobileNavOpen]);

  // Chromeless embed: just the card once the corpus is in.
  if (EMBED_ID) {
    return loaded ? (
      <EmbedCard id={EMBED_ID} />
    ) : (
      <div className="loader" role="status" aria-label="Loading inscription">
        <div className="loader-spinner" />
      </div>
    );
  }

  // Fall back to the default module if a persisted activeModule id is no
  // longer valid (e.g. restored from a prior version that had a module since
  // removed/renamed) — guards against a blank screen on rehydrate.
  const ActiveModule = MODULE_COMPONENTS[activeModule] ?? MODULE_COMPONENTS.home;
  const appClass = [
    "app",
    showRail ? "with-pin-rail" : "",
    settings.compactTables ? "compact-tables" : "",
    mobileNavOpen ? "is-mobile-nav-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={appClass}>
      <TopBar
        onToggleMobileNav={() => setMobileNavOpen((o) => !o)}
        mobileNavOpen={mobileNavOpen}
        onOpenPalette={() => setPaletteOpen(true)}
      />
      <Sidebar />
      <div
        className="mobile-nav-backdrop"
        onClick={() => setMobileNavOpen(false)}
      />
      <main ref={main} className="main">
        <Recovery revision={storageGeneration}/>
        <LocalStateBanner />
        {loadError ? (
          <div className="loader" role="alert">
            <span>Corpus failed to load: {loadError}</span>
            <span className="dim" style={{ fontSize: 12 }}>
              Usually a network hiccup or an over-eager content blocker.
            </span>
            <button
              onClick={() => {
                const base = import.meta.env.BASE_URL || "/";
                const params = new URLSearchParams(window.location.search);
                const custom = params.get("corpus");
                if (custom)
                  loadCustomCorpus(custom, `${base}corpus/signs.json`, {
                    script: params.get("script"),
                    customSignsUrl: params.get("signs"),
                  });
                else loadCorpus(`${base}corpus/`);
              }}
            >
              Retry
            </button>
          </div>
        ) : !loaded ? (
          <div className="loader">
            <div className="loader-spinner" />
            <span>Loading corpus…</span>
          </div>
        ) : (
          <>
            <CategoryBadge />
            <ModuleErrorBoundary resetKey={activeModule}>
              <Suspense
                fallback={
                  <div className="loader">
                    <div className="loader-spinner" />
                  </div>
                }
              >
                {/* Keyed by id + intent sequence + storageGeneration: a pivot
                    that lands on the already-mounted component remounts it so
                    the one-shot moduleIntent is read, and an external storage
                    rehydration refreshes module-local persisted state. */}
                <ActiveModule
                  key={`${activeModule}:${intentSeq}:${storageGeneration}`}
                />
              </Suspense>
            </ModuleErrorBoundary>
          </>
        )}
      </main>
      <PinRail />
      <FooterBar />
      <DetailModal />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
}
