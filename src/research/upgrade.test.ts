// @vitest-environment jsdom
import {expect, it, afterEach} from "vitest";
import {useWorkbench} from "../store/workbench";
import {realCorpus} from "../test/corpusFixture";
import {applyBackup,buildBackup} from "../lib/backup";
import {buildCorpusExport,heuristicCategory} from "../lib/corpusExport";
import {overlayMatches} from "../lib/geoOverlays";
import {wordToPhonetic} from "../lib/algorithms";
import {lookupPhonetic} from "../lib/signKeys";
import {folderBackupFilename} from "../lib/folderSync";

const get=useWorkbench.getState;
const data={_meta:{script:"linearb",datasetId:"trial"},inscriptions:[{id:"HT13",words:["ZA-ZA"]}]};
function reset(){
  const {inscriptions,signs}=realCorpus();
  get().loadCorpusFromInscriptions(inscriptions,signs);
}
afterEach(()=>{localStorage.clear();reset();get().rehydrateFromStorage()});
it("rejects foreign and contradictory edition markers before replacing a single record",()=>{
  reset();
  get().createNote("Original");
  const copy=buildBackup();
  for(const wrong of [
    {...copy,edition:"custom-example",data:{notes:[]}},
    {...copy,workspaceId:"different",data:{notes:[]}},
    {...copy,data:{"workspace-id":"foreign",notes:[]}},
    {...copy,workspaceId:"foreign",edition:undefined,data:{"workspace-id":"foreign",notes:[]}},
  ]){
    expect(applyBackup(wrong,"replace",{strict:true}).ok).toBe(false);
    expect(buildBackup().data.notes).toEqual(copy.data.notes);
  }
});
it("separates different inventories and unnamed IDs and uses script-aware categories",()=>{
  reset();
  const original=folderBackupFilename();
  get().applyCustomCorpus(data,"trial.json");
  expect(lookupPhonetic("ZA")).toBeNull();
  expect(folderBackupFilename()).not.toBe(original);
  const withReading=(phonetic:string)=>get().applyCustomCorpus({...data,signs:[{label:"ZA",glyph:"𐀼",phonetic}]},"trial.json");
  withReading("xu");
  expect(wordToPhonetic("ZA-ZA")).toBe("xuxu");
  get().createNote("Read xu");
  const file=folderBackupFilename();
  const xu=buildBackup();
  withReading("yu");
  expect(wordToPhonetic("ZA-ZA")).toBe("yuyu");
  expect(get().notes).toHaveLength(0);
  expect(folderBackupFilename()).not.toBe(file);
  expect(applyBackup(xu,"merge",{strict:true}).ok).toBe(false);
  withReading("xu");
  expect(get().notes[0].title).toBe("Read xu");
  const named=(datasetName:string)=>get().applyCustomCorpus({...data,_meta:{script:"linearb",datasetName}},"trial.json");
  named("alpha");get().createNote("alpha");named("beta");
  expect(get().notes).toHaveLength(0);
  const lb={...get().corpus.inscriptions[0],words:["to-so","1"]};
  expect(heuristicCategory(lb,"linearb")).toBe("accounting");
  expect(overlayMatches(lb,"category","accounting","linearb")).toBe(true);
});
it("emits a coherent map, phonetic frequency and reimport with or without personal overrides",()=>{
  reset();
  for(const includeUserState of [false,true]){
    get().applyCustomCorpus({...data,phoneticMap:{ZA:"xu"}},"trial.json");
    const s=get();
    const file=buildCorpusExport(s.corpus.inscriptions,s.corpus.signs,s.corpus.wordIndex,{
      scope:s.scope,scopeSummary:"trial",includeUserState,includeSigns:true,includeWordFrequencies:true,
      hypothesis:{ZA:"yu"},scriptId:s.scriptId,provenance:s.corpusProvenance,annotations:[],collections:[],
      pins:[],tabletCategoryOverrides:{}
    });
    const sound=includeUserState?"yu":"xu";
    expect(file.phoneticMap?.ZA).toBe(sound);
    expect(file.wordFrequencies?.[0].phonetic).toBe(sound+sound);
    get().applyCustomCorpus(file,"export.json");
    expect(wordToPhonetic("ZA-ZA")).toBe(sound+sound);
  }
});
