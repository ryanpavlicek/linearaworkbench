import evidence from "./concordance.json";
import type { Inscription, PhoneticOverrides } from "../lib/types";
import { lookupPhonetic } from "../lib/signKeys";

export const catalogue = evidence;
const objects = new Map(Object.entries(evidence.object));
export const objectId = (id: string, bundled: boolean) =>
  bundled ? objects.get(id) ?? id : id;

// Explicit evidence only. Custom editions may opt in to their own links.
export function units(inscriptions: Inscription[], bundled: boolean, aliases = new Map<string,string>()) {
  const groups = new Map<string, {id:string; site:string; context:string; words:string[]; members:string[]}>();
  for (const ins of inscriptions) {
    const id = aliases.get(ins.id) || objectId(ins.id,bundled);
    const g = groups.get(id) ?? {id,site:ins.site,context:ins.context,words:[],members:[]};
    g.words.push(...ins.words);
    g.members.push(ins.id);
    if(g.site !== ins.site) g.site = "";
    if(g.context !== ins.context) g.context = "";
    groups.set(id,g);
  }
  return [...groups.values()];
}

// Keep unresolved labels visible in transcriptions, outside all phonetic scoring.
export function missing(word:string, hyp:PhoneticOverrides = {}): string[] {
  return word.split("-").filter(s => {
    const value=lookupPhonetic(s,hyp);
    return !s || typeof value!=="string" || !value.trim() || /[?*\[\]\d₀-₉]/u.test(value);
  });
}
export function stratified(rows: Pick<Inscription,"site"|"context"|"words">[], a:string, b:string, by:"site"|"context") {
  const groups = new Map<string,{n:number;a:number;b:number;both:number}>();
  for(const row of rows) {
    if(!row.words.some(w=>w.includes("-")))continue;
    const key=row[by]||"Unknown";
    const g=groups.get(key)??{n:0,a:0,b:0,both:0};
    const x=row.words.includes(a), y=row.words.includes(b);
    g.n++; g.a+=+x;g.b+=+y;g.both+=+(x&&y);groups.set(key,g);
  }
  return { expected:[...groups.values()].reduce((n,g)=>n+g.a*g.b/g.n,0),
    observed:[...groups].filter(([,g])=>g.both).map(([key,g])=>key+" ("+g.both+")").join(", ") };
}
