import { SURAHS, segments } from './quran'
import type { Baseline, BaselineRow, PageRow, Standing } from './types'
/** The 22 surahs recorded as not memorised in the original assessment. */
export const ORIGINAL_NOT_MEMORISED = [4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 20, 21, 22, 26, 27, 28, 29, 30, 33]
/** Totals recorded in the original assessment. The names behind 70 and 22 (partial) were not recoverable. */
export const ORIGINAL_TOTALS = { full: 70, partial: 22, none: 22 } as const
export const seedBaseline = (at: string): BaselineRow[] => SURAHS.map(s => ({ surah: s.id, status: ORIGINAL_NOT_MEMORISED.includes(s.id) ? 'none' : 'unknown', origin: 'original-list', recordedAt: at, log: [] }))
export type BaselineMap = Record<number, Baseline>
export const baselineCounts = (b: BaselineMap) => { const c = { full: 0, partial: 0, none: 0, unknown: 0 }; for (const s of SURAHS) c[b[s.id] ?? 'unknown']++; return c }
/** A page inherits its surahs' classification. A page shared by differing surahs is partial, or unknown while any of them is. */
export function pageBaseline(page: number, b: BaselineMap): Baseline {
  const set = new Set(segments(page).map(s => b[s.surah.id] ?? 'unknown'))
  if (set.size === 1) return [...set][0]
  return set.has('unknown') ? 'unknown' : 'partial'
}
/** Combines the current status with what is known about whether the page was ever memorised. */
export function standing(row: PageRow, b: BaselineMap): Standing {
  if (row.status !== 'unassessed') return row.status
  return (row.never ?? pageBaseline(row.page, b) === 'none') ? 'new' : 'unassessed'
}
