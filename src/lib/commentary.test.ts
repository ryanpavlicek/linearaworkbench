// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildCommentaryInscriptionMap,
  sanitizeCommentaryHtml,
} from "./commentary";
import {
  COMMENTARY_BASE,
  commentaryUrl,
  sanitizeLocalMirrorPath,
} from "./helpers";
import type { Inscription } from "./types";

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
    expect(cleaned).toContain(
      `src="${COMMENTARY_BASE}/images/A402_VAS.jpg"`,
    );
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
    expect(map.get("APZa_3_")).toBe("APZa<3>");
    expect(map.get("CR(_)Zf1")).toBe("CR(?)Zf1");
    expect(map.get("HT(_)Wc3022")).toBe("HTWc3022(?)");
    expect(map.get("PH(_)31")).toBe("PH(?)31a");
    expect(map.get("PKZb_")).toBe("PKZb?");
    expect(map.get("HT6")).toBe("HT6a");
  });
});

describe("bundled upstream asset integrity", () => {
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
      for (const m of raw.matchAll(
        /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi,
      )) {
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
