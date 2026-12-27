import type { Inscription } from "../lib/types";
import {objectId} from "./units";

export type Q = [bigint,bigint];
function reduced(p:bigint,q:bigint):Q {
  let a=p<0n?-p:p,b=q;
  while(b){const rem=a%b;a=b;b=rem}
  return [p/a,q/a];
}
export function numberOf(raw:string): Q|null {
  const t=raw.trim().replace(/^≈\s*/,"").normalize("NFKC").replace("⁄","/");
  if(!/^\d{1,12}(\/\d{1,12})?$/.test(t))return null;
  const [n,d]=t.split("/").map(BigInt);
  if(d!==undefined&&(d===0n||d<=n))return null;
  return reduced(n,d??1n);
}
export const plus = (a:Q,b:Q):Q=>reduced(a[0]*b[1]+a[1]*b[0],a[1]*b[1]);
export const diff = (a:Q,b:Q):Q=>plus(a,[-b[0],b[1]]);
export const label = ([n,d]:Q)=>n.toString()+(d===1n?"":"/"+d.toString());
export const zero:Q=[0n,1n];

export function accounts(rows:Inscription[],window:number,includeApprox:boolean,bundled:boolean) {
  const results=[];
  for(const r of rows){
    const numbered=r.lines.map((tokens,i)=>({i,tokens,approx:tokens.some(t=>t.includes("≈")),
      q:tokens.reduce((acc,t)=>plus(acc,numberOf(t)??zero),zero)})).filter(line=>line.q[0]>0n);
    for(let j=2;j<numbered.length;j++){
      const last=numbered[j];
      for(let start=window?Math.max(0,j-window):0;start<=(window?j-2:0);start++){
        const entries=numbered.slice(start,j);
        const approx=last.approx||entries.some(e=>e.approx);
        if(approx&&!includeApprox)continue;
        const sum=entries.reduce((s,e)=>plus(s,e.q),zero);
        const delta=diff(sum,last.q);
        // Identify possible balances before revealing the vocabulary.
        const agrees=delta[0]===0n;
        const terms=last.tokens.filter(t=>t.includes("-"));
        const commodities=[...new Set(entries.flatMap(e=>e.tokens.filter(t=>/^(VIN|OLE|GRA|FIC|CAP|OVIS|BOS)(\+|$)/.test(t))))];
        results.push({id:r.id,object:objectId(r.id,bundled),site:r.site,from:entries[0].i+1,line:last.i+1,terms,
          commodities,approx,agrees,predicted:label(sum),stated:label(last.q),difference:label(delta),final:j===numbered.length-1});
      }
    }
  }
  return results;
}

export function inferGap(values:string[], total:string) {
  const target=numberOf(total);
  if(!target||values.filter(x=>x==="?").length!==1)return null;
  let q=target;
  for(const s of values)if(s!=="?"){
    const amount=numberOf(s);
    if(!amount)return null;
    q=diff(q,amount);
  }
  return q[0]>=0n?label(q):null;
}

// Uniform prior, independent ledger error. One shared value across all supplied accounts.
export function fractions(equations:string, candidates:string,error=.1) {
  const lines=equations.trim().split(/\n/).map(line=>{
    const [lhs,rhs,...extra]=line.split("=");
    const goal=numberOf((rhs||"").trim());
    const items=lhs.split("+").map(t=>t.trim());
    if(!goal||extra.length||!items.includes("X")||items.some(t=>t!=="X"&&!numberOf(t)))throw Error("Use one sum per line, for example 1 + X + X = 2");
    return {goal,items};
  });
  if(!(error>0&&error<.5))throw Error("Choose error between zero and one half.");
  const values=new Set(candidates.split(/[,\s]+/).filter(Boolean).map(s=>{
    const v=numberOf(s);if(!v||v[0]<=0n||v[0]>=v[1])throw Error("Use positive fractions smaller than one.");
    return label(v);
  }));
  if(!values.size)throw Error("Enter candidate values");
  const scores=[...values].map(value=>{
    const match=lines.filter(({items,goal})=>{
      const sum=items.reduce((s,t)=>plus(s,numberOf(t==="X"?value:t)!),zero);
      return diff(sum,goal)[0]===0n;
    }).length;
    return {value,match,total:lines.length};
  }).sort((a,b)=>b.match-a.match);
  const weights=scores.map(s=>(error/(1-error))**(scores[0].match-s.match));
  const total=weights.reduce((n,x)=>n+x,0);
  return scores.map((s,i)=>({...s,probability:weights[i]/total}));
}
