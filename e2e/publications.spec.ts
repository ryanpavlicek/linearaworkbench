import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const path = "/research/technical-report-1/";
test("read the report, check the downloads and open the experiment", async ({ page }) => {
  test.setTimeout(80000);
  await page.goto("/");
  await page.locator(".home-publication").click({ timeout: 30000 });
  await expect(page).toHaveURL(/#\/m\/publications$/);
  await page.getByRole("link", { name: "Read report", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path + "$"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Retrieving parallels among Linear A tablets");
  await expect(page.locator("caption")).toHaveCount(4);
  await expect(page.locator("figure .glyph")).toHaveCount(9);
  await expect(page.locator(".equation svg")).toHaveCount(2);
  await expect(page.locator(".equation [id$='patch_1']")).toHaveCount(0);
  await expect(page.locator("#contributions + p")).toContainText("OpenAI Codex");
  const manifest = await page.request.get(path + "SHA256SUMS.txt");
  expect(manifest.ok()).toBe(true);
  const files = (await manifest.text()).trim().split("\n").map(row => row.split("  "));
  expect(files.map(row => row[1])).toEqual(["index.html", "citation.bib", "report.pdf", "reproduce.zip"]);
  for (const [hash, file] of files) {
    const response = await page.request.get(path + file);
    expect(createHash("sha256").update(await response.body()).digest("hex")).toBe(hash);
  }
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /Reproducibility package/ }).click();
  const zip = readFileSync(await (await download).path());
  expect(createHash("sha256").update(zip).digest("hex")).toBe(files[3][0]);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThan(2);
  await page.locator("nav a[href='#comparison']").click();
  await page.locator(".experiment").click();
  await expect(page.locator(".pub-head")).toContainText("Technical Report No. 1", { timeout: 30000 });
});

test("hide words across the archived objects and carry the exclusions into a reverse search", async ({ page }) => {
  test.setTimeout(80000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/m/publications");
  const demo = page.locator(".pub-demo");
  await page.getByRole("button", { name: "Try demonstration" }).click({ timeout: 30000 });
  await expect(demo).toBeFocused();
  const ranks = demo.locator(".pub-ranks strong");
  const hide = (word: string) => demo.getByRole("button", { name: "Hide " + word, exact: true }).click();
  await expect(ranks).toHaveText(["#1", "#1", "10 / 11"]);
  await hide("PA-DE");
  await expect(ranks.nth(0)).toHaveText("#4");
  await hide("*306-TU");
  await expect(ranks.nth(1)).toHaveText("#12");
  await hide("*324-DI-RA");
  await expect(ranks.nth(0)).toHaveText("No match");
  await hide("Table 6 set");
  await expect(ranks).toHaveText(["No match", "No match", "3 / 11"]);
  await demo.getByRole("button", { name: "Restore all" }).click();
  await hide("*324-DI-RA");
  await expect(ranks.nth(1)).toHaveText("#5");
  expect(await demo.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
  await demo.getByRole("button", { name: "Search from HT 122" }).click();
  await expect(page.getByRole("article", { name: "Match HT9", exact: true })).toContainText("#5");
});
