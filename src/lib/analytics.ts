import { addDays, daysBetween, range, type ISODate } from './dates'
import { pageBaseline, standing, type BaselineMap } from './baseline'
import { isStruggling } from './engine'
import { ALL_PAGES } from './quran'
import type { Baseline, Grade, PageRow, Review, Standing, StatusEntry, Verification } from './types'
import type { Signal } from './tarteel/signals'
export interface Counts { standing: Record<Standing, number>; historical: Record<Baseline, number>; evidence: { teacher: number; recall: number; self: number }; verified: number }
export function counts(rows: PageRow[], b: BaselineMap): Counts {
  const c: Counts = { standing: { secure: 0, learning: 0, forgotten: 0, unassessed: 0, new: 0 }, historical: { full: 0, partial: 0, none: 0, unknown: 0 }, evidence: { teacher: 0, recall: 0, self: 0 }, verified: 0 }
  for (const r of rows) { c.standing[standing(r, b)]++; c.historical[pageBaseline(r.page, b)]++; if (r.evidence) c.evidence[r.evidence]++; if (r.verified) c.verified++ }
  return c
}
export interface TimelinePoint { date: ISODate; secure: number; learning: number; forgotten: number; verified: number }
/** Rebuilds the state of all pages on past dates from the status log. */
export function timeline(log: StatusEntry[], ver: Verification[], from: ISODate, to: ISODate, step = 7): TimelinePoint[] {
  const ev = [...log.filter(e => !e.void).map(e => ({ at: e.at, date: e.date, page: e.page, next: e.next as string })), ...ver.filter(v => !v.void).map(v => ({ at: v.at, date: v.date, page: v.page, next: `v:${v.outcome}` }))].sort((a, b) => (a.at < b.at ? -1 : 1))
  const st = new Map<number, string>(), vs = new Set<number>(), out: TimelinePoint[] = []; let i = 0
  const dates = range(from, to).filter((_, n, a) => n % step === 0 || n === a.length - 1)
  for (const date of dates) {
    for (; i < ev.length && ev[i].date <= date; i++) { const e = ev[i]
      if (e.next === 'v:verified') vs.add(e.page); else if (e.next.startsWith('v:')) vs.delete(e.page); else { st.set(e.page, e.next); if (e.next === 'forgotten') vs.delete(e.page) } }
    const p = { date, secure: 0, learning: 0, forgotten: 0, verified: vs.size }; for (const v of st.values()) if (v === 'secure' || v === 'learning' || v === 'forgotten') p[v]++
    out.push(p)
  }
  return out
}
export const graded = (r: Review[]) => r.filter((x): x is Review & { grade: Grade } => !x.void && x.grade !== 'learned')
export function cleanRate(reviews: Review[], from: ISODate, to: ISODate): number | null {
  const g = graded(reviews).filter(r => r.date >= from && r.date <= to); return g.length < 8 ? null : g.filter(r => r.grade === 'excellent' || r.grade === 'good').length / g.length }
export function gradeWeeks(reviews: Review[], today: ISODate, weeks: number) {
  const g = graded(reviews)
  return Array.from({ length: weeks }, (_, i) => { const to = addDays(today, -7 * (weeks - 1 - i)), from = addDays(to, -6), c = { from, to, excellent: 0, good: 0, difficult: 0, forgotten: 0, total: 0 }
    for (const r of g) if (r.date >= from && r.date <= to) { c[r.grade]++; c.total++ } return c })
}
export function weakest(rows: PageRow[], b: BaselineMap, signals: Map<number, Signal>, n = 10) {
  return rows.map(r => { const st = standing(r, b), s = signals.get(r.page), bad = r.recent.filter(g => g === 'difficult' || g === 'forgotten').length
    const why = [st === 'forgotten' ? 'Forgotten' : '', bad ? (r.recent.length === 1 ? 'weak at its only recall' : `${bad} of last ${r.recent.length} recalls weak`) : '', s?.repeated ? `${s.repeated} repeated Tarteel mistake${s.repeated === 1 ? '' : 's'}` : '', r.outcome === 'again' ? 'teacher asked to hear it again' : ''].filter(Boolean)
    return { row: r, why, score: (st === 'forgotten' ? 4 : 0) + bad + r.lapses * 0.5 + (isStruggling(r) ? 2 : 0) + (s?.repeated ?? 0) * 0.7 + (r.outcome === 'again' ? 2 : 0) } })
    .filter(x => x.score > 0 && standing(x.row, b) !== 'new').sort((a, c) => c.score - a.score).slice(0, n)
}
/** Compares results given after checking the page with results given by feel. Only a checked recall records a count of missed ayahs. */
export function checking(reviews: Review[]) {
  const g = graded(reviews).filter(r => r.source === 'self'); return ([['Checked', true], ['By feel', false]] as const).map(([label, seen]) => { const x = g.filter(r => (r.errors !== undefined) === seen); return { label, n: x.length, clean: x.length ? x.filter(r => r.grade === 'excellent' || r.grade === 'good').length / x.length : 0 } }) }
export const activeDays = (dates: Iterable<ISODate>, from: ISODate, to: ISODate) => { const s = new Set(dates); return range(from, to).filter(d => s.has(d)).length }
export const longestGap = (r: PageRow, today: ISODate) => (r.last ? daysBetween(r.last, today) : null)
export { ALL_PAGES }
