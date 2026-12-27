import {it,expect} from "vitest";
import {realCorpus} from "../test/corpusFixture";
import {catalogue,units} from "./units";

it("reconciles only reviewed numeral runs, line transfers and physical links",()=>{
 const {inscriptions:rows}=realCorpus();
 const get=(id:string)=>rows.find(r=>r.id===id)!;
 expect(get("ZA17").support).toBe("Tablet");
 expect(units(rows,true)).toHaveLength(1615);
 expect(catalogue.reconciliation.map(x=>x.sigla)).toEqual(catalogue.needsReview);
 expect(catalogue.reconciliation.filter(x=>!x.local)).toHaveLength(7);
 for(const {id,after} of catalogue.numerals){
  const r=get(id);
  expect(r.words).toContain(after);
  expect(r.words).toEqual(r.lines.flat());
  expect(r.translations[r.words.indexOf(after)]).toBe(after);
 }
 for(const {origin,destination,line,at} of catalogue.movedLines){
  expect(get(origin).transcription).not.toContain(line);
  expect(get(destination).transcription.split("\n")[at]).toBe(line);
 }
});
