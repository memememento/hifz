import { describe, expect, it } from 'vitest'
import { agenda, ahead, runs, spanPages, spanTitle, spread, take, type AgendaInput } from '../../src/lib/agenda'
import { seedBaseline } from '../../src/lib/baseline'
import { range } from '../../src/lib/dates'
import { blankPage } from '../../src/lib/engine'
import { buildLedger, totals } from '../../src/lib/ledger'
import { DEFAULT_PACE, scope, suggestWeek, toLearn } from '../../src/lib/planner'
import { ALL_PAGES, SURAHS, ayahId, ayahWeight, pageAyahs, seq } from '../../src/lib/quran'
import { DEFAULT_SETTINGS as S, type Session } from '../../src/lib/types'
const base = Object.fromEntries(seedBaseline('x').map(r => [r.surah, r.status === 'none' ? 'none' : 'full'] as const)), W = '2027-01-01'
const sess = (date: string, from: number, to: number): Session => ({ id: date + from, op: date + from, at: `${date}T10:00:00Z`, date, type: 'new', from, to, minutes: 30, notes: '', attention: [], origin: 'log' })
const plan = (o: Partial<AgendaInput> & { sessions?: Session[]; focus?: number } = {}) => { const settings = o.settings ?? S, rows = o.rows ?? ALL_PAGES.map(blankPage), ledger = buildLedger(o.sessions ?? []), today = o.today ?? W
  return agenda({ settings, rows, baseline: base, ledger, week: W, today, targets: { new: 3.5, revise: 0, relearn: 0, assess: 10, teacher: 3 }, pace: DEFAULT_PACE, order: scope(rows, base, ledger, settings, o.focus).nextPages, old: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], weekDone: totals(ledger, W, '2027-01-07'), dayDone: totals(ledger, today, today), queue: { today: [], held: [] }, ...o }) }
const ids = (d: { fresh: { from: number; to: number }[] }) => d.fresh.flatMap(x => seq(x.from, x.to)), size = (l: number[]) => l.reduce((n, i) => n + ayahWeight(i), 0)
describe('the week, day by day', () => {
  it('gives every day a passage, in order, with no ayah missed or repeated', () => { const d = plan(), all = d.flatMap(ids); expect(d).toHaveLength(7); expect(d.every(x => x.fresh.length)).toBe(true); expect(all).toEqual(seq(ayahId(4, 1), ayahId(4, 1) + all.length - 1)); expect(Math.abs(size(all) - 3.5)).toBeLessThan(0.3) })
  it('gives longer days more', () => { const d = plan({ settings: { ...S, minutes: [120, 60, 60, 60, 60, 60, 120] }, targets: { new: 9, revise: 0, relearn: 0, assess: 18, teacher: 3 }, old: seq(2, 40) }), by = Object.fromEntries(d.map(x => [x.date, x])); expect(by['2027-01-02'].size).toBeGreaterThan(by['2027-01-04'].size * 1.5); expect(by['2027-01-02'].assess).toHaveLength(4); expect(by['2027-01-04'].assess).toHaveLength(2) })
  it('leaves rest days free of new work', () => { const d = plan({ settings: { ...S, minutes: [120, 120, 120, 120, 120, 0, 120] } }); expect(d[0]).toMatchObject({ date: W, fresh: [], assess: [] }); expect(d[1].fresh).not.toEqual([]) })
  it('does not ask for more once today’s share is done, and carries on from there', () => { const a = plan(), mine = ids(a[0]), b = plan({ sessions: [sess(W, mine[0], mine.at(-1)!)] }); expect(b[0].fresh).toEqual([]); expect(ids(b[1])[0]).toBe(mine.at(-1)! + 1) })
  it('spreads what was missed over the days left', () => { const d = plan({ today: '2027-01-05' }); expect(d.map(x => x.date)).toEqual(range('2027-01-05', '2027-01-07')); expect(Math.abs(size(d.flatMap(ids)) - 3.5)).toBeLessThan(0.3) })
  it('starts from a page chosen for the week', () => { const d = plan({ focus: 312 }); expect(ids(d[0])[0]).toBe(ayahId(20, 1)) })
  it('takes only the new surah where it shares a page with a known one', () => { const rows = ALL_PAGES.map(blankPage), l = toLearn(312, rows[311], base, buildLedger([])); expect(l[0]).toBe(ayahId(20, 1)); expect(l.at(-1)).toBe(pageAyahs(312)[1]); expect(toLearn(312, rows[311], base, buildLedger([sess(W, l[0], l.at(-1)!)]))).toEqual([]); expect(toLearn(312, { ...rows[311], status: 'secure' }, base, buildLedger([]))).toEqual([]) })
  it('covers every ayah of the 22 surahs, once', () => { const rows = ALL_PAGES.map(blankPage), l = ALL_PAGES.flatMap(p => toLearn(p, rows[p - 1], base, buildLedger([]))); expect(l).toEqual(SURAHS.filter(s => base[s.id] === 'none').flatMap(s => seq(s.start + 1, s.start + s.ayahs))) })
  it('brings a new page back the next day, and a due page on its day', () => { const rows = ALL_PAGES.map(blankPage); rows[561] = { ...rows[561], status: 'secure', due: '2027-01-03', interval: 3, last: '2026-12-31' }; const d = plan({ rows }); expect(d[1].revise).toContain(77); expect(d[2].revise).toContain(562); expect(d[1].revise).not.toContain(562) })
  it('shows today’s revision exactly as the queue has it', () => expect(plan({ queue: { today: [300, 5], held: [400] } })[0].revise).toEqual([5, 300]))
  it('has nothing to say after the programme ends', () => expect(plan({ week: '2027-09-03', today: '2027-09-04' })).toEqual([]))
  it('plans from the first day while the programme has not begun', () => expect(plan({ today: '2026-12-30' })[0]).toMatchObject({ date: W }))
  it('shares out a total without overshooting', () => { expect(spread(3.5, Array(7).fill(120), 0.5)).toEqual([0.5, 1, 1.5, 2, 2.5, 3, 3.5]); expect(spread(1, Array(7).fill(1), 0.5).at(-1)).toBe(1); expect(spread(2, [0, 0], 1)).toEqual([0, 0]) })
  it('prefers to stop at the end of a page', () => { const l = ahead([77, 78, 79], ALL_PAGES.map(blankPage), base, buildLedger([])); expect(l[take(l, 0, 0.9).end - 1]).toBe(pageAyahs(77)[1]); expect(l[take(l, 0, 2).end - 1]).toBe(pageAyahs(78)[1]) })
  it('names passages and pages', () => { const [a, z] = pageAyahs(77); expect(spanTitle({ from: a, to: a + 2 })).toBe('An-Nisa, ayahs 1–3'); expect(spanPages({ from: a, to: a + 2 })).toBe('Top of page 77'); expect(spanPages({ from: a + 1, to: z })).toBe('Rest of page 77'); expect(spanPages({ from: a, to: z })).toBe('Page 77'); expect(spanPages({ from: a, to: z + 1 })).toBe('Pages 77–78'); expect(runs([564, 562, 563, 2]).map(r => [r.from, r.to])).toEqual([[2, 2], [562, 564]]) })
  it('counts the revision that new pages bring in the week’s plan', () => { const t = suggestWeek({ settings: { ...S, minutes: [120, 60, 60, 60, 60, 60, 120] }, rows: ALL_PAGES.map(blankPage), baseline: base, ledger: buildLedger([]), sessions: [], start: W, today: W }).targets; expect(t.revise).toBeGreaterThan(0); expect(t.new * 45 + t.revise * 4 + t.assess * 4).toBeLessThanOrEqual(560) })
})
