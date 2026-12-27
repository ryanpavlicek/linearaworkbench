import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import type { CorpusProvenance } from "./corpusProvenance";
import type { Inscription, SignData } from "./types";

// Pre-release builds stored custom workspaces under a different prefix.
// The published 3.0.x browser namespace remains in place across upgrades.
export const PUBLISHED_EDITION = "044141b738bc2e33e8c5525f5904f8e33caad4967cb0c4aac89490e85e44fc94";
export const PRIOR_EDITION = "d6761f93777e5dc40e712d49776df66f8c5750e838a8c9e4b109d3a6cdff4375";
export const LEGACY_EDITION = "02285c9b8201faa639c5c7283a80b4a4cac67b6597e956e73a31c4e28e6da0cb";
export function digest(value: unknown) {
  return bytesToHex(sha256(JSON.stringify(value)));
}

export function bundledEdition(rows: Inscription[]) {
  return digest(rows.map(({ id, site, support, scribe, findspot, context, name,
    words, translations, lines, glyphs, transcription }) => ({
    id, site, support, scribe, findspot, context, name, words, translations, lines,
    glyphs, transcription,
  })));
}

export function customEdition(
  p: CorpusProvenance, rows: Inscription[], signs: SignData[], map: Record<string, string>,
) {
  // No private paths, user state, timestamps, or untrusted "bundled" shortcuts.
  return digest(["custom-v1", p.script, p.datasetId ?? p.datasetName, p.edition,
    bundledEdition(rows), signs.map(s => [s.label, s.glyph, s.phonetic]),
    Object.entries(map).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)]);
}

export function storagePrefix(edition: string) {
  return edition === LEGACY_EDITION ? "linear-a-workbench:" : `linear-a-edition:${edition}:`;
}
