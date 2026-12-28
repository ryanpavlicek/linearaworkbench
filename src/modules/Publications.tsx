import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, BookOpen, Download, Eye, EyeOff, FileText, RotateCcw } from "lucide-react";
import { upstreamAsset } from "../lib/helpers";
import { experiment, studyGroup } from "../research/reportOne";
import { table6Mask } from "../research/wordParallels";
import { isScopeActive } from "../store/scope";
import { useWorkbench } from "../store/workbench";
import "./publications.css";

const report = import.meta.env.BASE_URL + "research/technical-report-1/";
const forms = [
  { word: "PA-DE", signs: "𐘂𐘦" },
  { word: "*306-TU", signs: "𐙚𐘹" },
  { word: "*324-DI-RA", signs: "𐙰𐘆𐘴" },
];
const faces = [
  { name: "HT 9a", page: 55, order: [0, 1, 2], lines: ["2", "2–3", "4"] },
  { name: "HT 9b", page: 55, order: [0, 1, 2], lines: ["2", "3", "3"] },
  { name: "HT 122a", page: 243, order: [2, 0, 1], lines: ["5", "5", "6"] },
];
const label = (id: string) => id.replace(/^(.*?)(\d)/, "$1 $2");
type Direction = ReturnType<typeof experiment>["directions"][number];
function rank(m: Direction["partner"]) {
  if (!m) return "No match";
  return "#" + m.first + (m.last === m.first ? "" : "–" + m.last);
}

function Shortlist({ result, onSearch }: { result: Direction; onSearch?: () => void }) {
  const { from, to, matches } = result;
  return <section className="pub-list">
    <h4>Starting from {label(from)} <span>{matches.length} candidates</span></h4>
    <ol>
      {matches.filter(m => m.first <= 5).map(m =>
        <li key={m.target.id} className={m.target.id === to ? "pub-pair" : ""}>
          <span>{rank(m)}</span>
          <strong>{label(m.target.id)}</strong>
          <span className="pub-match">{m.overlap.join(" · ")}</span>
          <span>{m.score.toFixed(4)}</span>
        </li>)}
    </ol>
    {onSearch && <button className="btn btn-outline" onClick={onSearch}>
      Search from {label(from)} <ArrowRight size={14} aria-hidden />
    </button>}
  </section>;
}

function Demo() {
  const open = useWorkbench(s => s.setActiveModule);
  const sameEdition = useWorkbench(s => s.corpusProvenance.bundled && !isScopeActive(s.scope));
  const [mask, setMask] = useState(new Set<string>());
  const { hits, directions } = useMemo(() => experiment(mask), [mask]);
  const remaining = forms.filter(f => !mask.has(f.word)).length;
  const fullSet = mask.size > forms.length;
  function toggle(word: string) {
    // Leave the Table 6 control when returning to the three-word experiment.
    const next = new Set(fullSet ? forms.map(f => f.word) : mask);
    if (next.has(word)) next.delete(word);
    else next.add(word);
    setMask(next);
  }
  function search(id: string) {
    open("parallels", { payload: { focus: id + "a", metric: "cosine", single: false, all: false, excluded: [...mask] } });
  }
  return <>
    <p className="pub-kicker">Interactive demonstration · Figure 1 &amp; Table 4</p>
    <h3>Can you still find the other tablet?</h3>
    <p>HT 9 and HT 122 share three spellings in a different order. Hide a spelling across all 348 objects
      and watch each tablet’s rank in the other’s results. Try hiding two.</p>
    <div className="pub-plate">
      <table aria-label="Shared spellings in transcription order">
        <tbody>{faces.map(face => <tr key={face.name}>
          <th scope="row"><a href={upstreamAsset("papers/GORILA-Vol1.pdf#page=" + face.page)}
            target="_blank" rel="noreferrer" title="Open the edition in GORILA I">{face.name}</a></th>
          {face.order.map((i, pos) => {
            const { word, signs } = forms[i];
            return <td key={word} className={mask.has(word) ? "pub-hidden" : ""}>
              <span aria-hidden>{signs}</span>
              <b>{word}</b> <small>l. {face.lines[pos]}</small>
            </td>;
          })}
        </tr>)}</tbody>
      </table>
      <p>Only shared forms are shown. Each face links to the original edition in <i>GORILA</i> I (PDF).</p>
    </div>
    <div className="pub-actions pub-controls" role="group" aria-label="Hide or restore spellings">
      {forms.map(({ word }) => {
        const hidden = mask.has(word);
        const Icon = hidden ? EyeOff : Eye;
        return <button key={word} className="btn btn-outline" aria-pressed={hidden}
          aria-label={"Hide " + word} onClick={() => toggle(word)}>
          <Icon size={15} aria-hidden /> {word}
        </button>;
      })}
      <button className="btn btn-outline" aria-pressed={fullSet}
        onClick={() => setMask(new Set(fullSet ? [] : table6Mask))}>
        Hide Table 6 set
      </button>
      <button className="btn btn-ghost" disabled={!mask.size} onClick={() => setMask(new Set())}>
        <RotateCcw size={14} aria-hidden /> Restore all
      </button>
    </div>
    <div role="status" aria-atomic="true">
      <div className="pub-ranks">
        {directions.map(d => <div key={d.from}>
          <span>{label(d.from)} → {label(d.to)}</span>
          <strong>{rank(d.partner)}</strong>
        </div>)}
        <div><span>Group hits in top five</span><strong>{hits} / {studyGroup.size}</strong></div>
      </div>
      <p className="pub-finding">{fullSet && <span>All 19 Table 6 items and their mapped variants are hidden. The three remaining group hits share TA-NA-TI. </span>}
        {remaining === 3 && "Each tablet ranks the other first. Two of the three spellings occur only on this pair in the tablet sample."}
        {remaining === 2 && "With two shared spellings left, the pair still appears in both top fives."}
        {remaining === 1 && "One spelling still connects the tablets, but the partner falls below fifth place in both directions."}
        {remaining === 0 && "The tablets no longer share an eligible spelling. The search excludes the partner before ranking starts."}
      </p>
    </div>
    <div className="pub-lists">{directions.map(d =>
      <Shortlist key={d.from} result={d} onSearch={sameEdition ? () => search(d.from) : undefined} />)}
    </div>
    <p className="pub-note">The lists show rarity-weighted cosine scores through fifth place, including ties.
      A group hit means another member of the published group appeared in the first five. Hits are averaged
      across possible tie orders. The Table 6 control removes the published spellings from Davis and Valério (2020)
      and their mapped variants. <a href={report + "#methods"}>Read the methods</a>.</p>
    {sameEdition
      ? <p className="pub-note">Search from either tablet to carry these exclusions into Word parallels.</p>
      : <p className="pub-note">This experiment uses the archived sample. Your current corpus and scope are unchanged.
        To carry exclusions into Word parallels, use the full bundled corpus.</p>}
    <div className="pub-reading">
      <h4>Look at the word the search leaves out</h4>
      <p>On line 4 of HT 122a, <b>QA-*310-I</b> precedes these shared words. If it represents entry 13 in
        the proposed sequence, the order becomes 13, 16, 14, 15. A simple rotation no longer explains it.
        The identification is open to interpretation. <a href={report + "#comparison"}>Follow the comparison in §5</a>.</p>
    </div>
  </>;
}

export default function Publications() {
  const demo = useRef<HTMLElement>(null);
  return <div className="panel pub">
    <h2>Research &amp; Publications</h2>
    <article>
      <header className="pub-head">
        <p className="pub-kicker">Technical Report No. 1</p>
        <h3>Retrieving parallels among Linear A tablets</h3>
        <p className="pub-subtitle">Candidate selection and ranking in the Linear A Research Workbench</p>
        <p className="pub-byline">Ryan Pavlicek <span>·</span> <time dateTime="2026-12-28">28 December 2026</time> <span>·</span> Independent report, not peer reviewed</p>
        <p>How much does ranking help once two tablets share a spelling? This study tests the search
          against published comparisons and shows why the words left out of a match matter.</p>
        <div className="pub-actions">
          <a className="btn" href={report}><BookOpen size={16} aria-hidden /> Read report</a>
          <button className="btn btn-outline" onClick={() => demo.current?.focus()}>
            <ArrowDown size={16} aria-hidden /> Try demonstration
          </button>
          <a className="btn btn-outline" href={report + "report.pdf"}><FileText size={16} aria-hidden /> PDF · 9 pages</a>
          <a className="btn btn-outline" href={report + "reproduce.zip"} download>
            <Download size={16} aria-hidden /> Reproducibility package
          </a>
        </div>
      </header>
      <section className="pub-demo" ref={demo} tabIndex={-1} aria-label="HT 9 and HT 122 experiment">
        <Demo />
      </section>
      <section className="pub-section">
        <h3>What did the test show?</h3>
        <p>In the initial masked test, three rules based on counted entries each recovered none of 26 cited parallels.
          The word search followed that test. The example above was selected after inspecting the rankings.</p>
        <p>In a group of eleven objects already known to share vocabulary, cosine found another member in
          the first five results for <b>10 queries</b>. Choosing at random among objects sharing a spelling
          would do so for <b>9.99 queries</b> on average. Counting distinct shared words retrieved a larger
          fraction of group members than cosine did (26.6% versus 20.0% mean recall).
          These results describe retrieval in this sample. They establish no translation. <a href={report + "#results"}>See the results</a>.</p>
      </section>
      <section className="pub-section">
        <h3>Reproduce the findings</h3>
        <p><a href={report + "reproduce.zip"} download>Download the ZIP</a> and open <code>README.md</code>.
          It includes the two studies, protocols, filtered inputs, judgments, rankings, code and offline demonstrations.
          Run <code>python3 audit.py</code> and <code>python3 check_case.py</code> in the extracted folder to
          check Tables 2–4 with the Python standard library.</p>
        <p><a href={report + "SHA256SUMS.txt"}>SHA-256 checksums</a> · <a href={report + "#contributions"}>Author contributions and AI use</a></p>
      </section>
      <section className="pub-section">
        <h3>Cite this report</h3>
        <p>Pavlicek, Ryan. 2026. <cite>Retrieving parallels among Linear A tablets. Candidate selection and ranking
          in the Linear A Research Workbench.</cite> Linear A Research Workbench, Technical Report No. 1.{" "}
          <a href={report}>https://linearaworkbench.xyz/research/technical-report-1/</a></p>
        <p><a href={report + "citation.bib"} download>Download BibTeX</a></p>
      </section>
    </article>
  </div>;
}
