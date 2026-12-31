import { addDays, daysBetween, maxDate, minDate, range, weekday, weekStart, type ISODate } from './dates'
import { LADDER } from './engine'
import { standing, type BaselineMap } from './baseline'
import { totals, type Ledger } from './ledger'
import { ALL_PAGES } from './quran'
import type { PageRow, Session, Settings, Targets } from './types'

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
export interface Scope { done: number; remaining: number; goal: number; left: number; nextPages: number[] }
/** What is left to memorise, and in which order. A page that is partly memorised stays in scope for its remainder. */
export function scope(rows: PageRow[], b: BaselineMap, l: Ledger, s: Settings): Scope {
  const need = (p: number) => { const cov = l.newByPage.get(p) ?? 0, st = standing(rows[p - 1], b); return cov > 0 ? (cov > 0.995 ? 0 : 1 - cov) : st === 'new' ? 1 : 0 }
  const list = ALL_PAGES.filter(p => need(p) > 0); const remaining = list.reduce((n, p) => n + need(p), 0), done = l.total.new
  if (s.order === 'reverse') list.reverse()
  // Finish a started page first, then continue from the chosen starting point.
  const at = s.nextPage ? list.findIndex(p => (s.order === 'reverse' ? p <= s.nextPage! : p >= s.nextPage!)) : 0
  const ordered = at > 0 ? [...list.slice(at), ...list.slice(0, at)] : list
  const started = ordered.filter(p => (l.newByPage.get(p) ?? 0) > 0)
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

export function suggestWeek(i: PlanInput): { targets: Targets; reasons: string[] } {
  const { settings: s, rows, baseline: b, ledger: l, start } = i, pace = i.pace ?? DEFAULT_PACE
  const from = maxDate(start, s.start), to = minDate(addDays(start, 6), s.end), reasons: string[] = []
  if (from > to) return { targets: { new: 0, revise: 0, relearn: 0, assess: 0, teacher: 0 }, reasons: ['This week is outside your programme dates.'] }
  const share = (daysBetween(from, to) + 1) / 7, cap = capacityMinutes(s, from, to), sc = scope(rows, b, l, s)
  const count = (st: string) => rows.filter(r => standing(r, b) === st).length
  // 1. Revision is budgeted before anything else.
  const demand = [...forecast(rows.filter(r => r.status !== 'forgotten'), b, from, to).values()].reduce((x, y) => x + y, 0)
  const room = Math.floor((cap * Math.max(0.3, s.revisionShare)) / pace.revise), revise = Math.min(demand, room); let left = cap - revise * pace.revise
  if (demand > room) reasons.push(`${demand} reviews fall due, more than fits. The ${revise} most urgent are planned and the rest wait their turn.`)
  else if (demand) reasons.push(`${demand} reviews fall due this week. Their time is set aside first.`)
  // 2. Relearning what has slipped, then reassessing what is only remembered historically.
  const lost = count('forgotten'), relearn = Math.min(lost, Math.max(lost ? 1 : 0, Math.floor(Math.min(cap * 0.25, left) / pace.relearn))); left -= relearn * pace.relearn
  if (lost) reasons.push(`${lost} forgotten page${lost === 1 ? '' : 's'} need relearning. ${relearn === lost ? 'All are' : `${relearn} ${relearn === 1 ? 'is' : 'are'}`} planned.`)
  const waiting = count('unassessed'), horizon = Math.max(3, 10 - Math.floor(daysBetween(s.start, from) / 7))
  const assess = Math.max(0, Math.min(waiting, Math.ceil((waiting / horizon) * share), Math.floor(Math.min(cap * 0.25, left) / pace.assess))); left -= assess * pace.assess
  if (waiting) reasons.push(`${waiting} previously memorised pages have not been reassessed. ${assess} a week clears them steadily.`)
  // 3. New memorisation takes the time that remains, bounded by what recent weeks show is realistic.
  const weeksLeft = Math.max(share, weeksBetween(from, s.end)), required = (sc.left / weeksLeft) * share
  const past = [1, 2, 3, 4].map(n => addDays(start, -7 * n)).filter(d => d >= weekStart(s.start, s.weekStartsOn)).map(d => totals(l, d, addDays(d, 6)).new)
  const recent = past.length >= 2 ? past.reduce((a, c) => a + c, 0) / past.length : null
  const ramp = recent === null ? Infinity : Math.max(recent * 1.25, recent + 2) * share, time = Math.max(0, left) / pace.new
  let fresh = Math.min(required * 1.05, time, ramp, sc.left)
  if (demand > room * 1.5 && fresh > 1) { fresh *= 0.6; reasons.push('New memorisation is reduced until the revision backlog shrinks.') }
  else if (ramp < required && ramp <= time) reasons.push(`Reaching your goal would need ${pagesText(required)} new pages this week. Recent weeks averaged ${pagesText(recent!)}, so the plan steps up gradually instead.`)
  else if (time < required) reasons.push(`Your study time leaves room for about ${pagesText(time)} new pages. The goal alone would ask for ${pagesText(required)}.`)
  else if (sc.left) reasons.push(`${pagesText(fresh)} new pages keeps you on course for ${fmtEnd(s.end)}.`)
  return { targets: { new: half(fresh), revise, relearn, assess, teacher: share < 0.5 ? 1 : 3 }, reasons }
}
const pagesText = (n: number) => { const h = half(n); return h % 1 ? `${Math.floor(h) || ''}½` : String(h) }
const fmtEnd = (d: ISODate) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'))

export type Course = 'before' | 'ahead' | 'on' | 'slightly' | 'behind' | 'complete' | 'ended'
export const COURSE_LABEL: Record<Course, string> = { before: 'Not started', ahead: 'Ahead of schedule', on: 'On schedule', slightly: 'Slightly behind', behind: 'Significantly behind', complete: 'Goal reached', ended: 'Programme ended' }
export interface Projection {
  course: Course; expected: number; lagWeeks: number; pace: number | null; required: number; weeksLeft: number; finish: ISODate | null; byEnd: number | null
  explanation: string; sustainable: { ok: boolean; text: string } | null; recovery: string[] }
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
  const explanation = course === 'before' ? `Starts ${fmtEnd(s.start)}. ${p(sc.left)} pages over ${Math.round(weeksLeft)} weeks is ${p(required)} a week.`
    : course === 'complete' ? 'Every page in your goal has been memorised. Revision now carries the programme.'
    : course === 'ended' ? `The programme ended with ${p(sc.done)} of ${p(sc.goal)} pages memorised.`
    : gap < 0.5 ? `${p(sc.done)} pages memorised, which is where an even pace would have you.`
    : `${p(sc.done)} pages memorised. An even pace would be ${p(expected)} by now, so you are ${p(gap)} pages ${sc.done > expected ? 'ahead' : 'behind'}.`
  let sustainable: Projection['sustainable'] = null
  if (i.cleanRate !== null || i.overdue) {
    const heavy = i.overdue > i.reviseCapacity * 3, weak = i.cleanRate !== null && i.cleanRate < 0.7
    sustainable = heavy || weak ? { ok: false, text: heavy ? `${i.overdue} pages are overdue, over three days of revision. Slow new pages until that falls.` : `Only ${Math.round(i.cleanRate! * 100)}% of recent recalls were clean. New pages are outrunning retention.` } : i.overdue > i.reviseCapacity ? { ok: false, text: `${i.cleanRate !== null ? `${Math.round(i.cleanRate * 100)}% of recent recalls were clean, but ` : ''}${i.overdue} pages are overdue. Clear those before adding more.` } : { ok: true, text: i.cleanRate !== null ? `${Math.round(i.cleanRate * 100)}% of recent recalls were clean and revision is keeping up.` : 'Revision is keeping up.' }
  }
  const recovery: string[] = []
  if (course === 'slightly' || course === 'behind') {
    const safe = Math.max(pace ?? 0, 0.5) * 1.2
    recovery.push(`${p(sc.left)} pages remain over ${Math.round(weeksLeft * 10) / 10} weeks.`)
    recovery.push('Revision time stays protected. Missed new pages are not added to next week.')
    if (pace !== null) recovery.push(required <= safe ? `Raising your pace from ${p(pace)} to ${p(required)} pages a week closes the gap by the end date.` : `Closing the gap would take ${p(required)} pages a week against a recent ${p(pace)}. At a sustainable ${p(safe)} you would reach ${p(Math.min(sc.goal, sc.done + safe * weeksLeft))} of ${p(sc.goal)} pages by ${fmtEnd(s.end)}.`)
    else recovery.push(`An even spread from here is ${p(required)} pages a week.`)
    if (i.overdue) recovery.push(`Clear the ${i.overdue} overdue pages first. They cost least to save now.`)
  }
  return { course, expected, lagWeeks, pace, required, weeksLeft, finish, byEnd, explanation, sustainable, recovery }
}
/** Daily revision limit in pages, from the day's study time. */
export const dailyRevisionPages = (s: Settings, date: ISODate, paceRevise = DEFAULT_PACE.revise) => Math.max(3, Math.round(((s.minutes[weekday(date)] ?? 0) * s.revisionShare) / paceRevise))
