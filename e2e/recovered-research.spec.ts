import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: RegExp) => page.getByRole("button", { name });
const open = (page: Page, tool: string) => page.goto("/#/m/" + tool);
const state = (page: Page, key: string) => page.evaluate(k =>
  JSON.parse(localStorage.getItem("linear-a-workbench:" + k) || "[]"), key);
const editor = (page: Page) => page.getByPlaceholder(/Write your thoughts/i);
const rows = (page: Page) => page.locator("main table tbody tr");
async function save(page: Page) {
  await page.getByTitle(/^Save this result to your findings/).click();
  await button(page, /^Save$/).click();
}
async function download(page: Page, name: RegExp) {
  const waiting = page.waitForEvent("download");
  await button(page, name).first().click();
  return readFile(await (await waiting).path(), "utf8");
}

test("a final keystroke survives immediate navigation and a reload", async ({ page }) => {
  await open(page, "annot");
  await button(page, /^\+ New note/i).click();
  await editor(page).fill("First");
  await expect.poll(async () => (await state(page, "notes"))[0]?.body).toBe("First");
  await editor(page).fill("Final observation");
  await button(page, /^Corpus Search$/i).evaluate(b => (b as HTMLElement).click());
  await page.getByPlaceholder(/Search words or inscription/i).waitFor();
  await page.reload();
  await button(page, /^My Research$/i).click();
  await expect(editor(page)).toHaveValue("Final observation");
});

test("two tabs keep independent additions and protect conflicting edits", async ({ page, context }) => {
  const second = await context.newPage();
  for (const tab of [page, second]) {
    await open(tab, "annot");
    await button(tab, /^\+ New note/i).waitFor();
  }
  const bodies = async () => (await state(page, "notes")).map((n: {body:string}) => n.body).sort();
  for (const [tab, text] of [[page, "A"], [second, "B"]] as const) {
    await button(tab, /^\+ New note/i).click();
    await editor(tab).fill(text);
    await expect.poll(bodies).toContain(text);
  }
  await expect.poll(bodies).toEqual(["A", "B"]);
  for (const tab of [page, second]) {
    await tab.reload();
    await editor(tab).waitFor();
  }
  const initial = await editor(page).inputValue();
  expect(await editor(second).inputValue()).toBe(initial);
  await editor(page).fill("Committed");
  await expect.poll(bodies).toContain("Committed");
  await editor(second).fill("Alternative");
  await expect(second.getByRole("alert").filter({ hasText: "concurrent edit" })).toBeVisible();
  const draft = JSON.parse(await download(second, /^Export recovery copy$/));
  expect(JSON.parse(draft.drafts.notes).some((n: {body:string}) => n.body === "Alternative")).toBe(true);
  await expect.poll(bodies).toContain("Committed");
  await expect.poll(bodies).not.toContain("Alternative");
});

test("quota failure keeps an exportable draft, retry confirms the write", async ({ page }) => {
  await open(page, "cooc");
  await rows(page).first().waitFor();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "linear-a-workbench:findings") {
        Storage.prototype.setItem = original;
        throw new DOMException("test quota", "QuotaExceededError");
      }
      return original.call(this, key, value);
    };
  });
  await save(page);
  await expect(page.getByText(/concurrent edit or storage error/i)).toBeVisible();
  await expect(page.getByText(/Saved .*to findings/)).toHaveCount(0);
  expect(await state(page, "findings")).toHaveLength(0);
  expect(JSON.parse(JSON.parse(await download(page, /^Export recovery copy$/)).drafts.findings)).toHaveLength(1);
  page.once("dialog", dialog => void dialog.accept());
  await page.reload();
  await expect(page.getByText(/concurrent edit or storage error/)).toBeVisible();
  await button(page, /^Retry save$/).click();
  await expect.poll(() => state(page, "findings")).toHaveLength(1);
  await page.reload();
  await rows(page).first().waitFor();
  expect(await state(page, "findings")).toHaveLength(1);
});

test("a comparison is tied to the input and requires editorial confidence", async ({ page }) => {
  await open(page, "comp");
  const field = page.getByPlaceholder(/Enter Linear A word/i);
  const review = page.getByTitle(/^Review “/).first();
  await field.fill("KU-RO");
  await button(page, /^Compare$/).click();
  await expect(review).toHaveAttribute("title", /KU-RO/);
  await field.fill("KI-RO");
  await expect(review).toHaveCount(0);
  await button(page, /^Compare$/).click();
  await review.click();
  const dialog = page.getByRole("dialog", { name: "Review comparison" });
  await expect(dialog).toContainText("KI-RO");
  const proposal = button(page, /^Save proposal$/);
  await expect(proposal).toBeDisabled();
  await dialog.getByRole("combobox").selectOption("low");
  await proposal.click();
  await expect.poll(() => state(page, "annotations")).toMatchObject([
    { target: { value: "KI-RO" }, confidence: "low", notes: expect.stringContaining("phonetic similarity") },
  ]);
  await review.click();
  await dialog.getByRole("combobox").selectOption("high");
  await expect(proposal).toBeDisabled();
  await button(page, /^Append evidence only/).click();
  await expect.poll(async () => (await state(page, "annotations"))[0].notes.split("\n")).toHaveLength(2);
  expect((await state(page, "annotations"))[0].confidence).toBe("low");
});

test("the active Fisher family controls the table, CSV and snapshot", async ({ page }) => {
  await open(page, "cooc");
  await page.getByLabel("Group catalogued faces by object").uncheck();
  await expect(rows(page)).toHaveCount(28);
  await page.getByLabel("min joint").fill("1");
  await expect(page.getByRole("navigation", { name:"Word pair pages" })).toContainText("1–50 of 2493");
  expect((await download(page, /CSV/i)).trim().split(/\r?\n/)).toHaveLength(2494);
  await page.getByLabel("min joint").fill("3");
  await page.getByLabel("sig only").check();
  await expect(rows(page)).toHaveCount(4);
  await page.getByLabel("Comparison family").selectOption("observed");
  await expect(rows(page)).toHaveCount(18);
  await expect(rows(page).filter({ hasText:"KU-RO" }).filter({hasText:"PA-DE"})).toHaveCount(0);
  const csv = await download(page, /CSV/i);
  expect(csv.trim().split(/\r?\n/)).toHaveLength(19);
  expect(csv.split("\n")[0]).toContain("expected_joint,min_expected_cell,n,tests,method");
  await save(page);
  await expect.poll(() => state(page, "findings")).toMatchObject([
    { payload: { observedOnly: true, correctionN: 2493, sigOnly: true }, study: { size: 1721 } },
  ]);
});

test("a saved scoped finding reopens with its original selection", async ({ page }) => {
  await open(page, "cooc?site=Haghia+Triada");
  await page.getByLabel("Group catalogued faces by object").uncheck();
  await expect(rows(page)).toHaveCount(23);
  await save(page);
  await expect.poll(() => state(page, "findings")).toHaveLength(1);
  await page.reload();
  await expect(rows(page)).toHaveCount(9);
  await open(page, "annot");
  await page.getByRole("tab", {name: /^findings/i}).click();
  await button(page, /Re-open Co-occurrence/i).first().click();
  await expect(rows(page)).toHaveCount(23);
  await expect(page).toHaveURL(/site=Haghia(?:\+|%20)Triada/);
});

test("changing length cancels superseded jobs and removes a completed baseline", async ({ page }) => {
  await open(page, "minpairs");
  const choose = page.locator("main select").filter({has:page.locator('option[value="2"]')}).first();
  const calculate = button(page, /Chance baseline\?/);
  const grid = page.locator("main .stat-grid");
  await calculate.click();
  await choose.selectOption("2");
  await expect(grid).not.toContainText("2656–3024");
  await calculate.click();
  await expect(grid).toContainText("2138–2651");
  await choose.selectOption("any");
  await expect(grid).not.toContainText("2138–2651");
  await calculate.click();
  await expect(grid).toContainText("2656–3024");
});

test("the search pager exposes the same 275 records as the export", async ({ page }) => {
  await open(page, "search");
  const browse = button(page, /Browse 1721 inscriptions/);
  await expect(browse).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await browse.click();
  await expect(rows(page)).toHaveCount(25);
  await page.getByPlaceholder(/search words or inscription ids/i).fill("KA");
  const pager = page.getByRole("navigation", { name: "Search results pages" });
  const next = pager.getByRole("button", {name:"Next"});
  const seen = new Set<string>();
  for (let i=0; i<11; ++i) {
    await expect(pager).toContainText(`${1+25*i}–${25*(i+1)} of 275`);
    await expect(rows(page)).toHaveCount(25);
    for (const text of await rows(page).allTextContents()) seen.add(text);
    if (i<10) await next.click();
  }
  await expect(next).toBeDisabled();
  expect(seen.size).toBe(275);
  expect((await download(page, /CSV/i)).trim().split(/\r?\n/)).toHaveLength(276);
});

test("migration preserves legacy data and reused IDs stay separate", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "linear-a-workbench:annotations";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify([{ id:"a", target:{kind:"inscription", value:"HT13"},
      proposedMeaning:"A only", confidence:"low", notes:"Original", evidenceIds:[],
      createdAt:"2026-01-01", updatedAt:"2026-01-01" }]));
  });
  await open(page, "home");
  await button(page, /Data Export & Python/i).first().click();
  const old = JSON.parse(await download(page, /Export pre-upgrade records/));
  expect(JSON.parse(old.original.annotations.raw)[0].notes).toBe("Original");
  const dataset = { _meta:{script:"linearb",datasetId:"testB"}, phoneticMap:{ZA:"xu"},
    inscriptions:[{id:"HT13", words:["ZA-ZA","1"]}] };
  async function upload(data: unknown) {
    await page.locator("main .card").filter({ hasText:"Bring your own corpus" }).locator('input[type=file]').last().setInputFiles({
      name:"scratch.json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify(data)),
    });
    await page.locator("main").getByText("Currently loaded:",{exact:false}).first().waitFor();
    await page.getByLabel(/include my annotations/i).check();
    return JSON.parse(await download(page, /Download corpus JSON/i));
  }
  const first = await upload(dataset);
  expect(first.inscriptions[0].userState?.annotations ?? []).toEqual([]);
  expect(first.phoneticMap.ZA).toBe("xu");
  const second = await upload(first);
  expect(second.phoneticMap.ZA).toBe("xu");
  expect((await state(page, "annotations"))[0].notes).toBe("Original");
});

test("clean install supports offline search and an opened commentary", async ({ page, context }) => {
  await open(page, "home");
  await page.locator("main h2").first().waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.locator("main h2").first().waitFor();
  const read = () => page.evaluate(async () =>
    (await fetch("upstream/commentary/HT31.html")).text());
  const html = await read();
  expect(html.length).toBeGreaterThan(100);
  await context.setOffline(true);
  await page.reload({waitUntil:"domcontentloaded"});
  await button(page, /^Corpus Search$/i).click();
  await page.getByPlaceholder(/search words or inscription/i).fill("KU-RO");
  await expect(rows(page)).toHaveCount(25);
  expect(await read()).toBe(html);
});

test("an aborted database restore rolls back its compatibility mirror", async ({page}) => {
  await open(page, "annot");
  await button(page, /^\+ New note/i).click();
  await editor(page).fill("Keep this original");
  await expect.poll(async () => (await state(page,"notes"))[0]?.body).toBe("Keep this original");
  await button(page, /^Data export/i).click();
  const backup = JSON.parse(await download(page, /Download backup/i));
  backup.data.notes[0].body = "Uncommitted replacement";
  const pick = page.waitForEvent("filechooser");
  await button(page, /restore from file/i).click();
  await (await pick).setFiles({name:"recovery.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify(backup))});
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "edits") {
        IDBObjectStore.prototype.put = original;
        throw Error("Simulated database failure");
      }
      return original.call(this, value, key);
    };
  });
  page.once("dialog", d => void d.accept());
  await button(page, /replace everything/i).click();
  await expect(page.getByText(/Restore failed.*Simulated database failure/).first()).toBeVisible();
  expect((await state(page, "notes"))[0].body).toBe("Keep this original");
  await page.reload();
  await button(page, /^My research/i).click();
  await expect(editor(page)).toHaveValue("Keep this original");
});

test("bulk worker results match the synchronous fallback", async ({page}) => {
  await open(page, "comp");
  const bulk = button(page, /^Bulk \(top 50\)/);
  const worker = page.waitForEvent("worker", w => w.url().includes("jobs.worker"));
  await bulk.click();
  await worker;
  const result = page.getByText(/matches from up to 50 fully mapped forms/);
  await expect(result).toBeVisible();
  const matches = await rows(page).allTextContents();
  expect(matches.length).toBeGreaterThan(0);
  await page.addInitScript(() => Object.defineProperty(window, "Worker", { value: undefined }));
  await page.reload();
  await bulk.click();
  await expect(result).toBeVisible();
  expect(await rows(page).allTextContents()).toEqual(matches);
});

test("query pagination, sorting, CSV and saved excerpt use one result set", async ({page}) => {
  await open(page, "query");
  const pager = page.getByRole("navigation", {name:"Query inscription pages"});
  await expect(pager).toHaveText(/1–25 of 1721/);
  await page.getByTitle("Sort by ID", {exact:true}).click();
  const first = () => rows(page).first().locator(".word-link").first().innerText();
  const ids = (await download(page, /^Export CSV$/i)).trim().split(/\r?\n/).slice(1)
    .map(line => line.split(",")[0].replaceAll('"', ""));
  expect(ids).toHaveLength(1721);
  expect(await first()).toBe(ids[0]);
  await pager.getByRole("button", {name:"Next"}).click();
  await expect(pager).toHaveText(/26–50 of 1721/);
  expect(await first()).toBe(ids[25]);
  await save(page);
  await expect.poll(() => state(page, "findings")).toHaveLength(1);
  const finding = (await state(page, "findings"))[0];
  expect(finding.payload.insSort).toEqual({key:"id",dir:"desc"});
  expect(finding.report.html.indexOf("<code>" + ids[0] + "</code>")).toBeGreaterThan(-1);
  expect(finding.report.html.indexOf("<code>" + ids[25] + "</code>"))
    .toBeGreaterThan(finding.report.html.indexOf("<code>" + ids[0] + "</code>"));
  await page.locator("main").getByRole("button",{name:"Words",exact:true}).click();
  await expect(page.getByRole("navigation", {name:"Query word pages"})).toBeVisible();
});
