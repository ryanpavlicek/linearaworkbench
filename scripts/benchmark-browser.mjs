// Run after npm run build. Use isolated browser profiles and a loopback preview.
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";

const port = 4329;
const viewport = { width: 1440, height: 960 };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

// The measurements run inside the page so Playwright transport latency does
// not enter the click handler measurements. Keep time to paint separate from
// time to completion for worker-backed actions.
async function measure() {
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  async function afterPaint() {
    await frame();
    await frame();
  }
  async function wait(ready) {
    const start = performance.now();
    while (!ready()) {
      if (performance.now() - start > 14000) throw Error("Timeout waiting for " + ready);
      await frame();
    }
  }
  const main = () => document.querySelector("main");
  const count = () => document.querySelectorAll("main table tbody tr").length;
  const button = label => Array.from(document.querySelectorAll("main button"))
    .find(b => b.textContent.trim() === label);
  async function open(id, ready) {
    const start = performance.now();
    location.hash = "/m/" + id;
    await wait(ready);
    await afterPaint();
    return performance.now() - start;
  }
  async function press(label, done) {
    await wait(() => button(label));
    await afterPaint();
    const start = performance.now();
    button(label).click();
    const dispatch = performance.now() - start;
    await afterPaint();
    const frame = performance.now() - start;
    if (done) {
      await wait(done);
      await afterPaint();
    }
    return { dispatch, frame, complete: performance.now() - start };
  }

  const js = performance.getEntriesByType("resource")
    .filter(v => v.name.includes("/assets/") && v.name.endsWith(".js"));
  const ms = {
    home: window.home,
    bootDom: window.first,
    initialJS: js.reduce((sum, v) => sum + v.decodedBodySize, 0),
    initialChunks: js.length,
  };
  const input = () => document.querySelector('main input[placeholder*="earch words"]');
  ms.openSearch = await open("search", input);
  const start = performance.now();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input(), "KU-RO");
  input().dispatchEvent(new Event("input", { bubbles: true }));
  await afterPaint();
  ms.search = performance.now() - start;
  ms.rows = count();
  if (ms.rows !== 25 || !main().querySelector("table tbody").innerText.includes("KU-RO")) {
    throw Error("Missing KU-RO search page");
  }
  ms.cooc = await open("cooc", () =>
    main().querySelector("h2")?.textContent.includes("Co-occurrence") && count() > 0);
  ms.compare = await open("comp", () => button("Bulk (top 50)"));
  ms.bulk = await press("Bulk (top 50)", () => main().textContent.includes("matches from up to 50 fully mapped forms"));
  ms.bulkRows = count();
  ms.similarity = await open("similarity", () => button("Clusters"));
  ms.clusters = await press("Clusters");
  ms.minimal = await open("minpairs", () => button("Chance baseline?"));
  const stats = () => main().querySelector(".stat-grid");
  ms.chance = await press("Chance baseline?", () => stats().textContent.includes("2656–3024"));
  ms.baselineDisplay = stats().querySelector(".stat-box:nth-child(4)").innerText;
  ms.long = window.longTasks;
  return ms;
}

async function sample() {
  const context = await browser.newContext({ viewport, serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    const errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.addInitScript(() => {
      window.longTasks = [];
      new PerformanceObserver(list => {
        for (const task of list.getEntries()) window.longTasks.push(task.duration);
      }).observe({ type: "longtask", buffered: true });
      const watch = new MutationObserver(() => {
        if (!document.querySelector("main h2") || window.first) return;
        window.first = performance.now();
        watch.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => { window.home = performance.now(); }));
      });
      watch.observe(document, { childList: true, subtree: true });
    });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.home > 0);
    const values = await page.evaluate(measure);
    if (errs.length || !values.bulkRows) throw Error("Unexpected browser output " + JSON.stringify(errs));
    return { ...values, errs };
  } finally {
    await context.close();
  }
}

let server;
try {
  server = await preview({
    configFile: false, logLevel: "silent",
    preview: { host: "127.0.0.1", port, strictPort: true },
  });
  const samples = [];
  for (let i = 0; i < 7; ++i) samples.push(await sample());
  const median = fn => samples.map(fn).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  const medians = {
    home: median(v => v.home),
    search: median(v => v.search),
    cooccurrence: median(v => v.cooc),
    bulkDispatch: median(v => v.bulk.dispatch),
    baselineDispatch: median(v => v.chance.dispatch),
    bulkComplete: median(v => v.bulk.complete),
    baselineComplete: median(v => v.chance.complete),
  };
  const summary = { browser: browser.version(), viewport, samples, medians };
  writeFileSync(process.argv[2] || "browser-timing.json", JSON.stringify(summary, null, 2) + "\n");
  console.log(medians);
  // End-to-end latency depends on runner load. Gate sustained synchronous work only.
  if (Math.max(medians.bulkDispatch, medians.baselineDispatch) > 80) {
    throw Error("Median click handler exceeds the 80 ms regression budget.");
  }
} finally {
  await browser.close();
  server?.httpServer.close();
}
