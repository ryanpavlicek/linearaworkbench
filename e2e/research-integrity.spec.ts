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
  await page.locator("main thead th").filter({hasText:/^Word/}).first().click();
  await expect(words).toContainText("1–25");
  await words.getByText("Next").click();
  const first=await page.locator("main tbody td").nth(2).innerText();
  await save(page);
  await reopen(page,/Re-open Query Builder/i);
  await expect(words).toBeVisible();
  await expect(words).toContainText("26–50");
  await expect(page.locator("main tbody td").nth(2)).toHaveText(first,{useInnerText:true});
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
  const bulk=page.getByRole("button",{name:/Bulk \(top 50\)/i});
  await expect(bulk).toBeEnabled();
  const elapsed=await bulk.evaluate(button=>{
    const start=performance.now();
    (button as HTMLButtonElement).click();
    return performance.now()-start;
  });
  console.log("Bulk dispatch ms",elapsed);
  expect(elapsed).toBeLessThan(80);
  await expect(page.getByText(/matches from up to 50 fully mapped forms/)).toBeVisible({timeout:20000});
  expect(workers.some(url=>url.includes("jobs.worker"))).toBe(true);
});

test("a 275-record custom corpus is fully pageable and distinct from bundled notes",async({page})=>{
  await seed(page);
  const rows=Array.from({length:275},(_,i)=>({id:"TR"+String(i+1).padStart(3,"0"),words:["KU-RO"]}));
  await page.route("**/trial.json",route=>route.fulfill({json:{_meta:{script:"lineara",datasetId:"trial"},inscriptions:rows}}));
  await page.goto("/?corpus=%2Ftrial.json#/m/query");
  const nav=page.getByRole("navigation",{name:"Query inscription pages"});
  await expect(nav).toContainText("1–25 of 275",{timeout:20000});
  for(let i=0;i<10;i++)await nav.getByText("Next").click();
  await expect(nav).toContainText("251–275");
  await expect(page.locator("main tbody")).toContainText("TR275");
  await page.getByRole("button",{name:/^My Research/i}).click();
  await expect(page.getByText(/No notes yet/)).toBeVisible();
  expect(await readNotes(page)).toEqual([note]);
});
test("changing the vocabulary invalidates the randomized minimal-pair baseline",async({page})=>{
  await visit(page,"minpairs",/Minimal Pairs/);
  await page.getByRole("button",{name:/Chance baseline/}).click();
  await expect(page.getByText(/Chance baseline \(/).first()).toBeVisible({timeout:15000});
  await page.locator("main select").filter({has:page.locator('option[value="5plus"]')}).first().selectOption("2");
  await expect(page.getByText(/Chance baseline \(/)).toHaveCount(0);
});
test("unchecking object grouping retains all pairs beyond the first page in the CSV",async({page})=>{
  await visit(page,"cooc",/Co-occurrence/i);
  await page.getByLabel("Group catalogued faces by object").uncheck();
  await page.locator('main input[type="number"]').first().fill("1");
  const nav=page.getByRole("navigation",{name:"Word pair pages"});
  await nav.getByText("Next").click();
  await expect(nav).toContainText("51–");
  const fullCount=Number((await nav.innerText()).match(/of (\d+)/)?.[1]);
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:/Export CSV/i}).first().click();
  const rows=(await readFile(await (await download).path(),"utf-8")).trim().split(/\r?\n/);
  expect(rows.length-1).toBe(fullCount);
  expect(rows[1]).toContain("all eligible");
});
test("browser saves retry after a transient quota error without duplicating the note",async({page})=>{
  await visit(page,"annot",/^Notes$/);
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==="linear-a-workbench:notes"){
        Storage.prototype.setItem=original;
        throw new DOMException("Test quota","QuotaExceededError");
      }
      return original.call(this,k,v);
    };
  });
  await page.getByRole("button",{name:/New note/i}).first().click();
  const retry=page.getByRole("button",{name:"Retry save"});
  await expect(retry).toBeVisible();
  expect(await readNotes(page)).toEqual([]);
  await retry.click();
  await expect(retry).not.toBeVisible();
  expect(await readNotes(page)).toHaveLength(1);
});
