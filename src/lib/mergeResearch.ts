// Compare the last value this tab actually saw with persisted data.
// Identity follows the editor's uniqueness rule, including compound keys.
type RecordValue = Record<string, unknown>;
type Merge = { raw: string; conflict: boolean };
function identity(key:string, item:RecordValue): string {
  let parts:unknown[];
  switch (key) {
    case "annotations": {
      const target=item.target as RecordValue;
      parts=[target.kind,target.value]; break;
    }
    case "pins": parts=[item.kind,item.value]; break;
    case "saved-hypotheses": parts=[item.timestamp,item.name]; break;
    case "reading-proposals": parts=[item.id,item.line,item.token,item.position,item.source,item.reading]; break;
    default: parts=[item.id];
  }
  if (parts.some(x=>typeof x!=="number" && (typeof x!=="string" || !x))) throw Error("Missing record identity");
  return JSON.stringify(parts);
}
function records(raw:string|null, key:string, list:boolean) {
  const data=raw===null?(list?[]:{}):JSON.parse(raw);
  if (list!==Array.isArray(data) || !data || typeof data!=="object") throw Error("Incompatible records");
  if (!list) return new Map<string,unknown>(Object.entries(data));
  const index=new Map<string,unknown>();
  for(const row of data) {
    const id=identity(key,row);
    if(index.has(id))throw Error("Duplicate record identity");
    index.set(id,row);
  }
  return index;
}
export function mergeRecords(before:string|null,current:string|null,next:string,key=""):Merge {
  if (before===current || current===next) return {raw:next,conflict:false};
  const conflict={raw:next,conflict:true};
  try {
    const list=Array.isArray(JSON.parse(next));
    const original=records(before,key,list), remote=records(current,key,list), mine=records(next,key,list);
    const merged=new Map(mine);
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    for (const id of new Set([...original.keys(),...remote.keys(),...mine.keys()])) {
      const old=original.get(id), other=remote.get(id), local=mine.get(id);
      if (same(old,other) || same(other,local)) continue;
      if (!same(old,local)) return conflict;
      if (remote.has(id)) merged.set(id,other);
      else merged.delete(id);
    }
    if(!list)return {raw:JSON.stringify(Object.fromEntries(merged)),conflict:false};
    const order=(m:Map<string,unknown>)=>[...m.keys()].filter(id=>original.has(id)&&merged.has(id));
    const baseOrder=order(original), localOrder=order(mine), remoteOrder=order(remote);
    if(!same(baseOrder,remoteOrder)){
      if(!same(baseOrder,localOrder)&&!same(localOrder,remoteOrder))return conflict;
      const ids=new Set([...remote.keys(),...mine.keys()]);
      return {raw:JSON.stringify([...ids].filter(id=>merged.has(id)).map(id=>merged.get(id))),conflict:false};
    }
    return {raw:JSON.stringify([...merged.values()]),conflict:false};
  } catch {return conflict}
}
