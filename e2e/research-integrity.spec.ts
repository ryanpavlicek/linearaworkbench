import {test,expect,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";

const root="linear-a-workbench:";
const notesKey=root+"notes";
const note={id:"initial",title:"Original",body:"Before",createdAt:"2026-12-01",updatedAt:"2026-12-01"};
async function seed(page:Page){
  await page.addInitScript(({key,data})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([data]));
  },{key:notesKey,data:note});
}
async function visit(page:Page,id:string,name:RegExp){
  await page.goto("/#/m/"+id);
  await expect(page.locator("main h2").filter({hasText:name}).first()).toBeVisible({timeout:30000});
}
async function readNotes(page:Page){
  return page.evaluate(key=>JSON.parse(localStorage.getItem(key)??"[]") as {id:string;title:string;body:string}[],notesKey);
}
async function save(page:Page){
  await page.getByRole("button",{name:/^Save (?:to findings|finding|top 250)$/i}).first().click();
  await page.getByRole("button",{name:"Save",exact:true}).last().click();
  await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??"[]").length,root+"findings")).toBe(1);
}
async function reopen(page:Page,module:RegExp){
  await page.getByRole("button",{name:/^my research$/i}).click();
  await page.locator("main").getByText("Findings",{exact:true}).first().click();
  await page.getByRole("button",{name:module}).first().click();
}
async function failWrites(page:Page){
  await page.evaluate(()=>{
    const original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args:Parameters<typeof original>){
      if(this.name==="edits")throw new DOMException("Test write failure","QuotaExceededError");
      return original.apply(this,args);
    };
  });
}
test("the search pager exposes matches after the first 25",async({page})=>{
  await visit(page,"search",/Corpus Search/i);
  await page.getByPlaceholder(/search words or inscription ids/i).fill("KU-RO");
  const nav=page.getByRole("navigation",{name:"Search results pages"});
  await nav.getByText("Next").click();
  await expect(nav).toContainText("26–");
  await nav.getByText("Previous").click();
  await expect(nav).toContainText("1–25");
});
test("the query pages retain the full CSV, sort and saved word selection",async({page})=>{
  await visit(page,"query",/Query Builder/i);
  const nav=page.getByRole("navigation",{name:"Query inscription pages"});
  await nav.getByText("Next").click();
  await expect(nav).toContainText("26–50");
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:/Export CSV/}).first().click();
  const csv=await readFile(await (await download).path(),"utf-8");
  expect(csv.trim().split(/\r?\n/)).toHaveLength(1722);
  await page.locator("main").getByRole("button",{name:"Words",exact:true}).first().click();
  const words=page.getByRole("navigation",{name:"Query word pages"});
  await words.getByText("Next").click();
  await expect(words).toContainText("26–50");
  await page.locator("main thead th").first().click();
  const first=await page.locator("main tbody td").first().innerText();
  await save(page);
  await reopen(page,/Re-open Query Builder/i);
  await expect(words).toBeVisible();
  await expect(page.locator("main tbody td").first()).toHaveText(first);
});
test("grouping and exploratory tests are opt-in changes preserved on replay",async({page})=>{
  await visit(page,"cooc",/Co-occurrence/i);
  const grouped=page.getByLabel("Group catalogued faces by object");
  const family=page.getByLabel("Comparison family");
  await expect(grouped).toBeChecked();
  await expect(family).toHaveValue("eligible");
  await grouped.uncheck();
  await family.selectOption("observed");
  await expect(page.getByText(/Exploratory only. This choice/)).toBeVisible();
  await save(page);
  await reopen(page,/Re-open Co-occurrence/i);
  await expect(grouped).not.toBeChecked();
  await expect(family).toHaveValue("observed");
});
test("two tabs can create independent notes without losing either",async({page,context})=>{
  await visit(page,"annot",/^Notes$/);
  const b=await context.newPage();
  await visit(b,"annot",/^Notes$/);
  await Promise.all([page,b].map(p=>p.getByRole("button",{name:/New note/i}).first().click()));
  await expect.poll(async()=>(await readNotes(page)).length).toBe(2);
  expect(new Set((await readNotes(page)).map(n=>n.id)).size).toBe(2);
});
test("editing the same note in a stale tab preserves both versions",async({page,context})=>{
  await seed(page);
  await visit(page,"annot",/^Notes$/);
  const b=await context.newPage();
  await visit(b,"annot",/^Notes$/);
  for(const p of [page,b])await p.locator("main").getByText("Original",{exact:true}).first().click();
  await page.getByPlaceholder("Note title").fill("First researcher");
  await expect.poll(async()=>(await readNotes(page))[0].title).toBe("First researcher");
  await b.getByPlaceholder("Note title").fill("Second researcher");
  const exportDraft=b.getByRole("button",{name:"Export recovery copy"});
  await expect(exportDraft).toBeVisible();
  await b.getByRole("button",{name:"Retry save"}).click();
  await expect(b.getByText(/could not be merged safely/)).toBeVisible();
  const saved=b.waitForEvent("download");
  await exportDraft.click();
  const data=JSON.parse(await readFile(await (await saved).path(),"utf-8"));
  expect(data.drafts.notes).toContain("Second researcher");
  expect(data.saved.notes.raw).toContain("First researcher");
  expect((await readNotes(b))[0].title).toBe("First researcher");
});
test("failed database writes keep unsent notes out of committed storage",async({page})=>{
  await visit(page,"annot",/^Notes$/);
  await failWrites(page);
  await page.getByRole("button",{name:/New note/i}).first().click();
  await expect(page.getByRole("button",{name:"Export recovery copy"})).toBeVisible();
  expect(await readNotes(page)).toEqual([]);
  await expect(page.getByTestId("footer-status")).toContainText("Unsent");
});
test("failed restores preserve all previous keys",async({page})=>{
  await seed(page);
  await visit(page,"export",/^Data Export/);
  await failWrites(page);
  const backup={kind:"linear-a-workbench-backup",version:1,edition:"bundled",exportedAt:note.createdAt,
    app:{name:"fixture"},data:{"sentinel":"must not appear",notes:[]}};
  await page.locator('main input[type="file"]').first().setInputFiles({
    name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))
  });
  await page.getByRole("button",{name:"Merge into current state"}).click();
  await expect(page.getByText(/Restore failed/).first()).toBeVisible();
  expect(await readNotes(page)).toEqual([note]);
  expect(await page.evaluate(key=>localStorage.getItem(key),root+"sentinel")).toBeNull();
});
test("migrating browser notes retains the original even after edits",async({page})=>{
  await seed(page);
  await visit(page,"annot",/^Notes$/);
  await page.locator("main").getByText("Original",{exact:true}).first().click();
  await page.getByPlaceholder("Note title").fill("Revised title");
  await expect.poll(async()=>(await readNotes(page))[0].title).toBe("Revised title");
  await page.getByRole("button",{name:/^Data Export & Python/i}).click();
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:/Export pre-upgrade records/}).click();
  const original=JSON.parse(await readFile(await (await download).path(),"utf-8"));
  expect(JSON.parse(original.original.notes.raw)).toEqual([note]);
});
test("bulk matching dispatches to a worker and completes",async({page})=>{
  const workers:string[]=[];
  page.on("worker",worker=>workers.push(worker.url()));
  await visit(page,"comp",/Cross-Linguistic Comparator/i);
  await page.getByRole("button",{name:/Bulk \(top 50\)/i}).click();
  await expect(page.getByText(/matches from up to 50 fully mapped forms/)).toBeVisible({timeout:20000});
  expect(workers.some(url=>url.includes("jobs.worker"))).toBe(true);
});
