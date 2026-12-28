import { expect, test, type Page } from "@playwright/test";

async function openCommentary(page: Page, id: string) {
  await page.goto("/#/m/commentary");
  await page.locator("main button[data-doc='" + id + "']").click({ timeout: 30000 });
}

async function checkPlates(page: Page, id: string) {
  const images = page.locator(".cb-plates img");
  await expect(images).toHaveCount(2);
  await expect
    .poll(() =>
      images.evaluateAll(
        (els, prefix) =>
          els.every((el) => {
            const image = el as HTMLImageElement;
            return image.complete && image.naturalWidth > 0 && image.alt.startsWith(prefix + " ");
          }),
        id,
      ),
    )
    .toBe(true);
}

test("every workspace is discoverable and Python opens its own tab", async ({ page }) => {
  await page.goto("/");
  const directory = page.getByRole("region", { name: "Workspace directory" });
  const all = page.getByRole("button", { name: /^All \d+ workspaces$/ });
  await expect(all).toBeVisible({ timeout: 30000 });
  const number = (await page.locator(".sidebar-item").count()) - 1;
  await expect(all).toHaveText("All " + number + " workspaces");
  await all.click();
  await expect(page).toHaveURL(/#\/m\/home$/);
  const search = directory.getByLabel("Find a workspace");
  await expect(search).toBeFocused();
  await expect(directory.locator("button[aria-label^='Open ']")).toHaveCount(number);
  await search.fill("pyaegean");
  await directory.getByRole("button", { name: /Python Toolkit/ }).click();
  await expect(page).toHaveURL(/#\/m\/pyaegean$/);
  await expect(page.getByRole("tab", { name: /Python Toolkit/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.goBack();
  await page.getByRole("button", { name: /Read HT 13 step by step/ }).click();
  await expect(page).toHaveURL(/#\/m\/reader$/);
  await expect(page.locator("main")).toContainText("HT13");
  await page.goBack();
  await page.locator(".home-plate").click();
  await checkPlates(page, "HT13");
  await expect(page.locator(".commentary-panel")).toContainText("HT 13");
});

test("archive titles, plate-only nodules, group choices and unmatched readings remain distinct", async ({
  page,
}) => {
  await openCommentary(page, "16");
  await checkPlates(page, "HT116a");
  await expect(page.locator(".cb-heading")).toContainText("HT 116");
  const open = (id: string) => page.locator('main [data-doc="' + id + '"]').click();
  await open("HTWa1071");
  await checkPlates(page, "HTWa1071");
  await expect(page.getByText(/HM 454\.9 · Plates/)).toBeVisible();
  await expect(page.locator(".cb-heading button")).toHaveCount(0);
  await open("HTWa1070-1072");
  await page.getByRole("combobox", { name: "Nodule" }).selectOption("HTWa1072");
  await checkPlates(page, "HTWa1072");
  await open("nodules");
  await page.getByRole("combobox", { name: "Record" }).selectOption("KHWa1020");
  await checkPlates(page, "KHWa1020");
  await open("THEZb11");
  await expect(page.locator(".cb-note")).toContainText("trench 64A");
  await expect(page.locator(".cb-plates img")).toHaveCount(0);
  await expect(page.locator(".commentary-panel")).toContainText("House of the Ladies");
  await page.getByLabel("Search commentary").fill("PH 31b");
  const first = page.locator("main button[data-doc]").first();
  await expect(first).toHaveAttribute("data-doc", "PH(_)31");
  await first.click();
  await checkPlates(page, "PH(?)31b");
});

test("a full shell cache cannot replace a live page or direct image with stale HTML", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.serviceWorkers()[0].evaluate(async () => {
    const key = (await caches.keys()).find(
      (k) => /^workbench-\d/.test(k) && !k.endsWith("-readings"),
    )!;
    const store = await caches.open(key);
    await store.put(
      new URL("./", location.href).href,
      new Response("<title>Obsolete</title>", { headers: { "Content-Type": "text/html" } }),
    );
    Cache.prototype.put = async () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await page.reload();
  await expect(page.locator(".home-intro")).toBeVisible();
  const direct = await page.goto("/upstream/images/ARKH2-Inscription.jpg");
  expect(direct?.headers()["content-type"]).toContain("image/jpeg");
  await expect(page.locator("img")).toHaveCount(1);
  await page.goto("/refresh.html");
  await expect(page.locator("#result")).toContainText("Both images");
  await expect(page.locator("#update")).toContainText("checked for updates");
  await page.locator("#open").click();
  await page.locator('main [data-doc="ARKH2"]').click();
  await checkPlates(page, "ARKH2");
});

test("ARKH2 loads through the service worker even when opening the readings cache fails", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  await page.goto("/#/m/commentary");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
      );
    }
  });
  const worker = context.serviceWorkers()[0];
  await worker.evaluate(() => {
    const open = caches.open.bind(caches);
    caches.open = (name) =>
      name.endsWith("-readings")
        ? Promise.reject(new DOMException("No reading cache", "QuotaExceededError"))
        : open(name);
  });
  const received = new Set<string>();
  page.on("response", (res) => {
    const path = new URL(res.url());
    if (res.fromServiceWorker() && res.ok() && !path.search && path.pathname.includes("/ARKH2")) {
      received.add(path.pathname.split("/").pop()!);
    }
  });
  await page.locator('main [data-doc="ARKH2"]').click();
  await expect(page.locator(".commentary-panel")).toContainText("HM 1673");
  await checkPlates(page, "ARKH2");
  expect([...received].sort()).toEqual([
    "ARKH2-Facsimile.jpg",
    "ARKH2-Inscription.jpg",
    "ARKH2.html",
  ]);
});

test.describe("recovery without a worker", () => {
  test.use({ serviceWorkers: "block" });
  test("retries a failed URL once, recovers from a prolonged outage and never caches failure", async ({
    page,
  }) => {
    const tries: string[] = [];
    let down = true;
    await page.route("**/upstream/**/ARKH2*", async (route) => {
      const url = new URL(route.request().url());
      tries.push(url.pathname + url.search);
      if (!url.search || down) return route.fulfill({ status: 503, body: "Offline" });
      return route.continue();
    });
    await openCommentary(page, "ARKH2");
    await expect(page.getByRole("button", { name: "Retry commentary" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry image" })).toHaveCount(2);
    expect(tries.length).toBe(6);
    down = false;
    await page.getByRole("button", { name: "Retry commentary" }).click();
    await expect(page.locator(".commentary-panel")).toContainText("HM 1673");
    await page.getByRole("button", { name: "Retry image" }).first().click();
    await page.getByRole("button", { name: "Retry image" }).first().click();
    await checkPlates(page, "ARKH2");
    await page.getByRole("button", { name: "Enlarge ARKH2 photograph" }).click();
    await expect(page.locator("a[title*='original image']")).toHaveAttribute("href", /reading=2/);
    await page.keyboard.press("Escape");
  });
});

test("a face search and a group reading show the requested object's plates", async ({ page }) => {
  await page.goto("/#/m/commentary");
  const search = page.getByLabel("Search commentary");
  await search.fill("HT 9b");
  await page.locator("main button[data-doc]").first().click();
  await checkPlates(page, "HT9b");
  await search.fill("HTWa1032-1033");
  await page.locator('main [data-doc="HTWa1032-1033"]').click();
  await checkPlates(page, "HTWa1032");
  await page.getByRole("combobox", { name: "Nodule" }).selectOption("HTWa1033");
  await checkPlates(page, "HTWa1033");
  await search.fill("HT42+59");
  await page.locator('main [data-doc="HT42[+]59"]').click();
  await checkPlates(page, "HT42+59");
  await expect(page.locator(".commentary-panel")).toContainText("HM 46");
});

test("phone reader keeps its full width, face selection and imagery preference", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/#/m/commentary");
  await page.getByLabel("Search commentary").fill("HT9");
  await page.locator('main [data-doc="HT9"]').click();
  await checkPlates(page, "HT9a");
  await page.getByLabel("Face or fragment").selectOption("HT9b");
  await checkPlates(page, "HT9b");
  for (const image of await page.locator(".cb-plates img").all()) {
    await expect(image).toBeInViewport({ ratio: 0.98 });
    expect((await image.boundingBox())!.width).toBeGreaterThan(100);
  }
  await page.getByRole("button", { name: "Photograph", exact: true }).click();
  await page.getByRole("button", { name: /Back to results/ }).click();
  await expect(page.getByLabel("Search commentary")).toHaveValue("HT9");
  await page.getByLabel("Search commentary").fill("HT 122");
  await page.locator('main [data-doc="HT122"]').click();
  await expect(page.locator(".cb-plates img")).toHaveCount(1);
  await expect(page.locator(".cb-plates img")).toHaveAttribute("alt", "HT122a photograph");
  await expect(page.getByRole("button", { name: "Photograph", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
