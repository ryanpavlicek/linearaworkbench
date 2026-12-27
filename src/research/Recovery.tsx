import {useEffect,useState} from "react";
import {buildBackup} from "../lib/backup";
import {PREFIX,retryDrafts,observePersistence,forgetBase} from "../lib/persistence";
import {archive,pending,releaseDraft} from "./journal";
import {downloadFile} from "../lib/helpers";
import {useWorkbench} from "../store/workbench";

export async function exportOriginal(){
  const prefix=PREFIX;
  const original=await archive(prefix,"original");
  downloadFile("workbench-original-records.json",JSON.stringify({prefix,original},null,2),"application/json");
}
export function Recovery({revision}:{revision:number}){
  const [prefix,set]=useState(PREFIX);
  const [drafts,change]=useState(()=>pending(PREFIX));
  const [message,explain]=useState("");
  const [other,changed]=useState(false);
  useEffect(()=>{
    const refresh=()=>{set(PREFIX);change(pending(PREFIX))};
    const external=(event:StorageEvent)=>{
      if(event.key?.startsWith(PREFIX)&&!event.key.endsWith(":active-module"))changed(true);
    };
    refresh();
    changed(false);
    explain("");
    const off=observePersistence(refresh);
    window.addEventListener("storage",external);
    return ()=>{off();window.removeEventListener("storage",external)};
  },[revision]);
  if(prefix!==PREFIX)return null;
  const reload=()=>useWorkbench.getState().rehydrateFromStorage();
  if(!Object.keys(drafts).length)return other?<div className="callout" role="status">
    Another tab changed this workspace. <button className="btn" onClick={reload}>Load saved records</button>
  </div>:null;
  return <div className="callout storage-notice" role="alert">A concurrent edit or storage error needs review. Keep a copy before reloading.
    <button className="btn" onClick={()=>{
      try{
        const copy=buildBackup();
        downloadFile("workbench-committed.json",JSON.stringify(copy,null,2),"application/json");
      }catch{explain("The saved records are unavailable. Export the recovery copy.")}
    }}>Export committed copy</button>
    <button className="btn" onClick={async()=>{
      const saved=await archive(prefix).catch(()=>null);
      downloadFile("unsent-workbench-edits.json",JSON.stringify({prefix,drafts,saved},null,2),"application/json");
    }}>Export recovery copy</button>
    <button className="btn" onClick={async()=>{
      try{await retryDrafts();if(PREFIX===prefix)reload()}
      catch{explain("The changes could not be merged safely. Export the recovery copy to compare both versions.")}
    }}>Retry save</button>
    <button className="btn" onClick={()=>{if(window.confirm("Discard unsent edits and reload saved records?")){
      for(const key of Object.keys(drafts))forgetBase(prefix+key);
      releaseDraft(prefix);change({});reload();
    }}}>Discard recovery copy</button>
    {message&&<p>{message}</p>}</div>;
}
