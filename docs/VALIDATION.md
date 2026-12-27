# Workbench 3.4 validation

These are retrospective tests of methods. The corpus is small, the editions can share sources, and no new decipherment or identification follows from these results. No dedicated model was trained. Reproduce the checks in **Research → Evidence Lab** using the complete bundled scope, unchanged reading map and seed 271828. The [methods](EVIDENCE.md) document assumptions and controls.

## How far do the known-script results transfer?

The estimator sees two unpaired lists of sequences. It has no dictionary pairs, source labels or sign key. For each unit it counts occurrences in initial, medial and final position, within lengths two, three and four or more. It compares the square roots of normalized counts and overall frequency by squared Euclidean distance. Ties abstain. The final test holds out every fifth shuffled lemma group. The shared condition uses the same remaining words in both lists, each shuffled independently. The separate condition divides the four remaining folds into two for each list.

| Script | Vocabulary | Correct signs / positions | Covered positions | Majority hits | Exact words / test appearances |
|---|---|---:|---:|---:|---:|
| Linear B | Shared | 1,758 / 1,877 | 1,758 | 89 | 488 / 597 |
| Linear B | Separate | 131 / 1,877 | 1,299 | 64 | 0 / 597 |
| Cypriot | Shared | 576 / 748 | 576 | 83 | 95 / 212 |
| Cypriot | Separate | 52 / 748 | 414 | 64 | 0 / 212 |

These are pooled appearances over seeds 271828–271847. Repeated appearances are dependent. The original dictionaries contain 149 and 52 entries, with 147 and 52 eligible types. A shared vocabulary supplies unusually strong distributional clues. Without that overlap, complete-word recovery failed on both known scripts. Linear B beat the majority sign baseline, while Cypriot fell below it. In the single-seed export, the null randomly reassigns fitted outputs across covered signs. Its tail probability is conditional on that inventory and coverage.

## What can we predict in accounts?

The **Account tests** defaults include the disputed erased entry, exclude estimated fractions, and withhold HT122 and HT127 from evaluation. Of 36 other target positions on 30 objects, the rule selected on all other objects matched 8 and abstained on 10. Withholding whole sites yielded 2 matches and 28 abstentions. Check the selected rules and inputs in the fold export. Site coverage is especially limited.

The separate **Validation** screen tests a stricter prediction using positive numeric lines on the first eligible face in corpus order. It requires at least three such lines and excludes faces containing the explicit loss token, the estimate marker, isolated question marks or leading-dot quantities. It masks the terminal line terms during arithmetic. The four default markers are KU-RO, KI-RO, PO-TO-KU-RO and KU-RA. Of seven eligible terminal KU-RO instances, two fit a simple prefix sum. The five exceptions reject that universal rule in this edition. The enrichment test gives Holm-adjusted p = 0.060. The other three markers lack eligible observations. These restrictions cannot disprove the broader interpretation of KU-RO as a total.

## How reliable are the comparisons?

In the seven-vocabulary test, the default reading map produced two distinct exact normalized overlaps each in Hittite, Early Vedic and Latin, and zero in the other four varieties. The smallest adjusted p was 0.49. Spelling resemblance cannot identify the language of Linear A.

The known-language comparison from Mycenaean to Ancient Greek found 33 eligible expert-linked cognate pairs. Holding out one concept at a time gave 34 correct initial or final segments in 43 attempted predictions out of 66 possible. The Hittite-to-Luvian comparison had five eligible pairs and no sufficiently repeated evidence for an attempted prediction. This exercise assumes known cognate pairs and a known writing system. It provides no independent cognate assignments for Linear A.

## Decision before model training

Prioritize licensed sign crops, blind readings by independent specialists, additional independent accounts, and prospective tests on new material. Revisit a narrowly defined image or restoration model if those data support a separate object, hand and site test. Require improvement over the appropriate frequency and simple statistical controls, report coverage and uncertainty, and publish the failures. Current results give no positive reason to train a dedicated generative language model.

## Reproduction

Run `npm ci` and `npm test -- src/research` with Node 24. The reference controls and marker claims are in `src/research/validation.test.ts`. The other numerical checks use `compareChecks` and `heldAccounts` on `evaluateAccounts(rows, true)`. The companion implementation in `aegean.research.unpaired` independently computes the script results. Supply `disjoint=True` or `False` and the same seed range. The [manifest](../public/corpus/manifest.json) and [object concordance](../src/research/concordance.json) identify the tested edition. Future editions must be re-evaluated.
