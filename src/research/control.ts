import { random, shuffled } from "./structure";
export type Dictionary = {source:string;licence:string;sounds:Record<string,string>;lexicon:Record<string,{lemma:string;gloss:string;citation?:string;license?:string;site?:string}>};

// Input labels are opaque. No access to the edition map in the estimator.
export function estimate(pairs: {x:string[];y:string[]}[], iterations=15) {
  const src=new Set(pairs.flatMap(p=>p.x)),dst=new Set(pairs.flatMap(p=>p.y));
  const init=()=>new Map([...src].map(s=>[s,new Map([...dst].map(y=>[y,.05]))]));
  let probs=init();
  for(let round=0;round<iterations;round++){
    const next=init();
    for(const {x,y} of pairs)y.forEach((target,j)=>{
      const weights=x.map((s,i)=>probs.get(s)!.get(target)!*
        Math.exp(-6*Math.abs((i+.5)/x.length-(j+.5)/y.length)));
      const sum=weights.reduce((a,b)=>a+b,0);
      x.forEach((s,i)=>{const row=next.get(s)!;row.set(target,row.get(target)!+weights[i]/sum)});
    });
    for(const row of next.values()){
      const sum=[...row.values()].reduce((a,b)=>a+b,0);
      for(const [k,n] of row)row.set(k,n/sum);
    }
    probs=next;
  }
  return probs;
}

export function control(dict:Dictionary,seed:number,cap=995){
  const rng=random(seed);
  const keys=shuffled(Object.keys(dict.sounds).sort(),rng);
  const ids=new Map(keys.map((k,i)=>[k,String(i)]));
  const words=shuffled(Object.keys(dict.lexicon).sort().filter(w=>w.includes("-")&&w.split("-").every(x=>ids.has(x))),rng).slice(0,cap);
  const examples=words.map(w=>({x:w.split("-").map(s=>ids.get(s)!),y:w.split("-").map(s=>dict.sounds[s]),word:w}));
  const train=examples.filter((_,i)=>i%5!==0),test=examples.filter((_,i)=>i%5===0);
  const targets=train.map(p=>p.y),negative=shuffled(targets,rng);
  const counts=new Map<string,number>();for(const y of targets.flat())counts.set(y,(counts.get(y)??0)+1);
  const majority=[...counts].sort((a,b)=>b[1]-a[1])[0]?.[0];
  const score=(ys:string[][])=>{
    const fit=estimate(train.map(({x},i)=>({x,y:ys[i]})));
    let total=0,known=0,correct=0,exact=0,baseline=0;
    const mistakes:string[]=[];
    for(const {x,y,word} of test) {
      let ok=true;
      x.forEach((s,i)=>{
        const row=fit.get(s);
        const pred=row&&[...row].sort((a,b)=>b[1]-a[1])[0]?.[0];
        total++;known+=+(!!row);baseline+=+(y[i]===majority);correct+=+(y[i]===pred);
        if(pred!==y[i])ok=false;
      });
      if(ok)exact++;else mistakes.push(word);
    }
    return {total,known,correct,baseline,exact,mistakes};
  };
  return {seed,cap,train:train.length,test:test.length,paired:score(targets),shuffled:score(negative)};
}
