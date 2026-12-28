import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  BookText,
  GalleryHorizontal,
  Search,
  TextSearch,
  X,
} from "lucide-react";
import { useWorkbench } from "../store/workbench";
import { directReadingUrl } from "../lib/commentary";
import { TOOL_REPO } from "../lib/corpusExport";
import { upstreamAsset } from "../lib/helpers";
import { isScopeActive } from "../store/scope";
import { MODULE_GROUPS } from "./registry";
import "./home.css";

// Use the sidebar registry so the directory stays accurate as tools change.
// Home itself is the directory, and the Python toolkit is a tab, not a second workspace.
const groups = MODULE_GROUPS.map(({ group, items }) => ({
  group,
  items: items.filter((item) => item.id !== "home"),
})).filter((section) => section.items.length);
const total = groups.reduce((sum, section) => sum + section.items.length, 0);

function Plate({ path, label }: { path: string; label: string }) {
  const src = upstreamAsset(path);
  const [attempt, setAttempt] = useState(0);
  if (attempt > 1) return null;
  return (
    <img
      src={attempt ? directReadingUrl(src) : src}
      alt={label}
      onError={() => setAttempt((n) => n + 1)}
    />
  );
}

export default function Home() {
  const open = useWorkbench((s) => s.setActiveModule);
  const corpus = useWorkbench((s) => s.corpus);
  const edition = useWorkbench((s) => s.corpusProvenance);
  const scoped = useWorkbench((s) => isScopeActive(s.scope));
  const [filter, setFilter] = useState("");
  const directory = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const example = edition.bundled ? corpus.byId.get("HT13") : undefined;
  const needle = filter.trim().toLowerCase();
  const pythonSearch = /python|pyaeg|jupyter|pandas|toolkit/.test(needle);
  const visible = groups
    .map(({ group, items }) => ({
      group,
      items: items.filter((item) =>
        [
          group,
          item.name,
          item.keywords,
          item.id === "export" ? "python toolkit (pyaegean) data export & backup" : undefined,
        ].some((s) => s?.toLowerCase().includes(needle)),
      ),
    }))
    .filter((section) => section.items.length);
  const count = visible.reduce((sum, section) => sum + section.items.length, 0);

  return (
    <div className="panel home-panel">
      <section className="home-intro">
        <div className="home-welcome">
          <p className="home-eyebrow">
            {example ? "Bronze Age Crete  ·  c. 1800–1450 BCE" : "Active corpus"}
          </p>
          <h2>
            {edition.bundled
              ? "Linear A Research Workbench"
              : edition.datasetName || "Custom corpus"}
          </h2>
          {example ? (
            <p>
              Linear A remains undeciphered. Start with a wine account from Haghia Triada. Follow
              the entries on tablet HT 13, then check how their quantities add up.
            </p>
          ) : (
            <p>
              Explore {corpus.inscriptions.length.toLocaleString()} records in this edition. Search
              by ID, inspect individual entries or compare recurring words.
            </p>
          )}
          <div className="home-actions">
            {example ? (
              <button
                className="btn btn-primary"
                onClick={() => open("reader", { focus: example.id })}
              >
                <BookOpen size={16} aria-hidden /> Read HT 13 step by step
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => open("browse")}>
                Browse this corpus
              </button>
            )}
            <button
              className="btn btn-outline"
              onClick={() => {
                search.current?.focus({ preventScroll: true });
                directory.current?.scrollIntoView({ block: "start" });
              }}
            >
              All {total} workspaces <ArrowDown size={15} aria-hidden />
            </button>
          </div>
        </div>
        {example && (
          <button
            className="home-plate"
            aria-label="Open HT 13 in Younger’s commentary"
            onClick={() =>
              open("commentary", { payload: { selectedId: example.id, imageMode: "both" } })
            }
          >
            <span
              className="home-specimen"
              data-transcription={example.glyphs.split("\n").slice(0, 3).join("\n")}
            >
              {example.images[0] && <Plate path={example.images[0]} label="HT 13 photograph" />}
              {example.facsimileImages[0] && (
                <Plate path={example.facsimileImages[0]} label="HT 13 facsimile" />
              )}
            </span>
            <span className="home-credit">
              <strong>HT 13</strong> {example.imageRights} <ArrowRight size={14} aria-hidden />
            </span>
          </button>
        )}
      </section>

      <section className="home-routes" aria-label="Start exploring">
        <button onClick={() => open("browse")}>
          <GalleryHorizontal aria-hidden />
          <strong>Browse inscriptions</strong>
          <span>
            {scoped
              ? "Browse your current selection"
              : "Explore " + corpus.inscriptions.length.toLocaleString() + " records"}{" "}
            by site, support and scribe.
          </span>
        </button>
        {edition.bundled ? (
          <button onClick={() => open("commentary")}>
            <BookText aria-hidden />
            <strong>Read Younger’s commentary</strong>
            <span>Search the archive and inspect drawings alongside photographs.</span>
          </button>
        ) : (
          <button onClick={() => open("search")}>
            <Search aria-hidden />
            <strong>Search the corpus</strong>
            <span>Find a specific identifier, word or part of a word.</span>
          </button>
        )}
        <button aria-label="Find parallels by shared words" onClick={() => open("parallels")}>
          <TextSearch aria-hidden />
          <strong>Find parallels by shared words</strong>
          <span>
            {edition.bundled && !scoped
              ? "Compare HT 9 and HT 122, then see how each shared word affects the ranking."
              : "Choose a record and compare recurring spellings in the current selection."}
          </span>
        </button>
      </section>

      <button className="home-publication" onClick={() => open("publications")}>
        <span>
          <span className="home-eyebrow">Research &amp; Publications · Technical Report No. 1</span>
          <strong>Retrieving parallels among Linear A tablets</strong>
          <span>Read the report or try the HT 9 and HT 122 experiment.</span>
        </span>
        <ArrowRight size={22} aria-hidden />
      </button>

      <section className="home-directory" ref={directory} aria-label="Workspace directory">
        <div className="home-directory-header">
          <h3>Workspace directory</h3>
          <span aria-live="polite">
            {needle ? count + " of " : ""}
            {total} workspaces
          </span>
          <div className="home-filter">
            <Search size={15} aria-hidden />
            <input
              ref={search}
              type="search"
              aria-label="Find a workspace"
              placeholder="Find a tool or topic"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setFilter("");
                if (event.key === "Enter" && count === 1) {
                  const item = visible[0].items[0];
                  open(item.id === "export" && pythonSearch ? "pyaegean" : item.id);
                }
              }}
            />
            {filter && (
              <button
                aria-label="Clear workspace filter"
                onClick={() => {
                  setFilter("");
                  search.current?.focus();
                }}
              >
                <X size={15} aria-hidden />
              </button>
            )}
          </div>
        </div>
        {visible.map(({ group, items }) => (
          <div className="home-group" key={group}>
            <h4>{group}</h4>
            <div>
              {items.map(({ id, name }) => {
                const python = id === "export" && pythonSearch;
                const label = python
                  ? "Python Toolkit (PyAegean)"
                  : id === "export"
                    ? "Data Export & Backup"
                    : name;
                return (
                  <button
                    key={id}
                    aria-label={"Open " + label}
                    onClick={() => open(python ? "pyaegean" : id)}
                  >
                    {label}
                  </button>
                );
              })}
              {items.some((item) => item.id === "export") && !needle && (
                <button onClick={() => open("pyaegean")}>Python Toolkit (PyAegean)</button>
              )}
            </div>
          </div>
        ))}
        {!count && (
          <p className="home-no-matches">
            No matching tools.{" "}
            <button className="link-btn" onClick={() => setFilter("")}>
              Show all workspaces
            </button>
          </p>
        )}
      </section>

      <footer className="home-colophon">
        <span>
          {edition.bundled ? (
            <>
              Transcriptions from{" "}
              <a href="https://github.com/mwenge/lineara.xyz" target="_blank" rel="noreferrer">
                mwenge/lineara.xyz
              </a>
              , after Godart and Olivier’s <i>GORILA</i>. Faces and fragments may have separate
              records.
            </>
          ) : (
            "Counts refer to the loaded edition."
          )}
        </span>
        <a href={TOOL_REPO} target="_blank" rel="noreferrer">
          Source code ↗
        </a>
      </footer>
    </div>
  );
}
