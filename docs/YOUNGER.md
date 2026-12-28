# Reading the Younger archive

The Commentary Browser preserves all 1,694 documents in the pre-2024 KU mirror. Of these, 1,690 now point to one or more records in the bundled transcription. Two further documents have plates only. The final two remain readable as text. A document count differs from a count of objects. One object may have multiple readings, and a single guide may describe many objects.

The following decisions cover the last 21 files without a corpus match. They change the links, site filters and labels in the browser. They leave the original files, catalogue identifiers, 1,721 transcriptions and research statistics intact.

## Thirteen individual readings

| Archived file stem | Corpus record | Evidence |
| --- | --- | --- |
| `16` | HT 116 a and b | The separate HT 116 heading gives HM 1361 and GORILA I, pp. 192–195. The table has KU-PA-JA and GRA 16 on a, then KU-RO with GRA 100, *304 15 and OLE 17 on b. The filename alone would suggest HT 16. |
| `2` and `Problem_SUS+SI[(b.4)andSUS+SI+RE(a.3)` | PH(?) 31 a and b | Compare the animal list, RI-RU-MA-TI and the total on a.4 with the main reading in `PH(_)31`. The second note discusses the signs on b.4 and a.3. The proposed restorations stay in the commentary. |
| HT We 1019, 1020, 1021 | HT Wa 1019, 1020, 1021 | [GORILA II, p. 7](https://linearaworkbench.xyz/upstream/papers/GORILA-Vol2.pdf#page=69) gives HM 570.1, 575.1 and 1347, respectively. |
| HT We 1023, 1024 | HT Wa 1023, 1024 | [GORILA II, p. 8](https://linearaworkbench.xyz/upstream/papers/GORILA-Vol2.pdf#page=70) gives HM 569.1 and 610.1. |
| HT Wg 3021 | HT Wc 3021 | HM Bk in [GORILA II, p. 78](https://linearaworkbench.xyz/upstream/papers/GORILA-Vol2.pdf#page=138). |
| IO Za 10 | IO Zb 10 | Both readings cite HM 22037 and A-SA-SA-RA-ME. They disagree on the material. Both remain available. |
| PH Wc 52 | PH Wa 52 | Both mirror files give HM 689 and CMS II.5, no. 300. |
| KH 89 | KH 79+89 | Younger refers to KH 79. The join is illustrated in GORILA V, pp. 38–39. The separate fragment remains in the corpus. |
| `MAZbno.unknown` | MA Zb 15 | The Malia globular jug, museum reference P89P33, bears *405VAS+K. The archive and the [published identification](https://www.academia.edu/38092130/The_Conceptualization_of_Measuring_and_Counting_in_the_Bronze_Age_Aegean) (pp. 21–22, nn. 40–41) cite Perna 2003, p. 346, pl. LXVIIIg. |

## Four guides

The selector shows only attested records within each range. The Khania guides cover tablets KH 1–91 (including faces and joins), nodules KH Wa 1001–1028 and roundels KH Wc 2001–2114. The guide `TypesofSupports` includes readings of AP Za 1 and AP Za 2. These links describe the contents of each guide without making it an alternative title for an individual object.

## Two sets of plates

HT Wa 1071 and 1072 appear in [GORILA II, p. 12](https://linearaworkbench.xyz/upstream/papers/GORILA-Vol2.pdf#page=74) as HM 454.9 and 454.10. The [pinned mirror](https://github.com/mwenge/lineara.xyz/tree/568f452c7a5ec80fa292cb307ead2fc6f65d07fb/images) includes both photographs and both facsimiles. The reader displays them alongside the original commentary. Neither object has its own transcription row in this edition. The images retain their source attribution.

## Two documents without a match

- `noduli` describes KH Wn 1501–1557. This edition has no corresponding KH Wn entries. The Wa nodules are a different series.
- THE Zb 11 mentions the House of the Ladies. [Karnava and Nikolakopoulou, p. 214](https://linearaworkbench.xyz/upstream/papers/THEZb13.pdf#page=2) give trench 64A south of Xeste 2 for THE Zb 13, excavation no. 8534. A shared quantity of 120 cannot establish identity.

## Maintenance

The exceptional readings live in `src/lib/youngerEntries.ts` and the primary filename aliases in `src/lib/helpers.ts`. Run `npm test -- src/lib/commentary.test.ts` to check the corpus joins and files, then `npm run test:e2e -- home-commentary.spec.ts` to exercise the reader and offline updates. If an older offline copy opens at an image address, open [Check for updates](https://linearaworkbench.xyz/refresh.html) and wait for the two ARKH 2 images and the reading check. A hard reload on that page can bypass an older offline copy. Saved research stays in the browser.
