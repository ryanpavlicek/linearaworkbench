// localStorage remains the immediate bridge/file mirror. Each change is also
// journalled by edition in a serialized IndexedDB transaction. On conflict,
// retain the unsent document separately instead of overwriting another edit.
type Item={id:string};
type Merge={raw:string;conflict:boolean};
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
export function mergeRecords(before:string|null,current:string|null,next:string):Merge{
  if(before===current||current===next)return {raw:next,conflict:false};
  const bad={raw:next,conflict:true};
  try{
    const parse=(raw:string|null)=>{
      const a:unknown=JSON.parse(raw??"[]");
      if(!Array.isArray(a)||a.some(v=>!v||typeof v.id!=="string"||!v.id))throw Error();
      const m=new Map((a as Item[]).map(v=>[v.id,v]));
      if(m.size!==a.length)throw Error();
      return m;
    };
    const original=parse(before),remote=parse(current),mine=parse(next);
    const merged=new Map(mine);
    const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    for(const id of new Set([...original.keys(),...remote.keys(),...mine.keys()])){
      const old=original.get(id),other=remote.get(id),local=mine.get(id);
      if(equal(old,other)||equal(other,local))continue;
      if(!equal(old,local))return bad;
      if(other)merged.set(id,other);else merged.delete(id);
    }
    return {raw:JSON.stringify([...merged.values()]),conflict:false};
  }catch{return bad}
}
function open(){
  if(!db)db=new Promise<IDBDatabase>((resolve,reject)=>{
    const q=indexedDB.open("linear-a-workbench-journal",1);
    q.onupgradeneeded=()=>q.result.createObjectStore("edits");
    q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
  });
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
let queue=Promise.resolve();
export function journal(key:string,raw:string|null,previous:string|null) {
  if(typeof indexedDB==="undefined")return;
  queue=queue.then(async()=>{
    const conn=await open();
    await new Promise<void>((resolve,reject)=>{
      const tx=conn.transaction("edits","readwrite");
      const store=tx.objectStore("edits");
      if(raw===null)store.delete(key);
      else store.put({raw,previous,at:new Date().toISOString()},key);
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
    });
  }).catch(()=>{if(raw!==null)keep(key,raw)});
}
export async function archive(prefix:string) {
  await queue;
  const conn=await open();
  return new Promise<Record<string,unknown>>((resolve,reject)=>{
    const out:Record<string,unknown>=Object.create(null);
    const q=conn.transaction("edits").objectStore("edits").openCursor();
    q.onsuccess=()=>{
      const c=q.result;
      if(!c){resolve(out);return}
      if(String(c.key).startsWith(prefix))out[String(c.key).slice(prefix.length)]=c.value;
      c.continue();
    };q.onerror=()=>reject(q.error);
  });
}
