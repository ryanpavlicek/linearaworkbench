# Data contracts

What this repo publishes that other software depends on — currently
[pyaegean](https://github.com/ryanpavlicek/pyaegean), which bundles the same
corpus and fetches the imagery and app assets from this repo's releases.
Anything listed here changes deliberately, never casually.

## The corpus files (`public/corpus/`)

| File | Contents |
| --- | --- |
| `inscriptions.json` | 1,721 entries, the app's internal shape (16 fields incl. image references). Rebuilt by `npm run corpus:build` from the pinned upstream snapshot (`scripts/upstream.mjs`). |
| `signs.json` | The empirically derived sign → glyph mapping with confidence scores. |
| `commentary-index.json` | Full-text index over the bundled commentary mirror. |
| `manifest.json` | **The cross-project contract**: upstream repo + commit, counts, and `paritySha256` — a checksum over the canonical 12-field projection (`parityFields`) that pyaegean's bundled copy shares. |

Both projects recompute the parity checksum from their own data in CI and
compare it to `manifest.json` (here: `src/lib/corpusManifest.test.ts`), so
silent drift fails the build on whichever side drifted. The stable,
documented public surface for *consumers* is the deployed
[static API](API.md) (`api/v1/`), not these internal files.

### Contested find-spots

The corpus is reproduced verbatim from the upstream snapshot, including one
entry whose provenance is not accepted: `MARGWa1-26`, recorded as found in
**Margiana** (Turkmenistan). No Linear A inscription has been excavated in
Central Asia; the apparent attribution traces to a misreading of the GORILA
corpus total (1427 = all Linear A artefacts, overwhelmingly Cretan) and the
fringe "Cretan Protolinear" theory. The inscription is kept, so the corpus
stays faithful to upstream and the parity checksum holds, but its find-spot is
flagged `contested` in `src/data/siteCoords.ts` and rendered **⚠ disputed** on
the Findspot Map, so it is never presented as a genuine provenance.

### Documented errata (AB21 / AB22 sheep vs. goat)

The pinned upstream `mwenge/lineara.xyz` snapshot inverts AB21 (`OVIS`, sheep:
`U+1060F`–`U+10611`) and AB22 (`CAP`, goat: `U+10612`–`U+10614`) in 16
documents (reported as divergence D4 by C. Tsirkas, 2026, and corroborated
against SigLA, John Younger's edition, and GORILA plates). `scripts/build-corpus.mjs`
corrects all 16 records across `words`, `lines`, `translations`, `glyphs`, and
`transcription`: `HT132`, `HT136a`, `HT20`, `HT38`, `HT64`, `KH6`, `KN28a`,
`KNWc29`, `ZA9`, `ZA22`, `ZA26a`, `ZA26b`, `PH(?)31a` (single inverted
`*22F` entry), `PH(?)31b` (single inverted `*22M` entry after `A-MI-DA-O` on
line b.5, matching `glyphs`/`transcription`/SigLA `PH 31b`/Younger), plus
roundels `HTWc3024` (`OVISf`) and `KHWc2063` (`OVIS`). The identical corrected
corpus and `paritySha256` ship in `pyaegean`.

## Release assets (immutable)

pyaegean pins each asset's **URL and sha256**, so a published asset is never
replaced in place — new content ships under a bumped tag and gets re-pinned
downstream. Both workflows refuse to overwrite an existing release and build
their tarballs deterministically (sorted entries, zeroed owner/mtime,
`gzip -n`), so identical input bytes always produce an identical checksum.

| Tag pattern | Asset | Built by | Contents |
| --- | --- | --- | --- |
| `lineara-images-v<N>` | `lineara-images.tar.gz` | `release-images.yml` | `public/upstream/images/` — the facsimile/photograph mirror (© École Française d'Athènes; academic reference only). Fetched by `aegean.data.fetch("lineara-images")`. |
| `v<semver>` from 3.0.2 | `workbench-app.tar.gz` | `release-3.yml` | The [versioned release](RELEASING.md) includes a relative-path app with fonts, corpus, commentary and static API. PyAegean serves imagery from its cached `lineara-images` asset at `upstream/images/`. The app archive omits image and paper mirrors. |

## The parity fixtures

The expected values in `src/lib/algorithms.test.ts` and
`src/lib/compareAlign.test.ts` are extracted into pyaegean's golden fixtures
(`tests/fixtures/golden/`), so its Python ports can never silently diverge
from this implementation. Changing an expected value here is a cross-project
event: re-extract the fixtures there in the same change.
