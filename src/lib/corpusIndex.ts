import type {Inscription, SignData, SiteEntry, WordEntry} from "./types";
export interface CorpusIndex {
  inscriptions: Inscription[];
  byId: Map<string, Inscription>;
  wordIndex: Map<string, WordEntry>;
  siteIndex: Map<string, SiteEntry>;
  signsByLabel: Map<string, SignData>;
  signs: SignData[];
}

export function buildIndex(
  inscriptions: Inscription[],
  signs: SignData[],
): CorpusIndex {
  const byId = new Map<string, Inscription>();
  const wordIndex = new Map<string, WordEntry>();
  const siteIndex = new Map<string, SiteEntry>();

  for (const ins of inscriptions) {
    byId.set(ins.id, ins);
    const site = ins.site || "?";
    let s = siteIndex.get(site);
    if (!s) {
      s = { count: 0, inscriptionIds: [] };
      siteIndex.set(site, s);
    }
    s.count++;
    s.inscriptionIds.push(ins.id);

    for (const w of ins.words) {
      let e = wordIndex.get(w);
      if (!e) {
        e = { count: 0, inscriptionIds: [], sites: new Set<string>() };
        wordIndex.set(w, e);
      }
      e.count++; // total occurrences (may repeat within one inscription)
      // inscriptionIds holds DISTINCT inscriptions. All occurrences of a
      // given word within one inscription are processed consecutively here
      // (nothing else writes to this entry meanwhile), so guarding against
      // the last-pushed id is sufficient to dedupe.
      if (e.inscriptionIds[e.inscriptionIds.length - 1] !== ins.id)
        e.inscriptionIds.push(ins.id);
      e.sites.add(site);
    }
  }

  const signsByLabel = new Map<string, SignData>();
  for (const s of signs) signsByLabel.set(s.label, s);

  return { inscriptions, byId, wordIndex, siteIndex, signsByLabel, signs };
}
