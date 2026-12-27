import {estimate} from "./control";
import {random,shuffled} from "./structure";

export interface ComparisonRow {
  form:string; target:string; meaning:string; source:string; language:string;
  role?:string; morphology?:string; from?:number; until?:number; borrowing?:boolean;
}
export function parseRows(text:string) {
  const data:unknown=JSON.parse(text);
  if(!Array.isArray(data)||data.length<3||data.length>2500)
    throw Error("Supply between 3 and 2,500 aligned entries");
  for(const entry of data) {
    if(!entry||typeof entry!=="object"||["form","target","meaning","source","language"].some(k=>
      typeof entry[k]!=="string"||!entry[k].trim()||entry[k].length>240)||
      ["role","morphology"].some(k=>entry[k]!==undefined&&typeof entry[k]!=="string")||
      ["from","until"].some(k=>entry[k]!==undefined&&!Number.isFinite(entry[k]))||
      (entry.borrowing!==undefined&&typeof entry.borrowing!=="boolean")||
      entry.from>entry.until||entry.form.split("-").length>18||entry.target.split(" ").length>18)
      throw Error("Every row needs a form, target units, language, meaning and source. Check the date range.");
  }
  return data as ComparisonRow[];
}

// Limit comparisons to hypotheses with an explicit, attested training pairing.
// Keep loan candidates separate from proposed inherited vocabulary.
export function evaluate(rows:ComparisonRow[],query:string,year:number|null,role:string,morph:string,
                         loan:boolean,seed:number) {
  const sets=new Map<string,ComparisonRow[]>();
  for(const r of rows){
    if((year!==null&&((r.from??-Infinity)>year||(r.until??Infinity)<year))||
      (role&&r.role!==role)||(morph&&morph!==r.morphology)||!!r.borrowing!==loan)continue;
    if(!sets.has(r.language))sets.set(r.language,[]);
    sets.get(r.language)!.push(r);
  }
  const out=[];
  for(const [language,entries] of sets){
    const train=entries.filter(e=>e.form!==query);
    const observations=entries.filter(e=>e.form===query);
    if(!observations.length||new Set(train.map(x=>x.form)).size<2)continue;
    const symbols=new Set(train.flatMap(p=>p.form.split("-")));
    if(query.split("-").some(x=>!symbols.has(x)))continue;
    const draw=random(seed),targets=train.map(e=>e.target.trim().split(/\s+/));
    const predict=(t:string[][])=>{
      const model=estimate(train.map((e,i)=>({x:e.form.split("-"),y:t[i]})),8);
      const x=query.split("-");
      const grade=(s:string)=>{
        const y=s.trim().split(/\s+/);
        return y.reduce((sum,v,j)=>{
          const weights=x.map((_,i)=>Math.exp(-6*Math.abs((i+.5)/x.length-(j+.5)/y.length)));
          return sum+Math.log(x.reduce((n,k,i)=>n+weights[i]*(model.get(k)?.get(v)??1e-6),0)/weights.reduce((a,b)=>a+b,0));
        },0)/y.length;
      };
      return Math.max(...observations.map(e=>grade(e.target)));
    };
    const value=predict(targets),scores=Array.from({length:39},()=>predict(shuffled(targets,draw)));
    const tail=(1+scores.filter(n=>n>=value-1e-10).length)/40;
    out.push({language,value,tail,examples:train.length,observations});
  }
  return out.map(x=>({...x,adjusted:Math.min(1,x.tail*out.length)})).sort((a,b)=>a.adjusted-b.adjusted);
}
