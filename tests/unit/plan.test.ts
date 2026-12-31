import { describe, expect, it } from 'vitest'
import { addDays } from '../../src/lib/dates'
import { seedBaseline } from '../../src/lib/baseline'
import { blankPage, review } from '../../src/lib/engine'
import { buildLedger, pages, totals } from '../../src/lib/ledger'
import { forecast, project, scope, suggestWeek } from '../../src/lib/planner'
import { buildQueue, interleave } from '../../src/lib/queue'
import { tarteelSignals } from '../../src/lib/tarteel/signals'
import { ALL_PAGES, ayahId, pageAyahs, juzOfPage } from '../../src/lib/quran'
import { DEFAULT_SETTINGS, type PageRow, type Session, type SessionType } from '../../src/lib/types'
const base = Object.fromEntries(seedBaseline('x').map(r => [r.surah, r.status])), S = DEFAULT_SETTINGS
const blank = () => ALL_PAGES.map(blankPage)
let n = 0; const sess = (type: SessionType, date: string, p1: number, p2 = p1, minutes = 30): Session => ({ id: `s${++n}`, op: `s${n}`, at: `${date}T10:00:${String(n % 60).padStart(2, '0')}Z`, date, type, from: pageAyahs(p1)[0], to: pageAyahs(p2)[1], minutes, notes: '', attention: [], origin: 'log' })
describe('session totals', () => {
  it('records two sessions on one day separately', () => { const t = totals(buildLedger([sess('new', '2027-01-04', 77, 78), sess('revision', '2027-01-04', 1, 5)]), '2027-01-04', '2027-01-04'); expect(t.new).toBeCloseTo(2); expect(t.revise).toBeCloseTo(5); expect(t.minutes).toBe(60); expect(t.sessions).toBe(2) })
  it('never counts overlapping or repeated work twice', () => { const l = buildLedger([sess('revision', '2027-01-04', 1, 5), sess('revision', '2027-01-04', 4, 8), sess('new', '2027-01-04', 77), sess('new', '2027-01-09', 77, 78)]); expect(l.total.revise).toBeCloseTo(8); expect(l.total.new).toBeCloseTo(2); expect(l.days.get('2027-01-09')!.new).toBeCloseTo(1) })
  it('counts a revision again on another day', () => expect(buildLedger([sess('revision', '2027-01-04', 1), sess('revision', '2027-01-05', 1)]).total.revise).toBeCloseTo(2))
  it('counts part of a page as part of a page and ignores voided sessions', () => { const s = sess('new', '2027-01-04', 77); s.to = s.from + 1; const l = buildLedger([s, { ...sess('new', '2027-01-04', 90), void: 1 }]); expect(l.total.new).toBeGreaterThan(0); expect(l.total.new).toBeLessThan(1) })
  it('formats halves', () => expect([pages(0), pages(0.1), pages(0.5), pages(2.4), pages(3)]).toEqual(['0', '<½', '½', '2½', '3']))
})
describe('revision queue', () => {
  const rows = blank(); const due = (p: number, last: string, interval: number, extra: Partial<PageRow> = {}) => { rows[p - 1] = { ...rows[p - 1], status: 'secure', last, interval, due: addDays(last, interval), reps: 3, recent: ['excellent'], ...extra } }
  const T = '2027-02-10'; due(300, '2027-01-01', 30); due(301, '2027-02-01', 3); due(302, '2027-02-09', 1, { status: 'forgotten' }); due(303, '2027-02-09', 14); due(304, '2027-02-03', 7, { recent: ['difficult', 'good', 'forgotten'], status: 'learning' })
  it('puts the most endangered pages first and leaves pages not yet due alone', () => { const q = buildQueue(rows, { today: T, baseline: base }, 50); expect(q.today.map(i => i.page).sort()).toEqual([300, 301, 302, 304]); const by = Object.fromEntries(q.all.map(i => [i.page, i.score])); expect(by[302]).toBeGreaterThan(by[300]); expect(by[304]).toBeGreaterThan(by[300]); expect(by[301]).toBeGreaterThan(by[300]) })
  it('never exceeds the day’s capacity', () => { const q = buildQueue(rows, { today: T, baseline: base }, 2); expect(q.today).toHaveLength(2); expect(q.held).toHaveLength(2); expect(q.today.map(i => i.page)).toContain(302) })
  it('raises priority for repeated Tarteel mistakes without changing status', () => {
    const m = (session: string, date: string) => ({ key: session, importIds: ['i'], session, at: null, date, ayah: pageAyahs(303)[0], page: 303, word: 2, type: null, expected: null, recited: null })
    const signals = tarteelSignals([], [m('a', '2027-02-05'), m('b', '2027-02-07')], T), before = buildQueue(rows, { today: T, baseline: base }, 50), after = buildQueue(rows, { today: T, baseline: base, signals }, 50)
    expect(before.today.some(i => i.page === 303)).toBe(false); expect(after.today.find(i => i.page === 303)?.tags).toContain('mistakes'); expect(after.today.find(i => i.page === 303)!.row.status).toBe('secure')
    expect(buildQueue(rows, { today: T, baseline: base, signals: tarteelSignals([], [m('a', '2027-02-05')], T) }, 50).today.some(i => i.page === 303)).toBe(false)
  })
  it('interleaves juz', () => { const it = (page: number) => ({ page, row: blankPage(page), score: 1, tags: [], reason: '' }); const out = interleave([1, 2, 3, 4, 300, 301, 302, 303].map(it)).map(i => juzOfPage(i.page)); expect(out.slice(0, 4)).not.toEqual([1, 1, 1, 1]) })
})
describe('planning', () => {
  const input = (rows = blank(), sessions: Session[] = [], start = '2027-01-01', s = S) => ({ settings: s, rows, baseline: base, ledger: buildLedger(sessions), sessions, start, today: start })
  it('scopes only pages known not to be memorised, starting at An-Nisa', () => { const s = scope(blank(), base, buildLedger([]), S); expect(s.nextPages[0]).toBe(77); expect(s.remaining).toBeGreaterThan(270); expect(s.remaining).toBeLessThan(300); expect(s.nextPages).not.toContain(300) })
  it('continues a half-finished page first', () => { const x = sess('new', '2027-01-02', 90); x.to = x.from + 1; const s = scope(blank(), base, buildLedger([x]), S); expect(s.nextPages[0]).toBe(90) })
  it('fits the week into available time', () => { const { targets: t } = suggestWeek(input()); expect(t.new).toBeGreaterThan(5); expect(t.new * 45 + t.revise * 4 + t.relearn * 20 + t.assess * 4).toBeLessThanOrEqual(850) })
  it('cuts new memorisation, not revision, when a backlog builds', () => {
    const rows = blank(); for (let p = 300; p < 600; p++) rows[p - 1] = { ...rows[p - 1], status: 'learning', interval: 3, due: '2027-02-20', last: '2027-02-17', recent: ['good'] }
    const busy = suggestWeek(input(rows, [], '2027-03-05')), calm = suggestWeek(input(blank(), [], '2027-03-05')); expect(busy.targets.new).toBeLessThan(calm.targets.new); expect(busy.targets.revise).toBeGreaterThan(100); expect(busy.why.new).toMatch(/revision catches up/)
  })
  it('does not pile a shortfall onto the next week', () => { const past = Array.from({ length: 4 }, (_, i) => sess('new', addDays('2027-03-05', -7 * (i + 1)), 77 + i * 2, 78 + i * 2)); const t = suggestWeek(input(blank(), past, '2027-03-05')).targets; expect(t.new).toBeLessThanOrEqual(4) })
  it('forecasts repeat visits for short intervals', () => { const r = [review(blankPage(300), 'learned', '2027-01-01')].map(x => ({ ...x, status: 'learning' as const })); expect([...forecast(r, base, '2027-01-01', '2027-01-07').values()].reduce((a, b) => a + b)).toBe(2) })
  const proj = (sessions: Session[], today: string) => project({ settings: S, rows: blank(), baseline: base, ledger: buildLedger(sessions), today, overdue: 0, cleanRate: null, reviseCapacity: 15 })
  it('withholds a projection until there are two weeks of evidence', () => { expect(proj([], '2026-12-30').course).toBe('before'); expect(proj([sess('new', '2027-01-02', 77, 90)], '2027-01-05').pace).toBeNull() })
  it('is not fooled by one exceptional day', () => { const s = Array.from({ length: 35 }, (_, i) => sess('new', addDays('2027-01-01', i), 77 + i)); const normal = proj(s, '2027-02-04').pace!, burst = proj([...s, sess('new', '2027-02-04', 130, 160)], '2027-02-04').pace!; expect(normal).toBeCloseTo(7); expect(burst).toBeCloseTo(7) })
  it('describes falling behind and offers a realistic recovery', () => { const s = Array.from({ length: 8 }, (_, i) => sess('new', addDays('2027-01-01', i * 7 + 3), 77 + i * 2, 78 + i * 2)); const p = proj(s, '2027-03-01'); expect(p.course).toBe('behind'); expect(p.pace).toBeCloseTo(2); expect(p.recovery.map(r => r.why).join(' ')).toMatch(/not added to next week/); expect(p.finish! > S.end).toBe(true) })
  it('respects a chosen goal', () => expect(project({ settings: { ...S, goalPages: 100 }, rows: blank(), baseline: base, ledger: buildLedger([]), today: '2027-01-01', overdue: 0, cleanRate: null, reviseCapacity: 15 }).required).toBeCloseTo(100 / (243 / 7), 1))
  void ayahId
})
