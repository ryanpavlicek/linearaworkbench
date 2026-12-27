import {amount} from "../lib/findingContext";
import {useState} from "react";

// Pagination only limits rendering. Collection, report and CSV callers keep all rows.
export function useResultPage<T>(all:T[],size:number,label:string,field="page"){
  const [view,set]=useState(()=>({all,page:amount(field,0,0)}));
  const last=Math.max(0,Math.ceil(all.length/size)-1);
  const page=Math.min(last,view.all===all?view.page:0);
  const start=page*size;
  const rows=all.slice(start,start+size);
  const pager=all.length>size?<nav aria-label={label} className="toolbar">
    <button className="btn btn-outline" disabled={!page} onClick={()=>set({all,page:page-1})}>Previous</button>
    <span aria-live="polite">{start+1}–{start+rows.length} of {all.length}</span>
    <button className="btn btn-outline" disabled={page===last} onClick={()=>set({all,page:page+1})}>Next</button>
  </nav>:null;
  return {pager,rows,start,page};
}
