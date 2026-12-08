import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Guards the corpus manifest (public/corpus/manifest.json): the committed
// data must match the parity checksum the manifest declares. pyaegean
// bundles the same corpus and runs the identical check against the same
// manifest, so drift between the two projects fails CI on whichever side
// drifted instead of surfacing months later as mismatched query results.
const read = (f: string) =>
  readFileSync(new URL(`../../public/corpus/${f}`, import.meta.url), "utf8");

describe("corpus manifest", () => {
  it("matches the committed corpus (counts + parity checksum)", () => {
    const manifest = JSON.parse(read("manifest.json"));
    const inscriptions: Record<string, unknown>[] = JSON.parse(
      read("inscriptions.json"),
    );
    expect(inscriptions.length).toBe(manifest.inscriptionCount);

    const canonical = JSON.stringify(
      inscriptions.map((ins) =>
        Object.fromEntries(
          (manifest.parityFields as string[]).map((f) => [f, ins[f]]),
        ),
      ),
    );
    const sha = createHash("sha256").update(canonical, "utf8").digest("hex");
    expect(sha).toBe(manifest.paritySha256);
  });

  it("carries the AB21 (OVIS) / AB22 (CAP) errata corrections across all 16 documents", () => {
    const inscriptions: Array<{
      id: string;
      words: string[];
      lines: string[][];
      translations: string[];
      glyphs: string;
      transcription: string;
    }> = JSON.parse(read("inscriptions.json"));
    const byId = new Map(inscriptions.map((d) => [d.id, d]));

    // 1. Cap -> Ovis female (*22F -> *21F, she-goat -> ewe, U+10613 -> U+10610)
    for (const id of ["HT132", "HT136a", "KN28a", "ZA9", "ZA26a", "ZA26b", "HTWc3024"]) {
      const doc = byId.get(id)!;
      expect(doc.words, id).toContain("*21F");
      expect(doc.words, id).not.toContain("*22F");
      expect(doc.translations, id).toContain("ewe");
      expect(doc.translations, id).not.toContain("she-goat");
      expect(doc.glyphs, id).toContain("\u{10610}");
      expect(doc.glyphs, id).not.toContain("\u{10613}");
      expect(doc.transcription, id).not.toContain("\u{10613}");
    }

    // 2. Cap -> Ovis male & female on ZA22
    const za22 = byId.get("ZA22")!;
    expect(za22.words).toContain("*21F");
    expect(za22.words).toContain("*21M");
    expect(za22.words).not.toContain("*22F");
    expect(za22.words).not.toContain("*22M");
    expect(za22.translations).not.toContain("she-goat");
    expect(za22.translations).not.toContain("he-goat");
    expect(za22.glyphs).not.toContain("\u{10613}");
    expect(za22.glyphs).not.toContain("\u{10614}");

    // 3. Bare CAP -> QI (sheep, U+1060F) on HT38 and KHWc2063
    for (const id of ["HT38", "KHWc2063"]) {
      const doc = byId.get(id)!;
      expect(doc.words, id).toContain("QI");
      expect(doc.words, id).not.toContain("CAP");
      expect(doc.translations, id).toContain("sheep");
      expect(doc.translations, id).not.toContain("goat");
      expect(doc.glyphs, id).toContain("\u{1060F}");
      expect(doc.glyphs, id).not.toContain("\u{10612}");
      expect(doc.transcription, id).toContain("\u{1060F}");
      expect(doc.transcription, id).not.toContain("\u{10612}");
    }

    // 4. Ovis -> Cap male (*21M -> *22M, ram -> he-goat, U+10611 -> U+10614)
    for (const id of ["HT20", "HT64", "KH6", "KNWc29"]) {
      const doc = byId.get(id)!;
      expect(doc.words, id).toContain("*22M");
      expect(doc.words, id).not.toContain("*21M");
      expect(doc.translations, id).toContain("he-goat");
      expect(doc.translations, id).not.toContain("ram");
      expect(doc.glyphs, id).toContain("\u{10614}");
      expect(doc.glyphs, id).not.toContain("\u{10611}");
      expect(doc.transcription, id).toContain("\u{10614}");
      expect(doc.transcription, id).not.toContain("\u{10611}");
    }

    // 5. PH(?)31a: only the single inverted *22F becomes *21F; other livestock stay intact
    const ph31a = byId.get("PH(?)31a")!;
    expect(ph31a.words).not.toContain("*22F");
    expect(ph31a.words.filter((w) => w === "*21F")).toHaveLength(2);
    expect(ph31a.words.filter((w) => w === "*21M")).toHaveLength(2);
    expect(ph31a.glyphs).not.toContain("\u{10613}");

    // 6. PH(?)31b: only the A-MI-DA-O line b.5 entry flips to *21M / ram; earlier CAP entries stay
    const ph31b = byId.get("PH(?)31b")!;
    expect(ph31b.words[6]).toBe("*22M");
    expect(ph31b.translations[6]).toBe("he-goat");
    expect(ph31b.words[19]).toBe("A-MI-DA-O");
    expect(ph31b.words[20]).toBe("*21M");
    expect(ph31b.translations[20]).toBe("ram");
    expect(ph31b.lines[11]).toEqual(["A-MI-DA-O", "*21M", "1"]);

    // 7. Uninverted controls stay intact
    expect(byId.get("HTWc3014")!.words).toContain("CAP");
    expect(byId.get("HT101")!.words).toContain("ZU-*22F-DI");
    expect(byId.get("KHWc2102")!.words).toContain("QI");
  });
});
