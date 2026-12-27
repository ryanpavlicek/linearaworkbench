import {expect,it} from "vitest";
import {mergeRecords} from "./mergeResearch";
const encode=(...items:unknown[])=>JSON.stringify(items);

it("detects different IDs for the same word, without combining different target kinds",()=>{
  const a={id:"a",target:{kind:"word",value:"KU-RO"},meaning:"total"};
  const b={...a,id:"b",meaning:"another"};
  expect(mergeRecords(null,encode(a),encode(b),"annotations").conflict).toBe(true);
  const c={...b,target:{kind:"sign",value:"KU-RO"}};
  const merged=mergeRecords(null,encode(a),encode(c),"annotations");
  expect(merged.conflict).toBe(false);
  expect(JSON.parse(merged.raw)).toEqual([c,a]);
});
it("keeps separate events on the same tablet and conflicts on edits to one proposal",()=>{
  const a={id:"HT1",line:1,token:2,position:0,reading:"RA",source:"witness",notes:"seen"};
  const b={...a,position:1};
  const c={...a,notes:"revised"};
  const d={...a,notes:"damaged"};
  expect(mergeRecords(encode(a),encode(c),encode(d),"reading-proposals").conflict).toBe(true);
  expect(JSON.parse(mergeRecords(encode(a),encode(c),encode(a,b),"reading-proposals").raw)).toEqual([c,b]);
});
it("preserves distinct entries and identifies competing deletions in dictionaries",()=>{
  const old='{"HT1":"a"}';
  expect(JSON.parse(mergeRecords(old,'{"HT1":"a","HT2":"b"}','{"HT1":"c"}').raw))
    .toEqual({HT1:"c",HT2:"b"});
  expect(mergeRecords(old,'{}','{"HT1":"c"}').conflict).toBe(true);
});
it("does not silently discard duplicate keys or malformed concurrent values",()=>{
  const first=encode({id:"one"});
  for(const malformed of [encode({id:"two"},{id:"two"}),"bad json","{}",encode({})]){
    expect(mergeRecords(null,malformed,first,"notes").conflict).toBe(true);
  }
});
