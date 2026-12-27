import {cosine} from "./vision";
import type {Proposal} from "./review";
import type {Inscription} from "../lib/types";
import {objectId} from "./units";
import {maskedModel} from "./structure";

// A log-linear reranker. Use the strongest prototype per other physical object
// so repeated crops of a single writer cannot cast unlimited votes.
export function rerank(row:Inscription, word:string, position:number, rows:Inscription[], bundled:boolean,
  samples:Proposal[], query:number[], priors:Map<string,number>, visualWeight:number){
  const object=(id:string)=>objectId(id,bundled);
  const train=rows.filter(r=>object(r.id)!==object(row.id));
  const a=word.split("-");
  const contextual=a.length>1?maskedModel(train,[]).predict(a,position):[];
  const c=new Map(contextual.map(({x,weight})=>[x,weight]));
  const byLabel = new Map<string,Map<string,number>>();
  if(query.length===72)for(const p of samples) {
    if(object(p.id)===object(row.id)||p.features.length!==72)continue;
    const k=object(p.id), label=p.reading;
    if(!byLabel.has(label))byLabel.set(label,new Map());
    const group=byLabel.get(label)!;
    group.set(k,Math.max(group.get(k)??0,cosine(query,p.features)));
  }
  const candidates=priors.size?[...priors.keys()]:[...new Set([...c.keys(),...byLabel.keys()])];
  const ranked=candidates.map(label=>{
    const votes=[...(byLabel.get(label)?.values()??[])].sort((x,y)=>y-x).slice(0,3);
    const visual=votes.length?votes.reduce((s,x)=>s+x,0)/votes.length:null;
    const context=c.get(label);
    const prior=priors.get(label)??1;
    const score=Math.log(prior)+(contextual.length?Math.log(context??.001):0)+visualWeight*(visual??0);
    return {label,visual,prior,context,score,witnesses:votes.length};
  }).filter(r=>Number.isFinite(r.score)).sort((x,y)=>y.score-x.score);
  const normalizer=ranked.reduce((s,x)=>s+Math.exp(x.score-ranked[0].score),0);
  return ranked.map(x=>({...x,weight:Math.exp(x.score-ranked[0].score)/normalizer}));
}

// Visual identification benchmark, without any labels from the test object.
export function recognition(samples:Proposal[],bundled:boolean) {
  const object=(p:Proposal)=>objectId(p.id,bundled);
  let seen=0,eligible=0,correct=0;
  const labelled=samples.filter(p=>p.features.length===72);
  for(const p of labelled){
    const train=labelled.filter(q=>object(q)!==object(p));
    if(!train.length)continue;
    eligible++;
    if(train.some(q=>q.reading===p.reading))seen++;
    const best=train.reduce((a,b)=>cosine(p.features,a.features)>=cosine(p.features,b.features)?a:b);
    correct+=+(p.reading===best.reading);
  }
  return {eligible,seen,correct};
}
