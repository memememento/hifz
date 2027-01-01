// Turns the week's amounts into days: which passage to memorise, which pages to revise, which old pages to test.
import { addDays, maxDate, minDate, range, weekday, type ISODate } from './dates'
import { standing, type BaselineMap } from './baseline'
import { LADDER } from './engine'
import type { DayTotals, Ledger } from './ledger'
import { dailyRevisionPages, toLearn, type DEFAULT_PACE } from './planner'
import { ayahRef, ayahWeight, pageAyahs, pageOfAyah, segments } from './quran'
import type { PageRow, Settings, Targets } from './types'

/** A passage without gaps, as global ayah ids. */
export interface Span { from: number; to: number }
export interface AgendaDay { date: ISODate; fresh: Span[]; size: number; revise: number[]; relearn: number[]; assess: number[]; lesson: boolean; minutes: number }
export interface Run { from: number; to: number; name: string }

/** Ayahs still to memorise, in the order they will be taken. Sixty pages is more than any fortnight holds. */
export const ahead = (order: number[], rows: PageRow[], b: BaselineMap, l: Ledger) => order.slice(0, 60).flatMap(p => toLearn(p, rows[p - 1], b, l))
/** How many ayahs from `at` come closest to `amount` pages. Ayahs are never split, and the end of a page is preferred when it is near. */
export function take(ids: number[], at: number, amount: number) {
  let best = at, size = 0, gap = amount
  for (let i = at, sum = 0; i < ids.length && sum < amount + 0.25; i++) {
    sum += ayahWeight(ids[i]); const ends = i + 1 === ids.length || pageOfAyah(ids[i + 1]) !== pageOfAyah(ids[i]), g = Math.abs(amount - sum) - (ends ? 0.2 : 0)
    if (g <= gap) { best = i + 1; gap = g; size = sum }
  }
  return { end: best, size }
}
export const spans = (ids: number[]) => { const out: Span[] = []; for (const id of ids) { const l = out.at(-1); if (l && l.to === id - 1) l.to = id; else out.push({ from: id, to: id }) } return out }
/** Running totals of a weekly amount, shared out by each day's study time and rounded up so that work is never left to the last day. */
export function spread(total: number, weights: number[], step: number) { const all = weights.reduce((a, b) => a + b, 0); let sum = 0; return weights.map(w => { sum += w; return all && total > 0 ? Math.min(total, Math.ceil((total * sum) / all / step - 1e-6) * step) : 0 }) }

export interface AgendaInput {
  settings: Settings; rows: PageRow[]; baseline: BaselineMap; ledger: Ledger; week: ISODate; today: ISODate; targets: Targets; pace: typeof DEFAULT_PACE
  order: number[]; old: number[]; weekDone: DayTotals; dayDone: DayTotals; queue: { today: number[]; held: number[] }; lesson?: ISODate }
/** The rest of the week, day by day. Today's share is fixed by what was left this morning, so finishing it does not bring more. */
export function agenda(i: AgendaInput): AgendaDay[] {
  const { settings: s, rows, baseline: b, today, targets: t, weekDone: w, dayDone: d, pace } = i, live = today >= s.start
  const days = range(maxDate(maxDate(i.week, s.start), today), minDate(addDays(i.week, 6), s.end)), minutes = days.map(x => s.minutes[weekday(x)] ?? 0); if (!days.length) return []
  const share = (k: 'new' | 'relearn' | 'assess', step: number) => spread(Math.max(0, step === 1 ? Math.round(t[k] - w[k] + d[k]) : t[k] - w[k] + d[k]), minutes, step).map(x => x - (step === 1 ? Math.round(d[k]) : d[k]))
  const ids = ahead(i.order, rows, b, i.ledger), lost = rows.filter(r => r.status === 'forgotten').map(r => r.page), fresh = share('new', 0.5), relearn = share('relearn', 1), assess = share('assess', 1)
  const due = new Map<ISODate, [number, number][]>(), put = (on: ISODate, p: number, gap: number) => { if (on <= days[days.length - 1]) (due.get(on) ?? due.set(on, []).get(on)!).push([p, gap]) }
  const next = (on: ISODate, p: number, gap: number) => { const n = LADDER.find(x => x > gap) ?? Math.round(gap * rows[p - 1].ease); put(addDays(on, n), p, n) }
  const queued = new Set([...i.queue.today, ...i.queue.held]); let wait: [number, number][] = live ? i.queue.held.map(p => [p, rows[p - 1].interval || 1]) : []
  for (const r of rows) if (r.due && standing(r, b) !== 'new' && !(live && queued.has(r.page))) put(maxDate(r.due, live ? addDays(today, 1) : days[0]), r.page, r.interval || 1)
  let at = 0, done = 0, tested = 0, redone = 0
  return days.map((date, n) => {
    let size = 0, mine: number[] = []
    if (fresh[n] - done > 0.1) { const c = take(ids, at, fresh[n] - done); mine = ids.slice(at, c.end); size = c.size; at = c.end; done += size }
    const a = Math.max(tested, Math.round(assess[n])), r = Math.max(redone, Math.round(relearn[n])), test = i.old.slice(tested, a), again = lost.slice(redone, r); tested = a; redone = r
    let revise: number[]
    if (live && date === today) { revise = i.queue.today; for (const p of revise) next(date, p, rows[p - 1].interval || 1) }
    else { const all = [...wait, ...(due.get(date) ?? [])].filter(([p]) => !again.includes(p)), cap = dailyRevisionPages(s, date, pace.revise), now = all.slice(0, cap); wait = all.slice(cap); revise = now.map(x => x[0]); for (const [p, g] of now) next(date, p, g) }
    // A page is heard again the day after it is memorised or relearned.
    for (const p of new Set([...mine.map(pageOfAyah), ...again])) put(addDays(date, 1), p, 1)
    return { date, fresh: spans(mine), size, revise: [...new Set(revise)].sort((x, y) => x - y), relearn: again, assess: test, lesson: i.lesson === date, minutes: Math.round(size * pace.new + revise.length * pace.revise + again.length * pace.relearn + test.length * pace.assess) }
  })
}

const ayahs = (a: number, z: number) => (a === z ? `ayah ${a}` : `ayahs ${a}–${z}`)
/** "An-Nisa, ayahs 1–6", or both surahs when the passage runs from one into the next. */
export function spanTitle({ from, to }: Span) { const a = ayahRef(from), z = ayahRef(to); return a.surah === z.surah ? `${a.surah.name}, ${ayahs(a.ayah, z.ayah)}` : `${a.surah.name} ${a.ayah} to ${z.surah.name} ${z.ayah}` }
/** "Top of page 77", "Rest of page 77", "Page 77" or "Pages 77–79". */
export function spanPages({ from, to }: Span) {
  const p = pageOfAyah(from), q = pageOfAyah(to); if (p !== q) return `Pages ${p}–${q}`
  const [a, z] = pageAyahs(p); return from === a && to === z ? `Page ${p}` : from === a ? `Top of page ${p}` : to === z ? `Rest of page ${p}` : `Middle of page ${p}`
}
/** Neighbouring pages of the same surah, joined. */
export function runs(list: number[]) { const out: Run[] = []; for (const p of [...list].sort((x, y) => x - y)) { const name = segments(p)[0].surah.name, l = out.at(-1); if (l && l.to === p - 1 && l.name === name) l.to = p; else out.push({ from: p, to: p, name }) } return out }
export const runPages = (r: Run) => (r.from === r.to ? `page ${r.from}` : `pages ${r.from}–${r.to}`)
