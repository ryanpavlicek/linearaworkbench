// @vitest-environment jsdom
import { expect,it,afterEach } from "vitest";
import {selectEdition,saveJson,loadJson,PREFIX} from "../lib/persistence";
import {applyBackup,buildBackup} from "../lib/backup";
import {mergeRecords,pending,releaseDraft} from "./journal";
import {useWorkbench} from "../store/workbench";
import {realCorpus} from "../test/corpusFixture";
import {recognition,rerank} from "./fusion";
import {bulk,minimal} from "./jobs";
import {DEFAULT_PHONETIC_CLASSES,DEFAULT_WEIGHTS,phoneticDistance,alignPhonetic} from "../lib/algorithms";
import {COMPARISON_LANGUAGES} from "../data/languages";

afterEach(()=>{
  releaseDraft(PREFIX);selectEdition();localStorage.clear();
  useWorkbench.getState().loadCorpusFromInscriptions(realCorpus().inscriptions,realCorpus().signs);
});
it("keeps distinct edits and retains a conflicting draft",()=>{
  const raw=JSON.stringify([{id:"a",value:1}]);
  const theirs=JSON.stringify([{id:"a",value:2}]);
  const mine=JSON.stringify([{id:"a",value:3}]);
  expect(mergeRecords(raw,theirs,mine).conflict).toBe(true);
  expect(mergeRecords(raw,theirs,JSON.stringify([{id:"a",value:1},{id:"b",value:4}])).raw)
    .toEqual(JSON.stringify([{id:"a",value:2},{id:"b",value:4}]));
  localStorage.setItem(PREFIX+"notes",raw);
  loadJson("notes",[]);
  localStorage.setItem(PREFIX+"notes",theirs);
  expect(saveJson("notes",JSON.parse(mine))).toBe(false);
  expect(pending(PREFIX).notes).toBe(mine);
  expect(localStorage.getItem(PREFIX+"notes")).toBe(theirs);
});
it("blocks cross-edition restores even for identical document identifiers",()=>{
  const {inscriptions,signs}=realCorpus();
  const state=useWorkbench.getState;
  state().loadCorpusFromInscriptions(inscriptions,signs);
  state().createNote("A");
  const copy=buildBackup();
  state().applyCustomCorpus({_meta:{script:"linearb"},inscriptions:[{...inscriptions[0]}]},"B.json");
  expect(state().notes).toHaveLength(0);
  expect(applyBackup(copy,"replace").ok).toBe(false);
  state().createNote("B");
  state().loadCorpusFromInscriptions(inscriptions,signs);
  expect(state().notes.map(n=>n.title)).toContain("A");
  expect(state().notes.map(n=>n.title)).not.toContain("B");
});
it("keeps the sign model blind to the other face",()=>{
  const rows=realCorpus().inscriptions;
  const a=rows.find(r=>r.id==="HT86a")!;
  const sample={id:"HT86b",line:1,token:1,position:1,source:"review",reading:"A",variant:"",notes:"",
    probability:.9,image:"",features:Array(72).fill(0) as number[]};
  sample.features[0]=1;
  const result=rerank(a,"A-KA-RU",0,rows,true,[sample],sample.features,new Map([["A",1]]),1);
  expect(result[0].witnesses).toBe(0);
  expect(recognition([sample,{...sample,id:"HT86a"}],true).eligible).toBe(0);
  expect(recognition([sample,{...sample,id:"HT95a"}],true).correct).toBe(2);
});
it("bulk ranking equals full alignment for each reference and both cost settings",()=>{
  const keys=Object.values(COMPARISON_LANGUAGES).flat().map(e=>e.p!);
  const queries=["aku","pa","nai","kuro","a","","kwe","dzare"];
  for(const w of [DEFAULT_WEIGHTS,{vowel:.2,sameClass:.4,far:.9,indel:.8}]){
    for(const a of queries)for(const b of keys){
      const total=alignPhonetic(a,b,w).reduce((v,c)=>v+({"match":0,"sub-vowel":w.vowel,"sub-class":w.sameClass,"sub-far":w.far,ins:w.indel,del:w.indel}[c.op]),0);
      expect(phoneticDistance(a,b,w)).toBeCloseTo(total/Math.max(a.length,b.length,1));
    }
    const refs=keys.map(k=>({word:k,comparePhonetic:k,domain:"",lang:"one",meaning:""}));
    const result=bulk({kind:"bulk",words:[{la:"KU-RO",ph:"kuro",count:1}],threshold:1,weights:w,classes:DEFAULT_PHONETIC_CLASSES,refs});
    expect(result[0].match.dist).toBe(Math.min(...keys.map(k=>phoneticDistance("kuro",k,w))));
  }
  expect(minimal(["X-Y","X-A","B-C"])).toEqual(minimal(["X-Y","X-A","B-C"]));
})
