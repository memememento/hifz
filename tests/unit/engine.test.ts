import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, isISODate, weekStart } from '../../src/lib/dates'
import { blankPage, foldPage, isStruggling, provenByRecall, review, statusAfter } from '../../src/lib/engine'
import type { Grade, PageRow } from '../../src/lib/types'
const D = '2027-01-10'
const run = (grades: (Grade | 'learned')[], start = D) => { let s: PageRow = blankPage(77), d = start; const seen: number[] = []; for (const g of grades) { s = review(s, g, d); seen.push(s.interval); d = s.due! } return { s, seen } }
describe('dates', () => { it('handles boundaries', () => { expect(addDays('2027-02-28', 1)).toBe('2027-03-01'); expect(daysBetween('2027-01-01', '2027-08-31')).toBe(242); expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2); expect(weekStart('2027-01-07', 5)).toBe('2027-01-01'); expect(weekStart('2027-01-08', 5)).toBe('2027-01-08'); expect(isISODate('2027-02-30')).toBe(false) }) })
describe('revision intervals', () => {
  it('climbs 1, 3, 7, 14, 30 and then grows when recall is excellent', () => { const { seen } = run(['learned', ...Array(6).fill('excellent')] as never); expect(seen.slice(0, 5)).toEqual([1, 3, 7, 14, 30]); expect(seen[5]).toBeGreaterThan(30); expect(Math.max(...seen)).toBeLessThanOrEqual(60) })
  it('takes a smaller step for a good recall than an excellent one', () => { const a = run(['learned', 'excellent', 'excellent', 'good']).s.interval, b = run(['learned', 'excellent', 'excellent', 'excellent']).s.interval; expect(a).toBeGreaterThan(7); expect(a).toBeLessThan(b) })
  it('shortens when hesitation repeats', () => { const { seen } = run(['learned', 'excellent', 'excellent', 'excellent', 'good', 'good', 'good']); expect(seen[5]).toBe(seen[4]); expect(seen[6]).toBeLessThan(seen[5]) })
  it('shortens sharply after a difficult recall', () => { const { seen } = run(['learned', 'excellent', 'excellent', 'excellent', 'difficult']); expect(seen[3]).toBe(14); expect(seen[4]).toBe(6) })
  it('returns a forgotten page to the next day', () => { const { s } = run(['learned', 'excellent', 'excellent', 'excellent', 'forgotten']); expect(s.interval).toBe(1); expect(s.lapses).toBe(1) })
  it('does not stretch the interval when a page is reviewed early', () => { let s = run(['learned', 'excellent', 'excellent']).s; const i = s.interval; s = review(s, 'excellent', addDays(s.last!, 1)); expect(s.interval).toBe(i) })
  it('credits a long gap that was recalled well', () => { let s = run(['learned', 'excellent', 'excellent']).s; expect(s.interval).toBe(7); s = review(s, 'excellent', addDays(s.last!, 20)); expect(s.interval).toBe(30) })
  it('gives slower growth to pages that keep failing', () => { const hard = run(['learned', 'forgotten', 'difficult', 'forgotten', 'excellent']).s, easy = run(['learned', 'excellent']).s; expect(hard.ease).toBeLessThan(easy.ease); expect(isStruggling(hard)).toBe(true); expect(isStruggling(easy)).toBe(false) })
})
describe('status rules', () => {
  it('sends forgotten pages to relearning', () => expect(statusAfter('secure', 'forgotten', blankPage(1), true)).toBe('forgotten'))
  it('marks a difficult page as needing reinforcement', () => expect(statusAfter('secure', 'difficult', blankPage(1), true)).toBe('learning'))
  it('needs three clean recalls over a week before new material is secure', () => { expect(provenByRecall(run(['learned', 'excellent', 'excellent']).s)).toBe(false); const s = run(['learned', 'excellent', 'excellent', 'excellent']).s; expect(provenByRecall(s)).toBe(true); expect(statusAfter('learning', 'excellent', s, false)).toBe('secure') })
  it('does not call never-memorised material secure on one recall', () => expect(statusAfter('unassessed', 'excellent', blankPage(1), false)).toBe('learning'))
  it('separates a claim, shown recall and teacher verification', () => {
    const e = { id: 'a', op: 'a', at: D + 'T10:00:00Z', date: D, page: 5, prev: 'unassessed' as const, next: 'secure' as const, reason: '', source: 'self' as const }
    expect(foldPage(5, [e], [], [])).toMatchObject({ status: 'secure', evidence: 'self', due: addDays(D, 7) })
    const v = { id: 'v', op: 'v', at: D + 'T11:00:00Z', date: D, page: 5, outcome: 'verified' as const }
    expect(foldPage(5, [e], [], [v]).evidence).toBe('teacher'); expect(foldPage(5, [], [], [v]).status).toBe('unassessed')
    expect(foldPage(5, [e, { ...e, id: 'b', at: D + 'T12:00:00Z', next: 'forgotten' }], [], [v]).verified).toBeNull()
    expect(foldPage(5, [{ ...e, void: 1 }], [], []).status).toBe('unassessed')
    for (const outcome of ['corrections', 'again'] as const) expect(foldPage(5, [e], [], [v, { ...v, id: 'w', op: 'w', at: D + 'T13:00:00Z', outcome }])).toMatchObject({ verified: null, evidence: 'self', outcome })
  })
})
