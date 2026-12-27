import { DEFAULT_PHONETIC_CLASSES, referenceKey } from "../lib/algorithms";
import { shuffled, random } from "./structure";
export type Trial={words:string[]; keys:string[]; map:Record<string,string>; seed:number; draws:number; threshold:number};

// Repeat the complete search over the same reference vocabulary on every trial.
// The default substitution matrix is constant, so cache it across millions of alignments.
export function calibrate(t:Trial, progress?:(n:number)=>void) {
  const {words,map,seed,draws,threshold}=t;
  const refs=t.keys.map(w=>referenceKey(w,true)).filter(Boolean);
  if(!words.length||!refs.length||draws<1)throw Error("No comparable forms");
  const {vowels,consonantClasses}=DEFAULT_PHONETIC_CLASSES;
  const letters=[...new Set(Object.values(map).join("").split("").concat(refs.join("").split("")))];
  const index=new Map(letters.map((s,i)=>[s,i]));
  const cost=letters.map(x=>letters.map(y=>x===y?0:vowels.includes(x)&&vowels.includes(y)?.3:
    consonantClasses.some(c=>c.includes(x)&&c.includes(y))?.5:1));
  const encode=(s:string)=>s.split("").map(c=>index.get(c)!);
  const targets=refs.map(encode);
  const row=new Float64Array(1+targets.reduce((n,b)=>Math.max(n,b.length),0));
  function best(a:number[]){
    let min=Infinity;
    for(const b of targets){
      const length=Math.max(a.length,b.length);
      if(Math.abs(a.length-b.length)/length>=min)continue;
      for(let j=0;j<=b.length;j++)row[j]=j;
      for(let i=0;i<a.length;i++){
        const sub=cost[a[i]];
        let prev=row[0];row[0]=i+1;
        for(let j=1;j<=b.length;j++){
          const old=row[j];
          row[j]=Math.min(old+1,row[j-1]+1,prev+sub[b[j-1]]);
          prev=old;
        }
      }
      min=Math.min(min,row[b.length]/length);
      if(!min)break;
    }
    return min;
  }
  const input=words.map(w=>w.split("-").map(s=>s.replace(/\*/g,""))).filter(ss=>ss.every(s=>Object.prototype.hasOwnProperty.call(map,s)&&!!map[s]));
  if(!input.length)throw Error("No fully mapped forms");
  function score(m:Record<string,string>){
    let hits=0,near=0,exact=0;
    for(const ss of input){
      const d=best(encode(ss.map(x=>m[x]).join("")));
      hits+=+(d<=threshold);near+=+(d<.3);exact+=+(d===0);
    }
    return {hits,near,exact};
  }
  const observed=score(map), nulls:ReturnType<typeof score>[]=[];
  const rand=random(seed);
  function permute(values:string[]){
    const unique=[...new Set(values)],sample=shuffled(unique,rand);
    return new Map(unique.map((x,i)=>[x,sample[i]]));
  }
  const sounds=Object.values(map);
  if(sounds.some(x=>!/^([a-z]{0,2})[aeiou]$/.test(x)))throw Error("This null requires simple (C)V readings");
  for(let i=0;i<draws;i++){
    const vs=permute(sounds.map(v=>v.slice(-1)));
    const one=permute(sounds.filter(x=>x.length===2).map(x=>x[0]));
    const two=permute(sounds.filter(x=>x.length===3).map(x=>x.slice(0,2)));
    const replacement=Object.fromEntries(Object.entries(map).map(([k,p])=>[k,
      ((p.length===3?two:one).get(p.slice(0,-1))??"")+vs.get(p.slice(-1))!]));
    nulls.push(score(replacement));progress?.(i+1);
  }
  const summary=(["hits","near","exact"] as const).map(k=>{
    const samples=nulls.map(x=>x[k]).sort((a,b)=>a-b);
    const ge=samples.filter(n=>n>=observed[k]).length;
    return {k,observed:observed[k],median:samples[Math.floor(draws/2)],ge,
      lower:samples[Math.floor(draws*.025)],upper:samples[Math.floor(draws*.975)],tail:(ge+1)/(draws+1)};
  });
  return {seed,draws,threshold,references:refs.length,eligible:input.length,summary,nulls};
}
