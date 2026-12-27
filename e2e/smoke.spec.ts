import { test, expect } from "@playwright/test";

// Real-browser smoke: boot the deployed build, land on Home, run a search,
// open a tablet. Selectors mirror src/test/app.integration.test.tsx
// (verified against the real component DOM), so this stays in lockstep with
// the jsdom integration test.
test("boot → home → search → open a tablet detail", async ({ page }) => {
  await page.goto("/");

  // A fresh browser lands on the Home page (no first-run modal anymore).
  // Target the page's own h2 specifically — the top bar carries an h1 with
  // the same title, so an unscoped heading match is ambiguous.
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: /linear a research workbench/i,
    }),
  ).toBeVisible({ timeout: 30_000 });

  // Navigate to Corpus Search via the sidebar, the way a new user would.
  await page.getByRole("button", { name: /^corpus search$/i }).click();
  await expect(
    page.getByRole("heading", { name: /corpus search/i }),
  ).toBeVisible();

  // Type a securely-attested term and confirm results render.
  await page.getByPlaceholder(/search words or inscription ids/i).fill("KU-RO");
  await expect(page.locator("table tbody tr").first()).toBeVisible();

  // Open the first result's detail modal.
  await page.locator(".word-link").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("commentary browser and corpus browser load images without 404s", async ({
  page,
}) => {
  const failed: string[] = [];
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });

  // 1. Corpus Browser: Preview pane on APZa<3> (Windows-sanitized filename)
  await page.goto("/#/m/browse");
  await expect(
    page.getByRole("heading", { name: /corpus browser/i }),
  ).toBeVisible({ timeout: 30_000 });
  await page.getByLabel(/preview pane/i).check();
  await page
    .locator("main tbody tr", { hasText: "APZa<3>" })
    .first()
    .locator("td")
    .nth(1)
    .click();
  const previewImg = page.locator("main img[alt*='APZa<3>']").first();
  await expect(previewImg).toBeVisible();
  await expect
    .poll(() =>
      previewImg.evaluate(
        (el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0,
      ),
    )
    .toBe(true);

  // 2. Commentary Browser: HT31 inline vessel drawings + Both plate toggle
  await page.getByRole("button", { name: /^commentary browser$/i }).click();
  await expect(
    page.getByRole("heading", { name: /commentary browser/i }),
  ).toBeVisible();
  await page.locator("main button", { hasText: /^HT\s/ }).first().click();
  const ht31 = page.getByRole("button", { name: "HT31", exact: true }).first();
  await ht31.scrollIntoViewIfNeeded();
  await ht31.click();
  await page.getByRole("button", { name: "Both", exact: true }).first().click();
  await expect(page.locator(".commentary-panel img").first()).toBeVisible();
  // Exercise native lazy loading even on shorter Chromium viewports.
  for(const img of await page.locator("main img").all())await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll("main img"));
        return (
          imgs.length >= 10 &&
          imgs.every((i) => i.complete && i.naturalWidth > 0)
        );
      }),
    )
    .toBe(true);

  // 3. Commentary Browser: APZa_3_ links to APZa<3> and loads its facsimile
  await page.locator("main button", { hasText: /^All\s/ }).first().click();
  const apza3 = page
    .getByRole("button", { name: "APZa_3_", exact: true })
    .first();
  await apza3.click();
  const facBtn = page
    .getByRole("button", { name: "Facsimile", exact: true })
    .first();
  await expect(facBtn).toBeEnabled();
  await facBtn.click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll("main img"));
        return (
          imgs.length >= 1 &&
          imgs.every((i) => i.complete && i.naturalWidth > 0)
        );
      }),
    )
    .toBe(true);

  expect(failed).toEqual([]);
});
