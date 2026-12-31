import { db } from './db'
import { today, stamp, type ISODate } from '../lib/dates'
import { seedBaseline, pageBaseline, type BaselineMap } from '../lib/baseline'
import { blankPage, foldPage, statusAfter } from '../lib/engine'
import { ALL_PAGES, pageAyahs, pageOfAyah, seq } from '../lib/quran'
import { DEFAULT_SETTINGS, type Baseline, type Grade, type ImportRow, type Outcome, type PageRow, type Session, type SessionType, type Settings, type Source, type Status, type TeacherDetail, type TMistake, type TSession, type WeekPlan } from '../lib/types'

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`)
/** Strictly increasing, so two actions can never share a timestamp and history always replays in the order it happened. */
let tick = 0
const nowISO = () => { tick = Math.max(Date.now(), tick + 1); return new Date(tick).toISOString() }
const LOGS = () => [db.statusLog, db.reviews, db.verifications, db.sessions, db.ayahMarks, db.notes] as const
const PAGE_TABLES = () => [db.pages, db.statusLog, db.reviews, db.verifications, db.sessions, db.ayahMarks, db.notes, db.baseline, db.meta]

/** First run only. Existing rows are never overwritten, so app updates cannot touch saved data. */
export async function init() {
  await db.transaction('rw', db.meta, db.baseline, db.pages, async () => {
    if ((await db.baseline.count()) === 0) await db.baseline.bulkAdd(seedBaseline(nowISO()))
    const have = new Set(await db.pages.toCollection().primaryKeys()), missing = ALL_PAGES.filter(p => !have.has(p))
    if (missing.length) await db.pages.bulkAdd(missing.map(blankPage))
    if (!(await db.meta.get('settings'))) await db.meta.add({ key: 'settings', value: DEFAULT_SETTINGS })
  })
}
export const getSettings = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...((await db.meta.get('settings'))?.value as Partial<Settings> | undefined) })
export const saveSettings = (patch: Partial<Settings>) => db.transaction('rw', PAGE_TABLES(), async () => {
  const s = { ...(await getSettings()), ...patch }; await db.meta.put({ key: 'settings', value: s }); if (patch.maxInterval) await recompute(ALL_PAGES) })
const baselineMap = async (): Promise<BaselineMap> => Object.fromEntries((await db.baseline.toArray()).map(r => [r.surah, r.status]))

export async function recompute(pages: Iterable<number>) {
  const list = [...new Set(pages)]; if (!list.length) return
  const [log, rev, ver, s] = await Promise.all([db.statusLog.where('page').anyOf(list).toArray(), db.reviews.where('page').anyOf(list).toArray(), db.verifications.where('page').anyOf(list).toArray(), getSettings()])
  const by = <T extends { page: number }>(a: T[]) => { const m = new Map<number, T[]>(); for (const x of a) (m.get(x.page) ?? m.set(x.page, []).get(x.page)!).push(x); return m }
  const L = by(log), R = by(rev), V = by(ver)
  await db.pages.bulkPut(list.map(p => foldPage(p, L.get(p) ?? [], R.get(p) ?? [], V.get(p) ?? [], s.maxInterval)))
}
/** Reverses one action by voiding everything it wrote. The records stay in the database as history. */
export const undo = (op: string) => db.transaction('rw', PAGE_TABLES(), () => voidOp(op))
async function voidOp(op: string) {
  const pages = new Set<number>()
  for (const t of LOGS()) { const rows = await (t as typeof db.statusLog).where('op').equals(op).toArray(); for (const r of rows) if (r.page && t !== (db.sessions as unknown)) pages.add(r.page); if (rows.length) await (t as typeof db.statusLog).bulkPut(rows.map(r => ({ ...r, void: 1 as const }))) }
  await recompute(pages)
}

export interface Change { status: Status; reason?: string; never?: boolean }
export const setStatus = (pages: number[], c: Change) => db.transaction('rw', PAGE_TABLES(), async () => {
  const op = uid(), at = nowISO(), date = today(), rows = (await db.pages.bulkGet(pages)) as PageRow[]
  await db.statusLog.bulkAdd(rows.map(r => ({ id: uid(), op, at, date, page: r.page, prev: r.status, next: c.status, reason: c.reason ?? '', source: 'self' as const, ...(c.never !== undefined ? { never: c.never } : c.status === 'unassessed' ? { never: false } : {}) })))
  await recompute(pages); return op
})

export interface Result { grade: Grade; confidence?: 1 | 2 | 3; errors?: number }
export interface SessionDraft { type: SessionType; date: ISODate; from: number; to: number; minutes: number; notes: string; attention: number[]; pages?: number[]; results?: Record<number, Result>; origin?: Session['origin']; teacher?: TeacherDetail; outcomes?: Record<number, { outcome: Outcome; note?: string }> }
const touched = (d: SessionDraft) => d.pages ?? seq(pageOfAyah(d.from), pageOfAyah(d.to))

export function validateDraft(d: SessionDraft): string | null {
  if (!(d.from >= 1 && d.to <= 6236 && d.from <= d.to)) return 'The passage must end after it starts.'
  if (d.date > today()) return 'A session cannot be logged for a future date.'
  if (!(d.minutes >= 0 && d.minutes <= 1440)) return 'Duration must be between 0 minutes and 24 hours.'
  return null
}
interface Ctx { op: string; at: string; date: ISODate; base: BaselineMap; max: number }
/** Writes one page's grade and, for self-graded recall, the status it leads to. */
function grader({ op, at, date, base, max }: Ctx) {
  const status = async (row: PageRow, next: Status, source: Source, reason: string) => { if (row.status !== next || source === 'teacher') await db.statusLog.add({ id: uid(), op, at, date, page: row.page, prev: row.status, next, reason, source }) }
  const grade = async (page: number, r: Result, source: 'self' | 'teacher') => {
    await db.reviews.add({ id: uid(), op, at, date, page, grade: r.grade, source, ...(r.confidence ? { confidence: r.confidence } : {}), ...(r.errors !== undefined ? { errors: r.errors } : {}) })
    const before = (await db.pages.get(page))!, [L, R, V] = await Promise.all([db.statusLog.where('page').equals(page).toArray(), db.reviews.where('page').equals(page).toArray(), db.verifications.where('page').equals(page).toArray()])
    const after = foldPage(page, L, R, V, max), once = before.never !== true && pageBaseline(page, base) !== 'none'
    if (source === 'self') await status(before, statusAfter(before.status, r.grade, after, once), 'recall', `Recalled: ${r.grade}`)
  }
  return { status, grade }
}
export const saveSession = (d: SessionDraft, replace?: string) => {
  const err = validateDraft(d); if (err) return Promise.reject(new Error(err))
  return db.transaction('rw', PAGE_TABLES(), async () => {
    let at = d.date === today() ? nowISO() : stamp(d.date, (await db.sessions.where('date').equals(d.date).count()) * 1000)
    if (replace) { const old = await db.sessions.get(replace); if (old) { if (old.date === d.date) at = old.at; await voidOp(old.op) } }
    const id = uid(), op = id, base = await baselineMap(), s = await getSettings(), date = d.date
    await db.sessions.add({ id, op, at, date, type: d.type, from: d.from, to: d.to, minutes: Math.round(d.minutes), notes: d.notes.trim(), attention: d.attention, origin: d.origin ?? 'log', ...(d.pages ? { pages: d.pages } : {}), ...(d.teacher ? { teacher: d.teacher } : {}) })
    const { status, grade } = grader({ op, at, date, base, max: s.maxInterval })
    const pages = touched(d)
    if (d.type === 'teacher') {
      const words: Record<Outcome, [Grade, Status, string]> = { verified: ['excellent', 'secure', 'Verified by teacher'], corrections: ['good', 'learning', 'Teacher: minor corrections'], again: ['difficult', 'learning', 'Teacher asked to hear it again'] }
      for (const [p, o] of Object.entries(d.outcomes ?? {})) { const page = +p, [g, next, reason] = words[o.outcome], row = (await db.pages.get(page))!
        await db.verifications.add({ id: uid(), op, at, date, page, outcome: o.outcome, ...(o.note ? { note: o.note } : {}) }); await grade(page, { grade: g }, 'teacher')
        await status(row, o.outcome === 'corrections' && row.status === 'secure' ? 'secure' : next, 'teacher', o.note ? `${reason}: ${o.note}` : reason) }
    } else for (const page of pages) {
      const row = (await db.pages.get(page))!, r = d.results?.[page]
      if (d.type === 'new' || d.type === 'relearn') {
        await db.reviews.add({ id: uid(), op, at, date, page, grade: 'learned', source: 'self' })
        if (row.status !== 'secure') await status(row, 'learning', 'session', d.type === 'new' ? 'New memorisation' : 'Relearned')
      }
      if (r) await grade(page, r, 'self')
      else if (d.attention.includes(page)) await db.statusLog.add({ id: uid(), op, at, date, page, prev: row.status, next: row.status === 'forgotten' ? 'forgotten' : 'learning', reason: 'Flagged for attention', source: 'self' })
    }
    await recompute(d.type === 'teacher' ? Object.keys(d.outcomes ?? {}).map(Number) : pages)
    return id
  })
}
/** Adds one graded page to a running recitation, creating the session on the first page so nothing is lost if the app closes. Grading a page again replaces its earlier grade. */
export const recitePage = (i: { session: string | null; type: 'revision' | 'assessment'; page: number; result: Result; minutes: number }) => db.transaction('rw', PAGE_TABLES(), async () => {
  const at = nowISO(), date = today(), old = i.session ? await db.sessions.get(i.session) : undefined, live = old && !old.void && old.date === date ? old : undefined, op = live?.id ?? uid()
  const pages = [...new Set([...(live?.pages ?? []), i.page])], lo = pageAyahs(Math.min(...pages))[0], hi = pageAyahs(Math.max(...pages))[1]
  await db.sessions.put({ ...(live ?? { id: op, op, at, date, type: i.type, notes: '', attention: [], origin: 'recite' as const }), pages, from: lo, to: hi, minutes: Math.max(live?.minutes ?? 0, Math.round(i.minutes)) })
  if (live?.pages?.includes(i.page)) { for (const t of [db.statusLog, db.reviews] as (typeof db.statusLog)[]) { const rows = (await t.where('op').equals(op).toArray()).filter(r => r.page === i.page); if (rows.length) await t.bulkPut(rows.map(r => ({ ...r, void: 1 as const }))) } await recompute([i.page]) }
  await grader({ op, at, date, base: await baselineMap(), max: (await getSettings()).maxInterval }).grade(i.page, i.result, 'self')
  await recompute([i.page]); return op
})
/** Edits details that do not affect totals by page, schedules or statuses. */
export const patchSession = (id: string, patch: Partial<Pick<Session, 'notes' | 'minutes' | 'teacher'>>) => db.sessions.update(id, patch)

export const setBaseline = (changes: Record<number, Baseline>) => db.transaction('rw', db.baseline, async () => {
  const at = nowISO()
  for (const [k, to] of Object.entries(changes)) { const r = await db.baseline.get(+k); if (r && r.status !== to) await db.baseline.put({ ...r, status: to, origin: 'confirmed', log: [...r.log, { at, from: r.status, to }] }) }
})
export const markAyah = async (ayah: number, status: Status, note = '') => { const op = uid(); await db.ayahMarks.add({ id: uid(), op, at: nowISO(), date: today(), ayah, status, note }); return op }
export const addNote = async (page: number, text: string) => { const op = uid(); await db.notes.add({ id: uid(), op, at: nowISO(), date: today(), page, text: text.trim() }); return op }
export const saveWeek = (w: WeekPlan) => db.weeks.put(w)

// ---- Tarteel. Imports live in their own tables and never write to pages, statuses, sessions or reviews.
export const importTarteel = (row: Omit<ImportRow, 'status' | 'duplicates' | 'sessions' | 'mistakes'>, sessions: TSession[], mistakes: TMistake[]) => db.transaction('rw', db.imports, db.tSessions, db.tMistakes, async () => {
  let fresh = [0, 0], dup = 0
  const put = async <T extends { key: string; importIds: string[] }>(t: { bulkGet(k: string[]): PromiseLike<(T | undefined)[]>; bulkPut(r: T[]): PromiseLike<unknown> }, rows: T[], n: number) => {
    const old = await t.bulkGet(rows.map(r => r.key)); await t.bulkPut(rows.map((r, i) => { const o = old[i]; if (o) dup++; else fresh[n]++; return o ? { ...o, importIds: [...new Set([...o.importIds, row.id])] } : { ...r, importIds: [row.id] } })) }
  await put(db.tSessions, sessions, 0); await put(db.tMistakes, mistakes, 1)
  const r: ImportRow = { ...row, status: 'active', sessions: fresh[0], mistakes: fresh[1], duplicates: dup }; await db.imports.add(r); return r
})
/** Removes only records that no other active import also contains. */
export const undoImport = (id: string) => db.transaction('rw', db.imports, db.tSessions, db.tMistakes, async () => {
  for (const t of [db.tSessions, db.tMistakes] as unknown as (typeof db.tSessions)[]) { const rows = await t.where('importIds').equals(id).toArray(); const keep = rows.map(r => ({ ...r, importIds: r.importIds.filter(x => x !== id) }))
    await t.bulkDelete(keep.filter(r => !r.importIds.length).map(r => r.key)); await t.bulkPut(keep.filter(r => r.importIds.length)) }
  await db.imports.update(id, { status: 'undone', undoneAt: nowISO() })
})
