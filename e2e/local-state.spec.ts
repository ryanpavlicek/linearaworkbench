import { test, expect } from "@playwright/test";
import { BACKUP_KIND, type BackupFile } from "../src/lib/backup";

const PREFIX = "linear-a-workbench:";

function makeBackup(
  data: Record<string, unknown>,
  exportedAt = "2026-06-01T00:00:00.000Z",
): BackupFile {
  return {
    kind: BACKUP_KIND,
    version: 1,
    exportedAt,
    app: { name: "Linear A Research Workbench" },
    data,
  };
}

function makeNote(id: string, title: string, body: string) {
  return {
    id,
    title,
    body,
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  };
}

test.describe("loopback local-state protection (?localState=1)", () => {
  test("GET 500 preserves browser storage, surfaces recovery banner, and sends zero automatic PUTs", async ({
    page,
  }) => {
    const puts: string[] = [];
    await page.addInitScript(
      ({ prefix, note }) => {
        if (!sessionStorage.getItem("__seeded_500")) {
          sessionStorage.setItem("__seeded_500", "1");
          localStorage.setItem(prefix + "notes", JSON.stringify([note]));
        }
      },
      { prefix: PREFIX, note: makeNote("n-keep", "Protected local note", "Keep intact") },
    );

    await page.route("**/api/local/backup", async (route) => {
      const method = route.request().method();
      if (method === "GET") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "read failure" }),
        });
        return;
      }
      if (method === "PUT") {
        puts.push(route.request().postData() ?? "");
        await route.fulfill({ status: 200, body: '{"ok":true}' });
        return;
      }
      await route.continue();
    });

    await page.goto("/?localState=1");
    await expect(
      page.getByRole("heading", { level: 2, name: /linear a research workbench/i }),
    ).toBeVisible({ timeout: 30_000 });

    // Wait beyond the 600ms debounce window and navigate around.
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: /^corpus search$/i }).click();
    await page.waitForTimeout(800);

    expect(puts).toHaveLength(0);
    const banner = page.getByTestId("local-state-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/could not be loaded/i);
    await expect(banner.getByRole("button", { name: /retry load/i })).toBeVisible();
    await expect(banner.getByRole("button", { name: /export backup/i })).toBeVisible();

    const storedNotes = await page.evaluate(
      (k) => localStorage.getItem(k),
      PREFIX + "notes",
    );
    expect(storedNotes).toContain("Protected local note");
  });

  test("invalid JSON on GET 200 preserves browser storage and sends zero automatic PUTs", async ({
    page,
  }) => {
    const puts: string[] = [];
    await page.addInitScript(
      ({ prefix, note }) => {
        if (!sessionStorage.getItem("__seeded_badjson")) {
          sessionStorage.setItem("__seeded_badjson", "1");
          localStorage.setItem(prefix + "notes", JSON.stringify([note]));
        }
      },
      { prefix: PREFIX, note: makeNote("n-badjson", "Surviving note", "Body") },
    );

    await page.route("**/api/local/backup", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "{not valid json",
        });
        return;
      }
      if (route.request().method() === "PUT") {
        puts.push(route.request().postData() ?? "");
      }
      await route.fulfill({ status: 200, body: '{"ok":true}' });
    });

    await page.goto("/?localState=1");
    await expect(
      page.getByRole("heading", { level: 2, name: /linear a research workbench/i }),
    ).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);

    expect(puts).toHaveLength(0);
    await expect(page.getByTestId("local-state-banner")).toContainText(
      /not valid json/i,
    );
    const storedNotes = await page.evaluate(
      (k) => localStorage.getItem(k),
      PREFIX + "notes",
    );
    expect(storedNotes).toContain("Surviving note");
  });

  test("QuotaExceededError during restore rolls back to last good copy and sends zero automatic PUTs", async ({
    page,
  }) => {
    const puts: string[] = [];
    await page.addInitScript(
      ({ prefix, note }) => {
        if (!sessionStorage.getItem("__seeded_quota")) {
          sessionStorage.setItem("__seeded_quota", "1");
          localStorage.setItem(prefix + "notes", JSON.stringify([note]));
        }
        const origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k: string, v: string) {
          if (k === prefix + "quota-boom") {
            throw new DOMException("QuotaExceededError", "QuotaExceededError");
          }
          return origSetItem.call(this, k, v);
        };
      },
      { prefix: PREFIX, note: makeNote("n-quota", "Last good note", "Safe copy") },
    );

    await page.route("**/api/local/backup", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { ETag: '"q-v1"' },
          body: JSON.stringify(
            makeBackup({
              notes: [makeNote("n-new", "Incoming note", "Will fail")],
              "quota-boom": "oversized",
            }),
          ),
        });
        return;
      }
      if (route.request().method() === "PUT") {
        puts.push(route.request().postData() ?? "");
      }
      await route.fulfill({ status: 200, body: '{"ok":true}' });
    });

    await page.goto("/?localState=1");
    await expect(
      page.getByRole("heading", { level: 2, name: /linear a research workbench/i }),
    ).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);

    expect(puts).toHaveLength(0);
    await expect(page.getByTestId("local-state-banner")).toContainText(
      /could not be loaded/i,
    );
    const storedNotes = await page.evaluate(
      (k) => localStorage.getItem(k),
      PREFIX + "notes",
    );
    expect(storedNotes).toContain("Last good note");
    const boom = await page.evaluate(
      (k) => localStorage.getItem(k),
      PREFIX + "quota-boom",
    );
    expect(boom).toBeNull();
  });

  test("HTTP 204 with stale pre-existing browser notes emits zero automatic PUTs until explicit user choice", async ({
    page,
  }) => {
    const puts: { headers: Record<string, string>; body: BackupFile }[] = [];
    await page.addInitScript(
      ({ prefix, note }) => {
        if (!sessionStorage.getItem("__seeded_204")) {
          sessionStorage.setItem("__seeded_204", "1");
          localStorage.setItem(prefix + "notes", JSON.stringify([note]));
        }
      },
      { prefix: PREFIX, note: makeNote("n-stale", "Stale browser note", "From earlier session") },
    );

    await page.route("**/api/local/backup", async (route) => {
      const method = route.request().method();
      if (method === "GET") {
        await route.fulfill({ status: 204 });
        return;
      }
      if (method === "PUT") {
        puts.push({
          headers: route.request().headers(),
          body: JSON.parse(route.request().postData() ?? "{}") as BackupFile,
        });
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { ETag: '"created-1"' },
          body: JSON.stringify({ ok: true }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto("/?localState=1");
    await expect(
      page.getByRole("heading", { level: 2, name: /linear a research workbench/i }),
    ).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: /^my research$/i }).click();
    await page.waitForTimeout(800);

    // Zero automatic PUTs on load or navigation.
    expect(puts).toHaveLength(0);

    const banner = page.getByTestId("local-state-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/existing browser notes detected/i);

    // Explicit user action pushes local notes with If-None-Match: *.
    await banner.getByRole("button", { name: /save browser notes to file/i }).click();
    await expect(banner).toBeHidden();
    expect(puts).toHaveLength(1);
    expect(puts[0].headers["if-none-match"]).toBe("*");
    const savedNotes = puts[0].body.data.notes as { title: string }[];
    expect(savedNotes.some((n) => n.title === "Stale browser note")).toBe(true);
  });

  test("load -> zero idle PUTs -> edit -> save -> reload -> rejected PUT -> retry with newer edit -> 412 conflict", async ({
    page,
  }) => {
    test.setTimeout(90_000);

    let serverBackup: BackupFile = makeBackup({
      notes: [makeNote("n-main", "Disk note", "Loaded from disk")],
    });
    let serverEtag = '"rev-1"';
    let revNum = 1;
    let rejectNextPut = false;
    const putLog: {
      ifMatch?: string;
      status: number;
      noteBody?: string;
    }[] = [];

    await page.route("**/api/local/backup", async (route) => {
      const method = route.request().method();
      if (method === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { ETag: serverEtag },
          body: JSON.stringify(serverBackup),
        });
        return;
      }
      if (method === "PUT") {
        const headers = route.request().headers();
        const parsed = JSON.parse(route.request().postData() ?? "{}") as BackupFile;
        const notes = (parsed.data.notes as { body: string }[] | undefined) ?? [];
        const noteBody = notes[0]?.body;

        if (rejectNextPut) {
          rejectNextPut = false;
          putLog.push({ ifMatch: headers["if-match"], status: 500, noteBody });
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: "transient disk failure" }),
          });
          return;
        }
        if (headers["if-match"] !== serverEtag) {
          putLog.push({ ifMatch: headers["if-match"], status: 412, noteBody });
          await route.fulfill({
            status: 412,
            contentType: "application/json",
            headers: { ETag: serverEtag },
            body: JSON.stringify({ error: "etag mismatch", etag: serverEtag }),
          });
          return;
        }
        serverBackup = parsed;
        revNum += 1;
        serverEtag = `"rev-${revNum}"`;
        putLog.push({ ifMatch: headers["if-match"], status: 200, noteBody });
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { ETag: serverEtag },
          body: JSON.stringify({ ok: true }),
        });
        return;
      }
      await route.continue();
    });

    // 1. Load and verify zero automatic PUTs across corpus load + navigation.
    await page.goto("/?localState=1");
    await expect(
      page.getByRole("heading", { level: 2, name: /linear a research workbench/i }),
    ).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: /^my research$/i }).click();
    const editor = page.getByPlaceholder(/write your thoughts here/i);
    await expect(editor).toHaveValue("Loaded from disk");
    await page.waitForTimeout(900);
    expect(putLog).toHaveLength(0);

    // 2. Genuine edit -> debounced PUT with If-Match: "rev-1".
    await editor.fill("Edit one saved");
    await expect.poll(() => putLog.length, { timeout: 5000 }).toBe(1);
    expect(putLog[0]).toEqual({
      ifMatch: '"rev-1"',
      status: 200,
      noteBody: "Edit one saved",
    });
    await expect(page.getByTestId("footer-status")).toContainText(/synced/i);

    // 3. Reload -> verify persisted state returns and zero spurious PUTs occur.
    await page.reload();
    await expect(page.getByPlaceholder(/write your thoughts here/i)).toHaveValue(
      "Edit one saved",
      { timeout: 30_000 },
    );
    await page.waitForTimeout(900);
    expect(putLog).toHaveLength(1);

    // 4. Rejected PUT (500) -> unsaved banner -> newer edit before Retry -> Retry saves newer edit.
    rejectNextPut = true;
    const editorAfterReload = page.getByPlaceholder(/write your thoughts here/i);
    await editorAfterReload.fill("Edit two failed");
    await expect.poll(() => putLog.length, { timeout: 5000 }).toBe(2);
    expect(putLog[1].status).toBe(500);

    const banner = page.getByTestId("local-state-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/save failed/i);

    // Make a newer edit while in error state so Retry must save BOTH edits (never stale Edit two).
    await editorAfterReload.fill("Edit two + three");
    // Wait deterministically for the note editor's 350ms local debounce to commit to localStorage.
    await expect
      .poll(
        () =>
          page.evaluate((k) => localStorage.getItem(k) ?? "", PREFIX + "notes"),
        { timeout: 3000 },
      )
      .toContain("Edit two + three");
    await banner.getByRole("button", { name: /retry save/i }).click();
    await expect.poll(() => putLog.length, { timeout: 5000 }).toBe(3);
    expect(putLog[2]).toEqual({
      ifMatch: '"rev-2"',
      status: 200,
      noteBody: "Edit two + three",
    });
    await expect(banner).toBeHidden();

    // 5. Remote writer updates disk out-of-band -> local edit triggers HTTP 412 conflict.
    serverBackup = makeBackup({
      notes: [makeNote("n-main", "Disk note", "Remote writer edit")],
    });
    serverEtag = '"rev-99"';

    await editorAfterReload.fill("Stale tab edit");
    await expect.poll(() => putLog.length, { timeout: 5000 }).toBe(4);
    expect(putLog[3].status).toBe(412);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/conflict \(http 412\)/i);

    // Both versions preserved: editor still holds local edit, server still holds remote edit.
    await expect(editorAfterReload).toHaveValue("Stale tab edit");
    expect((serverBackup.data.notes as { body: string }[])[0].body).toBe(
      "Remote writer edit",
    );

    // Explicit Reload from file brings disk's version into the live UI.
    await banner.getByRole("button", { name: /reload from file/i }).click();
    await expect(banner).toBeHidden();
    await expect(page.getByPlaceholder(/write your thoughts here/i)).toHaveValue(
      "Remote writer edit",
    );
  });
});
