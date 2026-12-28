import { useMemo, useState } from "react";
import { InscriptionLink } from "../components/InscriptionLink";
import { SaveFindingButton } from "../components/SaveFindingButton";
import { WordToken } from "../components/WordToken";
import { flag, input, option, textInput } from "../lib/findingContext";
import { Export } from "../research/common";
import {
  eligibleWord, methods, table6Mask, wordIndex, wordParallels,
  type WordMetric, type WordObject,
} from "../research/wordParallels";
import { useScopedCorpus } from "../store/scope";
import { useWorkbench } from "../store/workbench";
import "./wordParallels.css";

const metrics = Object.keys(methods) as WordMetric[];
const rank = (m: { first: number; last: number }) =>
  m.first === m.last ? String(m.first) : m.first + "–" + m.last;
const normalize = (id: string) => id.replace(/\s/g, "").toUpperCase();

function Evidence({ obj, overlap, faces }: {
  obj: WordObject;
  overlap: string[];
  faces: Map<string, string[]>;
}) {
  return <div className="wp-evidence">
    {obj.members.map(id => {
      const words = faces.get(id)!.filter(w => overlap.includes(w));
      return <div className="wp-row" key={id}>
        <InscriptionLink id={id} />
        {words.length ? words.map((word, i) => <span className="wp-form" key={i}><WordToken word={word} /></span>)
          : <span className="dim">No shared form</span>}
      </div>;
    })}
  </div>;
}

export default function WordParallels() {
  const rows = useScopedCorpus().inscriptions;
  const bundled = useWorkbench(s => s.corpusProvenance.bundled);
  const openModule = useWorkbench(s => s.setActiveModule);
  const [focus, setFocus] = useState(() =>
    textInput("focus", useWorkbench.getState().moduleIntent?.focus ?? ""));
  const [all, setAll] = useState(() => flag("all", focus
    ? rows.some(r => r.id === focus && r.support !== "Tablet")
    : !rows.some(r => r.support === "Tablet")));
  const [single, setSingle] = useState(() => flag("single"));
  const [metric, setMetric] = useState(() => option("metric", "cosine", metrics));
  const [mask, setMask] = useState(() => {
    const saved = input("excluded");
    return new Set<string>(Array.isArray(saved)
      ? saved.filter(w => typeof w === "string" && eligibleWord(w)) : []);
  });
  const [filter, setFilter] = useState("");
  const [full, setFull] = useState(false);
  const grouped = bundled && !single;
  const index = useMemo(() => wordIndex(rows, bundled, !all, single), [rows, bundled, single, all]);
  const { objects, faces, df } = index;
  const query = focus ? objects.find(o => o.members.includes(focus) || o.id === focus)
    : (bundled && objects.find(o => o.members.includes("HT9a"))) ||
      objects.find(o => o.terms.length) || objects[0];
  const result = useMemo(() => query && wordParallels(index, query, metric, mask),
    [index, query, metric, mask]);

  const needle = normalize(filter);
  const suggestions = !needle ? [] : objects.filter(o =>
    [o.id, ...o.members, ...o.terms].some(s => normalize(s).includes(needle)))
    .sort((a, b) => Number(normalize(b.id) === needle) - Number(normalize(a.id) === needle));
  function choose(id: string) {
    setFilter("");
    setFocus(id);
    setFull(false);
  }
  function chooseSuggestion(o: WordObject) {
    choose(o.members.find(id => normalize(id) === needle) ?? o.members[0]);
  }
  function toggle(word: string) {
    const next = new Set(mask);
    if (next.has(word)) next.delete(word);
    else next.add(word);
    setMask(next);
  }
  const settings = { focus: query?.members.find(id => id === focus) ?? query?.members[0],
    all, single, metric, excluded: [...mask] };
  const matches = result?.matches ?? [];
  const top = matches.filter(m => m.first <= 5);
  const description = (grouped ? "objects" : "records");
  return <div className="panel wp">
    <h2>Word parallels</h2>
    <p className="panel-desc">Find texts that share spellings even when their order changes.
      Each distinct word counts once per {grouped ? "object" : "record"}. A match is a lead for inspection.{" "}
      <button className="wp-demo-link" onClick={() => openModule("publications")}>Try the HT 9 and HT 122 experiment</button></p>

    <div className="wp-controls">
      <label>Find by ID or word
        <input className="input" type="search" placeholder="HT 9 or PA-DE" value={filter}
          onChange={e => setFilter(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && suggestions.length) chooseSuggestion(suggestions[0]);
            if (e.key === "Escape") setFilter("");
          }} />
      </label>
      <label>Query {grouped ? "object" : "record"}
        <select className="select" value={query?.id ?? ""}
          onChange={e => choose(objects.find(o => o.id === e.target.value)!.members[0])}>
          {!query && <option value="">Choose in scope</option>}
          {objects.map(o => <option key={o.id} value={o.id}>{o.id} · {o.terms.length} words</option>)}
        </select>
      </label>
      <label>Rank by
        <select className="select" value={metric} onChange={e => setMetric(e.target.value as WordMetric)}>
          {metrics.map(m => <option key={m} value={m}>{methods[m]}</option>)}
        </select>
      </label>
      <label>Support
        <select className="select" value={all ? "all" : "tablets"} onChange={e => setAll(e.target.value === "all")}>
          <option value="tablets">Tablets only</option><option value="all">All in scope</option>
        </select>
      </label>
    </div>
    {needle && <div className="wp-row wp-picker">
      <span role="status">{suggestions.length} {description} found</span>
      <button className="word-link" onClick={() => setFilter("")}>Clear search</button>
      {suggestions.length > 0 && <div className="wp-row wp-options">
        {suggestions.map(o => <button className="btn btn-sm btn-outline" key={o.id}
          onClick={() => chooseSuggestion(o)}>{o.id}</button>)}
      </div>}
    </div>}
    <div className="wp-row wp-scope">
      {bundled && <label><input type="checkbox" checked={single}
        onChange={e => setSingle(e.target.checked)} /> Separate faces</label>}
      <span>{faces.size} records · {index.documentCount} objects · {objects.filter(o =>
        o.terms.some(w => !mask.has(w))).length} {description} with eligible words</span>
    </div>
    {mask.size > 0 && <div className="wp-row wp-excluded">
      <b>Excluded across the corpus</b>
      {[...mask].map(w => <button key={w} className="word-link" aria-label={"Restore " + w}
        onClick={() => toggle(w)}>{w} ×</button>)}
      <button className="btn btn-sm" onClick={() => setMask(new Set())}>Restore all</button>
    </div>}
    {query && result ? <>
      <section className="wp-query" aria-label="Query words">
        <div className="wp-row">
          <h3>{query.id}</h3>
          {query.site}
          {query.members.map(id => <InscriptionLink key={id} id={id} />)}
          <span className="wp-count">{result.terms.length} distinct words in use</span>
        </div>
        {query.terms.length > 0 && <>
          <p>Select a word to exclude or restore it everywhere. Numbers show how many objects contain it.</p>
          <div className="wp-row">
            {query.terms.map(w => <button key={w} className="wp-chip"
              aria-pressed={mask.has(w)} aria-label={"Exclude " + w} onClick={() => toggle(w)}>
              {w} <span>{df.get(w)}</span>
            </button>)}
          </div>
        </>}
      </section>
      <div className="wp-row wp-heading">
        <h3 aria-live="polite">{matches.length} {matches.length === 1 ? "parallel" : "parallels"}</h3>
        {metric === "rarest" && result.rarest && <b>Lookup · {result.rarest}</b>}
        <div className="wp-row wp-count">
          <SaveFindingButton module="parallels" moduleLabel="Word parallels"
            defaultTitle={query.id + " · " + methods[metric]} payload={settings}
            summary={[query.id + " · " + methods[metric] + " across " + objects.length + " " + description,
              "Excluded: " + ([...mask].join(", ") || "none"),
              top.map(m => "#" + rank(m) + " " + m.target.id + " (" + m.overlap.join(", ") + ")").join("\n")
                || "No match"].join("\n")} />
          <Export name="word-parallels" data={{
            ...settings, grouped, methodVersion: 1, query: query.id, members: query.members,
            terms: result.terms, rarest: result.rarest, frequencies: Object.fromEntries(df),
            documentCount: index.documentCount,
            candidates: objects.filter(o => o.parent !== query.parent)
              .map(o => ({ id: o.id, parent: o.parent, members: o.members })),
            results: matches.map(({target, ...m}) => ({ ...m, id: target.id, members: target.members })),
          }} />
        </div>
      </div>
      {matches.length === 0 ? <p className="callout" role="status">
        {!query.terms.length ? "This record has no eligible words."
          : !result.terms.length ? "All query words are excluded. Restore a word to search again."
          : metric === "cosine" && !result.queryNorm ? "All query words occur everywhere in scope. Try distinct shared words."
          : "No positive match with these words and settings."}
      </p> : <>
        <p>Showing {full ? matches.length : top.length} of {matches.length} {matches.length === 1 ? "match" : "matches"}{!full && matches.length > 5 && " in the first five ranks, including ties"}.
          Shared forms appear in transcription order with intervening entries omitted.</p>
        {(full ? matches : top).map(m => {
          const priority = (o: WordObject) => o.members.filter(id =>
            faces.get(id)!.some(w => m.overlap.includes(w)));
          const ids = [...new Set([...priority(query), ...priority(m.target), ...query.members, ...m.target.members])];
          const compare = ids.length <= 4 ? ids : [priority(query)[0], priority(m.target)[0]];
          return <article key={m.target.id} className="wp-result" aria-label={"Match " + m.target.id}>
            <div className="wp-row">
              <b className="wp-rank">#{rank(m)}</b>
              <h3>{m.target.id}</h3>
              <span>{m.target.site}</span>
              <span className="wp-count">{m.overlap.length} shared</span>
              {metric === "cosine" && <strong title={String(m.score)}>Cosine {m.score.toFixed(6)}</strong>}
              {m.first <= 5 && m.last > 5 && <span>{(100 * m.credit).toFixed(1)}% top-five credit</span>}
            </div>
            <div className="wp-pair">
              <Evidence obj={query} overlap={m.overlap} faces={faces} />
              <Evidence obj={m.target} overlap={m.overlap} faces={faces} />
            </div>
            <div className="wp-row">
              <button className="btn btn-sm btn-outline" onClick={() => choose(m.target.members[0])}>
                Search from {m.target.id}
              </button>
              <button className="btn btn-sm btn-outline"
                onClick={() => openModule("compare", { payload: { ids: compare } })}>
                {ids.length <= 4 ? "Compare faces" : "Compare first matching faces"}
              </button>
            </div>
          </article>;
        })}
        {matches.length > top.length && <button className="btn btn-outline" onClick={() => setFull(!full)}>
          {full ? "Show first five ranks" : "Show all " + matches.length + " matches"}
        </button>}
      </>}
    </> : <p className="callout">{objects.length
      ? "The selected record is outside this scope. Choose another query or change the support or scope."
      : "No records for this support in scope. Try all supports or widen the scope."}</p>}
    <details className="wp-method">
      <summary>How ranking works and how to exclude a published word list</summary>
      <p>Search uses exact hyphenated forms in the edition, including starred signs and subscripts.
        It skips visible damage, numbers and four accounting forms (KU-RO, KI-RO, KU-RA, PO-TO-KU-RO).
        Only linked faces in the current scope are grouped. Imported records stay separate.
        Separate faces keeps object frequencies and excludes all faces of the query object.</p>
      <p>Cosine compares binary word vectors weighted by ln(N / frequency). N includes objects with
        no eligible words. Scores are rounded to 12 decimals. Distinct shared words
        gives each spelling equal weight. Rarest repeated word takes the first least frequent query
        spelling found elsewhere and ties all its matches. Equal scores split the remaining
        top-five slots evenly. Export study includes all positive matches.</p>
      <p>For a sensitivity check, replace the exclusions with 26 spellings mapped to the 19 entries
        in Davis &amp; Valério (2020), table 6, including variants and the disputed joined form
        A-RA-JU-U-DE-ZA. This changes the search for every query until you restore the words.</p>
      <button className="btn btn-outline" onClick={() => setMask(new Set(table6Mask))}>
        Exclude table 6 spellings
      </button>
    </details>
  </div>;
}
