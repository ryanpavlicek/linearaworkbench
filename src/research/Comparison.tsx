import {useEffect,useMemo,useRef,useState} from "react";
import type {Inscription} from "../lib/types";
import {PHONETIC_MAP} from "../data/phoneticMap";
import {COMPARISON_LANGUAGES} from "../data/languages";
import {Export,Table,pct} from "./common";
import {control,type Dictionary} from "./control";
import {evaluate,parseRows} from "./correspondence";
import {missing} from "./units";
import type {calibrate} from "./calibration";

type Simulation=ReturnType<typeof calibrate>;
type ComparisonResult=ReturnType<typeof evaluate>;
export default function Comparison({rows,bundled}:{rows:Inscription[];bundled:boolean}) {
  const [seed,setSeed]=useState(271828),[draws,setDraws]=useState(199),[threshold,setThreshold]=useState(.55);
  const [busy,setBusy]=useState(false),[progress,advance]=useState(0);
  const [result,setResult]=useState<Simulation|null>(null),[error,fail]=useState("");
  const [lang,language]=useState("linearb"),[dict,setDict]=useState<Dictionary|null>(null);
  const [cap,setCap]=useState(995);
  const worker=useRef<Worker|null>(null);
  const [term,setTerm]=useState("");
  const words=useMemo(()=>[...new Set(rows.flatMap(r=>r.words).filter(w=>w.includes("-")&&!missing(w).length))],[rows]);
  const run=useMemo(()=>dict?control(dict,seed,cap):null,[dict,seed,cap]);
  useEffect(()=>{
    const ac=new AbortController();
    setDict(null);
    fetch(import.meta.env.BASE_URL+"controls/"+lang+".json",{signal:ac.signal})
      .then(res=>{if(!res.ok)throw Error("Dictionary unavailable");return res.json()})
      .then(v=>{if(!ac.signal.aborted)setDict(v)})
      .catch(e=>{if(!ac.signal.aborted)fail(String(e))});
    return ()=>ac.abort();
  },[lang]);
  useEffect(()=>{
    setResult(null);setBusy(false);
    return ()=>worker.current?.terminate();
  },[words,seed,threshold,draws]);
  function start() {
    worker.current?.terminate();
    setResult(null);advance(0);fail("");setBusy(true);
    try{
      const w=new Worker(new URL("./study.worker.ts",import.meta.url),{type:"module"});
      worker.current=w;
      w.onmessage=e=>{
        if(e.data.n!==undefined){advance(e.data.n);return}
        if(e.data.error)fail(e.data.error);else setResult(e.data.result);
        setBusy(false);w.terminate();
      };
      w.onerror=()=>{fail("Worker interrupted. No results were saved.");setBusy(false);w.terminate()};
      w.postMessage({words,seed,draws,threshold,map:PHONETIC_MAP,keys:Object.values(COMPARISON_LANGUAGES).flatMap(xs=>xs.map(x=>x.w))});
    }catch(e){setBusy(false);fail(String(e))}
  }
  return <>
    <h3>Known-script control</h3>
    <p>Hide the sign key and fit a probabilistic correspondence table to paired words and syllable sequences. Every fifth shuffled form stays out of training. Compare against shuffled target sequences and a majority guess. This supervised control is easier than interpreting unknown text.</p>
    <div className="lab-line"><label>Language <select value={lang} onChange={e=>language(e.target.value)}>
      <option value="linearb">Linear B</option><option value="cypriot">Cypriot</option></select></label>
    <label>Maximum forms <select value={cap} onChange={e=>setCap(+e.target.value)}>{[20,50,100,995].map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Seed <input type="number" min={0} value={seed} onChange={e=>setSeed(Number(e.target.value)>>>0)}/></label></div>
    {dict&&run&&<>
      <p>{run.train} training forms · {run.test} unseen forms · {run.paired.known} / {run.paired.total} positions covered</p>
      <Table headers={["Model","Correct positions","Exact forms","Missed forms"]} rows={[
        ...(["paired","shuffled"] as const).map(k=>[k,pct(run[k].correct/run[k].total),run[k].exact,
          <details><summary>Inspect</summary>{run[k].mistakes.join(", ")}</details>]),
        ["Majority",pct(run.paired.baseline/run.paired.total),"—","—"]]}/>
      <Export name="known-script" data={{lang,...run,source:dict.source}}/>
      <details><summary>Inspect {Object.keys(dict.lexicon).length} dictionary entries</summary>
        <p><a href={dict.source}>Source edition</a> · {dict.licence}</p>
        <input aria-label="Filter dictionary" placeholder="Form, lemma or gloss" value={term} onChange={e=>setTerm(e.target.value)}/>
        <Table headers={["Form","Lemma","Gloss","Citation"]} rows={Object.entries(dict.lexicon)
          .filter(([w,e])=>[w,e.lemma,e.gloss].join(" ").toLowerCase().includes(term.toLowerCase()))
          .map(([w,e])=>[w,e.lemma,e.gloss,[e.site,e.citation,e.license].filter(Boolean).join(" · ")||"See source"])}/>
      </details>
    </>}
    {error&&<p role="alert">{error}</p>}
    {bundled&&<>
      <h3>How many matches survive a change of readings?</h3>
      <p>Shuffle consonant rows by length and vowel columns consistently, preserving repeated signs. Each trial repeats the entire search over all nine built-in wordlists. This uses the default sound map and costs. Your overrides stay separate.</p>
      <div className="lab-line"><label>Trials <select value={draws} onChange={e=>setDraws(+e.target.value)}>
        {[19,99,199,999].map(n=><option key={n}>{n}</option>)}</select></label>
        <label>Distance cutoff <input type="number" value={threshold} min={0} max={1} step={.05} onChange={e=>setThreshold(Math.min(1,Math.max(0,+e.target.value)))}/></label>
        <button disabled={busy||!words.length} onClick={start}>Run {words.length} forms</button>
        {busy&&<><progress value={progress} max={draws}/><button onClick={()=>{worker.current?.terminate();setBusy(false)}}>Cancel</button></>}
      </div>
      {result&&<><Table headers={["Rule","Observed","Null median","Central 95%","At least observed","Tail"]} rows={result.summary.map(s=>[
        s.k==="near"?"Below 0.30":s.k==="hits"?"At cutoff or closer":"Exact",s.observed,s.median,s.lower+"–"+s.upper,s.ge,s.tail.toFixed(4)])}/>
        <p>These tails describe whole-search counts under a specific null. They do not assign probabilities to individual cognates.</p>
        <Export name="sound-shuffle" data={result}/></>}
    </>}
    <ComparePairs/>
  </>;
}

function ComparePairs(){
  const [result,set]=useState<ComparisonResult|null>(null);
  const [text,input]=useState(""),[query,focus]=useState(""),[role,setRole]=useState(""),[morph,setMorph]=useState("");
  const [year,setYear]=useState(""),[loan,setLoan]=useState(false),[error,fail]=useState("");
  const [running,wait]=useState(false);
  const ref=useRef<Worker|null>(null);
  useEffect(()=>()=>ref.current?.terminate(),[]);
  const params={text,query,role,morph,year,loan};
  return <>
    <h3>Test a correspondence proposal</h3>
    <p>Supply cited pairings as JSON. Target units are space-separated. Separate borrowed and inherited proposals. Restrict dates with signed years, with negative values for BCE. Unspecified dates remain eligible.</p>
    <code>{'{"form":"X-Y","target":"a b","language":"Demo","meaning":"example","source":"citation","role":"item","morphology":"noun","from":-1600,"until":-1400,"borrowing":false}'}</code>
    <fieldset disabled={running} onChange={()=>set(null)}>
      <textarea aria-label="Cited pairings" value={text} maxLength={500000} onChange={e=>input(e.target.value)} placeholder="Paste an array of pairings"/>
      <div className="lab-line">
        <label>Withheld form <input value={query} onChange={e=>focus(e.target.value)}/></label>
        <label>Role <input value={role} onChange={e=>setRole(e.target.value)}/></label>
        <label>Morphology <input value={morph} onChange={e=>setMorph(e.target.value)}/></label>
        <label>Year <input type="number" value={year} onChange={e=>setYear(e.target.value)}/></label>
        <label><input type="checkbox" checked={loan} onChange={e=>setLoan(e.target.checked)}/> Loans only</label>
      </div>
      <button onClick={()=>{
        set(null);fail("");
        try{
          const rows=parseRows(text);
          const w=new Worker(new URL("./correspondence.worker.ts",import.meta.url),{type:"module"});
          ref.current=w;wait(true);
          w.onmessage=e=>{wait(false);set(e.data);w.terminate()};
          w.onerror=()=>{wait(false);fail("Computation interrupted.");w.terminate()};
          w.postMessage({rows,query:query.trim(),year:year?+year:null,role,morph,loan});
        }catch(e){fail(String(e))}
      }}>Test held-out pairings</button>
    </fieldset>
    {running&&<button onClick={()=>{ref.current?.terminate();wait(false)}}>Cancel analysis</button>}
    {error&&<p role="alert">{error}</p>}
    {result&&<>
      <p>Require two other distinct forms and training coverage of every sign. The strongest held-out alignment is checked against 39 shuffled pairings, with correction across languages tested. A tail above .05 leaves the comparison unresolved.</p>
      <Table headers={["Language","Training pairs","Mean log score","Adjusted tail","Decision"]} rows={result.map(x=>[x.language,x.examples,x.value.toFixed(3),x.adjusted.toFixed(3),x.adjusted<=.05?"Review":"Unresolved"])}/>
      <Export name="correspondences" data={{...params,result,seed:271828,draws:39}}/>
    </>}
  </>;
}
