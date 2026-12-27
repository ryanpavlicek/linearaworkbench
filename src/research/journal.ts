// Retain 3.0 journal entries and session drafts. New edits and restores
// serialize through a single read/write transaction shared across tabs.
import {mergeRecords} from "../lib/mergeResearch";
export {mergeRecords} from "../lib/mergeResearch";
const drafts=new Map<string,string>();
let db:Promise<IDBDatabase>|undefined;
const sessionPrefix="law-unsent:";
export function digest(value:unknown){
  const s=JSON.stringify(value)??"";
  let a=2166136261,b=0x85ebca77;
  for(let i=0;i<s.length;i++){
    const n=s.charCodeAt(i);
    a=Math.imul(a^n,16777619);b=Math.imul(b+n,0x27d4eb2d)^(b>>>13);
  }
  return (a>>>0).toString(16)+"-"+(b>>>0).toString(16);
}

type Raw=string|null;
export type Change={key:string; baseline:Raw; raw:Raw; merge?:boolean};
type Entry={raw:Raw; previous:Raw; at:string};
function open() {
  if(!db) db=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open("linear-a-workbench-journal",2);
    request.onupgradeneeded=()=>{
      const conn=request.result;
      for(const table of ["edits","original"]) if(!conn.objectStoreNames.contains(table)) conn.createObjectStore(table);
    };
    request.onsuccess=()=>{
      const conn=request.result;
      conn.onversionchange=()=>{conn.close();db=undefined};
      resolve(conn);
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error("Close any older Workbench tabs to finish upgrading storage."));
  }).catch((error:unknown)=>{db=undefined;throw error});
  return db;
}
export function keep(key:string,raw:string){
  drafts.set(key,raw);
  try{sessionStorage.setItem(sessionPrefix+key,raw)}catch{ /* memory export remains available */ }
  if(typeof window!=="undefined")window.dispatchEvent(new Event("law-draft"));
}
export function pending(prefix:string){
  try{
    for(let i=0;i<sessionStorage.length;i++){
      const k=sessionStorage.key(i);
      if(k?.startsWith(sessionPrefix+prefix))drafts.set(k.slice(sessionPrefix.length),sessionStorage.getItem(k)!);
    }
  }catch{ /* may be unavailable */ }
  return Object.fromEntries([...drafts].filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
}
export function releaseDraft(prefix:string){
  for(const k of [...drafts.keys()])if(k.startsWith(prefix)){
    drafts.delete(k);try{sessionStorage.removeItem(sessionPrefix+k)}catch{ /* optional */ }
  }
}

function removeDraft(key:string) {
  drafts.delete(key);
  try{sessionStorage.removeItem(sessionPrefix+key)}catch{ /* memory only */ }
}
let queue=Promise.resolve();
let outstanding=0;
export function busy(){return outstanding>0}
export async function settled(){
  let current;
  do {current=queue;await current} while(current!==queue);
}
function serialize(run:()=>Promise<void>) {
  outstanding++;
  const task=queue.then(run).finally(()=>{outstanding--});
  queue=task.catch(()=>{ /* callers handle their own errors */ });
  return task;
}
function mirror(key:string,value:Raw) {
  if(value===null)localStorage.removeItem(key);
  else localStorage.setItem(key,value);
}

// Take the first copy before editing, including the old journal where present.
// Never substitute a different stored record silently for a divergent mirror.
export function initialize(prefix:string,keys:ReadonlySet<string>){
  if(typeof indexedDB==="undefined")return Promise.resolve();
  return serialize(async()=>{
    const conn=await open();
    await new Promise<void>((resolve,reject)=>{
      const tx=conn.transaction(["edits","original"],"readwrite");
      const edits=tx.objectStore("edits"), original=tx.objectStore("original");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??Error("Migration failed"));
      for(const name of keys) {
        const key=prefix+name;
        const previous=original.getKey(key);
        const record=edits.get(key);
        record.onsuccess=()=>{
          try{
            const row=record.result as Entry|undefined;
            const raw=localStorage.getItem(key);
            if(previous.result===undefined){
              if(raw!==null||row){
                const snapshot={raw,journal:row??null};
                original.add(snapshot,key);
                const check=original.get(key);
                check.onsuccess=()=>{if(JSON.stringify(check.result)!==JSON.stringify(snapshot))tx.abort()};
              }
              if(!row && raw!==null)edits.put({raw,previous:null,at:new Date().toISOString()},key);
            }
            if(row && row.raw!==raw){
              if(raw===null)mirror(key,row.raw);
              else if(!pending(prefix)[name])keep(key,raw);
            }
          }catch{tx.abort()}
        };
      }
    });
  });
}

// Every optimistic check runs inside the IndexedDB lock. Update the synchronous
// compatibility mirror only after all checks succeed. Roll it back on abort.
export function commitBatch(prefix:string, changes:Change[], protectedKeys:ReadonlySet<string>, retry=false) {
  return serialize(async()=>{
    const conn=await open();
    await new Promise<void>((resolve,reject)=>{
      const tx=conn.transaction(["edits","original"],"readwrite");
      const edits=tx.objectStore("edits"),original=tx.objectStore("original");
      const saved=new Map<string,Entry|undefined>();
      const undo=new Map<string,{before:Raw;after:Raw}>();
      let failure:unknown;
      tx.onabort=()=>{
        for(const [key,{before,after}] of [...undo].reverse()){
          try{if(localStorage.getItem(key)===after)mirror(key,before)}catch{if(before!==null)keep(key,before)}
        }
        reject(failure??tx.error??Error("Research transaction failed."));
      };
      tx.oncomplete=()=>{
        if(retry)for(const {key} of changes)removeDraft(prefix+key);
        resolve();
      };
      for(const {key} of changes){
        if(!protectedKeys.has(key))continue;
        const get=edits.get(prefix+key);
        get.onsuccess=()=>saved.set(key,get.result);
      }
      // Requests on the same transaction run in order.
      const ready=original.getKey(prefix);
      ready.onsuccess=()=>{
        try{
          const writes=new Map<string,Raw>();
          const at=new Date().toISOString();
          for(const change of changes) {
            const {key,baseline,merge}=change;
            const full=prefix+key, before=localStorage.getItem(full);
            const row=saved.get(key);
            let raw=change.raw;
            if(row && row.raw!==before)throw Error("The saved data and browser copy disagree.");
            if(before!==baseline && before!==raw) {
              if(!merge||raw===null)throw Error("Another tab changed this research.");
              const result=mergeRecords(baseline,before,raw,key);
              if(result.conflict)throw Error("Another tab changed the same record.");
              raw=result.raw;
            }
            if(protectedKeys.has(key)){
              if(!row && before!==null)original.put({raw:before,journal:null},full);
              edits.put({raw,previous:before,at},full);
            }
            writes.set(full,raw);
            undo.set(full,{before,after:raw});
          }
          for(const [key,value] of writes)if(value===null)mirror(key,null);
          for(const [key,value] of writes)if(value!==null)mirror(key,value);
        }catch(error){failure=error;tx.abort()}
      };
    });
  });
}
export async function archive(prefix:string,table:"edits"|"original"="edits") {
  await queue;
  const conn=await open();
  return new Promise<Record<string,unknown>>((resolve,reject)=>{
    const out:Record<string,unknown>=Object.create(null);
    const q=conn.transaction(table).objectStore(table).openCursor();
    q.onsuccess=()=>{
      const c=q.result;
      if(!c){resolve(out);return}
      if(String(c.key).startsWith(prefix))out[String(c.key).slice(prefix.length)]=c.value;
      c.continue();
    };q.onerror=()=>reject(q.error);
  });
}
