import {busy,commitBatch,digest,initialize,keep,mergeRecords,pending,settled,type Change} from "../research/journal";
import {sha256} from "@noble/hashes/sha2";
import {bytesToHex} from "@noble/hashes/utils";
const root="linear-a-workbench:";
export let PREFIX=root;
export const protectedKeys=new Set([
  "annotations","notes","saved-hypotheses","saved-queries","collections","findings","pins",
  "custom-languages","reading-proposals","tablet-categories","scope-presets","report-layout","sign-trainer",
]);
const baseline=new Map<string,string|null>();
const staged=new Map<string,{value:string|null}>();
let priorPrefix:string|undefined;
let recoveredId:string|undefined;
export function previousEdition(){return recoveredId}
function baseKey(full:string){return "law-retry-base:"+full}
function markBase(full:string,value:string|null){
  if(failedBases.has(full))return;
  failedBases.set(full,value);
  try{sessionStorage.setItem(baseKey(full),bytesToHex(sha256(JSON.stringify(value))))}catch{ /* memory only */ }
}
export function forgetBase(full:string){
  failedBases.delete(full);
  try{sessionStorage.removeItem(baseKey(full))}catch{ /* memory only */ }
}

export function selectEdition(input?:unknown,legacy?:unknown,preview?:string){
  recoveredId=preview;
  const next=input===undefined?root:"linear-a-workbench-"+bytesToHex(sha256(JSON.stringify(input)))+":";
  priorPrefix=legacy===undefined?undefined:"linear-a-workbench-"+digest(legacy)+":";
  if(next===PREFIX)return false;
  PREFIX=next;
  baseline.clear();
  void initializeStorage();
  return true;
}
export function oldCustomPrefix(){return priorPrefix}
export function currentEdition(){return PREFIX===root?"bundled":PREFIX.slice("linear-a-workbench-".length,-1)}
export async function initializeStorage() {
  const prefix=PREFIX;
  try{await initialize(prefix,protectedKeys)}
  catch{keep(prefix+"storage-error",JSON.stringify("Could not open the research database. Close older tabs and retry."))}
}
export function checkpoint(key:string,raw:string|null){
  baseline.set(PREFIX+key,raw);
}
export function unresolved(prefix=PREFIX){return Object.keys(pending(prefix)).length>0}
export async function whenCommitted(prefix=PREFIX){
  await settled();
  return prefix===PREFIX&&!unresolved(prefix);
}
export function observePersistence(listener:()=>void) {
  window.addEventListener("law-draft",listener);
  return ()=>window.removeEventListener("law-draft",listener);
}
function announce(){if(typeof window!=="undefined")window.dispatchEvent(new Event("law-draft"))}
export function storageStatus(){return unresolved()?"unsent":busy()?"saving":"ready"}
if(typeof window!=="undefined")window.addEventListener("beforeunload",event=>{
  if(busy()||unresolved()){event.preventDefault();event.returnValue=true}
});

export function loadJson<T>(key:string,fallback:T,track=true):T {
  try{
    const full=PREFIX+key;
    const raw=staged.has(full)?staged.get(full)!.value:localStorage.getItem(full);
    if(track&&protectedKeys.has(key))baseline.set(full,raw);
    if(!raw)return fallback;
    const parsed=JSON.parse(raw) as T;
    return parsed===null&&fallback!==null?fallback:parsed;
  }catch{return fallback}
}

type PersistenceListener = (key: string) => void;
const listeners = new Set<PersistenceListener>();

/** Subscribe to successful workbench-prefixed localStorage writes/clears. */
export function onPersistenceWrite(listener: PersistenceListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyWrite(key: string): void {
  for (const listener of listeners) {
    try {
      listener(key);
    } catch {
      // keep storage writes resilient to listener errors
    }
  }
}


function saveProtected(key:string, raw:string|null):boolean {
  const prefix=PREFIX, full=prefix+key;
  const current=localStorage.getItem(full);
  const before=baseline.has(full)?baseline.get(full)!:current;
  if(pending(prefix)[key]!==undefined) {
    keep(full,raw??"null");
    return false;
  }
  if(typeof indexedDB==="undefined"){
    const result=raw===null?{conflict:before!==current,raw}:mergeRecords(before,current,raw,key);
    if(result.conflict){keep(full,raw??"null");return false}
    if(result.raw===null)localStorage.removeItem(full);
    else localStorage.setItem(full,result.raw);
    baseline.set(full,raw);
    notifyWrite(key);
    return true;
  }
  const entry={value:raw};
  const previous=staged.get(full);
  staged.set(full,entry);
  baseline.set(full,raw);
  const job=commitBatch(prefix,[{key,baseline:before,raw,merge:true}],protectedKeys);
  announce();
  void job.then(()=>{
    if(PREFIX===prefix)notifyWrite(key);
  },()=>{
    if(PREFIX===prefix&&staged.get(full)===entry)baseline.set(full,previous?previous.value:before);
    markBase(full,before);
    keep(full,staged.get(full)?.value??raw??"null");
  }).finally(()=>{
    if(staged.get(full)===entry)staged.delete(full);
    announce();
  });
  return true;
}
export function saveJson<T>(key:string,value:T):boolean {
  try{
    const raw=JSON.stringify(value);
    if(protectedKeys.has(key))return saveProtected(key,raw);
    localStorage.setItem(PREFIX+key,raw);
    notifyWrite(key);
    return true;
  }catch{
    try{if(protectedKeys.has(key))keep(PREFIX+key,JSON.stringify(value))}catch{ /* invalid input */ }
    return false;
  }
}
export function clearKey(key:string):void {
  try{
    if(protectedKeys.has(key)){saveProtected(key,null);return}
    localStorage.removeItem(PREFIX+key);
    notifyWrite(key);
  }catch{if(protectedKeys.has(key))keep(PREFIX+key,"null")}
}

export async function restoreChanges(changes:Change[],retry=false) {
  const prefix=PREFIX;
  await commitBatch(prefix,changes,protectedKeys,retry);
  if(PREFIX!==prefix)throw Error("The workspace changed during the save.");
  for(const {key} of changes)checkpoint(key,localStorage.getItem(prefix+key));
  announce();
}
export async function retryDrafts(){
  const prefix=PREFIX;
  await settled();
  if(PREFIX!==prefix)throw Error("Edition changed");
  const changes=Object.entries(pending(prefix)).map(([key,raw])=>{
    const full=prefix+key;
    // Across reloads the stale base may be unavailable. Never substitute the
    // newly loaded version as the base for an earlier unconfirmed edit.
    if(!protectedKeys.has(key))throw Error("Export these drafts to review them.");
    if(!failedBases.has(full)){
      const current=localStorage.getItem(full);
      if(sessionStorage.getItem(baseKey(full))!==bytesToHex(sha256(JSON.stringify(current))))
        throw Error("The saved record changed. Export both copies to compare.");
      failedBases.set(full,current);
    }
    return {key,raw:raw==="null"?null:raw,baseline:failedBases.get(full)!,merge:true};
  });
  await restoreChanges(changes,true);
  for(const {key} of changes){forgetBase(prefix+key);notifyWrite(key)}
}
const failedBases=new Map<string,string|null>();

export const KEYS = {
  annotations: "annotations",
  savedQueries: "saved-queries",
  savedHypotheses: "saved-hypotheses",
  settings: "settings",
  pins: "pins",
  collections: "collections",
  tabletCategories: "tablet-categories",
  customLanguages: "custom-languages",
  scopePresets: "scope-presets",
  findings: "findings",
  sidebarCollapsed: "sidebar-collapsed",
  reportLayout: "report-layout",
  notes: "notes",
  activeModule: "active-module",
  signTrainer: "sign-trainer",
} as const;
