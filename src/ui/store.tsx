import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import * as repo from '../db/repo'
import { addDays, maxDate, today as readToday, weekStart } from '../lib/dates'
import { buildLedger, sessionPages, totals } from '../lib/ledger'
import { counts, cleanRate, graded } from '../lib/analytics'
import { buildQueue, assessable } from '../lib/queue'
import { dailyRevisionPages, paceMinutes, project, scope, suggestWeek } from '../lib/planner'
import { agenda } from '../lib/agenda'
import { tarteelSignals } from '../lib/tarteel/signals'
import { pageOfAyah, seq } from '../lib/quran'
import type { BaselineMap } from '../lib/baseline'
import type { WeekPlan } from '../lib/types'

function useCompute() {
  const [today, setToday] = useState(readToday)
  useEffect(() => { const f = () => setToday(readToday()); const t = setInterval(f, 30_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) } }, [])
  const settings = useLiveQuery(repo.getSettings), baselineRows = useLiveQuery(() => db.baseline.toArray()), rows = useLiveQuery(() => db.pages.orderBy('page').toArray())
  const allSessions = useLiveQuery(() => db.sessions.toArray()), reviews = useLiveQuery(() => db.reviews.toArray()), log = useLiveQuery(() => db.statusLog.toArray()), verifications = useLiveQuery(() => db.verifications.toArray())
  const ayahMarks = useLiveQuery(() => db.ayahMarks.toArray()), notes = useLiveQuery(() => db.notes.toArray()), weeks = useLiveQuery(() => db.weeks.toArray())
  const imports = useLiveQuery(() => db.imports.toArray()), tSessions = useLiveQuery(() => db.tSessions.toArray()), tMistakes = useLiveQuery(() => db.tMistakes.toArray())
  const ready = !!(settings && baselineRows && rows && rows.length === 604 && allSessions && reviews && log && verifications && ayahMarks && notes && weeks && imports && tSessions && tMistakes)
  const baseline = useMemo<BaselineMap>(() => Object.fromEntries((baselineRows ?? []).map(r => [r.surah, r.status])), [baselineRows])
  const sessions = useMemo(() => (allSessions ?? []).filter(s => !s.void).sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1)), [allSessions])
  const ledger = useMemo(() => buildLedger(sessions), [sessions])
  const signals = useMemo(() => tarteelSignals(tSessions ?? [], tMistakes ?? [], today), [tSessions, tMistakes, today])
  const thisWeek = settings && weekStart(maxDate(today, settings.start), settings.weekStartsOn), stored = weeks?.find(w => w.start === thisWeek), focus = stored?.focus
  const derived = useMemo(() => {
    if (!ready || !settings || !rows || !reviews || !thisWeek) return null
    const pace = paceMinutes(sessions, s => sessionPages(s).length), c = counts(rows, baseline), sc = scope(rows, baseline, ledger, settings, focus)
    const doneToday = new Set(graded(reviews).filter(r => r.date === today).map(r => r.page))
    const lesson = sessions.filter(s => s.type === 'teacher').sort((a, b) => (a.date < b.date ? 1 : -1))[0], assignment = lesson?.teacher && !lesson.teacher.assignmentDone && (lesson.teacher.assignment || lesson.teacher.assignmentRange) ? lesson : null
    const range = assignment?.teacher?.assignmentRange, assigned = new Set(range ? seq(pageOfAyah(range[0]), pageOfAyah(range[1])) : [])
    const capacity = dailyRevisionPages(settings, today, pace.revise), queue = buildQueue(rows, { today, baseline, signals, assigned, doneToday }, capacity)
    const clean = cleanRate(reviews, addDays(today, -28), today), projection = project({ settings, rows, baseline, ledger, today, overdue: queue.overdue, cleanRate: clean, reviseCapacity: capacity })
    const week = thisWeek, input = { settings, rows, baseline, ledger, sessions, start: week, today, pace }
    return { pace, counts: c, scope: sc, capacity, queue, projection, clean, week, input, lesson, assignment, assess: assessable(rows, baseline), weekDone: totals(ledger, week, addDays(week, 6)), doneToday }
  }, [ready, settings, rows, reviews, sessions, baseline, ledger, signals, today, thisWeek, focus])
  const plan = useMemo<WeekPlan | null>(() => { if (!derived) return null; if (stored) return stored; const s = suggestWeek(derived.input); return { start: derived.week, targets: s.targets, suggested: s.targets, why: s.why, edited: false, createdAt: '' } }, [derived, stored])
  // The week's plan is fixed when the week begins, so progress is measured against something stable.
  useEffect(() => { if (plan && !stored && settings && today >= settings.start && today <= settings.end) void repo.saveWeek({ ...plan, createdAt: new Date().toISOString() }) }, [plan, stored, settings, today])
  const days = useMemo(() => (derived && plan ? agenda({ ...derived.input, week: derived.week, targets: plan.targets, order: derived.scope.nextPages, old: derived.assess, weekDone: derived.weekDone, dayDone: totals(ledger, today, today), queue: { today: derived.queue.today.map(i => i.page), held: derived.queue.held.map(i => i.page) }, lesson: derived.assignment?.teacher?.next }) : []), [derived, plan, ledger, today])
  if (!ready || !derived || !plan) return null
  return { today, settings: settings!, baselineRows: baselineRows!, baseline, rows: rows!, sessions, reviews: reviews!, log: log!, verifications: verifications!, ayahMarks: ayahMarks!.filter(m => !m.void), notes: notes!.filter(n => !n.void), weeks: weeks!, imports: imports!, tSessions: tSessions!, tMistakes: tMistakes!, ledger, signals, plan, days, ...derived }
}
export type App = NonNullable<ReturnType<typeof useCompute>>
const Ctx = createContext<App | null>(null)
export function Provider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) { const v = useCompute(); return v ? <Ctx.Provider value={v}>{children}</Ctx.Provider> : <>{fallback}</> }
export const useApp = () => { const v = useContext(Ctx); if (!v) throw new Error('App data not ready'); return v }
