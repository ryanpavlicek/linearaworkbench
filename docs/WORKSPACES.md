# Research workspaces in 3.4.0

Keep an independent backup and the exact corpus and sign files used for each study. Browser data belongs to one origin and browser profile. Switching a local server port changes the origin. Clearing site data can remove both the database and the browser copy.

## Before upgrading

1. Save a normal backup in **Data Export & Python**. For the Python server, keep a copy of the file passed to `aegean workbench --state`.
2. Export any recovery copy offered by an open tab. A recovery copy is a comparison document containing raw records and unsent edits. Keep it for manual review.
3. Close other Workbench tabs before upgrading. Open the same URL and check notes, collections, and findings. **Export pre-upgrade records for review** downloads the first stored copy of existing research records in that workspace, including older journal entries when available.

## Matching the corpus

The built-in corpus continues to use the published browser namespace from 3.0.0. Imported corpora have separate workspaces. Their identifiers incorporate the script, dataset identifier or name, edition, inscription records, ordered sign inventory and effective readings. Changing any of those can open a fresh workspace. Reopen the same source files to return to the earlier workspace.

For custom data, version 3.0.0 could share one key across sign inventories. Open the exact old corpus and use **Review 3.0.0 records for this custom corpus**. Check the dataset, sign map, and backup contents before confirming the assignment. You can also select a matching old backup file for manual import. The old namespace stays in place. Automatic sync never assigns an old custom backup to a new edition. Untagged historical files are accepted in the built-in workspace. Contradictory edition markers prevent a restore.

Version 3.0.2 includes the bundled corpus fingerprint in new backups. Earlier published backups marked `bundled` remain readable in the built-in workspace. When working with an unpublished build, open the matching custom dataset and choose **Review pre-release workspace**. If you have an older backup file, use **Restore from file**. Review the source and export current records first. Automatic sync does not reassign a historical fingerprint.

## Saving and recovery

Browser research records use IndexedDB transactions and a local storage copy for backup and interoperability. The footer reports pending writes. Wait for them to finish before closing a tab. Keep enough space for both stores. Folder sync uses separate handles, settings and filenames for each edition. The built-in filename remains `linear-a-workbench-backup.json`.

Two tabs can add separate notes. If they edit the same record, the conflict banner offers **Export recovery copy** and **Retry save**. Use **Export committed copy** for the saved records and **Export recovery copy** for the unsent edits. Retry can succeed when a storage problem clears and the original edit can be verified. After a reload, retry checks a stored fingerprint against the saved record. If it cannot verify the original, compare the draft and saved values, preserve both files, and reapply the intended edits manually. **Discard recovery copy** abandons unsent edits and reloads saved records. Session storage can disappear when the tab closes. If browser storage is unavailable, the draft may exist only in memory.

Normal backup **Merge** replaces the keys included in the file. **Replace** clears other keys in the active workspace. Both are different from automatic merging of changes to distinct records. The rolling folder backup is separate from server state. Maintain independent dated copies.

## Reopening analyses

Findings include the saved excerpt, method and release, source fingerprint, selected inscription identifiers, scope, reading overrides and module inputs where available. Reopening a new finding checks the selection, data, settings, relevant supporting records and saved output. When these checks fail, the original snapshot remains available. Review warnings about changed supporting data, missing collections or older findings. Replacing active reading overrides needs confirmation. A saved finding records evidence for review and does not establish a decipherment.

Query Builder and Corpus Search display 25 rows per page. The query CSV contains the full sorted selection. Saved query excerpts show the first 100 rows at most. The co-occurrence table pages 50 rows at a time and saves up to 250. Grouping by object and considering the full eligible family are the defaults for bundled Linear A. Comparisons restricted to observed pairs are exploratory.

In the API, check `derived.balance.status`. An absent balance indicates no exported analysis. An unchecked account has no tested total. The legacy `allBalance` flag is meaningful only when `totalsChecked` is positive.
