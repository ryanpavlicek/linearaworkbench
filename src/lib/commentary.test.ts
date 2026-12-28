// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildCommentaryInscriptionMap,
  directReadingUrl,
  fetchCommentaryHtml,
  sanitizeCommentaryHtml,
} from "./commentary";
import {
  COMMENTARY_BASE,
  COMMENTARY_ID_ALIASES,
  commentaryUrl,
  sanitizeLocalMirrorPath,
} from "./helpers";
import type { Inscription } from "./types";
import { extraPlate, livestockNote, readingChoices, readingInfo } from "./youngerEntries";

const root = resolve(__dirname, "..", "..");
const upstreamRoot = resolve(root, "public", "upstream");
const corpusPath = resolve(root, "public", "corpus", "inscriptions.json");

describe("sanitizeCommentaryHtml", () => {
  it("rewrites relative ./commentary/images/ paths to COMMENTARY_BASE/images/ and strips unsafe markup", () => {
    const dirty =
      '<p>Vessel: <img src="./commentary/images/A402_VAS.jpg" onerror="alert(1)"><script>x()</script></p>';
    const cleaned = sanitizeCommentaryHtml(dirty);
    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("onerror");
    expect(cleaned).toContain(`src="${COMMENTARY_BASE}/images/A402_VAS.jpg"`);
    expect(cleaned).toContain('loading="lazy"');
  });

  it("rewrites commentary/images/ and ./images/ variants without disturbing absolute URLs", () => {
    const html =
      '<img src="commentary/images/openerase.jpg"><img src="./images/H028.jpg"><img src="https://example.com/a.jpg">';
    const cleaned = sanitizeCommentaryHtml(html);
    expect(cleaned).toContain(`src="${COMMENTARY_BASE}/images/openerase.jpg"`);
    expect(cleaned).toContain(`src="${COMMENTARY_BASE}/images/H028.jpg"`);
    expect(cleaned).toContain('src="https://example.com/a.jpg"');
  });
});

describe("buildCommentaryInscriptionMap", () => {
  it("maps Windows-sanitized commentary doc IDs back to corpus inscription IDs", () => {
    const map = buildCommentaryInscriptionMap([
      "APZa<3>",
      "CR(?)Zf1",
      "HTWc3022(?)",
      "PH(?)31a",
      "PH(?)31b",
      "PKZb?",
      "HT6a",
      "HT6b",
    ]);
    expect(map.get("APZa_3_")).toEqual(["APZa<3>"]);
    expect(map.get("CR(_)Zf1")).toEqual(["CR(?)Zf1"]);
    expect(map.get("HT(_)Wc3022")).toEqual(["HTWc3022(?)"]);
    expect(map.get("PH(_)31")).toEqual(["PH(?)31a", "PH(?)31b"]);
    expect(map.get("PKZb_")).toEqual(["PKZb?"]);
    expect(map.get("HT6")).toEqual(["HT6a", "HT6b"]);
  });
});

describe("commentary recovery", () => {
  it("preserves exact IDs, faces and fragments when consuming one iterator", () => {
    const map = buildCommentaryInscriptionMap(["HT9a", "HT9b", "HT9", "HT9fr.1"].values());
    expect(map.get("HT9")).toEqual(["HT9", "HT9a", "HT9b", "HT9fr.1"]);
    expect(map.get("HT9b")).toEqual(["HT9b"]);
    expect(map.get("HT90")).toBeUndefined();
  });

  it("bypasses the readings worker only on bare local mirror paths", () => {
    const path = "/workbench/upstream/images/HT42+59-Facsimile.jpg";
    expect(directReadingUrl(path, 2)).toBe(location.origin + path + "?reading=2");
    for (const src of ["https://example.org" + path, path + "?signed=1", "/images/photo.jpg"]) {
      expect(directReadingUrl(src)).toBe(src);
    }
  });

  it("never retains a failure or app shell and sanitizes a successful retry", async () => {
    const src = "/upstream/commentary/ARKH2.html";
    const mock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response('<div id="root"></div>'))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response("<b>HM 1673</b><script>test()</script>"));
    vi.stubGlobal("fetch", mock);
    try {
      expect(await fetchCommentaryHtml(src)).toBeNull();
      expect(await fetchCommentaryHtml(src)).toBe("<b>HM 1673</b>");
      expect(await fetchCommentaryHtml(src)).toBe("<b>HM 1673</b>");
      expect(mock).toHaveBeenCalledTimes(4);
      expect(mock).toHaveBeenLastCalledWith(location.origin + src + "?reading=1", {
        cache: "reload",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("bundled upstream asset integrity", () => {
  it("accounts for the 21 exceptional readings without substituting adjacent objects", () => {
    const corpus: Inscription[] = JSON.parse(readFileSync(corpusPath, "utf8"));
    const { docs }: { docs: { id: string }[] } = JSON.parse(
      readFileSync(resolve(root, "public/corpus/commentary-index.json"), "utf8"),
    );
    const map = buildCommentaryInscriptionMap(
      corpus.map((ins) => ins.id),
      docs,
    );
    expect(
      docs
        .filter((doc) => !map.has(doc.id))
        .map((d) => d.id)
        .sort(),
    ).toEqual(["HTWa1071", "HTWa1072", "THEZb11", "noduli"]);
    expect(map.get("2")).toEqual(["PH(?)31a", "PH(?)31b"]);
    expect(map.get(livestockNote)).toEqual(["PH(?)31b", "PH(?)31a"]);
    expect(map.get("16")).toEqual(["HT116a", "HT116b"]);
    expect(map.get("IOZa10")).toEqual(["IOZb10"]);
    expect(map.get("KH89")).toEqual(["KH79+89"]);
    expect(map.get("PHWc52")).toEqual(["PHWa52"]);
    expect(map.get("MAZbno.unknown")).toEqual(["MAZb15"]);
    expect(map.get("HTWg3021")).toEqual(["HTWc3021"]);
    for (const number of [1019, 1020, 1021, 1023, 1024]) {
      expect(map.get("HTWe" + number)).toEqual(["HTWa" + number]);
    }
    expect(map.get("TypesofSupports")).toEqual(["APZa1", "APZa2"]);
    expect(map.get("roundels")).toContain("KHWc2114");
    expect(map.get("roundels")).not.toContain("KHWc2115");
    expect(map.get("tablets")).toEqual(
      expect.arrayContaining(["KH7b", "KH68+71", "KH79+89", "KH91"]),
    );
    expect(map.get("tablets")).not.toContain("KH92");
    expect(map.get("nodules")).toHaveLength(20);
    expect(map.get("nodules")?.every((id) => /^KHWa/.test(id))).toBe(true);
    expect(readingInfo("16")?.site).toBe("HT");
    expect(readingInfo(livestockNote)?.site).toBe("PH");
    expect(buildCommentaryInscriptionMap(["PH(?)31a"]).has("2")).toBe(false);
    for (const id of ["HTWa1071", "HTWa1072"]) {
      const plate = extraPlate(id)!;
      expect(readingChoices(id, [], true)).toEqual([id]);
      expect(readingChoices(id, [], false)).toEqual([]);
      expect(plate.inventory).toBe(id === "HTWa1071" ? "HM 454.9" : "HM 454.10");
      for (const file of [...plate.images, ...plate.facsimileImages]) {
        expect(file.startsWith("images/" + id + "-")).toBe(true);
        expect(statSync(resolve(upstreamRoot, file)).size).toBeGreaterThan(1000);
      }
    }
    expect(readingChoices("HTWa1070-1072", ["HTWa1070"], true)).toEqual([
      "HTWa1070",
      "HTWa1071",
      "HTWa1072",
    ]);
  });

  it("distinguishes HT 154 records and links only the documented joint readings", () => {
    const corpus: Inscription[] = JSON.parse(readFileSync(corpusPath, "utf8"));
    const { docs }: { docs: { id: string }[] } = JSON.parse(
      readFileSync(resolve(root, "public/corpus/commentary-index.json"), "utf8"),
    );
    const map = buildCommentaryInscriptionMap(
      corpus.map((ins) => ins.id),
      docs,
    );
    expect(map.get("HT154")).toEqual(["HT154."]);
    expect(map.get("HT154A")).toEqual(["HT154a"]);
    expect(map.get("HT154J")).toEqual(["HT154ja", "HT154jb"]);
    expect(map.get("HT42[+]59")).toEqual(["HT42+59"]);
    expect(map.get("HT42")).toEqual(["HT42+59"]);
    expect(map.get("HTWa1032-1033")).toEqual(["HTWa1032", "HTWa1033"]);
    expect(map.get("HTWa1033")).toEqual(["HTWa1033"]);
    expect(map.get("HTWa1071")).toBeUndefined();
    expect(map.get("KHWa1006-1008")).toEqual(["KHWa1006", "KHWa1007", "KHWa1008"]);
    expect(map.get("HTZd155,156,157")).toEqual(["HTZd155", "HTZd157+156"]);
    expect(map.get("THEtablet4")).toEqual(["THEtab.4"]);
    expect(map.get("PH_29_")).toEqual(["PH29a", "PH29b"]);
    const archiveIds = new Set(docs.map(({ id }) => id));
    for (const [id, doc] of Object.entries(COMMENTARY_ID_ALIASES)) {
      expect(archiveIds.has(doc), doc).toBe(true);
      expect(map.get(doc), doc).toEqual(expect.arrayContaining(map.get(id)!));
      for (const ins of map.get(id) ?? []) {
        expect(decodeURIComponent(commentaryUrl(ins))).toMatch("/" + doc + ".html");
      }
    }
    const html = (id: string) =>
      readFileSync(resolve(upstreamRoot, "commentary", id + ".html"), "utf8");
    const jointDocs = docs.filter(({ id }) =>
      /^(?:HTWa\d+-\d+|HT(?:42|59|62|73|79|83|123|124)|APZa3|CRZf1)$/.test(id),
    );
    expect(jointDocs.length).toBeGreaterThan(100);
    for (const { id } of jointDocs) {
      const group = map.get(id) ?? [];
      expect(group.length, id).toBeGreaterThan(0);
      for (const member of group) {
        const filename = decodeURIComponent(commentaryUrl(member).split("/").pop()!);
        expect(html(id) === html(filename.slice(0, -5)), id + " → " + member).toBe(true);
      }
    }
  });

  it("every corpus facsimile and photograph resolves to a non-empty file under public/upstream/", () => {
    const corpus: Inscription[] = JSON.parse(readFileSync(corpusPath, "utf8"));
    const missing: string[] = [];
    for (const ins of corpus) {
      for (const rel of [...ins.facsimileImages, ...ins.images]) {
        const local = sanitizeLocalMirrorPath(rel);
        const full = resolve(upstreamRoot, local);
        if (!existsSync(full) || statSync(full).size === 0) {
          missing.push(`${ins.id}: ${rel} -> ${local}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("every inline <img> in bundled commentary HTML resolves to a non-empty file under public/upstream/commentary/images/", () => {
    const commDir = resolve(upstreamRoot, "commentary");
    const missing: string[] = [];
    let checkedTags = 0;
    for (const f of readdirSync(commDir)) {
      if (!f.endsWith(".html")) continue;
      const raw = readFileSync(resolve(commDir, f), "utf8");
      for (const m of raw.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
        checkedTags++;
        const src = m[1];
        const relMatch = src.match(/^(?:\.\/)?(?:commentary\/)?images\/(.+)$/i);
        if (!relMatch) {
          missing.push(`${f}: unexpected img src ${src}`);
          continue;
        }
        const full = resolve(commDir, "images", relMatch[1]);
        if (!existsSync(full) || statSync(full).size === 0) {
          missing.push(`${f}: ${src}`);
        }
      }
    }
    expect(checkedTags).toBeGreaterThan(100);
    expect(missing).toEqual([]);
  });

  it("uses Windows-safe filenames across public/upstream/ and resolves special-char commentary URLs", () => {
    const illegal = /[<>:"|?*]/;
    const offenders: string[] = [];
    for (const sub of ["images", "commentary", "commentary/images", "papers"]) {
      const dir = resolve(upstreamRoot, sub);
      if (!existsSync(dir)) continue;
      for (const name of readdirSync(dir)) {
        if (illegal.test(name)) offenders.push(`${sub}/${name}`);
      }
    }
    expect(offenders).toEqual([]);

    for (const id of [
      "APZa<3>",
      "CR(?)Zf1",
      "HTWc<3018>",
      "HTWc3022(?)",
      "IOZa<1>",
      "HT42+59",
      "HT62+73",
      "HT79+83",
      "HTWa1845+1733",
      "HT154.",
      "HT154ja",
      "ZOZa1",
      "KNZb<27>",
      "KO(?)Zf2",
      "MAWc<5>",
      "MOZb2?",
      "PH(?)31a",
      "PHZb<47>",
      "PKZb?",
    ]) {
      const url = commentaryUrl(id);
      const filename = decodeURIComponent(url.split("/").pop() ?? "");
      const full = resolve(upstreamRoot, "commentary", filename);
      expect(existsSync(full), `${id} -> ${filename}`).toBe(true);
    }
  });
});
