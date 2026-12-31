# Data model

The database is IndexedDB, named `hifz`, defined in `src/db/db.ts`. Types are in `src/lib/types.ts`.

## Principles

- **History is appended, not overwritten.** Status changes, recalls, teacher results and sessions are log entries. The current state of a page is worked out from them.
- **One action, one `op`.** Everything an action writes shares an `op` id. Undoing marks those entries `void` and works the pages out again. Nothing is erased.
- **Three sources stay apart.** Your own judgement is in `statusLog` and `reviews`, your teacher's in `verifications`, Tarteel's in `tSessions` and `tMistakes`. Tarteel can raise a page's revision priority but never writes to the others.
- **Past is not present.** `baseline` holds what was memorised before the programme. It never sets a page's current status.

## Fixed reference data

Surahs, juz, hizb quarters, pages and ayah positions ship in `src/data/quran-index.json`, and the text in `public/quran/pages.json`. Ayahs are numbered 1 to 6236 and pages 1 to 604. These numbers are the stable keys used everywhere.

## Tables

| Table | Key | Holds |
| --- | --- | --- |
| `baseline` | `surah` | Original assessment (full, partial, none, unknown) and its corrections |
| `pages` | `page` | Worked-out state: status, evidence, interval, due date, last recall, verification |
| `statusLog` | `id` | Previous and new status, time, reason, source |
| `reviews` | `id` | Recall results, confidence and ayahs missed |
| `verifications` | `id` | Teacher's result for each page, with a note |
| `sessions` | `id` | Date, type, ayah range, minutes, notes. Lessons add feedback and the next assignment |
| `ayahMarks`, `notes` | `id` | Marks on ayahs and notes on pages |
| `weeks` | `start` | Weekly targets, what was suggested and why, and whether you edited them |
| `imports` | `id` | Each Tarteel import: file name, fingerprint, counts, status |
| `tSessions`, `tMistakes` | `key` | Tarteel records, keyed by content so repeats are recognised, with the imports that contain them |
| `meta` | `key` | Settings |
| `snapshots` | `id` | Last seven automatic copies. Not included in backup files |

## Counting

New memorisation counts each ayah once, ever. Revision, relearning and reassessment count each ayah once a day. Overlapping or repeated sessions therefore add time but not pages. An ayah is worth one over the number of ayahs on its page.

## Status

Secure, Learning, Forgotten and Not assessed are stored. "Not yet memorised" is shown for unassessed pages the baseline, or you, say were never memorised. Secure pages carry their evidence: marked by you, shown by three clean recalls over at least a week, or verified by your teacher. The teacher's latest result decides whether a page counts as verified.

## Changing it

Never edit a released version in `db.ts`. Add `version(2)` with an `upgrade()` so existing records are carried forward. Backup files carry a format number and a checksum.
