import {mulberry32} from "../lib/lexstats";
import {phoneticDistance, type PhoneticWeights, type PhoneticClasses} from "../lib/algorithms";
import type {MatchResult} from "../lib/types";

export type Comparison = {kind:"bulk";words:{la:string;count:number;ph:string}[];
  refs:Omit<MatchResult,"dist"|"linearPhonetic">[];threshold:number;classes:PhoneticClasses;weights:PhoneticWeights};
export type Task=Comparison | {kind:"minimal";words:string[]};
export function bulk(job:Comparison){
  const out:{la:string;count:number;match:MatchResult}[]=[];
  for(const {la,count,ph} of job.words){
    let match:MatchResult|undefined;
    for(const ref of job.refs){
      const dist=phoneticDistance(ph,ref.comparePhonetic,job.weights,job.classes);
      if(dist<=job.threshold&&(!match||dist<match.dist))match={...ref,dist,linearPhonetic:ph};
    }
    if(match)out.push({la,count,match});
  }
  return out.sort((a,b)=>a.match.dist-b.match.dist);
}
export function minimal(words:string[]){
  const real=words.map(w=>w.split("-")),rand=mulberry32(1);
  const pools:string[][]=Array.from({length:8},()=>[]);
  for(const signs of real)signs.forEach((s,i)=>pools[Math.min(7,i)].push(s));
  const counts=[];
  const reps=20;
  for(let j=0;j<reps;j++){
    const sample=new Set(real.map(a=>a.map((_,i)=>{
      const pool=pools[Math.min(7,i)];
      return pool[Math.floor(rand()*pool.length)];
    }).join("-")));
    const frequencies=new Map<string,number>();
    let count=0;
    for(const w of sample) {
      const a=w.split("-");
      if(a.length<2)continue;
      for(let i=0;i<a.length;i++){
        const key=JSON.stringify([i,...a.slice(0,i),...a.slice(i+1)]);
        const n=frequencies.get(key)??0;
        count+=n;frequencies.set(key,n+1);
      }
    }
    counts.push(count);
  }
  return {mean:counts.reduce((s,n)=>s+n,0)/reps,min:Math.min(...counts),max:Math.max(...counts),reps};
}
export function execute(job:Task){return job.kind==="bulk"?bulk(job):minimal(job.words)}
