import { addDays, daysBetween, maxDate, minDate, range, weekday, weekStart, type ISODate } from './dates'
import { LADDER } from './engine'
import { standing, type BaselineMap } from './baseline'
import { totals, type Ledger } from './ledger'
import { ALL_PAGES, ayahWeight, segments, seq } from './quran'
import type { PageRow, Session, Settings, Targets, Why } from './types'

export const DEFAULT_PACE = { new: 45, revise: 4, relearn: 20, assess: 4 }
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0 }
const half = (n: number) => Math.round(n * 2) / 2
/** Minutes per page, learned from the user's own timed sessions once there are five of a kind. */
export function paceMinutes(sessions: Session[], pagesOf: (s: Session) => number) {
  const out = { ...DEFAULT_PACE }; const kinds = { new: 'new', revise: 'revision', relearn: 'relearn', assess: 'assessment' } as const
  for (const k of Object.keys(kinds) as (keyof typeof kinds)[]) {
    const r = sessions.filter(s => !s.void && s.type === kinds[k] && s.minutes > 0).map(s => s.minutes / Math.max(0.2, pagesOf(s)))
    if (r.length >= 5) out[k] = Math.min(DEFAULT_PACE[k] * 3, Math.max(DEFAULT_PACE[k] / 3, median(r)))
  }
  return out
}
/** The ayahs of a page still to be memorised. Where a new surah shares its page with one already known, only the new surah's part counts. */
export function toLearn(page: number, row: PageRow, b: BaselineMap, l: Ledger): number[] {
  const begun = l.newByPage.has(page); if (!begun && row.status !== 'unassessed') return []
  const all = segments(page), part = row.never == null ? all.filter(x => b[x.surah.id] === 'none') : []
  const from = part.length && part.length < all.length ? part : begun || standing(row, b) === 'new' ? all : []
  return from.flatMap(x => seq(x.first, x.last)).filter(id => !l.newAyahs.has(id))
}
export interface Scope { done: number; remaining: number; goal: number; left: number; nextPages: number[] }
/** What is left to memorise, and in which order. A page that is partly memorised stays in scope for its remainder. */
export function scope(rows: PageRow[], b: BaselineMap, l: Ledger, s: Settings, focus?: number): Scope {
  const need = new Map(ALL_PAGES.map(p => [p, toLearn(p, rows[p - 1], b, l).reduce((n, id) => n + ayahWeight(id), 0)]))
  const list = ALL_PAGES.filter(p => need.get(p)! > 0); const remaining = list.reduce((n, p) => n + need.get(p)!, 0), done = l.total.new
  if (s.order === 'reverse') list.reverse()
  // A page chosen for the week comes before everything. Otherwise finish a started page first, then continue from the chosen starting point.
  const from = focus ?? s.nextPage, at = from ? list.findIndex(p => (s.order === 'reverse' ? p <= from : p >= from)) : 0
  const ordered = at > 0 ? [...list.slice(at), ...list.slice(0, at)] : list
  const started = focus ? [] : ordered.filter(p => (l.newByPage.get(p) ?? 0) > 0)
  const goal = s.goalPages ?? done + remaining
  return { done, remaining, goal, left: Math.max(0, Math.min(remaining, goal - done)), nextPages: [...started, ...ordered.filter(p => !started.includes(p))] }
}
/** Reviews that will fall due between two dates if they go normally, including repeat visits at short intervals. */
export function forecast(rows: PageRow[], b: BaselineMap, from: ISODate, to: ISODate) {
  const days = new Map<ISODate, number>(range(from, to).map(d => [d, 0]))
  for (const r of rows) { if (!r.due || standing(r, b) === 'new') continue
    let d = maxDate(r.due, from), i = r.interval || 1
    while (d <= to) { days.set(d, (days.get(d) ?? 0) + 1); i = LADDER.find(x => x > i) ?? Math.round(i * r.ease); d = addDays(d, i) } }
  return days
}
export const weeksBetween = (a: ISODate, b: ISODate) => Math.max(0, (daysBetween(a, b) + 1) / 7)
export const capacityMinutes = (s: Settings, from: ISODate, to: ISODate) => range(from, to).reduce((n, d) => n + (s.minutes[weekday(d)] ?? 0), 0)
export interface PlanInput { settings: Settings; rows: PageRow[]; baseline: BaselineMap; ledger: Ledger; sessions: Session[]; start: ISODate; today: ISODate; pace?: typeof DEFAULT_PACE }

export function suggestWeek(i: PlanInput): { targets: Targets; why: Why } {
  const { settings: s, rows, baseline: b, ledger: l, start } = i, pace = i.pace ?? DEFAULT_PACE
  const from = maxDate(start, s.start), to = minDate(addDays(start, 6), s.end), why: Why = {}
  if (from > to) return { targets: { new: 0, revise: 0, relearn: 0, assess: 0, teacher: 0 }, why }
  const share = (daysBetween(from, to) + 1) / 7, cap = capacityMinutes(s, from, to), sc = scope(rows, b, l, s)
  const count = (st: string) => rows.filter(r => standing(r, b) === st).length
  // 1. Revision is budgeted before anything else.
  const demand = [...forecast(rows.filter(r => r.status !== 'forgotten'), b, from, to).values()].reduce((x, y) => x + y, 0)
  const room = Math.floor((cap * Math.max(0.3, s.revisionShare)) / pace.revise), revise = Math.min(demand, room); let left = cap - revise * pace.revise
  if (demand > room) why.revise = `${demand} due, most urgent first`
  else if (demand) why.revise = 'Everything due this week'
  // 2. Relearning what has slipped, then reassessing what is only remembered historically.
  const lost = count('forgotten'), relearn = Math.min(lost, Math.max(lost ? 1 : 0, Math.floor(Math.min(cap * 0.25, left) / pace.relearn))); left -= relearn * pace.relearn
  if (lost) why.relearn = relearn === lost ? 'Every forgotten page' : `${lost} forgotten in all`
  const waiting = count('unassessed'), horizon = Math.max(3, 10 - Math.floor(daysBetween(s.start, from) / 7))
  const assess = Math.max(0, Math.min(waiting, Math.ceil((waiting / horizon) * share), Math.floor(Math.min(cap * 0.25, left) / pace.assess))); left -= assess * pace.assess
  if (waiting) { const n = assess ? Math.ceil(waiting / assess) : 0; why.assess = `Memorised before, ${waiting} left${n > 1 ? `, about ${n} weeks` : ''}` }
  // 3. New memorisation takes the time that remains, bounded by what recent weeks show is realistic.
  const weeksLeft = Math.max(share, weeksBetween(from, s.end)), required = (sc.left / weeksLeft) * share
  const past = [1, 2, 3, 4].map(n => addDays(start, -7 * n)).filter(d => d >= weekStart(s.start, s.weekStartsOn)).map(d => totals(l, d, addDays(d, 6)).new)
  const recent = past.length >= 2 ? past.reduce((a, c) => a + c, 0) / past.length : null
  const ramp = recent === null ? Infinity : Math.max(recent * 1.25, recent + 2) * share, follow = echoes(daysBetween(from, to) + 1), time = Math.max(0, left) / (pace.new + follow * pace.revise)
  let fresh = Math.min(required * 1.05, time, ramp, sc.left)
  if (demand > room * 1.5 && fresh > 1) { fresh *= 0.6; why.new = 'Held back while revision catches up' }
  else if (ramp < required && ramp <= time) why.new = `Building up from ${pagesText(recent!)} a week, goal needs ${pagesText(required)}`
  else if (time < required) why.new = `All your study time allows, goal needs ${pagesText(required)}`
  else if (sc.left) why.new = `Enough to finish by ${fmtEnd(s.end)}`
  // Each new page is heard again within the week, and that revision is part of the plan too.
  const again = Math.round(half(fresh) * follow); if (again && !demand) why.revise = 'Each new page again the next day'
  why.teacher = share < 0.5 ? 'One, as the week is short' : 'You expect 2 to 4 a week'
  return { targets: { new: half(fresh), revise: revise + again, relearn, assess, teacher: share < 0.5 ? 1 : 3 }, why }
}
/** Reviews a new page brings before the week is out, averaged over the days it could be learned on. */
const echoes = (days: number) => { let n = 0; for (let d = 0; d < days; d++) for (let at = d, i = 0; i < LADDER.length && (at += LADDER[i]) < days; i++) n++; return n / days }
const pagesText = (n: number) => { const h = half(n); return h % 1 ? `${Math.floor(h) || ''}½` : String(h) }
const fmtEnd = (d: ISODate) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'))

export type Course = 'before' | 'ahead' | 'on' | 'slightly' | 'behind' | 'complete' | 'ended'
export const COURSE_LABEL: Record<Course, string> = { before: 'Not started', ahead: 'Ahead of schedule', on: 'On schedule', slightly: 'Slightly behind', behind: 'Significantly behind', complete: 'Goal reached', ended: 'Programme ended' }
export interface Projection {
  course: Course; expected: number; lagWeeks: number; pace: number | null; required: number; weeksLeft: number; finish: ISODate | null; byEnd: number | null
  explanation: string; sustainable: { ok: boolean; text: string } | null; recovery: { do: string; why: string }[] }
export function project(i: { settings: Settings; rows: PageRow[]; baseline: BaselineMap; ledger: Ledger; today: ISODate; overdue: number; cleanRate: number | null; reviseCapacity: number }): Projection {
  const { settings: s, ledger: l, today } = i, sc = scope(i.rows, i.baseline, l, s)
  const totalDays = daysBetween(s.start, s.end) + 1, gone = Math.min(totalDays, Math.max(0, daysBetween(s.start, today))), perWeek = (sc.goal / totalDays) * 7
  const weeksLeft = today > s.end ? 0 : weeksBetween(maxDate(today, s.start), s.end), required = weeksLeft ? sc.left / weeksLeft : 0
  const expected = (sc.goal * gone) / totalDays, lagWeeks = perWeek ? (sc.done - expected) / perWeek : 0
  // Pace is the median of whole weeks, so a few unusually productive days cannot distort it.
  const first = [...l.days.keys()].filter(d => l.days.get(d)!.new > 0).sort()[0], base = first ? maxDate(first, addDays(today, -56)) : today
  const history = first ? daysBetween(first, today) + 1 : 0, weeks: number[] = []
  for (let e = today; addDays(e, -6) >= base && weeks.length < 8; e = addDays(e, -7)) weeks.push(totals(l, addDays(e, -6), e).new)
  const pace = history >= 14 && weeks.length >= 2 ? (weeks.length === 2 ? Math.min(...weeks) : median(weeks)) : null
  const finish = pace && sc.left ? addDays(today, Math.ceil((sc.left / pace) * 7)) : null, byEnd = pace !== null ? Math.min(sc.goal, sc.done + pace * weeksLeft) : null
  const course: Course = sc.goal > 0 && sc.left < 0.01 ? 'complete' : today < s.start ? 'before' : today > s.end ? 'ended' : lagWeeks >= 0.75 ? 'ahead' : lagWeeks > -0.75 || gone < 7 ? 'on' : lagWeeks > -2 ? 'slightly' : 'behind'
  const p = pagesText, gap = Math.abs(sc.done - expected)
  const explanation = course === 'before' ? `${p(sc.left)} pages, about ${p(required)} a week`
    : course === 'complete' ? 'Every page in your goal is memorised'
    : course === 'ended' ? `${p(sc.done)} of ${p(sc.goal)} pages memorised`
    : gap < 0.5 ? `${p(sc.done)} pages memorised, level with an even pace`
    : `${p(sc.done)} pages memorised, ${p(gap)} ${sc.done > expected ? 'ahead of' : 'behind'} an even pace`
  let sustainable: Projection['sustainable'] = null
  if (i.cleanRate !== null || i.overdue) {
    const heavy = i.overdue > i.reviseCapacity * 3, weak = i.cleanRate !== null && i.cleanRate < 0.7
    sustainable = heavy || weak ? { ok: false, text: heavy ? `${i.overdue} pages are overdue, over three days of revision. Slow new pages until that falls.` : `Only ${Math.round(i.cleanRate! * 100)}% of recent recalls were clean. New pages are outrunning retention.` } : i.overdue > i.reviseCapacity ? { ok: false, text: `${i.cleanRate !== null ? `${Math.round(i.cleanRate * 100)}% of recent recalls were clean, but ` : ''}${i.overdue} pages are overdue. Clear those before adding more.` } : { ok: true, text: i.cleanRate !== null ? `${Math.round(i.cleanRate * 100)}% of recent recalls were clean and revision is keeping up.` : 'Revision is keeping up.' }
  }
  const recovery: Projection['recovery'] = []
  if (course === 'slightly' || course === 'behind') {
    const safe = Math.max(pace ?? 0, 0.5) * 1.2
    if (i.overdue) recovery.push({ do: `Clear ${i.overdue} overdue page${i.overdue === 1 ? '' : 's'} first`, why: 'They cost least to save now' })
    recovery.push(pace === null ? { do: `Aim for ${p(required)} new pages a week`, why: `An even spread to ${fmtEnd(s.end)}` } : required <= safe ? { do: `Go from ${p(pace)} to ${p(required)} new pages a week`, why: `Closes the gap by ${fmtEnd(s.end)}` } : { do: `Build up to ${p(safe)} new pages a week`, why: `Reaches ${p(Math.min(sc.goal, sc.done + safe * weeksLeft))} of ${p(sc.goal)} by ${fmtEnd(s.end)}. All of them would take ${p(required)} a week` })
    recovery.push({ do: 'Let missed pages go', why: 'They are not added to next week' })
  }
  return { course, expected, lagWeeks, pace, required, weeksLeft, finish, byEnd, explanation, sustainable, recovery }
}
/** Daily revision limit in pages, from the day's study time. */
export const dailyRevisionPages = (s: Settings, date: ISODate, paceRevise = DEFAULT_PACE.revise) => Math.max(3, Math.round(((s.minutes[weekday(date)] ?? 0) * s.revisionShare) / paceRevise))
