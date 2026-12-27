import {useEffect,useState} from "react";
import {PREFIX} from "../lib/persistence";
import {archive,pending,releaseDraft} from "./journal";
import {downloadFile} from "../lib/helpers";
export function Recovery({revision}:{revision:number}){
  const [prefix,set]=useState(PREFIX);
  const [drafts,change]=useState(()=>pending(PREFIX));
  useEffect(()=>{
    const refresh=()=>{set(PREFIX);change(pending(PREFIX))};
    refresh();
    window.addEventListener("law-draft",refresh);
    return ()=>window.removeEventListener("law-draft",refresh);
  },[revision]);
  if(!Object.keys(drafts).length||prefix!==PREFIX)return null;
  return <div className="callout" role="alert">A concurrent edit or storage error needs review. Keep a copy before reloading.
    <button className="btn" onClick={async()=>{
      const saved=await archive(prefix).catch(()=>null);
      downloadFile("unsent-workbench-edits.json",JSON.stringify({prefix,drafts,saved},null,2),"application/json");
    }}>Export recovery copy</button>
    <button className="btn" onClick={()=>{if(window.confirm("Discard this recovery copy?")){
      releaseDraft(prefix);change({});
    }}}>Discard recovery copy</button></div>;
}
