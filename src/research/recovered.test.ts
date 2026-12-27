// @vitest-environment jsdom
import {afterEach,expect,it} from "vitest";
import {loadRealCorpus,realCorpus} from "../test/corpusFixture";
import {studyContext,useWorkbench,outputDigest} from "../store/workbench";
import {applyBackup,buildBackup,isRelatedLegacy,olderCustomBackup} from "../lib/backup";
import {previousEdition} from "../lib/persistence";
import {bundledEdition,PUBLISHED_EDITION,PRIOR_EDITION,LEGACY_EDITION,storagePrefix} from "../lib/workspace";
import {mergeRecords} from "../lib/mergeResearch";
import {computePairs,adjustedProbability} from "../lib/collocation";
import {stratified} from "./units";

const get=useWorkbench.getState;
afterEach(()=>{localStorage.clear();loadRealCorpus();get().rehydrateFromStorage()});

it("pins the public corpus and keeps legacy assignment separate from automatic restore",()=>{
  loadRealCorpus();
  const copy=buildBackup();
  expect(bundledEdition(realCorpus().inscriptions)).toBe(PUBLISHED_EDITION);
  expect(copy.edition).toBe(PUBLISHED_EDITION);
  expect(copy.workspaceId).toBe(PUBLISHED_EDITION);
  const prior={...copy,edition:PRIOR_EDITION,workspaceId:PRIOR_EDITION};
  expect(isRelatedLegacy(prior)).toBe(true);
  expect(applyBackup(prior,'merge',{strict:true}).ok).toBe(false);
  const legacy={...copy,edition:undefined,workspaceId:LEGACY_EDITION};
  expect(isRelatedLegacy(legacy)).toBe(true);
  expect(applyBackup(legacy,"merge",{strict:true}).ok).toBe(false);
  expect(applyBackup({...copy,workspaceId:undefined,edition:"bundled"},"merge",{strict:true}).ok).toBe(true);
  expect(isRelatedLegacy({...legacy,data:{"workspace-id":"wrong"}})).toBe(false);
});

it("finds only a matching pre-release workspace and keeps its source intact",()=>{
  loadRealCorpus();
  const load=(ZA:string)=>get().applyCustomCorpus({_meta:{script:"linearb",datasetId:"trial"},
    inscriptions:[{id:"HT13",words:["ZA-ZA"]}],phoneticMap:{ZA}},"trial.json");
  load("xu");
  const key=storagePrefix(previousEdition()!)+"notes";
  localStorage.setItem(key,'[{"id":"my-note"}]');
  const earlier=olderCustomBackup(true)!;
  expect(isRelatedLegacy(earlier)).toBe(true);
  expect(applyBackup(earlier,"merge",{strict:true}).ok).toBe(false);
  expect(buildBackup().data["workspace-id"]).toBe(buildBackup().edition);
  load("yu");
  expect(isRelatedLegacy(earlier)).toBe(false);
  expect(olderCustomBackup(true)).toBeNull();
  expect(localStorage.getItem(key)).toBe('[{"id":"my-note"}]');
});

it("includes a relevant category change in the study and detects changed snapshots",()=>{
  loadRealCorpus();
  const a=get(), b={...a,tabletCategories:{HT13:"accounting"}};
  expect(studyContext(a,"struct").dependencies).not.toBe(studyContext(b,"struct").dependencies);
  expect(studyContext(a,"cooc").dependencies).toBe(studyContext(b,"cooc").dependencies);
  const snapshot={module:"cooc" as const,summary:"Pairs",payload:{minJoint:3,page:0}};
  expect(outputDigest(snapshot)).toBe(outputDigest({...snapshot,payload:{page:0,minJoint:3}}));
  expect(outputDigest(snapshot)).not.toBe(outputDigest({...snapshot,summary:"changed"}));
});

it("retains the other tab's ordering on a separate edit and detects divergent reorders",()=>{
  const a={id:"a"},b={id:"b"},c={id:"c"};
  const base=JSON.stringify([a,b,c]), remote=JSON.stringify([c,b,a]);
  const change={...b,title:"new"};
  const edit=mergeRecords(base,remote,JSON.stringify([a,change,c]));
  expect(JSON.parse(edit.raw)).toEqual([c,change,a]);
  expect(mergeRecords(base,remote,JSON.stringify([b,a,c])).conflict).toBe(true);
});

it("counts all eligible record pairs before display filters and shows small expected cells",()=>{
  const {pairs,familySize,total}=computePairs(realCorpus().inscriptions);
  expect(familySize).toBe(494515);
  expect(pairs).toHaveLength(2493);
  const significant=(n:number)=>pairs.filter(p=>p.joint>=3&&adjustedProbability(p.pValue,n)<0.05);
  expect(significant(familySize)).toHaveLength(4);
  expect(significant(pairs.length)).toHaveLength(18);
  const p=pairs[0];
  expect(p.expected).toBeCloseTo(p.countA*p.countB/total);
  expect(p.minExpected).toBeCloseTo(Math.min(...[p.countA,total-p.countA]
    .flatMap(x=>[p.countB,total-p.countB].map(y=>x*y/total))));
  const data=[{site:"A",context:"1",words:["KU-RO","PA-DE"]},{site:"B",context:"1",words:["TA-NA"]}];
  expect(stratified(data,"KU-RO","PA-DE","site").expected).toBe(1);
  expect(stratified(data,"KU-RO","PA-DE","context").expected).toBe(.5);
});
