import { useMemo, type ReactNode } from "react";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Calculator,
  Compass,
  GraduationCap,
  Search,
  PenTool,
  Sparkles,
  Terminal,
  Users,
} from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { TOOL_REPO } from "../lib/corpusExport";
import { ALL_MODULES } from "./registry";

// The landing page — editorial studio overview with live corpus counts,
// interactive entry cards, quick-start research probes, and a compact colophon.
export default function Home() {
  const setActive = useWorkbench((s) => s.setActiveModule);
  const showInscription = useWorkbench((s) => s.showInscription);
  const corpus = useWorkbench((s) => s.corpus);

  const nWords = useMemo(() => {
    let count = 0;
    for (const w of corpus.wordIndex.keys()) {
      if (w.includes("-")) count++;
    }
    return count;
  }, [corpus.wordIndex]);

  return (
    <div className="panel home-panel">
      <section className="home-hero">
        <div className="home-hero-top">
          <div>
            <div className="home-kicker">
              Aegean Epigraphy Studio · c. 1800–1450 BCE
            </div>
            <h2>Linear A Research Workbench</h2>
          </div>
          <div
            className="home-glyph-specimen"
            aria-hidden="true"
            title="KU-RO · A-SA-SA-RA-ME"
          >
            𐙂𐘁 · 𐘀𐘞𐘞𐘴𐘋
          </div>
        </div>

        <p className="home-lead">
          The published Linear A corpus is roughly 1,400–1,500 documents from
          1800–1450 BCE; the upstream transcription splits these into 1,721
          tagged entries (separately-numbered fragments, obverse/reverse faces),
          which is what this workbench loads. You can read the <em>sounds</em>{" "}
          via shared signs with Linear B, but the language itself is
          undeciphered. This workbench gives you tools to explore, hypothesize,
          annotate, and persist your work.
        </p>

        <div className="home-metrics">
          <div className="home-metric">
            <span className="home-metric-val">
              {corpus.inscriptions.length.toLocaleString()}
            </span>
            <span className="home-metric-lbl">tagged entries</span>
          </div>
          <div className="home-metric">
            <span className="home-metric-val">{nWords.toLocaleString()}</span>
            <span className="home-metric-lbl">multi-sign words</span>
          </div>
          <div className="home-metric">
            <span className="home-metric-val">{corpus.signs.length}</span>
            <span className="home-metric-lbl">syllabic signs</span>
          </div>
          <div className="home-metric">
            <span className="home-metric-val">{corpus.siteIndex.size}</span>
            <span className="home-metric-lbl">archaeological sites</span>
          </div>
        </div>
      </section>

      <div className="home-bento">
        <HomeCard
          icon={<Compass size={15} aria-hidden="true" />}
          title={ALL_MODULES.length + " workspaces"}
          text="Frequency, morphology & paradigms, co-occurrence (table + network graph), signs & graphotactics, accounting & metrology, chronology, geography, scribal analysis, full-text Younger commentary browse, and more — grouped in the left sidebar with related views tabbed together. See Methodology under Help for the formulas behind every analysis."
          onClick={() => setActive("browse")}
        />
        <HomeCard
          icon={<GraduationCap size={15} aria-hidden="true" />}
          title="Learn the script"
          text="New to Linear A? The Learn group walks through a tablet token by token (Guided Reader), drills the syllabary with flashcards (Sign Trainer), lets you balance a real account (Scribe School), and transliterates names into signs (Write in Linear A)."
          onClick={() => setActive("reader")}
        />
        <HomeCard
          icon={<BookMarked size={15} aria-hidden="true" />}
          title="Your research notebook"
          text="Attach proposed meanings, confidence levels, and notes to any word or inscription. Organize items into collections, save findings with their result tables, and compile everything into an offline HTML or Markdown report."
          onClick={() => setActive("annot")}
        />
        <HomeCard
          icon={<Terminal size={15} aria-hidden="true" />}
          title="Power tools & pyaegean"
          text="Compound query builder, side-by-side inscription comparison, sound-shift hypotheses with saved snapshots, cross-language alignment matrix, a static JSON API, and direct round-trips with pyaegean in Python and the CLI."
          onClick={() => setActive("export")}
        />
      </div>

      <section className="home-quickstart">
        <div className="home-quickstart-head">Try one right now</div>
        <div className="home-quickstart-row">
          <button type="button" className="btn btn-outline btn-sm"
            onClick={() => setActive("parallels")}>
            <Search size={13} aria-hidden="true" />
            Find parallels by shared words
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setActive("arith");
              showInscription("HT13");
            }}
          >
            <Calculator size={13} aria-hidden="true" />
            Does this tablet&apos;s arithmetic balance?
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActive("reader")}
          >
            <BookOpen size={13} aria-hidden="true" />
            Read your first tablet, guided
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActive("onomastics")}
          >
            <Users size={13} aria-hidden="true" />
            Which words look like names?
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActive("scribes")}
          >
            <PenTool size={13} aria-hidden="true" />
            Compare two scribes
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActive("constellation")}
          >
            <Sparkles size={13} aria-hidden="true" />
            Explore corpus vocabulary CA
          </button>
        </div>
      </section>

      <footer className="home-colophon">
        <div>
          <h4>Shortcuts &amp; Local Mode</h4>
          <p style={{ marginBottom: 8 }}>
            Press <kbd className="kbd">?</kbd> any time for How to Use or{" "}
            <kbd className="kbd">Ctrl+K</kbd> for the command palette.{" "}
            <button
              type="button"
              className="link-btn"
              onClick={() => setActive("help")}
            >
              Open How to Use
            </button>
          </p>
          <p>
            Run locally via <code>aegean workbench</code> or self-host from{" "}
            <a href={TOOL_REPO} target="_blank" rel="noopener noreferrer">
              github.com/ryanpavlicek/linearaworkbench
            </a>
            .
          </p>
        </div>
        <div>
          <h4>Corpus Credit</h4>
          <p>
            Inscription data is sourced from{" "}
            <a
              href="https://github.com/mwenge/lineara.xyz"
              target="_blank"
              rel="noopener noreferrer"
            >
              mwenge/lineara.xyz
            </a>
            , transcribed from the <b>GORILA</b> volumes by Godart &amp;
            Olivier. For an image-first tablet browser, see{" "}
            <a
              href="https://lineara.xyz"
              target="_blank"
              rel="noopener noreferrer"
            >
              lineara.xyz
            </a>
            .
          </p>
        </div>
      </footer>
    </div>
  );
}

function HomeCard({
  icon,
  title,
  text,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="home-bento-card" onClick={onClick}>
      <div className="home-bento-head">
        <span className="home-bento-icon">{icon}</span>
        <span className="home-bento-title">{title}</span>
        <ArrowRight size={14} className="home-bento-arrow" aria-hidden="true" />
      </div>
      <div className="home-bento-text">{text}</div>
    </button>
  );
}
