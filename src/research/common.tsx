import {useState, type ReactNode} from "react";
import {downloadFile} from "../lib/helpers";
import { WORKBENCH_VERSION } from "../lib/citations";
import {useWorkbench} from "../store/workbench";
import {useScopedCorpus} from "../store/scope";

import {PUBLISHED_EDITION} from "../lib/workspace";
export const bundledEdition = "lineara-"+PUBLISHED_EDITION;

export function json(name:string,data:unknown) {
  downloadFile(name+".json",JSON.stringify(data,null,2),"application/json");
}
export function Export({name,data}:{name:string;data:unknown}){
  const source=useWorkbench(s=>s.corpusProvenance);
  const scope=useScopedCorpus().inscriptions;
  const hypothesis=useWorkbench(s=>s.hypothesis);
  return <button className="btn" onClick={()=>json("study-"+name,{
    version:WORKBENCH_VERSION,method:name,experimental:true,source,
    edition:source.bundled?bundledEdition:null, records:scope.map(x=>x.id),hypothesis,data,
  })}>Export study</button>;
}
export function Table({headers,rows}:{headers:string[];rows:ReactNode[][]}){
  const [page,set]=useState(0);
  const p=Math.max(0,Math.min(page,Math.ceil(rows.length/25)-1));
  if(!rows.length)return <p className="dim">No eligible observations in this selection.</p>;
  return <><div className="table-wrap"><table>
    <thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.slice(p*25,p*25+25).map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
  </table></div>{rows.length>25&&<div className="lab-line"><button disabled={!p} onClick={()=>set(p-1)}>Previous</button>
    {p*25+1}–{Math.min(p*25+25,rows.length)} of {rows.length}
    <button disabled={p*25+25>=rows.length} onClick={()=>set(p+1)}>Next</button></div>}</>;
}
export const pct=(v:number)=>Number.isFinite(v)?(v*100).toFixed(1)+"%":"—";
