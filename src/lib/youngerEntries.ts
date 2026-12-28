// Editorial links for exceptional files in the KU mirror. See docs/YOUNGER.md.
// Archive filenames, transcription identifiers and plate labels are separate.
export const livestockNote = "Problem_SUS+SI[(b.4)andSUS+SI+RE(a.3)";

interface Reading {
  title?: string;
  site?: string;
  note?: string;
  // Additional verified links where the corpus already has a primary reading.
  records?: string[];
  group?: (id: string) => boolean;
  related?: string[];
}

function numbered(id: string, series: string, min: number, max: number): boolean {
  const suffix = id.slice(series.length);
  return (
    id.startsWith(series) && /^\d+$/.test(suffix) && Number(suffix) >= min && Number(suffix) <= max
  );
}

function khTablet(id: string): boolean {
  // Include both sides and attested joins. Keep additions beyond KH 91 out.
  return (
    /^KH\d+(?:\+\d+)*[ab]?$/.test(id) &&
    id
      .slice(2)
      .replace(/[ab]$/, "")
      .split("+")
      .every((n) => Number(n) >= 1 && Number(n) <= 91)
  );
}

const readings: Record<string, Reading> = {
  "16": {
    title: "HT 116 · entries and totals",
    site: "HT",
    records: ["HT116a", "HT116b"],
    note: "The archive stores the entries separately from the heading. KU-PA-JA and GRA 16 on side a and the totals on side b identify HT 116.",
    related: ["HT116"],
  },
  HT116: { related: ["16"] },
  "2": {
    title: "PH(?) 31 · animal totals",
    site: "PH",
    records: ["PH(?)31a", "PH(?)31b"],
    note: "This separate note compares the animal entries on both sides of PH(?) 31 with the total on a.4.",
    related: ["PH(_)31", livestockNote],
  },
  [livestockNote]: {
    title: "PH(?) 31 · disputed signs",
    site: "PH",
    records: ["PH(?)31b", "PH(?)31a"],
    note: "Younger discusses the signs on b.4 and a.3. His suggested restorations are separate from the corpus transcription.",
    related: ["PH(_)31", "2"],
  },
  "PH(_)31": { related: ["2", livestockNote] },
  IOZa10: {
    records: ["IOZb10"],
    note: "HM 22037. Younger also lists this object as IO Zb 10. The two entries disagree about its material.",
    related: ["IOZb10"],
  },
  IOZb10: { related: ["IOZa10"] },
  PHWc52: {
    records: ["PHWa52"],
    note: "Both archive files identify PH Wc 52, HM 689. The corpus records it as PH Wa 52.",
  },
  KH89: {
    records: ["KH79+89"],
    note: "Younger directs the reader to KH 79. The illustrations show the joined tablet KH 79+89.",
    related: ["KH79+89"],
  },
  "MAZbno.unknown": {
    title: "MA Zb 15 · Malia jug",
    note: "Younger gives the museum number P89P33. The globular vessel and the sign *405 with K identify the published MA Zb 15.",
  },
  HTWg3021: {
    note: "Younger uses Wg. GORILA II, p. 78 identifies the same object as Wc 3021, HM Bk.",
  },
  tablets: {
    title: "Khania · tablets",
    site: "KH",
    group: khTablet,
    note: "This overview lists the findspots of KH 1–91. Choose a tablet or face to see its plates.",
  },
  nodules: {
    title: "Khania · nodules",
    site: "KH",
    group: (id) => numbered(id, "KHWa", 1001, 1028),
    note: "This overview covers KH Wa 1001–1028. Only records present in the corpus appear in the list.",
  },
  roundels: {
    title: "Khania · roundels",
    site: "KH",
    group: (id) => numbered(id, "KHWc", 2001, 2114),
    note: "This overview covers KH Wc 2001–2114 across three findspots. Choose a roundel to see its plates.",
  },
  TypesofSupports: {
    title: "Types of supports · Apodoulou",
    site: "AP",
    group: (id) => id === "APZa1" || id === "APZa2",
    note: "The guide to support codes includes individual readings of AP Za 1 and AP Za 2 from Apodoulou.",
  },
  noduli: {
    title: "Khania · noduli",
    site: "KH",
    note: "This overview covers KH Wn 1501–1557. None of these noduli is in this corpus. The KH Wa nodules are a separate series.",
  },
  THEZb11: {
    note: "No confirmed match. Younger names the House of the Ladies. The editors of THE Zb 13 report trench 64A south of Xeste 2 (excavation no. 8534). The shared quantity 120 alone cannot identify the object.",
  },
};
for (const [number, inventory] of Object.entries({
  1019: "570.1",
  1020: "575.1",
  1021: "1347",
  1023: "569.1",
  1024: "610.1",
})) {
  readings["HTWe" + number] = {
    note:
      "Younger uses We. GORILA II, p. " +
      (Number(number) <= 1021 ? 7 : 8) +
      " identifies the same nodule as Wa " +
      number +
      ", HM " +
      inventory +
      ".",
  };
}
export function readingInfo(id: string): Reading | undefined {
  return Object.prototype.hasOwnProperty.call(readings, id) ? readings[id] : undefined;
}

export function readingTitle(id: string) {
  return readingInfo(id)?.title ?? id;
}

// Plates attested in GORILA but absent from the pinned transcription. They
// must never enter the corpus index, statistics or inscription modal.
export function extraPlate(id: string) {
  if (id !== "HTWa1071" && id !== "HTWa1072") return undefined;
  return {
    id,
    inventory: id === "HTWa1071" ? "HM 454.9" : "HM 454.10",
    facsimileImages: ["images/" + id + "-Facsimile.jpg"],
    images: ["images/" + id + "-Inscription.jpg"],
    imageRights: "© École Française d’Athènes",
  };
}

export function readingChoices(id: string, members: string[], bundled: boolean) {
  if (!bundled) return members;
  if (id === "HTWa1070-1072") return [...new Set([...members, "HTWa1071", "HTWa1072"])];
  return extraPlate(id) && !members.length ? [id] : members;
}
