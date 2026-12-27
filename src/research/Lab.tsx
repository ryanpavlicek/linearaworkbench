import {lazy,useMemo,useState,Suspense} from "react";
import {useWorkbench} from "../store/workbench";
import {useScopedCorpus} from "../store/scope";
import {units, catalogue} from "./units";
import {Export,Table} from "./common";
import {accounts,inferGap,fractions} from "./ledger";
import {partition,paradigms,maskedModel,segment,type Split} from "./structure";
import type {Inscription} from "../lib/types";
import {InscriptionLink} from "../components/InscriptionLink";
import "./lab.css";

const Signs=lazy(()=>import("./Signs"));
const Comparison=lazy(()=>import("./Comparison"));
const Accounts=lazy(()=>import("./Accounts"));
const InferenceLab=lazy(()=>import("./InferenceLab"));
const ValidationLab=lazy(()=>import("./ValidationLab"));
const tabs=["Evidence","Sign images","Paradigms","Ledgers","Reading models","Controls","Account tests","Inference","Validation"];
const seed=271828;
type Selection={rows:Inscription[];focus:Inscription;bundled:boolean};

export default function Lab(){
  const rows=useScopedCorpus().inscriptions;
  const bundled=useWorkbench(s=>s.corpusProvenance.bundled);
  const [tab,setTab]=useState(tabs[0]);
  const [id,setId]=useState("HT13");
  const focus=rows.find(r=>r.id===id)??rows[0];
  const grouped=useMemo(()=>units(rows,bundled),[rows,bundled]);
  if(!focus)return <div className="panel"><h2>Evidence Lab</h2><p>Select records in Scope to begin.</p></div>;
  const props={rows,focus,bundled};
  return <div className="panel lab">
    <h2>Evidence Lab</h2>
    <div className="lab-lead"><b>Experimental studies</b><p>Inspect the original reading, state an assumption and test what it predicts. A candidate score alone cannot establish a meaning.</p>
      <div className="lab-line"><label>Study record <select value={focus.id} onChange={e=>setId(e.target.value)}>
      {rows.map(r=><option key={r.id} value={r.id}>{r.id} · {r.site}</option>)}</select></label>
      <span>{rows.length.toLocaleString()} records · {grouped.length.toLocaleString()} analysis units</span></div>
    </div>
    <nav className="lab-line" aria-label="Evidence studies">{tabs.map(t=><button key={t} onClick={()=>setTab(t)} aria-pressed={tab===t}>{t}</button>)}</nav>
    <Suspense fallback={<p>Loading study…</p>}>
    {tab===tabs[0]&&<Evidence {...props}/>}
    {tab===tabs[1]&&<Signs {...props}/>}
    {tab===tabs[2]&&<Structure {...props} model={false}/>}
    {tab===tabs[3]&&<Ledger {...props}/>}
    {tab===tabs[4]&&<Structure {...props} model/>}
    {tab===tabs[5]&&<Comparison {...props}/>}
    {tab===tabs[6]&&<Accounts {...props}/>}
    {tab===tabs[7]&&<InferenceLab {...props}/>}
    {tab===tabs[8]&&<ValidationLab {...props}/>}
    </Suspense>
  </div>;
}

function Evidence({rows,focus,bundled}:Selection){
  const groups=useMemo(()=>units(rows,bundled),[rows,bundled]);
  const obj=groups.find(g=>g.members.includes(focus.id));
  const review=rows.filter(r=>bundled&&catalogue.correctedTablets.includes(r.id));
  const words=rows.flatMap(r=>r.words).filter(w=>w.includes("-"));
  const counts=new Map<string,number>();
  words.forEach(w=>counts.set(w,(counts.get(w)??0)+1));
  return <>
    <h3>Object and source record</h3>
    <div className="lab-grid"><article><b>{obj?.id}</b> · {focus.support||"Support unknown"}
      <p>{focus.site} · {focus.context||"Undated"} · {focus.scribe||"Hand unassigned"}</p>
      <p>{focus.findspot||"Findspot unspecified"}</p>
      <p>Linked records in scope {obj?.members.map(id=><span key={id}> <InscriptionLink id={id}/></span>)}</p>
      {focus.id.includes("+")&&<p>Joined fragments recorded by the source edition.</p>}
      {bundled&&catalogue.correctedTablets.includes(focus.id)&&<p>Support corrected from stone vessel to tablet.</p>}
    </article><article><b>{counts.size} distinct hyphenated forms</b>
      <p>{[...counts.values()].filter(n=>n===1).length} occur once in this selection.</p>
      <p>{groups.filter(g=>new Set(g.words.filter(w=>w.includes("-"))).size>=2).length} units contain two or more distinct forms.</p>
      <Export name="object-register" data={{groups,concordance:bundled?catalogue:null}}/>
    </article></div>
    <p>Known faces share an object identifier. Independent records are retained when joins remain uncertain. This count is provisional.</p>
    {bundled?<><h3>Catalogue reconciliation</h3>
      <p><a href={catalogue.catalogue}>SigLA tablet index</a> · <a href={catalogue.publication}>GORILA supplement</a> · reviewed {catalogue.reviewed}</p>
      <p>{catalogue.tabletMatches.length} direct identifier matches across the edition. {review.length} support corrections in scope. ZA17 is a tablet per GORILA III, p. 188. Its provenance is uncertain.</p>
      <details><summary>Review {catalogue.needsReview.length} unmatched catalogue identifiers</summary>
        <p>Candidate aliases do not create object links. The Thera series still requires plate identification.</p>
        <Table headers={["SigLA","Local record","Review","Basis"]} rows={catalogue.reconciliation.map(r=>[
          <a href={"https://sigla.phis.me/document/"+encodeURIComponent(r.sigla)+"/"}>{r.sigla}</a>,
          r.local||"—",r.status,r.reason])}/>
      </details>
      <details><summary>Editorial record for the bundled edition</summary>
        <Table headers={["Record","Source","Reviewed","Evidence"]} rows={[
          ...[...catalogue.numerals,...catalogue.supportReviews].map(r=>[r.id,r.before,r.after,r.source]),
          ...catalogue.movedLines.map(r=>[r.origin,r.line,"Moved to "+r.destination,r.source]),
          ...Object.entries(catalogue.retained).map(([id,reason])=>[id,"—","Retained",reason])]}/>
      </details>
      <details><summary>Reviewed changes in this selection</summary>
        <Table headers={["Record","Source label","Reviewed support","Catalogue"]} rows={review.map(r=>[
          <InscriptionLink id={r.id}/>,"Stone vessel",r.support,<a href={"https://sigla.phis.me/document/ZA%20"+r.id.slice(2)+"/"}>SigLA</a>])}/>
      </details></>:<p>Imported edition. The bundled register is disabled. Use explicit object links when importing into PyAegean.</p>}
  </>;
}

function Structure({rows,focus,bundled,model}:Selection&{model:boolean}){
  const [by,setBy]=useState<Split>("object");
  const [prefix,setPrefix]=useState(false);
  const [width,setWidth]=useState(1);
  const [input,setInput]=useState("");
  const {training,test}=useMemo(()=>partition(rows,focus,by,bundled),[rows,focus,bundled,by]);
  const sets=useMemo(()=>model?[]:paradigms(training,test,bundled,prefix,width,seed),[training,test,prefix,width,bundled,model]);
  const prediction=useMemo(()=>model?maskedModel(training,test):null,[training,test,model]);
  const signs=input.trim().toUpperCase().split("-").slice(0,80);
  const hole=signs.indexOf("?");
  const paths=input&&hole<0?segment(signs,training):[];
  const guesses=prediction&&hole>=0?prediction.predict(signs,hole).slice(0,8):[];
  const params={by,focus:focus.id,seed,withheld:test.map(r=>r.id)};
  return <>
    <h3>{model?"Predict a concealed sign":"Kober-style alternations"}</h3>
    <div className="lab-line"><label>Withhold by <select value={by} onChange={e=>setBy(e.target.value as Split)}>
      <option value="object">Object</option><option value="site">Site</option>
      <option value="scribe">Hand</option><option value="formula">Structural template</option></select></label>
      <span>{training.length} training records · {test.length} withheld</span></div>
    <p>Withhold the group containing {focus.id} and any linked faces. Unknown hands share a group. Templates replace numbers and multi-sign words with placeholders.</p>
    {!training.length?<p>Widen the scope or choose a smaller group.</p>:prediction?<><div className="lab-grid">
      <article><b>{prediction.correct} / {prediction.positions} first predictions</b>
        <p>{prediction.top3} within the top three · {prediction.covered} signs seen during training.</p></article>
      <article><b>{prediction.baseline} correct using the commonest sign</b>
        <p>{prediction.novelCorrect} / {prediction.novel} correct on previously unseen forms.</p></article></div>
      <p>The model hides one sign at a time. Smoothed left and right transitions are weighted inversely by sign frequency. Scores are relative weights. Repeated formulae may inflate performance.</p>
      <label>Sign sequence <input value={input} onChange={e=>setInput(e.target.value)} placeholder="KU-? or KU-RO-PA-DE" maxLength={200}/></label>
      <p>Use one ? to rank readings. Enter an uninterrupted sign sequence to rank word boundaries. The lattice uses observed multi-sign forms up to 20 signs and penalizes singletons.</p>
      {hole>=0?<Table headers={["Sign","Weight"]} rows={guesses.map(g=>[g.x,g.weight.toPrecision(4)])}/>:
        <Table headers={["Segmentation","Cost"]} rows={paths.map(g=>[g.words.join(" · "),g.cost.toFixed(2)])}/>}
      <Export name="masked-sign" data={{...params,input,prediction,paths,guesses}}/>
    </>:<>
      <div className="lab-line"><label>Affix <select value={prefix?"start":"end"} onChange={e=>setPrefix(e.target.value==="start")}><option value="end">Suffix</option><option value="start">Prefix</option></select></label>
      <label>Signs <select value={width} onChange={e=>setWidth(Number(e.target.value))}><option>1</option><option>2</option></select></label>
      <Export name="paradigms" data={{...params,prefix,width,draws:199,sets}}/></div>
      <p>At least two stems share both endings or beginnings. Missing cells are predicted from training alone. The tail compares support to the largest support across each of 199 shuffled inventories. Repeated choices of scope and width remain exploratory.</p>
      <Table headers={["Alternation","Shared stems","Objects","Maximum tail","Withheld hits / proposed","Proposals"]} rows={sets.map(g=>[g.alternation,g.shared.join(", "),
        <span title={g.witnesses.join(", ")}>{g.witnesses.length}</span>,g.tail.toFixed(3),
        g.hits.length+" / "+g.predictions.length,<details><summary>Inspect</summary><p>{g.hits.length?"Found "+g.hits.join(", "):"No withheld hits"}</p>{g.predictions.join(", ")}</details>])}/>
    </>}
  </>;
}

function Ledger({rows,bundled}:Selection){
  const [window,setWindow]=useState(0),[approx,setApprox]=useState(false),[reveal,setReveal]=useState(false),[all,setAll]=useState(false);
  const checks=useMemo(()=>accounts(rows,window,approx,bundled),[rows,window,approx,bundled]);
  const balanced=checks.filter(c=>c.agrees);
  const [eq,setEq]=useState("1 + X + X = 2"), [options,setOptions]=useState("1/2, 1/3, 1/4");
  const [items,setItems]=useState("5 + ? + 2"),[total,setTotal]=useState("10");
  const [error,setError]=useState(.1);
  const missing=inferGap(items.split("+").map(t=>t.trim()),total);
  let scores:ReturnType<typeof fractions>=[];
  try{scores=fractions(eq,options,error)}catch{/* show validation guidance below */}
  return <>
    <h3>Blind balance search</h3>
    <div className="lab-line"><label>Item lines <select value={window} onChange={e=>setWindow(+e.target.value)}><option value={0}>Entire prefix</option><option value={6}>Previous 2–6</option><option value={12}>Previous 2–12</option></select></label>
    <label><input type="checkbox" checked={approx} onChange={e=>setApprox(e.target.checked)}/> Include approximate quantities</label>
    <label><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Show mismatches</label>
    <button onClick={()=>setReveal(!reveal)}>{reveal?"Conceal words":"Reveal words"}</button></div>
    <p>{balanced.length} exact balances among {checks.length} candidate windows in {new Set(checks.map(c=>c.object)).size} object groups. Every positive quantity line after two earlier items is tested. Overlapping windows share evidence. Inspect commodities and damage before interpreting.</p>
    <Table headers={["Record","Lines","Predicted","Stated","Difference","Terms","Commodity cues"]} rows={(all?checks:balanced).map(c=>[
      <InscriptionLink id={c.id}/>,c.from+"–"+c.line,c.predicted,c.stated+(c.approx?" ≈":""),c.difference,reveal?c.terms.join(" "):"•••",reveal?c.commodities.join(" "):"•••"])}/>
    <h3>Explicit constraints</h3><p>Editable examples. Enter one equation per line. X denotes a shared fraction. Candidate weights assume a uniform prior and independent ledger errors.</p>
    <div className="lab-grid"><article><label>Account sums<textarea rows={3} value={eq} maxLength={1500} onChange={e=>setEq(e.target.value)}/></label>
    <label>Fraction choices <input value={options} maxLength={180} onChange={e=>setOptions(e.target.value)}/></label>
    <label>Error probability <select value={error} onChange={e=>setError(+e.target.value)}>{[.01,.05,.1,.2,.3].map(v=><option key={v}>{v}</option>)}</select></label>
    {scores.length?<Table headers={["X","Satisfied","Weight"]} rows={scores.map(s=>[s.value,s.match+"/"+s.total,s.probability.toFixed(4)])}/>:<p>Enter positive fractions and sums like 1 + X + X = 2.</p>}</article>
    <article><label>Items with one missing quantity <input value={items} maxLength={180} onChange={e=>setItems(e.target.value)}/></label>
    <label>Stated total <input value={total} onChange={e=>setTotal(e.target.value)}/></label>
    <p>Required value <b>{missing??"No valid solution"}</b></p><p>For several unknown signs or deficits use the exact solver in <code>aegean.research</code>.</p></article></div>
    <Export name="ledger" data={{window,approx,reveal,checks:reveal?checks:checks.map(c=>({...c,terms:[],commodities:[]})),eq,options,error,scores,items,total,missing}}/>
  </>;
}
