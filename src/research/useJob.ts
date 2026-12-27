import {useCallback,useEffect,useRef,useState} from "react";
import {execute,type Task,type minimal,type bulk} from "./jobs";

export function useJob(){
  const ref=useRef<Worker|null>(null);
  const [busy,setBusy]=useState(false);
  const cancel=useCallback(()=>{ref.current?.terminate();ref.current=null;setBusy(false)},[]);
  useEffect(()=>()=>ref.current?.terminate(),[]);
  function submit<T extends Task>(job:T,done:(v:T extends {kind:"bulk"}?ReturnType<typeof bulk>:ReturnType<typeof minimal>)=>void){
    cancel();
    const fallback=()=>{cancel();done(execute(job) as Parameters<typeof done>[0])};
    if(typeof Worker==="undefined"){fallback();return}
    try{
      const w=new Worker(new URL("./jobs.worker.ts",import.meta.url),{type:"module"});
      ref.current=w;setBusy(true);
      w.onmessage=e=>{if(ref.current===w){cancel();done(e.data)}};
      w.onerror=()=>{if(ref.current===w)fallback()};
      w.postMessage(job);
    }catch{fallback()}
  }
  return {submit,busy,cancel};
}
