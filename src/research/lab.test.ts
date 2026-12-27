import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {realCorpus} from "../test/corpusFixture";
import {PHONETIC_MAP} from "../data/phoneticMap";
import {COMPARISON_LANGUAGES} from "../data/languages";
import {cooccurrencePairs,fishersExact} from "../lib/algorithms";
import {catalogue,units,missing,stratified} from "./units";
import {calibrate} from "./calibration";
import {accounts,numberOf,fractions,inferGap} from "./ledger";
import {components,describe as vector,readPTM,cosine,cluster} from "./vision";
import {occurrences,validate} from "./review";
import {paradigms,partition,segment,maskedModel} from "./structure";
import {control,type Dictionary} from "./control";
import {evaluate,parseRows} from "./correspondence";
import {bundledEdition} from "./common";

const {inscriptions:data}=realCorpus();
const focus=data.find(i=>i.id==="HT86a")!;
describe("publication controls",()=>{
  it("matches the pinned canonical edition and carries only reviewed support changes",()=>{
    const m=JSON.parse(readFileSync("public/corpus/manifest.json","utf-8"));
    const raw=data.map(i=>Object.fromEntries(m.parityFields.map((k:keyof typeof i)=>[k,i[k]])));
    expect(createHash("sha256").update(JSON.stringify(raw)).digest("hex")).toBe(m.paritySha256);
    expect("lineara-"+m.paritySha256).toBe(bundledEdition);
    expect(catalogue.correctedTablets).toHaveLength(43);
    for(const id of catalogue.correctedTablets)expect(data.find(r=>r.id===id)?.support).toBe("Tablet");
    expect(catalogue.correctedTablets).not.toContain("ZA17");
  });
  it("keeps separate editions and excludes related faces from training",()=>{
    expect(units(data,false).length).toBe(1721);
    const u=units(data,true);
    expect(u.find(i=>i.id==="HT86")?.members).toEqual(["HT86a","HT86b"]);
    for(const by of ["site","object","scribe","formula"] as const){
      const split=partition(data,focus,by,true);
      expect(split.training.some(r=>r.id==="HT86b")).toBe(false);
    }
    const retained=(rows:{words:string[]}[])=>{
      const {pairs,total}=cooccurrencePairs(rows);
      return pairs.filter(p=>p.joint>=3&&fishersExact(p.joint,p.countA,p.countB,total)*494515<.05);
    };
    expect(retained(data)).toHaveLength(4);
    expect(retained(u)).toHaveLength(2);
    expect(stratified(u,"KU-NI-SU","SA-RU","site").observed).toContain("(2)");
  });
  it("withholds missing sounds and reproduces the reference search",()=>{
    const words=[...new Set(data.flatMap(r=>r.words.filter(w=>w.includes("-"))))];
    expect(words.filter(w=>missing(w).length)).toHaveLength(316);
    expect(missing("SA-RA₂",{"RA₂":"re"})).toEqual([]);
    const study=calibrate({words,map:PHONETIC_MAP,seed:271828,draws:2,threshold:.55,
      keys:Object.values(COMPARISON_LANGUAGES).flatMap(entries=>entries.map(x=>x.w))});
    expect(study.summary.map(x=>x.observed)).toEqual([677,272,3]);
  });
  it("unblinds a ledger only after computing exact sums",()=>{
    const all=accounts(data,0,true,true);
    expect(all.length).toBe(841);
    expect(all.filter(x=>x.agrees)).toHaveLength(19);
    expect(all.filter(x=>x.agrees&&x.terms.includes("KU-RO"))).toHaveLength(7);
    expect(numberOf("≈ ¹⁄₃")).toEqual([1n,3n]);
    expect(inferGap(["1/3","?"],"1")).toBe("2/3");
    expect(inferGap(["2","?"],"1")).toBeNull();
    expect(fractions("X + X = 1","1/2,1/3")[0].probability).toBeCloseTo(.9);
  });
  it("predicts missing cells and sign masks from training only",()=>{
    const train=[{...focus,words:["A-B","A-C","D-B","D-C","E-C"]}];
    const test=[{...focus,words:["E-B"]}];
    const pattern=paradigms(train,test,false,false,1,42);
    expect(pattern[0].hits).toEqual(["E-B"]);
    expect(maskedModel(train,test).novel).toBe(2);
    expect(segment(["A","B"],train)[0].words).toEqual(["A-B"]);
  });
  it.each(["linearb","cypriot"])("holds out lexical forms from %s",lang=>{
    const dict:Dictionary=JSON.parse(readFileSync("public/controls/"+lang+".json","utf-8"));
    const result=control(dict,271828);
    expect(result.paired.correct).toBeGreaterThan(result.shuffled.correct);
    expect(result.paired.known).toBeLessThanOrEqual(result.paired.total);
  });
  it("filters comparative hypotheses by context, controls coverage and abstains",()=>{
    const rows=parseRows(JSON.stringify(["A-B","A-C","C-B"].map((form,i)=>({form,language:"demo",target:["a b","a c","c b"][i],source:"demo",meaning:"test",from:-1600,until:-1400}))));
    expect(evaluate(rows,"A-B",-1500,"","",false,1)[0].examples).toBe(2);
    expect(evaluate(rows,"A-B",-2000,"","",false,1)).toEqual([]);
    expect(evaluate(rows,"A-B",null,"","",true,1)).toEqual([]);
    expect(()=>parseRows("[{},{},{}]")).toThrow();
  });
  it("validates coordinates and clusters visual features",()=>{
    const p={...occurrences(focus)[0],source:"test",reading:"A",image:"",notes:"",variant:"",probability:.5,features:[]};
    expect(validate([p],data)).toHaveLength(1);
    expect(()=>validate([{...p,position:100}],data)).toThrow();
    const raster={data:new Uint8ClampedArray(4*100).fill(255),width:10,height:10};
    for(let x=2;x<6;x++)for(let y=2;y<8;y++)raster.data.fill(0,4*(y*10+x),4*(y*10+x)+3);
    const box=components(raster)[0];
    const v=vector(raster,box);
    expect(v.length).toBe(72);expect(cosine(v,v)).toBeCloseTo(1);
    expect(cluster([v,v],2)).toEqual([0,0]);
    const header="PTM_1.2\nPTM_FORMAT_LRGB\n1\n1\n1 1 1 1 1 1\n0 0 0 0 0 0\n";
    const image=readPTM(Uint8Array.from([...new TextEncoder().encode(header),0,0,0,0,0,255,120,130,140]));
    expect([...image.render(1,1)]).toEqual([120,130,140,255]);
    expect(()=>readPTM(new Uint8Array())).toThrow();
  });
});
