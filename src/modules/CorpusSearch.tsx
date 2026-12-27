import { useMemo, useState } from "react";
import { useWorkbench } from "../store/workbench";
import { isScopeActive, scopeSummary, useScopedCorpus } from "../store/scope";
import { WordToken } from "../components/WordToken";
import { InscriptionLink } from "../components/InscriptionLink";
import { GlyphPalette } from "../components/GlyphPalette";
import { SaveFindingButton } from "../components/SaveFindingButton";
import { csvEscape, downloadFile } from "../lib/helpers";

type MatchMode = "contains" | "exact" | "starts" | "ends";

export default function CorpusSearch() {
  // Scope-aware, like Corpus Browser — the two corpus surfaces must agree.
  const inscriptions = useScopedCorpus().inscriptions;
  const totalInscriptions = useWorkbench(
    (s) => s.corpus.inscriptions.length,
  );
  const scope = useWorkbench((s) => s.scope);
  const createCollectionWithItems = useWorkbench(
    (s) => s.createCollectionWithItems,
  );
  const toast = useWorkbench((s) => s.toast_show);

  // Findings rehydration: a re-opened search finding restores its full
  // query state from the saved payload. Unknown/missing fields fall back
  // to the defaults.
  const rp = (useWorkbench.getState().moduleIntent?.payload ?? {}) as Partial<{
    q: string;
    mode: MatchMode;
    site: string;
    type: string;
    scribe: string;
    period: string;
  }>;
  const [page,setPage]=useState(0);
  const [q, setQ] = useState(typeof rp.q === "string" ? rp.q : "");
  const [mode, setMode] = useState<MatchMode>(
    rp.mode === "exact" || rp.mode === "starts" || rp.mode === "ends"
      ? rp.mode
      : "contains",
  );
  const [site, setSite] = useState(typeof rp.site === "string" ? rp.site : "");
  const [type, setType] = useState(typeof rp.type === "string" ? rp.type : "");
  const [scribe, setScribe] = useState(
    typeof rp.scribe === "string" ? rp.scribe : "",
  );
  const [period, setPeriod] = useState(
    typeof rp.period === "string" ? rp.period : "",
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collPromptOpen, setCollPromptOpen] = useState(false);
  const [collName, setCollName] = useState("");

  const sites = useMemo(
    () =>
      [...new Set(inscriptions.map((i) => i.site).filter(Boolean))].sort(),
    [inscriptions],
  );
  const types = useMemo(
    () =>
      [...new Set(inscriptions.map((i) => i.support).filter(Boolean))].sort(),
    [inscriptions],
  );
  const scribes = useMemo(
    () =>
      [...new Set(inscriptions.map((i) => i.scribe).filter(Boolean))].sort(),
    [inscriptions],
  );
  const periods = useMemo(
    () =>
      [...new Set(inscriptions.map((i) => i.context).filter(Boolean))].sort(),
    [inscriptions],
  );

  const results = useMemo(() => {
    const upper = q.toUpperCase().trim();
    // Word matching honors the mode; inscription IDs only hit in the
    // default contains mode (an "exact word" search shouldn't surface
    // tablets whose ID happens to contain the letters).
    const wordHit = (w: string) => {
      const wu = w.toUpperCase();
      switch (mode) {
        case "exact":
          return wu === upper;
        case "starts":
          return wu.startsWith(upper);
        case "ends":
          return wu.endsWith(upper);
        default:
          return wu.includes(upper);
      }
    };
    return inscriptions.filter((ins) => {
      if (upper) {
        const idHit =
          mode === "contains" && ins.id.toUpperCase().includes(upper);
        if (!idHit && !ins.words.some(wordHit)) return false;
      }
      if (site && ins.site !== site) return false;
      if (type && ins.support !== type) return false;
      if (scribe && ins.scribe !== scribe) return false;
      if (period && ins.context !== period) return false;
      return true;
    });
  }, [inscriptions, q, mode, site, type, scribe, period]);

  const filterDesc = [
    site && `site ${site}`,
    type && `support ${type}`,
    period && `period ${period}`,
    scribe && `scribe ${scribe}`,
  ]
    .filter(Boolean)
    .join(", ");
  const hasQuery = !!(q || filterDesc);
  const findingTitle = q
    ? `Search: ${q}`
    : filterDesc
      ? `Search: ${filterDesc}`
      : "Corpus search";
  const findingSummary =
    `Search${q ? ` “${q}”` : ""}${filterDesc ? ` (${filterDesc})` : ""}: ` +
    `${results.length} inscriptions.\n` +
    results.slice(0, 12).map((i) => i.id).join(", ") +
    (results.length > 12 ? ", …" : ".");

  function exportCsv() {
    const rows: (string | number)[][] = [
      ["inscription", "site", "support", "period", "scribe", "text"],
    ];
    for (const ins of results) {
      rows.push([
        ins.id,
        ins.site,
        ins.support,
        ins.context,
        ins.scribe,
        ins.words.join(" "),
      ]);
    }
    downloadFile(
      "linear_a_search_results.csv",
      rows.map((r) => r.map(csvEscape).join(",")).join("\n"),
    );
  }

  const currentPage=Math.max(0,Math.min(page,Math.ceil(results.length/100)-1));
  return (
    <div className="panel">
      <h2>Corpus Search</h2>
      <p className="panel-desc">
        Search inscriptions by ID or word; filter by site and tablet support.
      </p>

      {isScopeActive(scope) && (
        <div
          className="dim"
          style={{
            fontSize: 11,
            marginBottom: 8,
            color: "var(--ac)",
          }}
        >
          ◆ Scope: {scopeSummary(scope)} — searching {inscriptions.length} of{" "}
          {totalInscriptions} inscriptions. Clear it in the top bar to search
          everything.
        </div>
      )}

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search words or inscription IDs…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
        <button
          className="btn btn-outline btn-sm"
          onClick={() => setPaletteOpen(true)}
          title="Build a search query by clicking Linear A glyphs"
        >
          🔣 By glyph
        </button>
        <select
          className="select"
          value={mode}
          onChange={(e) => setMode(e.target.value as MatchMode)}
          title="How the query matches words: anywhere in the word, the exact word, or its start/end. IDs only match in 'contains' mode."
        >
          <option value="contains">contains</option>
          <option value="exact">exact word</option>
          <option value="starts">starts with</option>
          <option value="ends">ends with</option>
        </select>
        <select
          className="select"
          value={site}
          onChange={(e) => setSite(e.target.value)}
        >
          <option value="">All sites</option>
          {sites.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className="select"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">All supports</option>
          {types.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className="select"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          title="Dating period (LM = Late Minoan, MM = Middle Minoan)"
        >
          <option value="">All periods</option>
          {periods.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select
          className="select"
          value={scribe}
          onChange={(e) => setScribe(e.target.value)}
          style={{ maxWidth: 180 }}
        >
          <option value="">All scribes</option>
          {scribes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span className="dim">{results.length} results</span>
        <button
          className="btn btn-outline btn-sm"
          onClick={() => setCollPromptOpen((o) => !o)}
          disabled={results.length === 0 || !hasQuery}
          title="Save the result set as a named collection — usable as a scope, in exports, and in the research report"
        >
          + Collection
        </button>
        <button
          className="btn btn-outline btn-sm"
          onClick={exportCsv}
          disabled={results.length === 0}
        >
          Export CSV
        </button>
        <SaveFindingButton
          module="search"
          moduleLabel="Corpus Search"
          defaultTitle={findingTitle}
          summary={findingSummary}
          payload={{ q, mode, site, type, scribe, period }}
          disabled={!hasQuery}
        />
      </div>

      {collPromptOpen && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            margin: "0 0 8px",
            padding: "6px 8px",
            background: "var(--surface-1)",
            border: "1px solid var(--border)",
            borderRadius: 4,
          }}
        >
          <span className="dim" style={{ fontSize: 11 }}>
            Collection name:
          </span>
          <input
            className="input"
            autoFocus
            value={collName}
            onChange={(e) => setCollName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCollPromptOpen(false);
                setCollName("");
              }
              if (e.key === "Enter" && collName.trim()) {
                createCollectionWithItems(
                  collName.trim(),
                  results.map((i) => ({
                    kind: "inscription" as const,
                    value: i.id,
                  })),
                );
                toast(`Saved "${collName.trim()}" (${results.length} tablets)`);
                setCollName("");
                setCollPromptOpen(false);
              }
            }}
            placeholder={`e.g. "${q ? `${q} tablets` : "Search results"}"`}
            style={{ flex: 1, fontSize: 12 }}
          />
          <button
            className="btn btn-sm"
            disabled={!collName.trim()}
            onClick={() => {
              createCollectionWithItems(
                collName.trim(),
                results.map((i) => ({
                  kind: "inscription" as const,
                  value: i.id,
                })),
              );
              toast(`Saved "${collName.trim()}" (${results.length} tablets)`);
              setCollName("");
              setCollPromptOpen(false);
            }}
          >
            Save ({results.length})
          </button>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => {
              setCollPromptOpen(false);
              setCollName("");
            }}
          >
            Cancel
          </button>
        </div>
      )}

      <GlyphPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        initialQuery={q}
        onPick={(query) => setQ(query)}
      />

      {results.length>100 && <div className="toolbar">
        <button disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</button>
        {currentPage*100+1}–{Math.min(currentPage*100+100,results.length)} of {results.length}
        <button disabled={(currentPage+1)*100>=results.length} onClick={()=>setPage(currentPage+1)}>Next</button>
      </div>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Site</th>
                <th>Support</th>
                <th>Content</th>
              </tr>
            </thead>
            <tbody>
              {results.slice(currentPage*100,currentPage*100+100).map((ins) => (
                <tr key={ins.id}>
                  <td>
                    <InscriptionLink id={ins.id} />
                  </td>
                  <td className="site-text">{ins.site}</td>
                  <td className="dim">{ins.support}</td>
                  <td style={{ maxWidth: 600 }}>
                    {ins.words.map((w, i) => (
                      <WordToken key={i} word={w} highlight={q} />
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
    </div>
  );
}
