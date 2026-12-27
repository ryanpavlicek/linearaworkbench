# Changelog

Notable changes to the Linear A Research Workbench. Released versions pin
citations — `package.json`, `CITATION.cff`, and `WORKBENCH_VERSION` in
[`src/lib/citations.ts`](src/lib/citations.ts) stay in sync.

## 3.4.0 — 2026-12-27

Freeze and challenge marker claims, inspect counterexamples, and compare known scripts without paired examples. Test recurring sound correspondences and screen seven attributed IE-CoR vocabularies with multiplicity correction.

## 3.3.0 — 2026-12-27

Compare locally registered sign skeletons across objects or known hands. Export unlabelled packs, check independent reports and preserve adjudications in PyAegean.

## 3.2.0 — 2026-12-27

Inspect grouped Bayesian reading estimates, prior sensitivity, unsupervised segmentation and a contextual evidence graph with object-level witnesses.

## 3.1.0 — 2026-12-27

Compare five accounting rules using exact arithmetic. Inspect the contributing lines, erasures and abstentions. Withhold objects or sites and test shared fraction assignments across independent accounts.

## 3.0.3 — 2026-12-27

Correct five whole numbers, move two displaced lines, and correct the support of ZA17. Document all 39 SigLA exceptions and group the two HT154J faces. Preserve unresolved readings and both original and revised values in the register.

## 3.0.2 — 2026-12-27

- Recover pre-release workspaces by explicit import, verify drafts before retrying across reloads, and preserve independent edits when another tab reorders records.
- Restore separate append and replace actions for comparison evidence. Check the saved selection, dependencies and report when reopening new findings.
- Export expected counts and the active test family, and bring back the browser timing and research regression checks.
- Attach the local app and checksum to the source release so that Zenodo receives one publication event per version.

## 3.0.1 — 2026-12-27

- Protect research edits, restores, folder backups and imported reading maps across editions. See [workspace recovery](docs/WORKSPACES.md).
- Reopen saved results with their recorded settings. Page through all query results and use the displayed sort for exports and saved excerpts.
- Distinguish unchecked accounts in the API and make the exploratory co-occurrence family explicit. Keep the full family and grouped objects as defaults.
- Restore the browser regression suite, performance checks and Python interchange checks alongside the Evidence Lab checks.

## 3.0.0 — 2026-12-27

- Introduce the [Evidence Lab](docs/EVIDENCE.md) with physical groups, a reading register, held-out language and morphology controls, image analysis and blind ledger studies.
- Correct 43 tablet records, withhold unmapped readings from phonetic scoring and adjust two-sided Fisher probabilities over all eligible word pairs.
- Separate imported workspaces and protect unsaved edits. Save study identifiers with findings. Page search and co-occurrence results and move simulations to workers.
- See [release and migration notes](docs/RELEASE-3.md).

## 2.1.2 — 2026-12-22

### Query Engine, Custom Corpus Parity & Storage Stability
- **StrictMode-safe mount initialization** (`src/lib/persistence.ts`, `src/modules/QueryBuilder.tsx`, `src/modules/ResearchReport.tsx`, `src/modules/SignTrainer.tsx`, `src/components/Sidebar.tsx`): prevented initial mount effects from writing unchanged defaults back to `localStorage` under React 18 StrictMode so local workspace sync stays idle until the user edits state.
- **Neutral blank and whitespace query filters** (`src/lib/queryEngine.ts`): treated empty, whitespace-only, and negated blank filter rows as neutral across all query fields, matching `pyaegean` corpus query semantics.
- **Lossless empty-text custom corpus import** (`src/lib/customCorpus.ts`): preserved empty-word inscription records with clean empty `lines` arrays during custom corpus import and `pyaegean` round-trip exports.

## 2.1.1 — 2026-12-21

### Local State Synchronization & Backup Safety
- **Typed initialization and atomic browser restore** (`src/lib/localBridge.ts`, `src/lib/backup.ts`, `src/lib/persistence.ts`, `src/components/LocalStateBanner.tsx`): distinguished `disabled`, `absent` (`204`), `loaded` (`200`), and `failed` initialization outcomes; staged and validated backup payloads before mutating `localStorage` with automatic rollback on quota or schema errors; required an actual change to persisted research state (excluding `exportedAt` and UI navigation keys) before issuing any `PUT`.
- **Optimistic concurrency and conflict preservation** (`src/lib/localBridge.ts`, `src/App.tsx`): added `ETag` / `If-Match` / `If-None-Match: *` revision guards with `412` conflict banners, single-flight serialized save queueing, retry controls that preserve newer local edits, and explicit manual import when stale local notes meet an empty file.

### Custom Corpus Provenance & Citations
- **Sanitized corpus provenance** (`src/lib/corpusProvenance.ts`, `src/lib/customCorpus.ts`, `src/lib/citations.ts`, `src/lib/pyaegean.ts`, `src/lib/corpusExport.ts`): carried `_meta` provenance (`bundled`, `corpusSource`, `script`, `datasetId`, `edition`, `rights`, `sourceUrl`) through custom imports, single-record and bulk exports, citations, and generated Python snippets without applying GORILA or bundled Linear A citations to custom corpora or leaking local filesystem paths, credentials, or URL query strings.

## 2.1.0 — 2026-11-26

Multi-script support for bring-your-own Aegean corpora (Linear B, Cypriot
Syllabic, and Cypro-Minoan) alongside the bundled Linear A corpus.

### Multi-script mode
- **Self-hosted Aegean webfonts** (`public/fonts/`, `scripts/fetch-fonts.mjs`,
  `src/styles.css`): bundled SIL OFL 1.1 script subsets for `Noto Sans Linear B`,
  `Noto Sans Cypriot`, and `Noto Sans Cypro Minoan` alongside `Noto Sans Linear A`,
  enabling offline Unicode glyph rendering across all four Aegean scripts.
- **Script profiles & accounting** (`src/data/scripts.ts`, `src/lib/numerals.ts`,
  `src/modules/ArithmeticCheck.tsx`, `src/lib/corpusExport.ts`): added
  script-aware accounting markers (`to-so` / `to-sa` / `to-so-de` totals and
  `o-pe-ro` / `o-pe-ro-si` deficits for Linear B, matching `pyaegean`'s
  `core/numerals.py`), case-insensitive phonetic lookups for non-Linear-A
  custom corpora (preserving Linear A subscript distinctness `RA₂ != RA`), and
  `_meta.script` round-tripping in schema-v1 exports.
- **Custom corpus & sign inventory loading** (`src/lib/customCorpus.ts`,
  `src/store/workbench.ts`, `src/App.tsx`, `src/components/TopBar.tsx`,
  `src/components/Glyph.tsx`): `?corpus=` now accepts optional `?script=` and
  `?signs=` parameters as well as embedded `_meta.script`, `signs`, and
  `phoneticMap` fields in JSON envelopes, showing an active script badge in the
  top bar whenever a non-Linear-A corpus is loaded.

## 2.0.0 — 2026-11-26

A full-stack hardening, accuracy, UX consolidation, offline PWA, and
`pyaegean` integration release.

### Security & hardening
- **Closed stored XSS in exported HTML research reports** (`ResearchReport.tsx`):
  annotation confidence values, image `src` attributes, and finding snapshots
  are validated/escaped and note fragments pass through DOMPurify before
  embedding. Exported HTML now embeds the self-hosted `Noto Sans Linear A`
  woff2 font instead of calling Google Fonts CDN at runtime.
- **URL and HTML boundary hardening** (`src/lib/urlSafety.ts`): strict
  `http:`/`https:`/relative-path allowlists for `imageRightsURL`, Markdown
  links, `?corpus=`/`?damos=` URLs, and report images; `rel="noopener noreferrer"`
  on external links; entity-preserving `highlightHtml` and anchor-safe,
  keyboard-focusable `linkifyTabletRefs`; `Content-Security-Policy` meta
  header in `index.html`.
- **Backup & storage resilience**: strict schema validation in `isBackupFile`,
  prototype-pollution key guard, atomic rollback on `QuotaExceededError` in
  `replace` mode, and `notes` + `custom-languages` counts in `summarizeBackup`.
- **CI / release workflow hardening**: `deploy.yml` restricts `workflow_run`
  triggers to same-repo `push` events; `release-app.yml` validates tag format,
  `package.json` version alignment, and runs `typecheck`, `lint`, and `test`
  before packaging.

### Epigraphic, statistical & algorithmic accuracy
- **Syllabogram `NI` inside hyphenated words** (`src/data/commodities.ts`):
  `isLexicalWord()` now distinguishes standalone `NI` (figs logogram) from
  the syllabogram `NI` inside multi-sign words, recovering 45 clean Linear A
  lexical words (57 tokens) and fixing `NI = 0` in Linear A vs. Linear B
  frequency divergence.
- **Numeral & accounting fixes**: `isNumeralToken()` aligns with `parseValue()`
  (accepting `≈ ¹⁄₆`, ASCII fractions, and vulgar fractions; rejecting bare
  `≈` and separators); `checkBalances()` skips damaged numeral-less `KU-RO` /
  `PO-TO-KU-RO` total lines (`HT40`, `HT130`) rather than comparing against
  `statedTotal: 0`; `heuristicCategory()` checks `KU-RA` and `PO-TO-KU-RO`
  alongside `KU-RO`.
- **Statistical & numerical fixes**: direct `erfcTail()` eliminates
  catastrophic cancellation in `chi2PValue` at `chi² ≥ 75`; epsilon + index
  guard fixes an infinite loop in `alignPhonetic()` at `indel = 0.3`;
  `benjaminiHochberg()` and `holmBonferroni()` added alongside Bonferroni;
  exact multi-transition leave-one-out in `surprisal.ts`; normalized,
  post-orthogonalized CA power iteration and dense `Float64Array` UPGMA
  bootstrap in `multivariate.ts`; blank neutral rows skipped before `negate`
  in `queryEngine.ts`; cached `log(r + β)` in `fitZipfMandelbrotMLE`.
- **Markdown note parser**: protects inline code spans and guards italic
  matching against GORILA `*301`-style sign labels.

### UX, accessibility & offline PWA
- **Workspace consolidation (51 → 34 sidebar entries)**: related tools are
  grouped into URL-synced tabbed workspaces (`Accounting`, `Signs`,
  `Chronology`, `Morphology`, `Document Typology`, `Cross-Linguistic`,
  `Corpus Explorer`, `Data Export`, and `My Research` with `My Lexicon`),
  while all 57 legacy `#/m/<id>` module routes remain valid via aliases.
- **Accessibility & navigation**: sidebar module filter, `⌘K Search` top-bar
  trigger, semantic `<button>` controls for `WordToken` and `InscriptionLink`,
  ARIA tabpanels with arrow/Home/End navigation, layered `Escape` handling,
  WCAG AA contrast adjustments, theme-color meta sync, and convergence-halting
  force layouts honoring `prefers-reduced-motion`.
- **Offline service worker**: build-time precaching of all hashed lazy module
  chunks (`__PRECACHE_ASSETS__`), cache-first immutable assets/fonts,
  `event.waitUntil()` SWR for corpus JSON, and `/api/local/` passthrough.
- **`pyaegean` bidirectional bridge**: added loopback `?localState=1` sync
  (`/api/local/backup`) for `aegean workbench --state <workspace.json>`,
  `?damos=` auto-load for `aegean workbench --damos`, and updated Python
  Toolkit snippets and docs (`FilterRow("site-is", ...)`).

### Documentation & prose
- Updated sign counts (`97` aligned signs, `68` AB-shared), hapax share
  (`83.9%`), sequence-pattern tokens, libation formula words, and help
  sections to match the current codebase; edited UI callouts, Help, and
  Methodology prose for clarity and directness.

## 1.6.1 — 2026-07-03

### Data

- **The sign table adds ZE and ZO** (97 signs, up from 95). Both z-series signs
  occur in the corpus only as standalone single-sign words, which the
  hyphenated-word aligner never walks, so they had been absent from the derived
  table despite being securely attested (ZE 47×, ZO 2×). `build-corpus.mjs` now
  adds them from their attestations: ZE's glyph is unanimous when its standalone
  occurrences are aligned directly (46/46 → AB074), and ZO takes its AB-chart
  identity (AB020) with `confidence: 0` to mark it chart-derived. Both read as
  the affricate series (`dze`/`dzo`) and are AB-shared. The corpus parity
  contract (inscription fields + `paritySha256`) is unchanged. Mirrored in
  pyaegean 0.19.8.

## 1.6.0 — 2026-07-02

A correctness pass across the whole workbench, with every fix pinned by a
regression test (88 added).

### Security
- **Stored XSS in research notes closed.** A `wb:` reference link's label
  reached the note preview unescaped (the http and plain branches escaped;
  the wb: branch did not), and note bodies restore verbatim from imported
  backups. The label is now escaped like its siblings, and the preview HTML
  passes through the DOMPurify boundary as defense in depth.
- **Exported research reports are sanitized.** The HTML export spliced a
  finding's stored report HTML raw while the in-app viewer sanitized the same
  field; both now pass the same boundary. Legitimate module snippets survive
  byte-for-byte.

### Sign table (data correction)
- **The sign aligner no longer counts the damage marker as a sign.** Upstream
  renders lacunae with the unassigned codepoint U+1076B (2,257 occurrences);
  the aligner's block-wide range counted each as a syllabic sign, desyncing
  the alignment gate on every damaged tablet. With the range corrected to the
  assigned Unicode repertoire, the evidence base grows from 127 to 236
  cleanly-aligned inscriptions and the table from **84 to 95 signs** — 15
  recovered signs (PU, PU₂, QI, *34, *47, and ten more, each verified against
  its Unicode chart name) and one phantom entry gone. Inscriptions and the
  cross-project parity checksum are unchanged.
- **AB-shared classification follows the Unicode chart.** Shared-with-Linear-B
  was previously inferred from "has a phonetic value", missing 14 AB-series
  signs (RA₂, PA₃, AU, NWA, the AB-numbered ideograms); it now follows the
  sign's codepoint name (66 AB-shared / 23 Linear A-only / 6 composites).
- **A drifted rebuild now fails loudly**: the duplicate-glyph tripwire exits
  nonzero and a test pins the shipped table (counts, recovered signs, *903
  unrendered, no duplicate glyphs), so alignment drift can no longer ship.

### Subscripted signs read as themselves, everywhere
- 1.5.5 fixed `wordToPhonetic`; the same doctrine now holds at every surface
  via one shared lookup: Minimal Pairs no longer manufactures phonological
  types from unattested values (105 subscript-involving alternations now
  honestly type as "no AB values", including the PA~PU₂ pair formerly shown
  as a flagship vowel alternation), Sign Concordance / Sound Shift / Root
  Cognates / Hypothesis Workspace / CSV exports show `?` instead of the plain
  series' value, per-sign attestation counts no longer fold RA₂ into RA, and
  roots and melodies agree again within Root Cognates.
- **Query Builder's "word contains sign" works on its own example**: `*301`
  (or `301`, any case) now matches; subscripted queries match only their
  exact sign.

### Accounting and corpus statistics
- **Built-up fractions count as numerals.** The numeral character class
  lacked U+2044, the fraction slash every corpus fraction uses: 291 fraction
  tokens and 29 fraction-only documents (Document Types "with numerals"
  349 → 378) were invisible to numeral-aware analyses.
- **Approximate readings join the sums.** `≈ ¹⁄₆` now parses at the editor's
  value instead of dropping silently from accounting totals.
- **KU-RA joins the total markers**, as 1.5.3 documented it should.
- **Corpus Health counts real damage.** The damage statistic missed the
  erased-sign marker 𐝫 entirely, reporting 3.9% of tablets damaged; counting
  it as ScribeSchool already does puts the honest figure at 21% (366 of
  1,721).
- **Positional Grammar no longer double-counts single-word inscriptions** in
  both the initial and final slots; they report in their own "alone" column.

### Cross-linguistic and curated data
- **The Linear B frequency comparison joins the q- and z-series again**: the
  join matched phonetic values (kwa, dza) against transliteration keys (qa,
  za) that could never agree; an explicit bridge restores those rows.
- **The libation word list carries only attested forms**: the dead entry
  A-DI-KI-TE-TE-DU (a fragment of Younger's restored reading, zero corpus
  tokens) is replaced by the four attested a-di-ki-te family forms, and a
  liveness test now requires every list entry to match the corpus. KU-RO₂ is
  likewise gone from Onomastics' function-word list.
- **The AB-number chart covers its full membership** (adds 16 QA, 29 PU₂,
  48 NWA and four more, each pinned by Unicode name).

### Offline and export
- **Offline works after the first visit, as documented**: the service worker
  now precaches the app shell, corpus, and fonts at install (previously
  offline only worked from the second visit), never caches error responses
  (a 404 during a deploy could poison the offline fallback), and versions its
  cache per release, pruning stale ones.
- **Corpus re-import round-trips faithfully**: importing the workbench's own
  export no longer drops the dating period and imagery.
- **BibTeX citations escape `#`** in permalinks (LaTeX-safe); headings in the
  in-app methodology renderer keep Unicode letters and dedupe duplicates,
  matching GitHub anchors.

### Test hardening
- Mutation testing now covers the heavy statistical modules (8 modules,
  2,678 mutants); a real-browser backup → restore e2e joins the suite; a
  version-sync test pins the package/CITATION/citation-constant triple; the
  report-snippet escaping boundary and the markdown slugger gained
  known-answer suites.

## 1.5.5 — 2026-07-01

- **Subscripted signs read as themselves.** `wordToPhonetic` stripped the ₂₃₄
  subscripts before the sign→sound lookup, silently reading the distinct signs
  RA₂, PA₃, TA₂, PU₂ as plain ra/pa/ta/pu. Only the `*` of unread sign labels
  is stripped now: a subscripted sign reads only where the map attests a value
  for that exact sign, and falls through otherwise (RA₂-RO is `ra₂ro`, not
  `raro`). The shared golden parity values move with it.
- **Sign table: `*903` no longer wears the vowel I's glyph.** The upstream
  corpus renders *903 with the Aegean check mark (U+10102), which the sign
  aligner's syllabic filter skips, so the derived table had drifted one glyph
  and assigned 𐘚 (the vowel I) to *903. The sign has no Linear A codepoint;
  its table entry is now unrendered (the UI shows the honest placeholder), the
  corpus builder pins the correction so a rebuild cannot resurrect it, and a
  duplicate-glyph tripwire in the builder warns if alignment ever drifts a
  shadowed sign again.
- **`*904` and `*905` verified genuine.** Both were audited against Younger's
  readings and the upstream mapping: *904 is GORILA \*319 ("like a capital I",
  its I-beam glyph is correct) and *905 is the fraction sign J used as a
  sign-group member on HT Wa 1025. They are alias labels, not errors, and are
  documented as such in the builder.

## 1.5.4 — 2026-06-29

- **Gazetteer coordinates validated against Pleiades.** A full check of every Pleiades-linked
  find-site against its representative point corrected six drifted coordinates: Apodoulou and
  Zominthos (~7.5 km each), Pyrgos (a 39 km mislocation, now placed at Myrtos-Pyrgos, the Linear A
  "PYR" find-spot), the Skotino cave, Troullos, and the Margiana centroid. It also adds the Pleiades
  ids recovered for Pyrgos, Sitia, Fourni, Troullos, the Skotino cave, and Poros.

## 1.5.3 — 2026-06-29

- **Transaction-term markers corrected.** Removed `KU-RO₂` from the deficit
  set: KU-RO (with its variant KU-RA) means *total*, KI-RO is the deficit term,
  and KU-RO₂ is unattested. The KU-RO accounting reconciliation is unchanged —
  the sign never occurred in the corpus.
- **Gazetteer accuracy.** Kythera now sits on the Minoan site on the island's
  south-east coast (it had been placed ~8–10 km inland to the north-west), and
  Kardamoutsa is aligned to its Pleiades point (was ~23 km off). The phonetic
  map covers the full w-series (adds *we* and *wo*).
- **Margiana flagged as a disputed find-spot.** The single Margiana inscription
  stays in the corpus, but its provenance is not accepted — no Linear A is
  attested in Central Asia — so the Findspot Map now marks it **⚠ disputed** and
  the data documentation records the caveat.
- **Citations.** SigLA credits its authors (Salgarella and Castellan), and the
  DAMOS reference carries its full article citation.
- **Sign-sharing stated precisely.** The "shares signs with Linear B" wording
  now gives a denominator-explicit count (the core "AB" inventory of about 90
  signs; 47 of 84 in the inventory view) instead of an unsourced "~60%", and
  frames the shared phonetic values as a working hypothesis.
- **Lexical-stats wording matches the app.** The WordFrequency help and a Chao1
  note now state the hapax fraction the module shows (about 84% of multi-sign
  word types), not "about half".

## 1.5.2 — 2026-06-29

- **Security: hardened HTML sanitization.** The finding-report and commentary
  renderer (which can show HTML restored from an imported backup) now uses
  DOMPurify instead of a hand-rolled sanitizer, closing three cross-site-scripting
  bypasses: `data:` URIs, a `javascript:` URL obfuscated with a control character,
  and the SVG SMIL `<animate>` href vector. Update self-hosted copies.
- **Statistics & numerals — degenerate-input correctness.** Fisher's exact test,
  the Wilson interval, Heaps'-law fitting, and Gries' DP now reject impossible or
  degenerate inputs cleanly instead of returning `NaN` or a fabricated value;
  negative mixed numbers keep their sign and integer part; malformed fraction
  tokens are rejected rather than silently read as a number.
- **Backups round-trip faithfully** — a stored value whose text is itself valid
  JSON is now restored byte-identically.

## 1.5.1 — 2026-06-14

- **Offline & self-hosting note**: a short pointer on the Home page and in
  Help → Reference letting people know the workbench is open source — run
  it offline, host your own copy, or fork it from the GitHub repo (setup
  in the README). The downloadable app build (the `workbench-app` release
  asset) is rebuilt at 1.5.1 so the offline copy carries this note too.

## 1.5.0 — 2026-06-14

- **A domain of its own**: the workbench now lives at
  <https://linearaworkbench.xyz> — citations, the data API, embeds, and
  the social-preview metadata all point there. Old github.io links
  redirect.
- **A Home page instead of a popup**: the first-run welcome modal is
  gone; its content lives on a proper landing page (a new *Start*
  sidebar group) with the intro, feature cards, try-one-now buttons,
  and the corpus credit. Fresh visits land there; returning users keep
  whatever module they were in.
- **Chart legibility pass** from a visual review: the Commodity
  Catalog's correspondence-analysis biplot no longer renders empty in
  the scribal-hands mode (a zero-margin column made the analysis
  degenerate; columns are now pruned against the selected rows) and the
  periods mode now states plainly that there isn't enough data rather
  than showing a misleading near-empty plot — the commodity record is
  ~96% LM IB, so no correspondence analysis of ceramic phases is
  possible. Labels are collision-laid-out with only the heaviest
  commodities labeled, and axes scale to the bulk of the points with
  outliers pinned at the edge; the Timeline's overlapping bands became
  one swimlane per phase on a shared date axis (the phases genuinely
  nest — MM III contains IIIA/IIIB); and the Constellation gained
  zoom, pan, per-site legend toggles, and small deterministic rings
  that spread identical-vocabulary documents apart.
- **Commodity Catalog no longer hangs**: the biplot's label de-overlap
  pass could loop forever on the real corpus — `y + 13` rounds, in
  floating point, to a value a hair under 13 away from `y`, so a label
  kept re-colliding with the point it had just dodged and the whole
  page froze on a spinner. The vertical-overlap gap is now strictly
  smaller than the nudge step, which guarantees each nudge clears the
  point it dodged. (This same hang was what intermittently wedged the
  jsdom test worker; the full suite runs clean now.)
- **Constellation no longer collapses to a band**: the starfield scaled
  both axes by the single largest coordinate, so one outlier document
  (a correspondence-analysis first axis is usually dominated by one or
  two) crushed every other star into a thin vertical line near the
  origin — the "stacked" look the redesign was meant to cure. It now
  scales each axis to its own 90th-percentile coordinate and pins the
  rare points beyond it at the plot edge, filling the plane — the same
  treatment the Commodity Catalog biplot got.
- **Audit-pass fixes** (a fan-out review of every module's render and
  interaction paths, after the Commodity Catalog hang showed mount-only
  tests weren't enough):
  - *Compare Inscriptions* now shows the text when only one inscription
    is selected — the per-row "Compare" pivot from Tablet Structure and
    Query Builder deep-links a single id, which previously rendered an
    empty interlinear table (alignment needs ≥2); it now falls back to
    the per-inscription Columns layout with a hint to add another.
  - *Wordlist Manager* normalizes JSON uploads the way CSV uploads were
    already normalized, so a list whose entries omit `m`/`d` no longer
    crashes the entry filter; the filter is null-safe for older saved
    lists too.
  - Hardened unguarded `e.p!` phonetic-distance calls in *Hypothesis
    Workspace*, *Sound Shift*, and *Data Export* against custom-language
    entries that lack a precomputed form (matching Wordlist Manager's
    existing guard); *Annotations* validates imported files and reads
    fields null-safely; *Commentary Browser* resets the imagery toggle
    when the selected document changes, so a facsimile/photo mode can't
    carry over to a document that lacks that image.

Eleven new modules — the workbench now has **50**:

- **Corpus Health** — the dataset's own condition: metadata coverage
  bars with click-throughs, damaged-token share, per-site completeness.
  Check it before trusting any per-scribe or per-period claim.
- **Document Types** — the corpus by physical object, each class with a
  function note, writing profile, top vocabulary, and one-click Scope.
- **Account Dossiers** — follow a candidate account-holder: every
  counted entry a word heads, with the actual ledger lines, totals,
  commodity mix, and co-listed words (SA-RA₂'s fifteen entries lead).
- **Metrology Lab** — the fraction census and a counted-vs-measured
  table per commodity; people ~0% fractional, spices 58%.
- **Timeline** — the corpus on a date line by ceramic phase, with the
  honesty notes (dating-by-deposit, the LM IA debate, the undated share).
- **Constellation** — every substantial text in one correspondence-
  analysis starfield; libation texts and ledgers form visible asterisms.
- **Plate Workbench** — autopsy mode: the published image beside the
  line-by-line transliteration, ←/→ across all 1,721 imaged documents.
- A new **Learn** group: **Guided Reader** (a real tablet token by
  token, steps generated from the data — HT13's half-unit crux is lesson
  one), **Scribe School** (balance a real account with its KU-RO hidden;
  compose your own ledger and the total writes itself), **Sign Trainer**
  (Leitner flashcards, frequency-first), and **Write in Linear A** (your
  name in signs, with every adaptation the script forces listed).
- Also: the GORILA credits entry now links to the CEFAEL digitization.

New quantitative techniques, each with its caveats in
[METHODOLOGY](docs/METHODOLOGY.md):

- **Richness and diversity**: Lexical Statistics adds Chao1 (presented
  as the lower bound it is, with a 95% interval), MATTR, a permutation
  envelope and Heaps' fit on the vocabulary growth curve, and upgrades
  the Zipf–Mandelbrot fit to maximum likelihood with a KS statistic.
- **Entropy of the sign system** (Sign Transitions): H(sign) with a
  bootstrap interval, H(next|prev), adjacent-sign mutual information,
  and redundancy — Miller–Madow corrected, with the conditional shipped
  as a labeled floor rather than a confidently-wrong interval (60% of
  attested sign pairs occur once).
- **Morphology**: Baayen's hapax-based productivity index P per affix,
  and a Harris successor-variety "Boundary signals" card — candidate
  morpheme boundaries from branching structure alone, an independent
  check on the affix table.
- **Graphotactic surprisal** (Sign Transitions + the word detail): every
  lexical word scored leave-one-out under a Witten–Bell-smoothed sign
  bigram model; an "improbable words" reading list and a per-word badge
  ("top 1% unusual") — candidate loans, names, errors, or damage, with
  the honest note that the model can't tell those apart.
- **Linear A vs Linear B sign frequencies** (Sign Inventory): how
  differently the two scripts use the shared signary, per 1,000 sign
  tokens with a Spearman summary (ρ ≈ 0.15 — strikingly unalike). The
  Linear B side loads on demand from the DAMOS-derived dataset
  (CC BY-NC-SA — never bundled); the value-assignment circularity is
  documented, not hidden.
- **Multivariate exploration**: a correspondence-analysis biplot of the
  site/hand/period × commodity table (axis inertia in the title);
  vocabulary-profile dendrograms for sites and scribal hands with
  bootstrap support at every junction (low-support merges render
  dimmed); and label-propagation communities coloring the co-occurrence
  network.

Deeper analysis in the existing modules:

- **Word Frequency** learns dispersion (Gries' DP across find-sites),
  keyness against the rest of the corpus while a Scope is active, and
  *anchor* tags for the conventionally-read vocabulary (KU-RO, KI-RO,
  PO-TO-KU-RO, the libation formula words — one shared list with the
  accounting parser and structure classifier).
- **Lexical Statistics** adds Yule's K and Herdan's C, a fitted
  Zipf–Mandelbrot curve (s, β, R² reported on the chart), and a
  vocabulary-growth curve with CSV export.
- **Sign Transitions** gains a PMI heat mode (attraction blue, repulsion
  red), expected counts on never-cells, and a "strongest gaps" list —
  never-attested pairs of frequent signs ranked by how often they should
  occur, the candidate graphotactic constraints.
- **Sign Concordance** shows each sign's glyph, top carrier words, and a
  positional-entropy column (how locked to one slot a sign is).
- **Minimal Pairs** phonologically types every alternation under the
  conventional AB values (V-alternation — the inflection signature —
  C-alternation, CV, or unknowable), adds a vowel-alternation grid, and
  an on-demand chance baseline from randomized vocabularies.
- **Accounting & Metrology** tests KI-RO reconciliation (does the
  deficit line explain the arithmetic?), adds a worst-Δ column, a
  discrepancy-size histogram, and use-as-scope; zero reconciliations is
  reported as a result (HT 123's deficit column is damaged in the
  source transcription).
- **Commodity Catalog**: the undeciphered *NNN logograms are now
  first-class — same detail panel, scope, and map overlay as catalog
  commodities.
- **Tablet Structure** now uses the one shared classifier everywhere (a
  stale local copy disagreed), and adds a category-by-site cross-tab
  plus a review queue of the unclassified tablets with the most content.
- **Libation Formulas** replaces the naive slot table with an anchored
  alignment (canonical anchor order computed from the corpus), a
  what-fills-each-slot card, and a candidate-variants finder that
  surfaces the A-SA-SA-RA-ME family; U-NA-KA-NA-SI and I-PI-NA-MA join
  the shared formula list.
- **Name Candidates** counts shared counted-lines with the VIR/MUL
  person logograms (sortable, in CSV) and tallies recurring name
  endings across whatever verdict slice is shown.
- **Root Cognates** shows each member's vowel melody, badges families
  corroborated by attested minimal pairs, and lists vowel alternations
  recurring across independent families.
- **Cross-Linguistic** gains a corpus-context panel beside the matches
  (sites, tablets, neighbors — does the proposed meaning fit?), a
  *Chance* column calibrating each match against the whole corpus
  ("top <1%" vs "a third of the corpus matches this well"), and a
  reverse lookup — type `kupairos`, get KU-PA-RI.
- **Sound Shift**'s sign grid shows each sign's attestation count and
  top carrier inline, and the evaluation table can run against one of
  your word collections instead of the auto-selected words.
- **N-grams** rows expand to the tablets carrying the sequence.
- **KWIC** matches wildcards (`KU-*`, `?-RO-JA`), can sort by the
  keyword's position in its word (with a slot column), and lists the
  top in-window companion words under the table.
- **Stem Families** adds a *Kober grid* — stems × their most-shared
  endings, rows sorted by ending-set signature so stems inflecting the
  same way band together; a stem attesting 3+ endings is flagged as a
  triplet-class row, after Kober's Linear B triplets.
- **Scribes** adds a distinctive-vocabulary card — the words a hand
  over-uses against the rest of the corpus, smoothed log-ratio with the
  same significance option as the sign signature.
- **Diachronic** charts a per-phase trajectory for any word or sign
  from the comparison lists (KU-RO: 0/31 word tokens in LM IA tablets,
  35/844 in LM IB).
- **My Lexicon** reports corpus coverage (how far your glosses reach,
  by tokens and types), edits glosses inline, and reads whole tablets
  interlinearly through your lexicon — gloss under word, "?" where work
  remains.
- **Wordlist Manager** opens any wordlist for browsing and filtering
  in place, and previews how strongly a list engages the corpus (share
  of entries with a close phonetic match, with the best pairs listed).
- **Similarity** adds a *rarity overlap* column — shared vocabulary
  weighted by inverse document frequency, so sharing A-DU counts for
  more than sharing KU-RO.
- **Compare Inscriptions** shades near-matches (one sign apart) in the
  alignment grid and exports the alignment as CSV.
- **Commentary Browser** search results preview a snippet around the
  hit, and tablet references in the running text (HT 13, PK Za 11)
  become clickable corpus links.
- **Notes** are searchable; **Data Export** adds a one-row-per-token
  long-format CSV; **Corpus Search** gains exact / starts-with /
  ends-with match modes and can save a result set as a collection.

Statistical rigor, on by choice:

- A shared **Dunning's G²** keyness test (in
  [METHODOLOGY](docs/METHODOLOGY.md) terms: the log-likelihood ratio on a
  2×2 table) now backs a "rank by significance" option in **Diachronic**
  and **Scribes** — a 2-vs-0 fluke stops outranking a 30-vs-4 pattern;
  the raw log-ratio ranking stays the default.
- **Morphology** gains an *Edge G²* column: is a sequence genuinely
  over-represented at the word edge versus interior positions? A stronger
  affix signal than raw frequency, sortable, in the CSV.
- **Positional Grammar** gains a *Bias G²* column that tests each word's
  dominant position against the corpus-wide slot baseline — "mostly
  medial" because medial slots are common scores near zero.
- **N-grams** bigrams carry PMI and G² (a frequent pair of two frequent
  words is not evidence of association).
- The **Commodity Catalog**'s co-occurring terms can rank by PMI instead
  of raw count (KU-RO appears with everything; PMI surfaces what is
  *specifically* associated), and the **Semantic Classifier** can rank
  each ideogram group by exclusivity — the share of a word's ideogram
  co-occurrences that belong to that group.

Modules now hand off to each other:

- Every analysis surface that names a sign, word, or site can jump to
  the right tool already focused: Sign Inventory rows → Sign
  Transitions / Sign Concordance; Corpus Browser's glyph detail → the
  same (plus a complete CSV and a prev/next lightbox); KWIC →
  Co-occurrence in collocates-of mode; Co-occurrence table rows ↔ the
  Network graph (per-row "Graph", node search, "In table →" back);
  Morphology affixes → Stem Families; Name Candidates → Cross-Linguistic;
  Positional Grammar rows → KWIC.
- The **Commodity Catalog** detail lists the tablets, can adopt them as
  the global scope, and opens the Geography map with that commodity's
  overlay preset; a focused map site can become the scope in one click;
  the Site Distribution Jaccard table expands any pair to list the
  actual shared words.
- Saved findings and CSV export reach the remaining analysis surfaces:
  Sound Shift's evaluation table, Hypothesis Workspace diffs, Commentary
  Browser searches, the Network graph's edge list, and the Query
  Builder's result tables (now sortable, too).
- Saved findings **re-open live**: a finding records the parameters
  that produced it, and re-opening restores the module to that state —
  query, filters, thresholds — in Corpus Search, KWIC, and
  Co-occurrence, even when the module is already on screen.
- Research Report sections can be **curated**: a per-section checklist
  excludes individual annotations, findings, collections, or hypotheses
  from the built report without deleting them from the workspace.

Correctness fixes from a module-by-module review:

- **Accounting**: a PO-TO-KU-RO grand total is now checked against the
  stated KU-RO subtotals it restates (plus any trailing unsummed items)
  instead of an empty section, and a total with nothing to check against
  yields no check rather than a spurious discrepancy — the balance-rate
  stats no longer count false failures. KI-RO deficit lines still stay
  out of the sums. The table also says when it's showing 200 of more.
- **Co-occurrence**: the word filter and "collocates of" now apply
  before the top-250 display cap — previously collocates of any
  mid-frequency word were silently incomplete.
- **Sequence Patterns**: the tokenizer now uses the full ligature-aware
  commodity catalog (figs, cyperus, livestock and the rest no longer
  tokenize as words), the real numeral parser, PO-TO-KU-RO as a total,
  and a new deficit class for KI-RO; example tablets are de-duplicated.
- **Tablet classification**: the structure heuristic and Libation
  Formulas now share one libation word list (they used to disagree), and
  fraction-only tablets count as accounting documents.
- **Semantic Classifier**: ideogram groups now come from the shared
  commodity catalog (ligatures included) and count co-occurrence per
  line, not per tablet — matching how the Commodity Catalog reads
  entries.
- **Sound Shift**: editing a sign now evaluates the words that actually
  contain it (up to 50) instead of a fixed top-20 — rare-sign
  hypotheses no longer show an all-zero table; an unattested sign says
  so. The Hypothesis Workspace diff and compare-all views do the same.
- **Scribes**: the corpus and site-average baselines now exclude the
  selected scribe's own tablets, and the scribe count in the intro is
  computed, not hardcoded.
- **Scope, everywhere it was silently ignored**: Corpus Search, the
  Sign Inventory (attestation counts, top words, and an
  attested-in-scope tally), all Data Export cards, and Cross-Linguistic's
  Bulk view now honor the global Scope, each with a visible note;
  Diachronic gains an opt-in "respect Scope" toggle for site- or
  support-conditioned phase comparisons.
- **Diachronic**: specific phases list chronologically (MM before LM).
- **Wordlist Manager**: the documented CSV header row is no longer
  imported as a (bogus) vocabulary entry.
- Sign-target annotations and note references now open the Sign
  Inventory focused on the sign instead of doing nothing; Onomastics,
  Similarity, and Site Distribution tables use the shared sortable
  headers (Site Distribution gains a show-all-sites toggle, Onomastics
  says when the 250-row cap engages).

## 1.4.0 — 2026-06-12

- **A real coastline under the map**: the Findspot Map now draws Natural
  Earth's 1:10m land polygons (public domain, clipped and simplified at
  build time, bundled — still fully offline) instead of a hand-traced
  Crete outline. The Cyclades, mainland Greece, and the Anatolian coast
  now actually exist under their markers.
- **Map overlays beyond words**: the overlay can recolor sites by
  commodity logogram, scribe, dating phase, or tablet type, alongside the
  existing word overlay — where does wine cluster, which sites are active
  in MM vs LM, where do libation formulas live.
- **Site links**: a map toggle draws the most vocabulary-alike site pairs
  as arcs (shared-word Jaccard — one shared implementation with Site
  Distribution's table).
- **Pleiades links**: a focused site links out to its page in the
  Pleiades gazetteer of the ancient world (33 sites aligned).
- **GORILA, readable online**: the five GORILA volumes are digitized in
  the École française d'Athènes' CEFAEL library — the footer, the About
  panel, per-tablet citations (all four styles), and the docs now link
  there.
- **Python Toolkit page**: a new sidebar entry (under *Programmatic*)
  that puts pyaegean front and center — install line, copyable
  quick-start and round-trip snippets, PyPI / API-reference / Colab
  links, and the site's other programmatic doors (data API, embeds,
  bring-your-own corpus). 39 modules now.
- **Map zoom is Shift+scroll**: a plain wheel over the Geography map
  used to zoom the map *and* scroll the page at once on smaller
  screens. Plain scrolling now belongs to the page; hold Shift to zoom
  (the hint overlay and screen-reader label say so), or use the
  + / − keys with the map focused.

## 1.3.0 — 2026-06-12

- **Bring your own corpus**: `?corpus=<url>` (or *Data Export → Load
  corpus from file*) runs every module against an inscription set you
  supply for the session — a scoped export from this app, a pyaegean
  `to_workbench()` dump, or any JSON array where each record has an `id`
  and some text. Missing metadata gets defaults; the top bar flags the
  session with a "custom corpus" tag.
- **Obsidian vault export**: Data Export can write your research straight
  into a folder as a linked Markdown vault — notes with wikilinks, a
  Lexicon page, stub pages for every tablet and word your work touches
  (each linking back to the live app), collections, and findings.
  Chromium browsers only (File System Access API); re-exporting
  overwrites just the generated files.
- **Research bundle**: the same content as one self-contained Markdown
  document with live links — built for NotebookLM or any tool that takes
  a text source, and it downloads in every browser.
- **My Lexicon**: a new Research module that aggregates every annotation
  into a working glossary — proposed meaning, confidence, evidence, and
  live corpus attestation counts — with filters, CSV export, and
  save-to-findings.
- **Referenced by your research**: a tablet's detail view now shows where
  it figures in your own work — annotations citing it as evidence, the
  collections it belongs to, the notes that reference it.
- **Installable**: a web app manifest and icons make the workbench
  installable from the browser (it already worked offline); scope presets
  let you name the corpus slice you keep coming back to and re-apply it in
  one click; the command palette gained a "Random tablet" entry.
- README rewritten for newcomers (a "Use it right now" tour, plain-words
  Node.js install steps); the full module-by-module table moved to
  [docs/FEATURES.md](docs/FEATURES.md); two new step-by-step recipes in
  Help (building a case for a word's meaning; testing whether a tablet
  is a copy).
- Commentary Browser search hits are now highlighted inside the rendered
  doc, not just counted in the results list.
- The Co-occurrence table and the Network graph now share one
  pair-counting implementation, so the two views can never disagree on a
  PMI value.
- SVG charts (the Zipf curve, both network graphs, the map and its
  minimap) carry descriptive labels for screen readers.

## 1.2.0 — 2026-06-12

- **Embed mode**: `?embed=1#/i/HT13` renders a chromeless single-tablet
  card (glyphs, transliteration, facsimile thumbnail, link back) sized for
  an iframe — course pages and blog posts get a live embed instead of a
  screenshot.
- **pyaegean integration**: the Query Builder and each tablet's detail view
  can copy ready-to-run pyaegean code (same field ids, same data);
  `public/corpus/manifest.json` stamps the upstream commit and a parity
  checksum both projects verify in CI; docs/DATA.md records the data
  contracts (corpus files, immutable release assets, shared test values);
  and a workflow publishes the built app as a release asset for pyaegean's
  `aegean workbench` command. The README and in-app credits note the
  Python toolkit.
- **Permalinks**: the URL now carries the active module, open tablet/word,
  and corpus scope (`#/i/HT13`, `#/m/freq?site=Haghia+Triada`) — links are
  shareable, bookmarkable, and back/forward retraces your steps. Detail
  modals gained a copy-link button.
- **Cite this tablet**: per-inscription citations (BibTeX / APA / Chicago /
  MLA) from the detail modal — GORILA as the edition of record plus the
  permalink, pinned to version and access date.
- **Static data API**: the build now publishes the schema-v1 corpus export
  at `api/v1/` (full corpus, per-inscription files, id manifest) — see
  [docs/API.md](docs/API.md).
- **Works offline**: all four UI font families (the Linear A glyph font
  included) are self-hosted, and a service worker caches the app shell,
  corpus, and fonts after the first visit. The fonts were the last external
  runtime dependency; there are now none.
- **Command palette searches the corpus**: Ctrl+K now jumps to tablets,
  words, and sites, not just modules.
- The first-run welcome offers three one-click starting recipes; updating
  to a new version shows a one-shot what's-new note.
- A module crash is now contained to the module pane (with retry) instead
  of blanking the whole app; imported custom wordlists persist like the
  rest of the research state; the corpus-load error screen gained a Retry.
- Sortable table headers are keyboard-accessible and announce their state
  (`aria-sort`); shared links unfurl with a proper social card.
- Under the hood: CI runs ESLint's react-hooks rules on Node 24, the Pages
  deploy only ships after CI passes, the imagery release recipe is
  deterministic with immutable tags, and the corpus fetch is pinned to the
  exact upstream commit.

## 1.1.0 — 2026-06-05

The workbench as initially published: 37 analysis modules over the full
1,721-inscription corpus — search, browsing, concordances, sign analysis,
accounting verification, cross-linguistic hypothesis testing, geography,
scribal comparison — with annotations, collections, findings, notes, report
export, one-file backup, and a self-contained GitHub Pages deployment that
bundles the upstream commentary and facsimile mirror.
