import {useWorkbench} from "../store/workbench";

// Findings can come from older editions or an imported backup. Read only
// the fields used by a module and constrain them to its control values.
export function input(key:string):unknown {
  const data=useWorkbench.getState().moduleIntent?.payload;
  return data && Object.prototype.hasOwnProperty.call(data,key) ? data[key] : undefined;
}
export function textInput(key:string,fallback:string):string;
export function textInput(key:string,fallback:string|null):string|null;
export function textInput(key:string,fallback:string|null) {
  const value=input(key);
  return typeof value==="string"?value:fallback;
}
export function option<T extends string>(key:string,fallback:T,values:readonly T[]):T{
  const value=input(key);
  return values.find(item=>item===value)??fallback;
}
export function flag(key:string,fallback=false){
  const value=input(key);
  return typeof value==="boolean"?value:fallback;
}
export function amount(key:string,fallback:number,min=1,max=1000000,integer=true){
  const value=input(key);
  return typeof value==="number" && Number.isFinite(value) && value>=min && value<=max &&
    (!integer || Number.isInteger(value)) ? value:fallback;
}
