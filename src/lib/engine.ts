// Page state is never edited directly. It is folded from append-only logs (status changes, reviews, teacher
// verifications), so any action can be undone exactly and the whole state can be rebuilt from history.
import { addDays, daysBetween, type ISODate } from './dates'
import type { Grade, PageRow, Review, Status, StatusEntry, Verification } from './types'

/** Starting heuristics, not proven optima: later intervals follow the reader's own results. */
export const LADDER = [1, 3, 7, 14, 30]
const EASE = { start: 2, min: 1.3, max: 2.6 }
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const blankPage = (page: number): PageRow => ({ page, status: 'unassessed', source: null, statusAt: null, never: null, evidence: null, interval: 0, ease: EASE.start, due: null, last: null, learnedOn: null, reps: 0, lapses: 0, cleanRun: 0, cleanSince: null, goodRun: 0, recent: [], verified: null, outcome: null })
const rung = (interval: number, ease: number) => LADDER.find(x => x > interval) ?? Math.round(interval * ease)

export function review(s: PageRow, grade: Grade | 'learned', date: ISODate, max = 60): PageRow {
  const n = { ...s, recent: s.recent, reps: s.reps + 1, last: date }
  if (grade === 'learned') return { ...n, reps: s.reps, interval: 1, ease: s.ease, due: addDays(date, 1), learnedOn: s.learnedOn ?? date, cleanRun: 0, cleanSince: null, goodRun: 0 }
  n.recent = [...s.recent, grade].slice(-6)
  const elapsed = s.last ? Math.max(0, daysBetween(s.last, date)) : 0
  const first = !s.last, clean = grade === 'excellent' || grade === 'good'
  // Reciting well shortly after the last review shows little about retention, so it cannot stretch the interval.
  const early = !first && elapsed < s.interval * 0.6
  // A page recalled well after a long gap has proven that gap, up to double what was scheduled.
  const base = first ? 0 : Math.max(s.interval, Math.min(elapsed, s.interval * 2))
  const up = rung(base, s.ease)
  n.goodRun = grade === 'good' ? s.goodRun + 1 : 0
  if (grade === 'excellent') { n.interval = first ? Math.max(7, s.interval) : early ? Math.max(1, s.interval) : up; if (!early) n.ease = clamp(s.ease + 0.05, EASE.min, EASE.max) }
  else if (grade === 'good') {
    // One hesitation still earns a smaller step. Repeated hesitation first holds the interval, then shortens it.
    n.interval = first ? 3 : n.goodRun >= 3 ? Math.max(1, Math.round(s.interval * 0.7)) : n.goodRun === 2 || early ? Math.max(1, s.interval) : Math.max(s.interval + 1, Math.round((base + up) / 2))
  } else if (grade === 'difficult') { n.interval = first ? 1 : Math.max(1, Math.round(Math.min(s.interval, elapsed || s.interval) * 0.4)); n.ease = clamp(s.ease - 0.15, EASE.min, EASE.max) }
  else { n.interval = 1; n.ease = clamp(s.ease - 0.2, EASE.min, EASE.max); n.lapses = s.lapses + 1 }
  n.interval = clamp(n.interval, 1, max)
  n.cleanRun = clean ? s.cleanRun + 1 : 0
  n.cleanSince = clean ? (s.cleanSince ?? date) : null
  n.due = addDays(date, n.interval)
  return n
}
/** Three clean recalls in a row spread over at least a week count as shown, not merely claimed. */
export const provenByRecall = (r: Pick<PageRow, 'cleanRun' | 'cleanSince' | 'last'>) => r.cleanRun >= 3 && !!r.cleanSince && !!r.last && daysBetween(r.cleanSince, r.last) >= 7

/** The status a page takes after a graded recall. `after` already includes the review. */
export function statusAfter(prev: Status, grade: Grade, after: PageRow, onceMemorised: boolean): Status {
  if (grade === 'forgotten') return 'forgotten'
  if (grade === 'difficult') return 'learning'
  if (prev === 'secure') return 'secure'
  if (provenByRecall(after)) return 'secure'
  // A flawless cold recall of an old page is good enough to call it secure, though still unproven.
  if (prev === 'unassessed' && grade === 'excellent' && onceMemorised) return 'secure'
  return 'learning'
}

function manual(s: PageRow, e: StatusEntry): PageRow {
  if (e.next === 'unassessed') return { ...s, interval: 0, due: null, cleanRun: 0, cleanSince: null, goodRun: 0 }
  if (e.next === 'forgotten') return { ...s, interval: 1, due: e.date, cleanRun: 0, cleanSince: null }
  if (e.next === 'learning') { const i = s.interval ? Math.min(s.interval, 3) : 1; const due = addDays(e.date, i); return { ...s, interval: i, due: s.due && s.due < due ? s.due : due } }
  return s.due && s.interval >= 7 ? s : { ...s, interval: 7, due: addDays(e.date, 7) }
}
type Event = { at: string; order: number; apply: (s: PageRow) => PageRow }
export function foldPage(page: number, log: StatusEntry[], reviews: Review[], verifications: Verification[], max = 60): PageRow {
  const ev: Event[] = []
  for (const r of reviews) if (!r.void) ev.push({ at: r.at, order: 0, apply: s => review(s, r.grade, r.date, max) })
  // The teacher's latest verdict stands. Earlier ones stay in the history but no longer vouch for the page.
  for (const v of verifications) if (!v.void) ev.push({ at: v.at, order: 1, apply: s => ({ ...s, outcome: v.outcome, verified: v.outcome === 'verified' ? v.date : null }) })
  for (const e of log) if (!e.void) ev.push({ at: e.at, order: 2, apply: s => {
    const n = { ...(e.source === 'self' ? manual(s, e) : s), status: e.next, source: e.source, statusAt: e.at }
    if (e.never !== undefined) n.never = e.never; else if (e.next !== 'unassessed') n.never = false
    // A page that has since been forgotten needs verifying afresh.
    if (e.next === 'forgotten') n.verified = null
    return n } })
  ev.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.order - b.order))
  const s = ev.reduce((acc, e) => e.apply(acc), blankPage(page))
  s.evidence = s.status !== 'secure' ? null : s.verified ? 'teacher' : provenByRecall(s) ? 'recall' : 'self'
  return s
}
export const isStruggling = (r: PageRow) => r.recent.slice(-4).filter(g => g === 'difficult' || g === 'forgotten').length >= 2
