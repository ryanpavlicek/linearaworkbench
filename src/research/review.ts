import type { Inscription } from "../lib/types";
import type {Rect} from "./vision";
export type Proposal={id:string;line:number;token:number;position:number;source:string;reading:string;notes:string;variant:string;probability:number;image:string;rect?:Rect;features:number[];light?:number[]};
export function occurrences(row:Inscription) {
  return (row.lines.length?row.lines:[row.words]).flatMap((line,i)=>line.flatMap((word,j)=>
    (word==="-"?[word]:word.split("-")).map((label,k)=>({id:row.id,line:i+1,token:j+1,position:k+1,label,word}))));
}
export const sameOccurrence=(p:Proposal,q:Proposal)=>p.id===q.id&&p.line===q.line&&p.token===q.token&&p.position===q.position&&p.source===q.source&&p.reading===q.reading;
export function validate(proposals:unknown,rows:Inscription[]): Proposal[] {
  if(!Array.isArray(proposals)||proposals.length>10000)throw Error("Invalid review collection");
  const map=new Map(rows.map(r=>[r.id,r]));
  for(const p of proposals as Proposal[]){
    const r=map.get(p?.id);
    if(!r||![p.source,p.reading,p.variant,p.image,p.notes].every(x=>typeof x==="string"&&x.length<=8000)||
      !p.source.trim()||!p.reading.trim()||!Number.isFinite(p.probability)||p.probability<0||p.probability>1||
      !occurrences(r).some(x=>x.line===p.line&&x.token===p.token&&x.position===p.position)||
      !Array.isArray(p.features)||![0,72].includes(p.features.length)||!p.features.every(x=>Number.isFinite(x)&&x>=0&&x<=1))
      throw Error("A proposal lacks valid coordinates, source, reading or descriptor");
    if(p.rect!==undefined){
      if(!Array.isArray(p.rect)||p.rect.length!==4||!p.rect.every(Number.isFinite))throw Error("Invalid rectangle");
      const [x,y,w,h]=p.rect;
      if(x<0||y<0||w<=0||h<=0||x+w>1||y+h>1)throw Error("Rectangle outside image");
    }
  }
  return proposals as Proposal[];
}
