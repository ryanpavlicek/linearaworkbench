// @vitest-environment jsdom
import "../test/jsdomPolyfills";
import { StrictMode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { App } from "../App";
import QueryBuilder from "./QueryBuilder";
import ResearchReport from "./ResearchReport";
import SignTrainer from "./SignTrainer";
import { BACKUP_KIND, type BackupFile } from "../lib/backup";
import {
  hydrateLocalState,
  resetLocalBridgeForTests,
} from "../lib/localBridge";
import { KEYS, onPersistenceWrite } from "../lib/persistence";
import { loadRealCorpus, realCorpus } from "../test/corpusFixture";
import { useWorkbench } from "../store/workbench";

function makeBackup(data: Record<string, unknown>): BackupFile {
  return {
    kind: BACKUP_KIND,
    version: 1,
    exportedAt: "2026-06-01T00:00:00.000Z",
    app: { name: "Linear A Research Workbench" },
    data,
  };
}

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
  } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  resetLocalBridgeForTests();
  window.history.replaceState({}, "", "/");
  loadRealCorpus();
});

afterEach(() => {
  cleanup();
  resetLocalBridgeForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("M02 — module persistence & local workspace auto-save under StrictMode", () => {
  it("triggers 0 persistence writes on StrictMode mount for QueryBuilder, ResearchReport, and SignTrainer, and notifies on user edits", () => {
    const writes: string[] = [];
    const unsub = onPersistenceWrite((key) => writes.push(key));
    try {
      const qb = render(
        <StrictMode>
          <QueryBuilder />
        </StrictMode>,
      );
      const rr = render(
        <StrictMode>
          <ResearchReport />
        </StrictMode>,
      );
      const st = render(
        <StrictMode>
          <SignTrainer />
        </StrictMode>,
      );
      expect(writes).toEqual([]);
      expect(localStorage.getItem("linear-a-workbench:saved-queries")).toBeNull();
      expect(localStorage.getItem("linear-a-workbench:report-layout")).toBeNull();
      expect(localStorage.getItem("linear-a-workbench:sign-trainer")).toBeNull();

      // Mutate QueryBuilder: save a query, then delete it.
      const nameInput = qb.getByPlaceholderText(/save current query as/i);
      fireEvent.change(nameInput, { target: { value: "HT tablets" } });
      fireEvent.click(qb.getByRole("button", { name: /^save query$/i }));
      expect(writes).toEqual([KEYS.savedQueries]);

      fireEvent.click(qb.getByTitle("Delete saved query"));
      expect(writes).toEqual([KEYS.savedQueries, KEYS.savedQueries]);

      // Mutate SignTrainer: reveal and grade a flashcard.
      fireEvent.click(st.getByRole("button", { name: /^reveal$/i }));
      fireEvent.click(st.getByRole("button", { name: /knew it/i }));
      expect(writes).toEqual([
        KEYS.savedQueries,
        KEYS.savedQueries,
        KEYS.signTrainer,
      ]);

      // Mutate ResearchReport: edit the title.
      const titleInput = rr.getByDisplayValue("Linear A — Research Notes");
      fireEvent.change(titleInput, { target: { value: "Updated Report" } });
      expect(writes).toEqual([
        KEYS.savedQueries,
        KEYS.savedQueries,
        KEYS.signTrainer,
        KEYS.reportLayout,
      ]);
    } finally {
      unsub();
    }
  });

  it("auto-saves to /api/local/backup on QueryBuilder save & delete inside <StrictMode><App/></StrictMode> with 0 PUTs on mount and 0 unrelated store edits", async () => {
    window.history.replaceState({}, "", "/?localState=1");

    const { inscriptions, signs } = realCorpus();
    const putBodies: BackupFile[] = [];
    let rev = 1;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes("/api/local/backup")) {
          if ((init?.method ?? "GET") === "GET") {
            return jsonResponse(200, makeBackup({}), { ETag: '"rev-1"' });
          }
          putBodies.push(JSON.parse(String(init?.body)) as BackupFile);
          rev += 1;
          return jsonResponse(200, { ok: true }, { ETag: `"rev-${rev}"` });
        }
        const body = url.includes("signs") ? signs : inscriptions;
        return jsonResponse(200, body);
      }),
    );

    const initRes = await hydrateLocalState();
    expect(initRes).toMatchObject({ status: "loaded", etag: '"rev-1"' });

    useWorkbench.setState({
      loaded: true,
      loadError: null,
      detail: null,
      activeModule: "query",
    });

    render(
      <StrictMode>
        <App localStateInit={initRes} />
      </StrictMode>,
    );

    // Wait for the lazy view before starting the file debounce assertions.
    expect(await screen.findByRole("heading", { name: /query builder/i },
      { timeout: 5000 })).toBeTruthy();

    // Wait beyond the 600ms debounce after mount: zero PUTs allowed.
    await new Promise((r) => setTimeout(r, 750));
    expect(putBodies).toHaveLength(0);

    // Save a query (no store action touched).
    const nameInput = screen.getByPlaceholderText(/save current query as/i);
    fireEvent.change(nameInput, { target: { value: "Saved HT query" } });
    fireEvent.click(screen.getByRole("button", { name: /^save query$/i }));

    await waitFor(() => expect(putBodies).toHaveLength(1), { timeout: 2000 });
    const saved = putBodies[0].data[KEYS.savedQueries] as { name: string }[];
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe("Saved HT query");

    // Delete that query (still no store action touched).
    fireEvent.click(screen.getByTitle("Delete saved query"));
    await waitFor(() => expect(putBodies).toHaveLength(2), { timeout: 2000 });
    expect(putBodies[1].data[KEYS.savedQueries]).toEqual([]);
  });
});
