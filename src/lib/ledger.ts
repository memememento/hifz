// Turns sessions into totals. Coverage is counted in ayahs and expressed in page-equivalents, so half a page
// counts as half, and overlapping or repeated entries can never be counted twice.
import type { ISODate } from './dates'
import { ayahWeight, pageAyahs, pageOfAyah } from './quran'
import type { Session } from './types'
export interface DayTotals { new: number; revise: number; relearn: number; assess: number; minutes: number; teacher: number; sessions: number }
export interface Ledger { days: Map<ISODate, DayTotals>; newByPage: Map<number, number>; newAyahs: Set<number>; total: DayTotals }
export const zero = (): DayTotals => ({ new: 0, revise: 0, relearn: 0, assess: 0, minutes: 0, teacher: 0, sessions: 0 })
export const add = (a: DayTotals, b: DayTotals): DayTotals => ({ new: a.new + b.new, revise: a.revise + b.revise, relearn: a.relearn + b.relearn, assess: a.assess + b.assess, minutes: a.minutes + b.minutes, teacher: a.teacher + b.teacher, sessions: a.sessions + b.sessions })
type Kind = 'new' | 'revise' | 'relearn' | 'assess'
const KIND = { new: 'new', revision: 'revise', relearn: 'relearn', assessment: 'assess' } as const
export function sessionRanges(s: Session): [number, number][] {
  if (s.type === 'teacher') return s.teacher?.revisionRange ? [s.teacher.revisionRange] : []
  return s.pages?.length ? s.pages.map(pageAyahs) : [[s.from, s.to]]
}
export const sessionPages = (s: Session) => { const out = new Set<number>(); for (const [a, z] of sessionRanges(s)) for (let p = pageOfAyah(a); p <= pageOfAyah(z); p++) out.add(p); return [...out] }
export function buildLedger(sessions: Session[]): Ledger {
  const days = new Map<ISODate, DayTotals>(), seen = new Map<string, Set<number>>(), newAyahs = new Set<number>(), newByPage = new Map<number, number>()
  for (const s of sessions.filter(s => !s.void).sort((a, b) => (a.date === b.date ? (a.at < b.at ? -1 : 1) : a.date < b.date ? -1 : 1))) {
    const d = days.get(s.date) ?? days.set(s.date, zero()).get(s.date)!
    d.minutes += s.minutes || 0; d.sessions++; if (s.type === 'teacher') d.teacher++
    const kind: Kind = s.type === 'teacher' ? 'revise' : KIND[s.type]
    // An ayah is newly memorised once ever; other work counts once per ayah per day.
    const key = `${kind}:${s.date}`; const done = kind === 'new' ? newAyahs : seen.get(key) ?? seen.set(key, new Set()).get(key)!
    for (const [a, z] of sessionRanges(s)) for (let id = a; id <= z; id++) {
      if (done.has(id)) continue
      done.add(id); const w = ayahWeight(id); d[kind] += w
      if (kind === 'new') { const p = pageOfAyah(id); newByPage.set(p, (newByPage.get(p) ?? 0) + w) }
    }
  }
  return { days, newByPage, newAyahs, total: [...days.values()].reduce(add, zero()) }
}
export function totals(l: Ledger, from: ISODate, to: ISODate) { let t = zero(); for (const [d, v] of l.days) if (d >= from && d <= to) t = add(t, v); return t }
/** Rounds page counts for display without hiding half pages. */
export const pages = (n: number) => { const r = Math.round(n * 2) / 2; return n > 0 && r === 0 ? '<½' : r % 1 ? `${Math.floor(r) || ''}½` : String(r) }
