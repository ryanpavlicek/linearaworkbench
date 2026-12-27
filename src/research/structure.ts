import type { Inscription } from "../lib/types";
import { objectId } from "./units";

export function random(seed:number) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
export function shuffled<T>(arr:T[], rand:()=>number) {
  const out=[...arr];
  for(let i=out.length-1;i>0;i--) {
    const j=Math.floor(rand()*(i+1));
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
export type Split = "object"|"site"|"scribe"|"formula";
export function group(r:Inscription, by:Split, bundled:boolean) {
  if(by==="object")return objectId(r.id,bundled);
  if(by==="formula")return r.words.map(w=>/^\d/.test(w)?"#":w.includes("-")?"W":w).join(" ");
  return r[by]||"Unknown";
}
// Prevent face leakage even when a catalogue has conflicting hand labels.
export function partition(rows:Inscription[], focus:Inscription, by:Split, bundled:boolean) {
  const held=new Set([objectId(focus.id,bundled)]);
  const clusters=new Set([group(focus,by,bundled)]);
  let changed=true;
  while(changed) {
    changed=false;
    for(const r of rows){
      const obj=objectId(r.id,bundled), s=group(r,by,bundled);
      if(held.has(obj)!==clusters.has(s)){held.add(obj);clusters.add(s);changed=true}
    }
  }
  return {training:rows.filter(r=>!held.has(objectId(r.id,bundled))),
    test:rows.filter(r=>held.has(objectId(r.id,bundled)))};
}

type Form = {stem:string; ending:string; word:string; ids:Set<string>};
function forms(rows:Inscription[], prefix:boolean, width:number, bundled:boolean) {
  const map=new Map<string,Form>();
  for (const r of rows) for(const w of r.words){
    const signs=w.split("-");
    if(signs.length<=width||signs.some(x=>!x||/[\s[\]?+\d⁄]/.test(x.replace(/^\*\d+[A-Z]?$/,""))))continue;
    const f=map.get(w)??{word:w,stem:(prefix?signs.slice(width):signs.slice(0,-width)).join("-"),
      ending:(prefix?signs.slice(0,width):signs.slice(-width)).join("-"),ids:new Set<string>()};
    f.ids.add(objectId(r.id,bundled));map.set(w,f);
  }
  return [...map.values()];
}

function rectangles(input:Form[],ends:string[]) {
  const stems=new Map<string,Set<string>>();
  input.forEach(({stem},i)=>{
    if(!stems.has(stem))stems.set(stem,new Set());
    stems.get(stem)!.add(ends[i]);
  });
  const pairs=new Map<string,string[]>();
  for(const [stem,set] of stems){
    const list=[...set].sort();
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const key=list[i]+"\t"+list[j];
      if(!pairs.has(key))pairs.set(key,[]);
      pairs.get(key)!.push(stem);
    }
  }
  return {stems,pairs};
}

export function paradigms(train:Inscription[],test:Inscription[],bundled:boolean,prefix:boolean,width:number,seed:number,draws=199) {
  const input=forms(train,prefix,width,bundled);
  const seen=new Set(test.flatMap(r=>r.words));
  const ends=input.map(f=>f.ending);
  const {stems,pairs}=rectangles(input,ends);
  const rand=random(seed),maxima:number[]=[];
  // Test the largest support seen in a whole vocabulary scan on each shuffle.
  for(let i=0;i<draws;i++) {
    const res=rectangles(input,shuffled(ends,rand));
    let peak=0;for(const support of res.pairs.values())peak=Math.max(peak,support.length);
    maxima.push(peak);
  }
  return [...pairs].filter(([,s])=>s.length>=2).map(([key,shared])=>{
    const [a,b]=key.split("\t"),predictions:string[]=[];
    for(const [stem,values] of stems) {
      if(values.has(a)===values.has(b))continue;
      const e=values.has(a)?b:a;
      predictions.push(prefix?e+"-"+stem:stem+"-"+e);
    }
    const witnesses=new Set(input.filter(f=>shared.includes(f.stem)&&[a,b].includes(f.ending)).flatMap(f=>[...f.ids]));
    const sign=(s:string)=>prefix?s.split("-")[0]:s.split("-").slice(-1)[0];
    const edge=[sign(a),sign(b)];
    return {alternation:a+" / "+b,shared,witnesses:[...witnesses],
      edge, predictions,hits:predictions.filter(w=>seen.has(w)),
      tail:(1+maxima.filter(n=>n>=shared.length).length)/(draws+1)};
  }).sort((x,y)=>y.shared.length-x.shared.length);
}

// Learn a smoothed, bidirectional sign model from training tokens only.
export function maskedModel(train:Inscription[],test:Inscription[]) {
  const count=new Map<string,number>(),left=new Map<string,number>(),right=new Map<string,number>();
  const inc=(m:Map<string,number>,k:string)=>m.set(k,(m.get(k)??0)+1);
  const words=(rows:Inscription[])=>rows.flatMap(r=>r.words).filter(w=>w.includes("-")&&!/[\[\]?+]/.test(w));
  const training=words(train),known=new Set(training);
  for(const word of training) {
    const a=word.split("-");
    a.forEach((x,i)=>{inc(count,x);inc(left,(a[i-1]??"^")+"|"+x);inc(right,x+"|"+(a[i+1]??"$"))});
  }
  const vocab=[...count].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  function predict(a:string[],i:number){
    return vocab.map(([x,n])=>{
      const l=left.get((a[i-1]??"^")+"|"+x)??0, r=right.get(x+"|"+(a[i+1]??"$"))??0;
      return {x,weight:(l+0.1)*(r+0.1)/(n+1)};
    }).sort((x,y)=>y.weight-x.weight);
  }
  let positions=0,covered=0,correct=0,top3=0,baseline=0,novel=0,novelCorrect=0;
  for(const w of words(test)){
    const a=w.split("-");
    a.forEach((x,i)=>{
      const rank=predict(a,i).findIndex(p=>p.x===x);
      positions++;covered+=+(rank>=0);correct+=+(rank===0);top3+=+(rank>=0&&rank<3);
      baseline+=+(x===vocab[0]?.[0]);
      if(!known.has(w)){novel++;novelCorrect+=+(rank===0)}
    });
  }
  return {positions,covered,correct,top3,baseline,novel,novelCorrect,predict};
}

export function segment(signs:string[],rows:Inscription[]) {
  const counts=new Map<string,number>();
  let n=0;
  for(const ins of rows)for(const w of ins.words)if(w.includes("-")){
    counts.set(w,1+(counts.get(w)||0));n++;
  }
  const paths:{words:string[];cost:number}[][]=[[{words:[],cost:0}]];
  for(let j=1;j<=signs.length;j++){
    const alternatives:{words:string[];cost:number}[]=[];
    for(let i=Math.max(0,j-20);i<j;i++) {
      const key=signs.slice(i,j).join("-"), c=counts.get(key);
      if(!c&&j-i>1)continue;
      const cost=-Math.log(c?c/(n+1):.01/(n+1));
      for(const p of paths[i])alternatives.push({words:[...p.words,key],cost:p.cost+cost});
    }
    paths.push(alternatives.sort((a,b)=>a.cost-b.cost).slice(0,5));
  }
  return paths[signs.length];
}
