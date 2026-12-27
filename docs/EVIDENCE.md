# Using the Evidence Lab

Open **Research → Evidence Lab**. Start with one question for which a wrong answer would change your mind. Record the edition, units, split, endpoints, comparison set and seed before exploring the results. Keep a separate sample for the final test.

## Follow one record

Select HT86a. Inspect its lines and compare the record with HT86b. They belong to one provisional physical unit. When one face is the test case, neither face should be in training. Run the same experiment with a site or a scribal hand held out. If the sample becomes too small, record that outcome. Unassigned hands cannot support claims about individual scribes.

The edition in [the manifest](../public/corpus/manifest.json) has 1,721 records. The [concordance](../src/research/concordance.json) groups 203 face identifiers, giving 1,615 provisional units. Grouping does not establish a physical join. The bundled links do not apply to imported editions. In particular, repeated or related administrative formulae can still cross a split.

The tablet comparison with [SigLA](https://sigla.phis.me/kind/Tablet/) on 27 December 2026 found 413 exact matches among 452 catalogue labels after removing spaces. The concordance gives the disposition of every other label. Seven Thera identifiers remain open and candidate aliases are excluded from automatic joins. The 43 Zakros support changes based on direct matches are distinct from the HM 1630 correction to ZA17 based on GORILA III 188–189. Its traditional catalogue site is retained and provenance is uncertain. Check the [published corpus](https://editions.efa.gr/?id=1050&r=publication) and [supplement](https://www.cnr.it/en/news/13529/a-major-addition-to-the-linear-a-corpus) before adding records. Respect the rights attached to drawings and photographs.

## Inspect the signs

1. Select a plate and a position. Line, token and sign numbers start at one. Count dividers when numbering source tokens. A transliterated position needs to be registered by hand on the photograph.
2. Drag a rectangle or review a connected component suggested by Otsu thresholding. Inspect the edges under several lighting directions when using a local uncompressed PTM 1.2 LRGB file. The viewer accepts up to 16 megapixels. Directional lighting can accentuate cracks.
3. Supply a reading, source or reviewer, variant, rationale and subjective probability. Keep alternatives. Save the proposal and **Export reviews**. Normalized coordinates and derived features travel with the review. Keep the original image and its credit separately.
4. Compare examples from different objects. The descriptor contains eight gradient orientation bins in each of nine cells. Cosine similarity and exploratory clusters are sensitive to framing, scale, erosion and illumination. Verify the strongest mismatches manually.

For ranking, the lab combines a supplied prior, a neighboring-sign score and an exponential weight on visual similarity. It excludes the query object and takes at most one prototype per other object for a reading. Check the result with visual weight zero. A high relative score can result from an incomplete list of alternatives. No visual classifier has been validated against expert annotations for the whole corpus.

## Test structure before assigning sounds

- **Paradigms** searches for pairs of stems sharing two initial or final sign sequences. Choose one or two signs. Check proposed missing cells in the withheld material. The shuffled runs compare the strongest competing pattern in each draw. Trying several widths, splits or filters creates additional tests.
- **Reading models** estimates sign preferences on both sides of a hidden position. Check the actual held-out signs, including mistakes and unseen signs. Explore candidate boundaries on short undivided sequences. A frequent formula can predict a sign even when the linguistic interpretation is unknown.
- **Ledgers** sums positive quantity lines before revealing their labels. Start with the prefix rule and exclude uncertain quantities. Sliding windows test more possibilities. Preserve the full denominator, failed equations and object identifiers. Require a proposed fraction to satisfy independent accounts. The optional noisy-equation model assumes a discrete prior and independent errors. A missing quantity is conditional on the chosen equation and its completeness.
- **Co-occurrence** uses two-sided Fisher tests over presence in the selected units. In the bundled edition, at least three joint observations and a Bonferroni cutoff below 0.05 retain four pairs by record and two by grouped object. Examine the site and context breakdown before attributing a pattern to language.

See [Davis on Linear A morphology](https://www.cambridge.org/core/books/undeciphered-aegean-scripts/linear-a-morphology/7E1FCC59D897E6D04129FFEA0B3CA342) and [Corazza and colleagues on fractions](https://www.sciencedirect.com/science/article/pii/S0305440320301357) for scholarly context. The Workbench experiments are independent implementations.

## Test a comparative claim

The known-script control replaces signs with opaque identifiers, holds out every fifth shuffled word and estimates alignments from paired readings. Compare sign and entire-word recovery with the majority and shuffled controls. Read the error list. These paired examples give the model more information than researchers have for Linear A. They cannot demonstrate unassisted decipherment.

The supplied comparative wordlists are illustrative. With the conventional map, 316 of 995 distinct hyphenated forms have unresolved signs. Of the other 679, **677** match at distance 0.55 or below in the pooled reference search, but only **three** are exact. A broad search can make loose matches very easy. Run the seeded mapping permutations and inspect all thresholds, the empirical tail counts and the coverage. The permutation preserves the vowel and onset structure of the map. It does not capture every source of selection bias.

For a specific proposal, use cited pairs with explicit language, meaning, morphology, date and borrowing assumptions. Keep related forms together. Inspect alignments and held-out failures. Record excluded rows and every hypothesis tried. Consult [Luo, Cao and Barzilay](https://aclanthology.org/P19-1303/) for background on alignment-based decipherment. Similarity alone establishes neither kinship nor translation.

## Keep a reproducible copy

Download a full backup before changing editions. Previous untagged work is associated with the built-in workspace. Keep a separate copy of older work on imported editions. Export before reloading if a conflict or storage error appears. Browser storage can be cleared. Treat unpublished readings, image metadata and notes in exports as sensitive.

For a fresh SQLite study, use the matching [PyAegean research tools](https://github.com/ryanpavlicek/pyaegean/blob/main/docs/linear-a-research.md) from source. In that checkout run the following commands, substituting the exported filename and fresh output paths.

```sh
python -m pip install -e '.[research]'
python -m aegean.research --review review.json --database study.sqlite --out study.json
```

The extra supplies the optional CP-SAT solver. The base study uses the Python standard library. The study is separate from the bundled corpus. Compare the parity digest in each edition before reusing a position or joining two studies.

## Data credits

[Linear B](../public/controls/linearb.json) contains 149 entries, 147 suitable for this control. The lexical subset is © Wiktionary contributors via Kaikki and PyAegean, distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with editorial readings. [Cypriot](../public/controls/cypriot.json) contains 52 entries with editions and credits per record, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) or public domain as indicated. We selected and repackaged the lexica and readings from [PyAegean at 6834162](https://github.com/ryanpavlicek/pyaegean/tree/6834162799a315c4cba6a6f9c761770ba5a25619/src/aegean/data/bundled). These data retain their own terms separately from the software.

## Account tests

The original API balance is preserved as a baseline. The new tests read the scoped faces in corpus order. A scope missing a face gives an incomplete roll-up. Each labelled KU-RO, KU-RA or PO-TO-KU-RO position is masked during prediction. This tests amount recovery conditional on a candidate total position. See Ledgers for an operator-blind screen. A standalone KI-RO may delimit a section. Commodity matching uses explicit labels or the last nonnumeric commodity heading on that face. Mixed comparisons are flagged. Approximation and erasure switches change the assumptions. A residual is the stated amount less the prediction. It is only a possible missing quantity. Unknown nonnumeric entries can make even an exact balance spurious.

On HT122, 31 + 1 + 65 gives 97 while both underlying subtotals still fail the section test. For HT127b, 156 plus later entries gives 292 or 278, depending on the erased 14 (Younger, HT 127). Both objects are development cases. Five prespecified rules compete in leave-one-object and leave-one-site-out folds. Scoring counts abstentions against success. The separate permutation test restricts itself to one scorable target per object, matched on site, up to three versus more inputs and observed commodity mixing. It corrects over the five rules, conditional on one fixed scope and set of options. Retrospective reuse and changing filters preclude confirmatory significance claims.

For shared fractions, start from the scoped conventional values. Check each equation against the image and remove incomplete sections. Identical printed values can represent different signs. Give them distinct variable names when warranted. The joint posterior enumerates all assignments with equal prior probability. An object contributes 1 − error when every equation agrees and error otherwise. Withheld mass measures compatibility. The PyAegean equivalent accepts signed coefficients and exact rational targets in `shared_fractions`.

## Inference

Use positive prior weights and one likelihood column per independent evidence group. Two transcriptions copied from the same edition are one source. Saved competing proposals are editable starting points. A subjective probability may already incorporate priors or context. Replace it with a justified likelihood before use. The model multiplies the prior by the group likelihoods, normalizes in log space and repeats the analysis with each group omitted. Its credible set and entropy are conditional on the supplied alternatives. The starter example uses invented weights.

The graph projects forms through the lines on which they occur. Following another form traverses one such link. An object's contribution is capped at one per endpoint. Whole-object expectations are calculated separately within sites and periods. Neither a name candidate nor a co-occurrence establishes a personal identity, place, argument role or translation. Context weights average the object counts over the reading posterior. Do not use those contexts again as independent support.

The segmenter considers a prefix or suffix no longer than half the word. Each part must occur with at least two distinct partners. A proposed segmentation costs two references plus each segment's sign length divided by its number of possible partners. The unsplit form costs its length plus one. This is a compression heuristic. Thirty-nine permutations preserve sign frequencies and word lengths. Discovery excludes the selected fold. Recombinable held-out types count coverage, with no claim about linguistic validity or precision.

## Palaeography and independent reading

Under **Sign images**, mark the actual occurrence and enter the source. Local PNG, WebP, JPEG and LRGB PTM inputs stay in your session. A 64 × 64 grayscale crop preserves aspect ratio. Local means at two radii and Zhang–Suen thinning produce the displayed centreline. Junction pixels may cluster at a single physical junction. Inspect the mask before accepting it. Distance averages nearest centreline distances in both directions, capped at 16 Manhattan pixels, over 25 translations. The damage option removes the largest 15% in each direction. Report both settings. Excluding known hands also removes cases with no hand assignment.

Queue only one crop per occurrence. Each batch holds up to 60 crops. Save its **private crop key**. It includes coordinates, source, preliminary readings and pixels. The separate blind pack has randomized identifiers, pixels and a batch digest. Distribute it only to eligible readers with the necessary image permissions. Nothing is sent by the application. Work within this section is in memory until exported.

Each reader opens the same pack in a separate session without consulting the published reading, records a label or `?` and exports a response. The coordinator reloads the private key and both reports. Agreement excludes abstentions, counts them separately, and leaves Cohen's kappa undefined when there is no variation in the marginals and chance agreement is one. A distinct adjudicator records a decision, confidence and justification for each crop. The adjudication export retains both reports and omits abstained decisions from accepted proposals. Import with PyAegean's `--review` option. Reviewer identity and independence require external oversight. The checksum checks file consistency only. Controlled test fixtures do not establish recognition accuracy on archaeological material.

## Validation and historical comparisons

Freeze the marker family and scope before revealing outcomes. Reopening checks a digest of the ordered inputs and settings. This provides replay and change detection. A dated public preregistration would need separate archival evidence. The site and input-count strata use up to three versus more than three preceding amounts. The permutation test holds the marker locations fixed and shuffles balance outcomes 199 times. Holm adjustment covers every submitted marker, including those with too few observations. The account rules and the universal prefix claim are distinct experiments. See [validation results](VALIDATION.md).

The comparative extract contains 947 entries from Heggarty, Paul, Cormac Anderson and Matthew Scarborough (2024), Indo-European Cognate Relationships database, MPI-EVA, Leipzig. The [Lexibank CLDF v1.2.1 release](https://doi.org/10.5281/zenodo.23183358) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See also [Anderson et al. 2025](https://doi.org/10.1038/s41597-025-05445-3). Download [the pinned data](https://github.com/lexibank/iecor/tree/v1.2.1/cldf) and run `python3 scripts/prepare-comparisons.py path/to/cldf`. The script checks Git blob IDs, selects seven varieties, links concepts and expert judgments, and adds conservative flags. Look up a form by its CLDF ID in forms.csv for the full source context. No comparative dataset is independent of every other historical edition.

Both historical tests exclude marked alternatives, possible loans detected in the annotation and explicitly reconstructed forms. Flags are a heuristic, so inspect the original records. Unflagged entries can include uncertain interpretations. The historical comparison takes the first eligible form per concept in source order, then requires a shared expert set with doubt marked false on both sides. Published segmentations are used when available for both languages. Otherwise the screen compares letters in transliteration. Hold out a concept, exclude identical source forms and predict boundaries from a unique most frequent outcome with at least two supporting concepts. Permute target words within stem classes and repeat the entire procedure. Date and borrowing constraints in **Controls** are available for separately cited proposals. Select comparison directions with a defensible chronology. Trying many directions or filters is exploratory.

The separate seven-vocabulary screen uses lexical forms with complete lowercase vowel-final readings of one to three letters. It strips notation and accents from the external forms, folds š, ḫ and ɡ to s, h and g, and retains Latin a–z. Collisions are expected. The null permutes nonempty onsets and vowel nuclei independently, preserving the syllabic grid, then counts distinct matching inputs per variety. Adjusted results cover the seven searches for the current map. Trying multiple maps or scopes adds further comparisons.
