# Methodology

Technical documentation of the analytical methods used in the Linear A
Research Workbench. Skim this if you intend to cite or argue with any
analysis the tool produces.

## Contents

- [Corpus normalization](#corpus-normalization)
- [Sign → Unicode glyph derivation](#sign--unicode-glyph-derivation)
- [Phonetic representation](#phonetic-representation)
- [Cross-linguistic distance](#cross-linguistic-distance)
- [Phoneme alignment matrix](#phoneme-alignment-matrix)
- [Co-occurrence statistics](#co-occurrence-statistics)
- [Scribal Network](#scribal-network)
- [Inscription similarity](#inscription-similarity)
- [Interlinear alignment (Compare Inscriptions)](#interlinear-alignment-compare-inscriptions)
- [Affix candidates (Morphology)](#affix-candidates-morphology)
- [Stem families (heuristic morphological clustering)](#stem-families-heuristic-morphological-clustering)
- [Consonant-skeleton roots](#consonant-skeleton-roots)
- [Sign pattern matching (wildcards)](#sign-pattern-matching-wildcards)
- [Sequence pattern tokenization](#sequence-pattern-tokenization)
- [Tablet structure classification](#tablet-structure-classification)
- [Accounting & metrology (total verification)](#accounting--metrology-total-verification)
- [Lexical statistics](#lexical-statistics)
- [Word frequency: dispersion and keyness](#word-frequency-dispersion-and-keyness)
- [Sign transitions (graphotactics)](#sign-transitions-graphotactics)
- [Linear A vs Linear B sign frequencies](#linear-a-vs-linear-b-sign-frequencies)
- [Multivariate exploration (CA, dendrograms, communities)](#multivariate-exploration-ca-dendrograms-communities)
- [Scribe sign-frequency comparison](#scribe-sign-frequency-comparison)
- [Site distribution (Jaccard)](#site-distribution-jaccard)
- [Commentary archive index](#commentary-archive-index)
- [Comparison wordlist provenance](#comparison-wordlist-provenance)
- [Known limitations](#known-limitations)

---

## Corpus normalization

The upstream corpus at [mwenge/lineara.xyz](https://github.com/mwenge/lineara.xyz)
ships as a JavaScript `Map` of inscription objects. The build pipeline:

1. Evaluates the file to obtain the Map directly (preserves array structure,
   no regex parsing).
2. For each inscription, retains: `id`, `site`, `support`, `scribe`,
   `findspot`, `context` (LM/MM period), `name`, transliterated word
   tokens (`transliteratedWords`, filtered to drop `\n` markers and empty
   strings), parallel editorial English glosses (`translatedWords`),
   the raw Unicode glyph string (`parsedInscription`), the transcription
   without line breaks, facsimile and photograph image URLs, image rights
   metadata, and the image rights citation URL.
3. Writes to `public/corpus/inscriptions.json`.

This is a lossless re-shape — no semantic transformations applied at this
stage.

### A note on the corpus count

The loaded corpus contains **1,721 entries**. Published Linear A
scholarship typically cites a corpus of **~1,400–1,500 documents** —
the difference is real and worth understanding before quoting either
number:

- The upstream transcription (mwenge/lineara.xyz, following
  [GORILA](https://cefael.efa.gr/result.php?serie_title_operator=con&volume_number_operator=%3D&issue_year_operator=%3D&section_title=Recueil+des+inscriptions+en+lin%C3%A9aire+A&section_title_operator=con&author_lastname_operator=con&publisher_name_operator=con&site_id=1&actionID=advanced&operator=AND),
  whose five volumes are digitized at CEFAEL) assigns a separate entry
  to each *tagged fragment* — a roundel face, a separately-numbered
  sealing, an obverse/reverse distinguished by `a`/`b` suffixes, etc.
- Print scholarship usually aggregates these into a single document
  count: one tablet with face `a` and face `b` is one document, not two.

Neither count is wrong; they answer different questions ("how many
distinct surfaces can I analyze?" vs. "how many documents are in the
corpus?"). The workbench's analyses operate on the upstream's per-entry
shape because that's the unit at which sites, scribes, supports, and
contexts are individually tagged. If you're writing about the corpus
size in a publication context, the conventional **~1,400–1,500** figure
is more appropriate than the loaded count.

## Sign → Unicode glyph derivation

The GORILA label → Unicode codepoint mapping is derived **empirically by
alignment**, rather than from a published table. The rationale: published
sign tables are not always Unicode-consistent and some sign variants don't
have agreed-upon codepoints. Aligning against the corpus itself produces a
mapping that's correct for *this* corpus.

Algorithm in [`scripts/build-corpus.mjs`](../scripts/build-corpus.mjs):

1. For each inscription with both `transliteratedWords` and
   `parsedInscription`:
   - Extract syllabic glyphs from the parsed string: only the Linear A
     block's *assigned* ranges (`U+10600–10736`, `U+10740–10755`,
     `U+10760–10767`), excluding the Aegean Numbers block
     (`U+10100–1013F`), word separators, and — critically — the unassigned
     codepoint `U+1076B` the upstream data uses as its damage/lacuna marker
     (2,257 occurrences). Counting the marker as a sign would desync the
     alignment gate on every damaged tablet.
   - Count expected syllabic signs from the multi-sign word transliterations.
   - **Use only inscriptions where syllabic-glyph count equals
     expected-sign count.** This filters out tablets with damaged
     readings, restored signs, or transcription gaps that would corrupt
     the alignment.
2. For each clean alignment, walk transliteration and glyph in parallel.
   For each sign label seen, tally which glyph appeared at the
   corresponding position.
3. The modal (most frequent) glyph per sign is recorded as that sign's
   canonical mapping. **Confidence** = modal-glyph count / total
   observations.

Sign labels with subscript digits (`RA₂`, `PA₃`) are normalized to ASCII
(`RA2`, `PA3`) in the mapping store but preserved literally in the
transliteration tokens. The lookup helper in
[`src/lib/helpers.ts`](../src/lib/helpers.ts) handles the normalization.

The final dataset (`public/corpus/signs.json`) contains 97 unique signs:
68 AB-shared (shape-shared with Linear B by Unicode's AB-series naming —
50 with conventional phonetic values and 18 without, such as `RA₂` and
AB-numbered ideograms; `ZE` and `ZO` are recovered from their standalone
attestations and AB chart identity), 23 Linear A-only, and 6
composite/ligature forms. AB-shared membership follows the sign's
codepoint name in the Unicode chart, not whether a phonetic value is known.

**Caveat**: only inscriptions with perfect alignment contribute to the
mapping. A given sign may be attested in many more inscriptions in the
full corpus than its `total` field reflects.

## Phonetic representation

Linear A signs that are shape-shared with Linear B (the "AB" series in
GORILA) take their Linear B phonetic values by scholarly convention. The
default map is in [`src/data/phoneticMap.ts`](../src/data/phoneticMap.ts).

A Linear A word like `KU-RO` is rendered phonetically as `kuro`. The transcript preserves unresolved sign labels. The comparator withholds forms with missing readings until a researcher assigns them. See the [Evidence Lab guide](EVIDENCE.md).

The Sound Shift module lets you override any sign's phonetic value; the
override propagates to all phonetic-distance comparisons through the
[`wordToPhonetic`](../src/lib/algorithms.ts) helper, which composes the
default map with the override map per call.

## Cross-linguistic distance

The Cross-Linguistic module compares Linear A phonetic readings against
reference-language entries using **weighted Levenshtein distance**,
normalized to `[0, 1]`:

```
distance(a, b) = edit_cost(a, b) / max(|a|, |b|, 1)
```

Edit costs:
- **Match** (identical character): `0`
- **Vowel ↔ vowel substitution**: `0.3`
- **Same-class consonant substitution**: `0.5`
- **All other substitutions, insertions, deletions**: `1.0`

Vowel set: `a e i o u` plus their macron, circumflex, and acute variants
(`ā ē ī ō ū`, `â ê î ô û`, `á é í ó ú`, and `ḗ ṓ`). The accented variants
matter because the comparison wordlists store accented transliterations
(Greek/PIE `ō`, `ḗ`, `ṓ`; acute `ó`, `é`); without them an accented vowel
would be charged the full mismatch cost against a plain vowel.

Consonant classes (substitution within a class costs 0.5):
- Stops by place: `{p, b}`, `{t, d, ṭ, ṯ, ḏ}`, `{k, g, q, ḱ, ǵ, ḫ, ḥ}`
- Sibilants: `{s, z, š, ṣ, ž}`
- Nasals: `{m, n, ṇ}`
- Liquids: `{l, r}`
- Glides: `{j, w}`

The classes encode mild typological knowledge — that voiced and voiceless
stops at the same place of articulation often correspond across related
languages, that sibilant variants represent close phonetic neighbors,
etc. Crucially, the tables are sized to the **comparison-language
inventory**, not just Linear A's own (small) phoneme set: characters that
only appear on the reference side are grouped with their nearest Linear A
articulatory neighbor so they score a near-miss rather than a full
mismatch. Specifically — the emphatic `ṭ` and the interdentals `ṯ ḏ` (θ/ð)
join the dental stops; the palatovelars `ḱ ǵ` and the velar/pharyngeal
fricatives `ḫ ḥ` (common in Akkadian, Hittite, Hurrian, Ugaritic) join the
velars; the voiced postalveolar `ž` joins the sibilants. The genuinely
"weak" glottal and Egyptian consonants (`ʾ ʿ ꜣ ꜥ`) are deliberately left
unclassed (full mismatch), since they have no clear Linear A correspondent.

Before comparison, reference forms are stripped of pure-notation marks that
have no segmental value on the Linear A side: the reconstruction asterisk
(`*`), PIE laryngeal subscripts (`₁₂₃`), the labialization/aspiration
modifier letters (`ʷ ʰ`), and the combining syllabic ring (`U+0325`, as in
`r̥`). So PIE `*ǵʰésr̥` is compared as `ǵésr`. (On the Linear A side,
`wordToPhonetic` preserves GORILA subscripted signs like `RA₂` and `PA₃`
distinct from plain `RA`/`PA` rather than collapsing them to unattested
plain-series readings.)

None of this is based on a trained model or attested sound correspondences
for Linear A specifically; it is a heuristic.

**Researcher-configurable scheme.** A handful of these groupings are genuine
linguistic judgment calls rather than settled correspondences, so they are
exposed in the Cross-Linguistic module as a *phonetic scheme* the researcher
can change, with defensible defaults pre-selected. The four choices are:
whether the interdentals `ṯ ḏ` join the dental stops, the sibilants, or
neither; whether the pharyngeal `ḥ` joins the velars; whether the voiced
postalveolar `ž` joins the sibilants; and whether the notation marks are
stripped. The core classes (Linear A's own inventory plus the unambiguous
extensions `ṭ ḱ ǵ ḫ` and the full vowel set) are always on and are not
configurable. The active scheme re-ranks results live and is recorded in any
saved finding or exported report, so a ranking remains reproducible. See
`PhoneticScheme` / `buildPhoneticClasses` in
[`src/lib/algorithms.ts`](../src/lib/algorithms.ts).

The reported "match score" in the UI is `(1 - distance) × 100%`.

**Implementation**: [`phoneticDistance`](../src/lib/algorithms.ts).

## Phoneme alignment matrix

The Alignment Matrix view (Cross-Linguistic module) recovers the
phoneme-by-phoneme correspondence between a Linear A word's phonetic form
and each reference-language match. Method:

1. Run the same weighted Levenshtein DP as above, but retain the full
   matrix.
2. Backtrace from `(|a|, |b|)` to `(0, 0)`. At each cell, pick the
   predecessor with minimal cost:
   - Match / substitution → diagonal
   - Insertion (gap in `a`) → left
   - Deletion (gap in `b`) → up
3. Emit an `AlignCell` per step with one of six operations: `match`,
   `sub-vowel`, `sub-class`, `sub-far`, `ins`, `del`.

The UI renders each cell as a small column with the two characters
stacked and a background color encoding the operation.

**Implementation**: [`alignPhonetic`](../src/lib/algorithms.ts).

## Co-occurrence statistics

Rank by PMI, G², Yates-corrected χ² or raw joint count. Probability estimates use two-sided Fisher tests. With V eligible word types, the Bonferroni family contains V × (V − 1) / 2 pairs including pairs with zero joint occurrences. The exploratory observed-only setting restricts the family to pairs seen together before display filters. Display filters do not shrink either family. A warning appears if any expected contingency cell is below five. The detail panel compares the pooled expectation with the sums of expectations within sites and periods. These are descriptive checks. Shared administrative contexts and scribal habits can still violate independence.

Count a multi-sign word once per unit, either a record or a physical group.

- `N` counts units containing any multi-sign word
- `f(a)` counts units containing word `a`
- `f(a, b)` counts units containing both `a` and `b`
- `p(a) = f(a) / N`, `p(b) = f(b) / N`, `p(a, b) = f(a, b) / N`

### Pointwise Mutual Information (PMI)

```
PMI(a, b) = log₂(p(a, b) / (p(a) · p(b)))
```

High PMI means the pair co-occurs much more than chance would predict
given the marginal frequencies. **Best general-purpose collocation
measure** for finding meaningful word associations.

### Log-likelihood ratio (G²)

The Dunning (1993) log-likelihood ratio — the corpus-linguistics standard
collocation statistic — summed over all four cells of the 2×2 contingency
table:

```
G²(a, b) = 2 · Σ O_ij · ln(O_ij / E_ij)     over the four cells i, j

  cells:    O₁₁ = f(a, b)                    E₁₁ = f(a)·f(b) / N
            O₁₂ = f(a) − f(a, b)             E₁₂ = f(a)·(N − f(b)) / N
            O₂₁ = f(b) − f(a, b)             E₂₁ = (N − f(a))·f(b) / N
            O₂₂ = N − f(a) − f(b) + f(a, b)  E₂₂ = (N − f(a))·(N − f(b)) / N
```

Cells with `O_ij = 0` contribute 0 (the `x·ln x → 0` limit). Compared to
PMI, G² is more robust for the sparse, low-count pairs typical of a small
corpus; unlike the single-cell shortcut sometimes used, this full four-cell
form is asymptotically χ²-distributed with 1 degree of freedom. Standard in
corpus linguistics for keyword and collocation extraction.

The same statistic, applied to a frequency-vs-frequency 2×2 table
(item count and remainder in corpus A vs corpus B), backs the **keyness
rankings** elsewhere in the workbench: Diachronic's and Scribes' "rank by
significance" options, Morphology's edge bias (edge slot vs interior
windows), Positional Grammar's position bias (a word's dominant slot vs
the corpus-wide slot baseline), and the N-grams bigram G² column. In all
of these the χ² reference thresholds (3.84 ≈ p<.05, 6.63 ≈ p<.01,
10.83 ≈ p<.001) are shown as guidance, not as formal hypothesis tests —
with hundreds of items per view, treat them as a ranking aid and apply
your own multiple-comparison caution.

### Raw count

`f(a, b)`. Useful as a sanity check but biased toward pairs involving
high-frequency words.

### Chi-squared with Yates correction

The standard test of independence on the 2×2 contingency table:

```
                  has b              no b
   has a    |  f(a, b)         |  f(a) - f(a, b)
   no  a    |  f(b) - f(a, b)  |  N - f(a) - f(b) + f(a, b)
```

With the Yates continuity correction (subtract ½ from the absolute
deviation before squaring, clamped at 0 so a within-half-a-count deviation
yields χ² = 0 rather than a small spurious positive) to reduce
over-rejection at small expected counts:

```
χ² = N · max(0, |a₁₁·a₂₂ - a₁₂·a₂₁| - N/2)² / (f(a) · f(b) · (N - f(a)) · (N - f(b)))
```

The descriptive χ² approximation uses one degree of freedom.
`P(X² ≥ x) = erfc(√(x/2))`. The `erf` is approximated via the
Abramowitz & Stegun 7.1.26 polynomial (accuracy ~1.5 × 10⁻⁷).

### Bonferroni correction

With thousands of pairs being tested at once, raw p-values vastly
overstate significance. The Bonferroni-corrected p multiplies the raw p
by the total number of tests (clamped at 1), controlling the family-wise
error rate — the probability of any false positive across the entire
test family. Enabled by default in the Co-occurrence UI. Conservative
relative to FDR-based methods (Benjamini-Hochberg) but unambiguous and
trivial to compute.

### Fisher's exact (two-sided)

Sums the hypergeometric probabilities of all 2×2 tables with the same
marginals whose probability is ≤ the observed table's:

```
p(k) = C(f(a), k) · C(N - f(a), f(b) - k) / C(N, f(b))
```

For each k in `[max(0, f(a) + f(b) - N), min(f(a), f(b))]`. The
hypergeometric coefficients are computed in log-space using a Lanczos
approximation of the log-gamma function to avoid overflow at large N.

This calculation is used even for sparse tables where a large-sample approximation can be unreliable.

### Min-joint threshold

The module's `min joint count` slider hides pairs with fewer joint observations than the selected threshold.
Higher thresholds give more reliable estimates but fewer pairs.

### Wilson-score PMI confidence interval

Toggling the **95% CI** checkbox displays bounds on each pair's PMI
computed by Wilson-score interval on the joint probability:

```
p̂ = joint / N
denom = 1 + z²/N
center = (p̂ + z²/(2N)) / denom
half   = (z / denom) · √( p̂(1-p̂)/N + z²/(4N²) )
[p_low, p_high] = [center - half, center + half]    (z = 1.96 for 95%)
```

These bounds are propagated into PMI by holding the marginals f(a) and
f(b) fixed:

```
PMI_low  = log₂(p_low  / (p(a) · p(b)))
PMI_high = log₂(p_high / (p(a) · p(b)))
```

The Wilson interval is preferred over the textbook
`p̂ ± z·√(p̂(1-p̂)/n)` because it stays inside [0, 1] and has good
coverage at small joint counts. The PMI lower bound is clamped at −20
(in log₂ space) when the Wilson lower bound on the joint probability
hits zero.

**Implementation**: `chiSquared2x2`, `chiSquaredPValue`, `fishersExact`,
`wilsonInterval`, `pmiInterval` in
[`src/lib/algorithms.ts`](../src/lib/algorithms.ts); UI in
[`src/modules/Cooccurrence.tsx`](../src/modules/Cooccurrence.tsx).

## Scribal Network

The Scribal Network view (the **Scribes › Network** tab) visualizes which
scribes share sign vocabularies via force-directed layout:

1. **Profile** each scribe by their set of distinct signs across all
   their inscriptions (using the normalized sign labels from the sign
   inventory).
2. **Filter** to scribes with ≥ `minCount` inscriptions (default 5) —
   small-sample profiles are too noisy to network.
3. **Pairwise Jaccard** over those scribes' sign vocabularies:
   `J(A, B) = |signs(A) ∩ signs(B)| / |signs(A) ∪ signs(B)|`.
4. **Edge keep-rule**: include the edge if `J ≥ minJaccard` (default 0.35).
5. **Force-directed layout**: same physics as the Co-occurrence Network
   (repulsion + spring attraction along edges + central pull + damping).
   Edge spring strength scales with Jaccard weight.

Node color encodes the scribe's primary find-site; size encodes
inscription count.

**Limitations**:
- Vocabulary similarity is necessary but not sufficient evidence for
  shared scribal identity. Two scribes might share a vocabulary because
  they wrote about the same subjects.
- The Jaccard is over the set of distinct signs, not weighted by
  frequency. For per-sign frequency comparison (the more diagnostic
  view), use the pairwise Scribe Comparison view (**Scribes › Comparison**).

**Implementation**: [`ScribeNetwork.tsx`](../src/modules/ScribeNetwork.tsx).

## Inscription similarity

The Similarity module ranks inscriptions by similarity to a chosen pivot
using **sequence-level Levenshtein** over multi-sign word tokens:

```
similarity = 1 - editDistance(pivot_words, candidate_words) /
             max(|pivot_words|, |candidate_words|, 1)
```

Two modes:

- **Exact tokens**: words match only on identical transliteration.
  `KU-RO ≠ KU-RA`.
- **Consonant skeleton (fuzzy)**: every word is first transformed via the
  consonant-skeleton extractor (vowels stripped from phonetic form), so
  `KU-RO` and `KA-RA` both reduce to `kr` and count as matches. Surfaces
  morphological cousins and lexical families.

The skeleton mode respects the active Sound Shift hypothesis: changing
a sign's reading affects which words reduce to the same skeleton.

Restricted to inscriptions with at least `min words` multi-sign tokens
(default 3) to filter out short fragments where similarity scores are
unstable.

**Implementation**: [`sequenceDistance`](../src/lib/algorithms.ts) and
[`Similarity.tsx`](../src/modules/Similarity.tsx).

## Word parallels

In **Signs & structure → Word parallels**, try HT 9 in the bundled tablet corpus.
Search by ID or spelling, then choose a query. A spelling helps you find the query.
The ranking uses all its eligible words. Open the face links to check the full text.
The two columns show matching forms in transcription order. Gaps between them may
include words or quantities. For example, compare the position of `*324-DI-RA`
relative to `PA-DE` and `*306-TU` on HT 9 and HT 122. Davis and Valério discuss
this exception in [their 2020 study](https://www.academia.edu/44643375/2020_Names_and_designations_of_people_in_Linear_A_A_contextual_study_of_tablets_HT_85_and_117),
p. 28, table 8 and note 18. A shared spelling alone cannot identify a person or a meaning.

- Apply the current corpus scope and the support filter first. Group only faces
  explicitly linked by the bundled concordance. Each imported record stands alone.
  In **Separate faces**, compare individual records, exclude all faces of the query
  object and retain the original object frequencies.
- Keep exact uppercase hyphenated tokens containing a letter or asterisk and
  only A-Z, digits, subscripts ₀ to ₉, asterisks or hyphens. Omit KU-RO, KI-RO,
  KU-RA and PO-TO-KU-RO. Count a form once per unit. Repetitions remain in the
  evidence view. Spelling variants stay distinct. No phonetic substitutions apply.
- For **Rarity-weighted cosine** assign each present form weight ln(N / df).
  N includes all scoped objects of the selected support, even empty ones. df counts
  objects with that form. Sum squared weights on the intersection and divide by
  the product of the two Euclidean lengths. Skip zero norms and nonpositive
  scores. Round to 12 decimal places before ranking.
- **Distinct shared words** scores the intersection size. **Rarest repeated word**
  uses the lowest df greater than one, breaking frequency ties by first occurrence
  in corpus order. All matches for that one form tie.
- The first five positions include every boundary tie. With b better results and
  t equal ones, each tied result receives max(0, min(1, (5 − b) / t)) credit.
  This describes a uniform draw within ties. It is not a probability of relevance.
  **Export study** includes the full positive ranking, eligible candidate IDs,
  masks and raw frequencies. Saved findings reopen the controls.

Click a word to remove it everywhere, including from the vector lengths. Try
removing one shared form, reversing the search and restoring it. For a wider
sensitivity check, the optional table 6 mask replaces the current exclusions
with 26 Workbench strings mapped to the 19 entries in Davis and Valério, including
variants and a possible join. This editorial mapping is explicit in
[`wordParallels.ts`](../src/research/wordParallels.ts). It remains off by default.
Selecting **Restore all** clears every exclusion.

## Interlinear alignment (Compare Inscriptions)

The Compare Inscriptions interlinear view aligns the word sequences of 2–4
inscriptions into a single column-per-tablet table so that shared words sit on
the same row. It uses **progressive multiple-sequence alignment** over word
tokens:

1. Seed the alignment with the first inscription's word sequence (one column
   per position).
2. Add each remaining inscription with a **Needleman–Wunsch** global alignment
   against the current profile. The cell score is `+2` when the incoming word
   equals the position's representative token (its first non-gap word), `0` for
   a substitution (different words sharing a slot), and `−1` per inserted or
   deleted gap. Back-tracing yields a new profile with the inscription folded
   in — matching words share a row, divergences become substitution columns,
   and missing words become gaps (`·`).

Tokens are compared on exact transliteration (including numerals, ideograms,
and the separator `𐄁`), so the alignment surfaces the shared formulaic
backbone of e.g. libation tables while showing where individual tablets depart
from it. A row in which a single token occupies ≥2 columns is flagged as a
match. This is a heuristic visualization — progressive alignment is order- and
repeat-sensitive and not guaranteed globally optimal beyond the pairwise case —
not a claim about textual descent.

**Implementation**: `alignSequences` in
[`compareAlign.ts`](../src/lib/compareAlign.ts).

## Affix candidates (Morphology)

The Morphology module tallies recurring word edges (suffixes/prefixes of
1–3 signs, token-weighted) and scores each candidate three independent
ways:

- **Edge G²** — Dunning's log-likelihood comparing the sequence's rate in
  the edge slot against its rate across all other window positions of the
  same length. A real affix is over-represented at the edge; a sequence
  that merely contains common signs is not. Signed: positive =
  edge-leaning. See the co-occurrence section for the G² formula and the
  thresholds caveat.
- **P, Baayen's productivity index** (Baayen 1992) = hapax types carrying
  the affix / total affix tokens. The logic: an affix still actively
  forming words keeps producing new (once-attested) formations, so its
  hapax share is high; a closed set of fossilized forms scores near zero.
  Caveat: in a corpus where most word types are hapaxes, *every* P runs
  high — the index is meaningful for ranking affixes against each other,
  not against published values from large corpora.
- **Harris successor variety** (Harris 1955), in the "Boundary signals"
  card — the segmentation classic, run over word types. Walking a word
  sign by sign, count how many distinct signs the vocabulary continues
  with after each prefix. Branching is widest at depth 1 and decays, so
  raw variety can't be compared across depths; the card ranks stems by
  variety **relative to the mean branching at their depth**. A stem whose
  continuation count is several times its depth average is a candidate
  morpheme boundary, derived purely from distributional structure — no
  assumptions about affix length or shape. Where successor variety and
  the affix table agree (e.g. a stem branching into exactly the
  high-edge-G² suffixes), two independent methods corroborate one
  segmentation; that agreement, not either number alone, is the finding.

**Implementation**: [`Morphology.tsx`](../src/modules/Morphology.tsx).

## Stem families (heuristic morphological clustering)

The Stem Families module groups multi-sign words that appear to share a
stem and differ only by a *productive* suffix — one attested across many
distinct corpus words. The output is a set of candidate morphological
families, not lemmas in the strict sense, because Linear A's grammar is
unknown.

Algorithm in [`findMorphologicalClusters`](../src/lib/algorithms.ts):

1. **Suffix productivity tally.** For every multi-sign word, generate
   suffixes of length 1 … `maxSuffixLen` signs. Record the set of
   distinct words ending in each suffix.
2. **Productive suffixes.** Keep only suffixes attested across at least
   `minSuffixProductivity` distinct words (default 5).
3. **Stem-suffix links.** For every word `W` and every productive suffix
   `S` it ends with, check whether `W − S` (the prefix part) is itself
   attested as a corpus word. If so, link `W ↔ W − S` in a Union-Find
   data structure. Path compression and union-by-size keep this near
   O(α(N)).
4. **Connected components.** Each component is reported as a "stem
   family." The shortest member (fewest signs) is treated as the
   candidate stem; ties broken by highest attestation count.
5. **Suffix attribution.** For each non-stem member, the difference
   between its sign sequence and the stem's is reported as that member's
   suffix. If the link came transitively and the member doesn't literally
   prefix-extend the stem, the suffix is flagged as `≠` to indicate
   indirect membership.

**What this catches**: pairs like `DA-RU` / `DA-RU-MA` where `-MA` is
attested across many other words, or `KI-NA` / `KI-NA-SI` / `KI-NA-TE`
where multiple productive endings stack on the same stem.

**What this doesn't catch**: morphological pairs where the shorter form
isn't separately attested, or where the suffix is rare. Also doesn't
distinguish inflection from derivation from phonological accident.

**Tuning**:
- `minSuffixProductivity` (default 5): raise for stricter families with
  fewer members but higher confidence.
- `minClusterSize` (default 2): minimum members to report a family.
- `maxSuffixLen` (default 2): in signs. Higher allows multi-sign
  suffixes like `-RA-NA`.

**Compared to Root Cognates**: Root Cognates groups by vowel-stripped
consonant skeleton (very fuzzy, language-agnostic). Stem Families
requires both the stem and the suffix to be empirically attested in the
corpus, so it has fewer false positives at the cost of missing pairs
where the shorter stem doesn't appear standalone.

## Consonant-skeleton roots

The Root Cognates module groups words by their consonant skeleton —
their phonetic form with all vowels removed:

```
root("KU-RO") = "kr"
root("KA-RA-NA") = "krn"
```

Skeletons of length ≥2 are retained; shorter ones discard too many words
to be useful. Words sharing a skeleton (≥2 distinct words per root) form
a candidate "morphological family."

**Caveats**:
- Skeleton-collision rates are high for short words; many "families" are
  coincidental.
- The method assumes the linguistic root is consonantal (a reasonable
  prior for Semitic and Indo-European languages, but not universal).

**Implementation**: [`extractRoot`](../src/lib/algorithms.ts).

## Sign pattern matching (wildcards)

The Sign Patterns module (and the `word contains pattern` field in Query
Builder) implements a small wildcard matcher over normalized sign sequences.
Patterns are tokenized on `-` like regular Linear A transliterations, with
two reserved tokens:

- `*` — matches exactly one sign of any identity.
- `**` — matches zero or more signs (greedy, with backtracking).

Examples:

```
KU-*-RO       matches three-sign words starting KU- and ending -RO
JA-**         matches any word starting with JA (length ≥ 1)
**-RO-**      matches any word containing RO at any position
**            matches every multi-sign word in the corpus
```

The matcher is a hand-rolled recursive descent (no regex compilation) so
the algorithmic cost stays predictable: `O(|word| × |pattern|)` worst-case
per match, with the `**` branch using prefix-length enumeration bounded by
remaining word length to avoid runaway recursion.

Sign labels on both sides are normalized through the same
`normalizeSignLabel` helper used elsewhere (`RA₂` → `RA2`,
case-insensitive on alphabetic portions) so patterns written in any
casing or with Unicode subscripts still match the canonical store.

**Implementation**: [`signPattern.ts`](../src/lib/signPattern.ts).

## Sequence pattern tokenization

The Sequence Patterns module tokenizes each inscription into a sequence
of structural types:

| Token | Type | Meaning |
|-------|------|---------|
| `W` | word | Syllabic word (other than markers, numerals, or ideograms) |
| `N` | number | Aegean numeral or fraction (`isValueToken`) |
| `T` | total | Total or grand-total marker (`KU-RO`, `KU-RA`, `PO-TO-KU-RO`) |
| `D` | deficit | Deficit marker (`KI-RO`) |
| `I` | ideogram | Any commodity logogram or undeciphered logogram from the catalog |
| `S` | separator | The Linear A separator `𐄁` |

It then extracts all contiguous sub-sequences of length 2–6 (default
minimum count 3, adjustable down to 2) so recurring administrative
templates surface without committing to specific lexical items.

## Tablet structure classification

The Tablet Structure module assigns each inscription to one of five
heuristic categories (implemented in `heuristicCategory` in
[`src/lib/corpusExport.ts`](../src/lib/corpusExport.ts)):

| Category | Trigger |
|---|---|
| **Accounting** | Contains a total marker (`KU-RO`, `KU-RA`, `PO-TO-KU-RO`), OR contains numerals/fractions AND more than 2 multi-sign words |
| **Libation** | Contains any of the 14 recognized libation-formula words in [`src/data/libation.ts`](../src/data/libation.ts) (e.g. `A-TA-I-*301-WA-JA`, `JA-SA-SA-RA-ME`, `A-DI-KI-TE`, `A-DI-KI-TE-TE`, `JA-DI-KI-TE-TE-DU-PU₂-RE`, `U-NA-KA-NA-SI`, `I-PI-NA-MA`) |
| **Lists** | More than 3 separator marks (`𐄁`) and no numerals |
| **Text / Other** | More than 4 multi-sign words and no numerals (and not libation) |
| **Unclassified** | Anything else (typically short or ambiguous) |

These are pragmatic heuristics, not a trained classifier. Edge cases:
inscriptions with both accounting and libation features get classified as
accounting (total markers and numerals are checked first). Misclassifications are expected.

## Accounting & metrology (total verification)

The Accounting module parses numeric values out of the token stream and
checks tablet arithmetic.

**Numeral parsing** ([`src/lib/numerals.ts`](../src/lib/numerals.ts)):
the upstream transcription already renders Linear A decimal numerals as
ordinary integers (`197`) and the metrological fractions as Unicode
built-up fractions — superscript numerator + U+2044 fraction slash +
subscript denominator, e.g. `³⁄₄`. `parseValue` handles integers,
built-up fractions (mapping super/subscript digit ranges), ASCII
fractions (`13/20`), approximate readings (`≈ ¹⁄₆`), and a fallback
table of precomposed vulgar fractions (½ ¼ ¾ …). A line's quantity is the
sum of its numeric tokens, so an integer followed by a fraction token
(`5`, `³⁄₄`) naturally combines to 5.75.

**Line roles**: each physical line of the tablet (from the `lines`
field in the corpus) is tagged as `header` (no number), `item`,
`total` (contains `KU-RO` or `KU-RA`), `grand-total` (`PO-TO-KU-RO`), or
`deficit` (`KI-RO`). These markers are among the most secure lexical
identifications in Linear A scholarship.

**Balance check**: walking the lines top to bottom, item-line values
accumulate into a running sum; when a total line carrying a readable
numeral is reached, the running sum is compared against the total's stated
value and the running sum resets (damaged total lines with no readable
numeral reset the section without emitting a spurious zero comparison).
Deficit (`KI-RO`) and header lines are excluded. A tablet "balances" when
computed sum equals stated total within 1e-6.

**Caveats**: section boundaries are heuristic (reset at each total), so
tablets with interleaved sub-totals, multi-column layouts, or damaged
readings may not parse cleanly — the itemized view exposes the parse for
inspection. Discrepancies are not necessarily tool errors: many are
genuine scribal mistakes or reflect unresolved questions about the
fraction system.

## Lexical statistics

The Lexical Statistics module reports standard vocabulary measures over the
multi-sign words:

- **Type–token ratio** = distinct words / total word occurrences. Raw TTR
  shrinks mechanically as a corpus grows, so it is only comparable between
  same-sized slices.
- **MATTR** (moving-average TTR, Covington & McFall 2010) = the mean TTR
  over every sliding 100-token window of the corpus-order word stream.
  Window-based, so differently sized slices are comparable. Not shown when
  a slice has fewer than 100 word tokens.
- **Yule's K** = 10⁴·(Σ m²·V(m) − N)/N² over the frequency spectrum —
  repeat-rate of vocabulary, largely size-insensitive.
- **Herdan's C** = log V / log N, the classic size-robust richness constant.
- **Frequency spectrum** = for each frequency *n*, the number of words
  occurring exactly *n* times. The *n*=1 value is the hapax legomena count.
- **Chao1 vocabulary estimate** = S_obs + F₁²/(2F₂), where F₁/F₂ are the
  hapax and dis legomena counts (bias-corrected form when F₂ = 0), with
  Chao's (1987) variance and the standard log-normal 95% interval. This
  estimates how many word types the *whole* vocabulary had, given how many
  rare types the sample contains. It is a **lower bound**, and with 83.9%
  of multi-sign word types (835 of 995) attested once, the unseen mass is
  large — read it as "at least", not "about".
- **Zipf rank–frequency curve**: words ranked by descending frequency on
  log₁₀–log₁₀ axes, with a dashed ideal-Zipf reference (frequency ∝
  1/rank). A **Zipf–Mandelbrot** model p(r) ∝ 1/(r+β)^s, normalized over
  the attested ranks, is fitted by maximum likelihood (grid search with
  two refinement passes) and drawn over the data. Goodness of fit is
  reported two ways: the one-sample **Kolmogorov–Smirnov statistic** D
  (the largest gap between empirical and fitted cumulative token shares;
  smaller is closer — no p-value is attached, since the parameters were
  estimated from the same data) and log-space R² for visual continuity
  with the chart.
- **Vocabulary growth curve**: distinct types as tokens accumulate in
  corpus document order, against an every-token-new diagonal. A
  **permutation envelope** (min/max band over 30 seeded reshuffles of
  inscription order) shows how much of the curve's shape is just document
  order: a curve hugging the band's edge means the publication order
  groups vocabulary (sites are published together in GORILA numbering). A
  **Heaps' law** fit V(N) = k·N^β (least squares in log–log space) is
  drawn over the curve; β < 1 is ordinary sublinear vocabulary growth.

Caveats that apply to all of these: the corpus is small and administrative,
so a high hapax fraction is expected (proper names, place names) and does
not by itself indicate non-linguistic structure; richness estimators
assume tokens are sampled independently, which whole-document corpora
violate; and every number here describes the *attested* corpus — a few
hundred tablets from a handful of sites — not Minoan writing as a whole.

**Implementation**: [`LexicalStats.tsx`](../src/modules/LexicalStats.tsx),
[`lexstats.ts`](../src/lib/lexstats.ts) (estimators, unit-tested).

## Word frequency: dispersion and keyness

The Word Frequency table pairs each word's raw count with two
distribution-aware measures:

- **Gries' DP** (deviation of proportions; Gries 2008):

  ```
  DP = ½ · Σᵢ | vᵢ − sᵢ |
  ```

  where sᵢ is find-site i's share of all word tokens and vᵢ is the share
  of this word's tokens found there. DP = 0 means the word is spread
  exactly as the site sizes predict; values near 1 mean it is concentrated
  in one small place. Frequency and dispersion together separate
  corpus-wide vocabulary (KU-RO: frequent, low DP) from local or scribal
  idiosyncrasies (frequent, high DP). With Haghia Triada contributing the
  majority of all tokens, most words have moderately high DP by
  construction — compare DP between words, not against an absolute scale.
- **Keyness G²** (only while a Scope is active): Dunning's log-likelihood
  on the scope-vs-rest 2×2 table, signed by direction (positive =
  over-represented in the scope). See the co-occurrence section for the
  formula and the thresholds caveat.

**Implementation**: [`WordFrequency.tsx`](../src/modules/WordFrequency.tsx),
`griesDP` in [`algorithms.ts`](../src/lib/algorithms.ts) (unit-tested).

## Sign transitions (graphotactics)

The Sign Transitions module builds a first-order transition model over the
signs of multi-sign words. For each word (split into normalized sign
labels) and each adjacent pair `a → b`, the transition count is incremented
by the word's attestation count — so the model reflects token frequency,
not just type frequency. Word-initial and word-final sign tallies are kept
alongside, and example words are recorded per transition.

Reported statistics:
- **Attested transitions**: distinct ordered `a → b` pairs that occur.
- **Matrix density**: attested transitions / signs², i.e. the fraction of
  the full transition space that is actually used. Linear A's is low —
  most sign pairs never occur adjacently, which is itself a structural
  signal (syllable-shape constraints, edge-restricted signs).

The heatmap shows the top signs by frequency with log-scaled cell shading;
the inspector gives the full ranked outgoing/incoming distributions for any
sign. This is graphotactics (sign-sequence structure) rather than
phonotactics, since the phonetic values of many signs are unknown.

### Entropy of the sign system

The module also reports Shannon entropies of the word-internal sign
stream, in bits:

- **H(sign)** — uncertainty of a sign drawn from the stream with no
  context. 2^H is an "effective inventory": how many equally likely signs
  would produce the same uncertainty.
- **H(next | prev)** — what remains once the preceding sign is known,
  computed as H(pair) − H(prev) over the bigram table.
- **Mutual information** I = H(next) − H(next | prev), the bits adjacent
  signs share — a single-number summary of graphotactic strength.
- **Unigram redundancy** = 1 − H(sign)/log₂K.

All entropies use the **Miller–Madow** bias correction (+ (K−1)/(2N·ln 2)
bits): the plug-in estimator systematically underestimates entropy in
small samples because unseen categories contribute nothing. Even after
correction, the conditional entropy remains an underestimate — most of
the sign-pair space is unattested in a corpus this size.

A 95% interval is shown for **H(sign) only**, from a seeded **bootstrap**
(200 multinomial resamples of the token counts). Two caveats apply. First,
the resampling treats tokens as independent draws while real tokens repeat
in whole words, so even that interval is optimistic. Second, the
conditional entropy deliberately omits an interval: with the large
majority of attested sign pairs occurring exactly once, every resample
drops a substantial share of the categories, biasing every resampled
estimate below the point estimate so the percentile interval does not
bracket the point estimate at all. (A Bayesian estimator such as NSB would
address this, and is out of scope for a client-side workbench.) Use these
numbers comparatively — between scopes, sites, or against another script —
rather than as absolute constants of "the Minoan language".

**Implementation**: [`SignTransitions.tsx`](../src/modules/SignTransitions.tsx),
[`lexstats.ts`](../src/lib/lexstats.ts) (entropy estimators, unit-tested).

### Graphotactic surprisal

The "Improbable words" list (and the *graphotactics* badge in the word
detail) scores every multi-sign word under a first-order sign-bigram
model with word-boundary markers (`^ → p₁ → … → pₙ → $`), token-weighted
and **Witten–Bell smoothed** (the interpolation weight for the backoff
distribution is the number of distinct continuations a context has — no
tuned hyperparameter). A word's score is its mean −log₂ probability per
transition, in bits.

Scoring is **leave-one-out**: a word's own token count is subtracted from
every count (including the continuation-type tally when it was a
transition's sole carrier) before its probability is computed. Without
this, a hapax built from one-off transitions validates itself and scores
as ordinary; with it, the word is scored against what the *rest* of the
corpus writes.

The model trains and scores **lexical words only**: hyphen-joined
logogram chains, ligature compounds (`+`), bracketed damage, commodity
heads, and the GORILA *400+ vessel/fraction series are filtered out
(`isLexicalWord`), because such tokens are trivially "improbable" and
would bury the linguistically interesting candidates.

Interpretation: high surprisal flags a sign *sequence* the corpus rarely
or never produces elsewhere. That is consistent with a loanword or
foreign name, but equally with a scribal error, a damaged or uncertain
reading inherited from the source transcription, or a rare native
combination — the model cannot distinguish these, and uses neither
phonetic values nor meaning. Treat it as a reading list, not a
classifier.

**Implementation**: [`surprisal.ts`](../src/lib/surprisal.ts)
(unit-tested), surfaced in
[`SignTransitions.tsx`](../src/modules/SignTransitions.tsx) and the word
detail modal.

## Linear A vs Linear B sign frequencies

The Sign Inventory's comparison card asks: do the two scripts use the
signary they share in the same proportions?

**Data.** The Linear B side is the DAMOS corpus (Aurora, F. 2015, *DAMOS:
Database of Mycenaean at Oslo*, *Procedia - Social and Behavioral Sciences*
198: 21–31; damos.hf.uio.no — the most complete edition of the Mycenaean
corpus), via the `damos-corpus.json` dataset
published with pyaegean (~5,900 documents). DAMOS is licensed **CC
BY-NC-SA 4.0**, so the workbench never bundles it: the researcher
downloads the file and loads it locally (or passes `--damos` via
`aegean workbench`), and only the ~50-value aggregate (sign counts and
totals, under a kilobyte) is cached in the browser. Cite DAMOS in
published work.

**Counting.** Both sides count sign tokens inside multi-sign WORD tokens
only — logograms, numerals, ligatures, and single-sign tokens are
excluded, and on the Linear B side editorial brackets and
uncertainty underdots are stripped rather than dropped (DAMOS marks
uncertainty densely; excluding every dotted sign would bias against worn
tablets). Rates are per 1,000 sign tokens. The displayed divergence is
the log₂ ratio of add-half-smoothed rates; a single **Spearman rank
correlation** over the shared values summarizes overall agreement. No
significance statistic is attached — with ~4.5k tokens against ~45k,
nearly every difference is formally "significant"; the effect size is
the information.

**Interpretation.** Signs are matched by their conventional phonetic
value, i.e. by the graphic identification of AB signs between the scripts
— which is also what frequency divergence probes. A strongly divergent
sign is therefore ambiguous between "same sign, different language behind
it" and "the value assignment differs for Linear A"; the table cannot
distinguish the two. Divergence also reflects corpus differences alone:
scale (~10×), period, sites, and administrative genre all differ. Read the
table as a ranked list of signs whose Linear A behavior differs most from
their Linear B counterparts — several of the strongest divergences (o, to,
ko over-used in Linear B) transparently reflect Greek function words and
Greek toponyms.

**Implementation**: [`linearB.ts`](../src/lib/linearB.ts) (parser, join,
Spearman — unit-tested), card in
[`SignInventory.tsx`](../src/modules/SignInventory.tsx).

## Multivariate exploration (CA, dendrograms, communities)

Three structure-finding tools share
[`multivariate.ts`](../src/lib/multivariate.ts) (unit-tested) and report
explicit diagnostics alongside each display:

- **Correspondence analysis** (Commodity Catalog): classic CA of the
  site/hand/period × commodity contingency table — SVD of the
  standardized residuals (computed by deterministic power iteration with
  deflation; the tables are tens × tens), keeping two axes whose
  **inertia shares** are printed in the title. Rows and columns share a
  plane: a row lies in the direction of the commodities it over-records
  relative to the average profile. Rows under 12 commodity tokens are
  dropped — CA happily assigns confident-looking coordinates to
  near-empty rows, which is how these biplots usually lie. CA is
  descriptive: it optimizes a picture of THIS table, and the axes have no
  meaning beyond it.
- **Dendrograms with bootstrap support** (Site Distribution, Scribes):
  average-linkage (UPGMA) clustering of word-count profiles under cosine
  distance, with **bootstrap support** at every internal node — the share
  of 100 seeded feature-resampled replicates in which exactly that member
  set reappears. A dendrogram always produces a tree, however random the
  data; the support values are what separate findings from arrangement
  (nodes under 50% render dimmed). Thin rows (sites < 30, hands < 20 word
  tokens) are excluded rather than placed at random. Clustering by shared
  vocabulary is a statement about administrative content, not letterforms.
- **Communities** (Network graph): weighted label propagation (Raghavan
  et al. 2007) over the displayed PMI graph, with seeded visit order and
  deterministic tie-breaks so colors are stable across reloads. Label
  propagation has no resolution parameter and is fast, but the partition
  depends on the Top-N/min-joint display filters — change the filters and
  the communities legitimately change. Read the coloring as exploratory
  grouping (formulaic and topical clusters), not as a fixed taxonomy of
  the vocabulary.

## Scribe sign-frequency comparison

The Scribe Comparison view (the **Scribes › Comparison** tab) profiles each
scribe's sign-usage frequencies and supports pairwise comparison. The output is a
quantitative proxy for paleography — useful for surfacing candidate
scribal-style relationships — but does **not** analyze sign shape (the
SigLA project owns that territory; the workbench links out to it per inscription).

For each scribe S:

1. Collect all multi-sign words across S's inscriptions.
2. Tokenize each word into individual signs, normalized to SigLA-style
   labels (e.g. `RA₂` → `RA2`).
3. Tally per-sign occurrence counts: `signCounts[S][sign] = ...` and the
   total sign-token count `T[S]`.

For pairwise comparison between scribe A and either another scribe B or
the corpus-wide baseline, two measures are reported:

- **Jaccard overlap** of sign vocabularies: `|signs(A) ∩ signs(B)| / |signs(A) ∪ signs(B)|`.
  Captures whether the two scribes drew on the same sign repertoire at all.
- **Per-sign log-ratio of relative frequencies** with add-one smoothing:

  ```
  f̃(sign | X) = (count(sign, X) + 1) / (T[X] + |V|) · 1000
  log-ratio(sign) = log₂(f̃(sign | A) / f̃(sign | B))
  ```

  where `|V|` is the size of the union vocabulary. Smoothing avoids
  log-of-zero blowups when one scribe never uses a given sign. The
  "Most distinctive signs" view ranks by `|log-ratio|`.

The result distinguishes signs A *over-uses* (positive log-ratio,
green) from signs A *under-uses* (negative log-ratio, amber) relative
to the comparison side.

**Limitations**:
- Frequency similarity is necessary but not sufficient evidence for
  shared scribal identity or training — two scribes might share a
  vocabulary because they wrote about the same subjects.
- Small-sample scribes (≤ 2–3 inscriptions) have unstable profiles. The
  module reports raw counts in the bar tooltips so you can spot when
  the apparent divergence is driven by a single inscription.
- This is **not** sign-shape paleography. For per-scribe drawings of
  variant sign forms, follow the `Paleography ↗` link to SigLA.

**Implementation**: [`ScribeComparison.tsx`](../src/modules/ScribeComparison.tsx).

## Site distribution (Jaccard)

The Site Distribution view (the **Geography › Site distribution** tab) computes
pairwise Jaccard similarity over the multi-sign-word vocabulary of the top 10
sites:

```
J(A, B) = |words(A) ∩ words(B)| / |words(A) ∪ words(B)|
```

High Jaccard means two sites share most of their vocabulary; low Jaccard
means the vocabularies are largely disjoint. Useful for spotting
administrative networks vs. peripheral local traditions.

## Commentary archive index

The Commentary Browser module reads from a slim search index built at
`npm run commentary:index` time by
[`scripts/build-commentary-index.mjs`](../scripts/build-commentary-index.mjs).
The script walks every `*.html` file in
`public/upstream/commentary/` (1,694 docs in the current bundle —
Younger's pre-2024 KU-era archive mirrored via mwenge/lineara.xyz),
parses each filename into a structured id, strips the HTML to plain text,
and emits a single `public/corpus/commentary-index.json` (~558 KB).

Filename parser:

```
[site code: 2–4 uppercase letters][optional type code: Uppercase+lowercase][num]
e.g. HTWa1001 → { site: "HT", type: "Wa", num: 1001 }
     ARKHZc8  → { site: "ARKH", type: "Zc", num: 8 }
     HT1      → { site: "HT", type: null, num: 1 }
```

The parser is careful about a wrinkle: a greedy `/^[A-Z]+/` would swallow
the type marker's first letter (HTWa → "HTW"), so it peels back one
uppercase letter when the next char is lowercase. Misc files with no
leading uppercase (e.g. `16.html`, `2.html`) bucket under site `?`.

Text extraction is regex-based tag-stripping (no HTML parser dependency)
plus a handful of entity decodes (`&nbsp;`, `&amp;`, etc.) and whitespace
collapse, capped at 4,000 chars per doc. The total indexed text is
~410 KB across all 1,694 docs, well within the bundle budget.

Full-text search at runtime is a straightforward substring count of the
query against each doc's lowercased text — matches are ranked by hit
count, no inverted index or stemming. The cost stays acceptable because
the index loads once and stays in memory; even un-optimized,
`indexOf`-based search across 1,694 short strings completes in single-digit
milliseconds on modern hardware.

This is a **data presentation surface**, not an analytical method — the
algorithm content is in the parser and the in-memory search, both of which
are intentionally simple.

## Comparison wordlist provenance

The nine reference-language wordlists in
[`src/data/languages.ts`](../src/data/languages.ts) are **editorial
collections** (≈ 340 entries total) of common, well-attested vocabulary
compiled from standard introductory grammars and dictionaries. They cover
religion, administration, kinship, body parts, agriculture, vessels,
commodities, animals, numbers, basic verbs, and toponyms. They are not
exhaustive and have **not been peer-reviewed by specialists** in each
language — treat matches as illustrative leads, not evidence.

**Mycenaean Greek (Linear B) is the best-calibrated set.** Because the
workbench reads Linear A using Linear B sign values, a Linear A phonetic
form and a Mycenaean Greek word are expressed in the *same* syllabic
values — so their comparison is genuinely apples-to-apples, unlike the
others where the phonetic systems differ. Mycenaean entries are stored in
the conventional hyphenated transliteration (`wa-na-ka`); the comparison
key strips the hyphens to match the Linear A side (`wanaka`), exactly as
`wordToPhonetic` concatenates Linear A syllables.

Sources consulted:

- **Mycenaean Greek (Linear B)**: Ventris & Chadwick, *Documents in
  Mycenaean Greek* (2nd ed., 1973); Aura Jorro, *Diccionario Micénico*.
- **Akkadian**: Huehnergard, *A Grammar of Akkadian* (3rd ed., 2011); CAD.
- **Hittite**: Hoffner & Melchert, *A Grammar of the Hittite Language* (2008).
- **Luwian**: Melchert, *The Luwians* (2003); CLL.
- **Hurrian**: Wegner, *Einführung in die hurritische Sprache* (2007).
- **Ugaritic**: Bordreuil & Pardee, *A Manual of Ugaritic* (2009); DULAT.
- **Pre-Greek**: Beekes, *Etymological Dictionary of Greek* (2010);
  Furnée, *Die wichtigsten konsonantischen Erscheinungen des
  Vorgriechischen* (1972).
- **Proto-Indo-European**: Fortson, *Indo-European Language and Culture*
  (2nd ed., 2010); LIV², NIL.
- **Egyptian**: Allen, *Middle Egyptian* (3rd ed., 2014); Faulkner,
  *Concise Dictionary of Middle Egyptian* (1962).

The Wordlist Manager module supports uploading custom wordlists in JSON
or CSV format for ad-hoc comparison against any reference vocabulary.

## Known limitations

- **Sign imagery.** Unicode glyphs are idealized. The [Evidence Lab](EVIDENCE.md) provides manual image registration and experimental shape comparison. Consult [SigLA](https://sigla.phis.me) and primary editions for paleographic evidence.
- **No lemmatization.** Linear A is undeciphered so true lemmas are
  unknown; the workbench approximates with consonant-skeleton families.
  This conflates true cognates with phonological collisions.
- **Comparison wordlists are illustrative.** See the provenance note
  above; the lists are not authoritative editions.
- **Phonetic distance is heuristic.** The weights encode general
  typological intuitions, not validated sound correspondences for any
  specific language family pairing.
- **Sign mapping reflects clean alignments only.** Inscriptions whose
  sign count cannot be reconciled with their glyph stream don't contribute
  to the mapping (236 of 1,721 currently do), even though all are
  searchable and analyzable elsewhere in the workbench.
- **Statistical significance** depends on the units, sample and search family. Co-occurrence uses two-sided Fisher tests with optional Bonferroni correction. Wilson intervals on PMI remain approximate.
- **Numeral parsing is partial.** The Accounting & Metrology module parses
  decimal integers and the metrological fractions (including
  editorially-approximate `≈` readings, taken at the editor's value) and verifies
  KU-RO / PO-TO-KU-RO sums (see that section). Rarer or compound fraction
  signs and damaged numerals may not parse; the sequence-pattern tokenizer
  still treats numerals as opaque `N` symbols.
- **Linear B is a comparison wordlist, not a loaded corpus.** Mycenaean
  Greek is included as a reference language for the comparator, but the
  workbench does not load the full Linear B tablet corpus (see DAMOS for
  that); the tool stays focused on Linear A.

If any of these limitations is a blocker for your research, please open
an issue — most are addressable with focused work.
