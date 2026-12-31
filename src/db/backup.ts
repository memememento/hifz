import type { Table } from 'dexie'
import { db } from './db'
import { init, recompute, saveSettings } from './repo'
import { isISODate } from '../lib/dates'
import { ALL_PAGES } from '../lib/quran'
const TABLES = ['meta', 'baseline', 'pages', 'statusLog', 'reviews', 'verifications', 'sessions', 'ayahMarks', 'notes', 'weeks', 'imports', 'tSessions', 'tMistakes'] as const
type Name = (typeof TABLES)[number]
type Row = Record<string, unknown>
export interface Backup { app: 'hifz'; format: 1; exportedAt: string; checksum: string; counts: Record<Name, number>; tables: Record<Name, Row[]> }
const table = (n: Name) => db[n] as unknown as Table<Row, string | number>
const KEY: Record<Name, string> = { meta: 'key', baseline: 'surah', pages: 'page', statusLog: 'id', reviews: 'id', verifications: 'id', sessions: 'id', ayahMarks: 'id', notes: 'id', weeks: 'start', imports: 'id', tSessions: 'key', tMistakes: 'key' }
async function digest(text: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') }
export async function createBackup(): Promise<Backup> {
  const tables = {} as Backup['tables'], counts = {} as Backup['counts']
  await db.transaction('r', TABLES.map(table), async () => { for (const n of TABLES) { tables[n] = await table(n).toArray(); counts[n] = tables[n].length } })
  return { app: 'hifz', format: 1, exportedAt: new Date().toISOString(), checksum: await digest(JSON.stringify(tables)), counts, tables }
}
const page = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 604, ayah = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 6236
const oneOf = (...a: string[]) => (v: unknown) => a.includes(v as string), str = (v: unknown) => typeof v === 'string' && v.length > 0
const STATUS = oneOf('secure', 'learning', 'forgotten', 'unassessed'), logged = (r: Row) => str(r.id) && str(r.op) && str(r.at) && isISODate(r.date)
const CHECK: Record<Name, (r: Row) => boolean> = {
  meta: r => str(r.key), baseline: r => Number.isInteger(r.surah) && (r.surah as number) >= 1 && (r.surah as number) <= 114 && oneOf('full', 'partial', 'none', 'unknown')(r.status) && Array.isArray(r.log), pages: r => page(r.page) && STATUS(r.status),
  statusLog: r => logged(r) && page(r.page) && STATUS(r.next) && STATUS(r.prev), reviews: r => logged(r) && page(r.page) && oneOf('excellent', 'good', 'difficult', 'forgotten', 'learned')(r.grade),
  verifications: r => logged(r) && page(r.page) && oneOf('verified', 'corrections', 'again')(r.outcome), sessions: r => logged(r) && ayah(r.from) && ayah(r.to) && (r.from as number) <= (r.to as number) && oneOf('new', 'revision', 'relearn', 'assessment', 'teacher')(r.type),
  ayahMarks: r => logged(r) && ayah(r.ayah) && STATUS(r.status), notes: r => logged(r) && page(r.page), weeks: r => isISODate(r.start) && !!r.targets, imports: r => str(r.id) && str(r.hash),
  tSessions: r => str(r.key) && Array.isArray(r.importIds), tMistakes: r => str(r.key) && ayah(r.ayah) && page(r.page) && Array.isArray(r.importIds) }
/** Checks a file completely before anything is written. Throws a readable error if it is not a sound backup. */
export async function readBackup(text: string): Promise<Backup> {
  let b: Backup; try { b = JSON.parse(text) } catch { throw new Error('This file is not valid JSON. It may be incomplete.') }
  if (!b || b.app !== 'hifz' || !b.tables) throw new Error('This is not a Hifz backup file.')
  if (b.format !== 1) throw new Error('This backup was made by a newer version of the app. Update the app, then try again.')
  for (const n of TABLES) { if (!Array.isArray(b.tables[n])) throw new Error(`The backup is missing its “${n}” records.`); const bad = b.tables[n].findIndex(r => !r || !CHECK[n](r)); if (bad >= 0) throw new Error(`The backup has a damaged record in “${n}” (number ${bad + 1}). Nothing was changed.`) }
  if (b.checksum !== (await digest(JSON.stringify(b.tables)))) throw new Error('The backup’s contents do not match its checksum, so it was altered or damaged. Nothing was changed.')
  return b
}
export async function snapshot(reason: string) {
  const b = await createBackup(), c = b.counts
  await db.snapshots.add({ at: b.exportedAt, reason, json: JSON.stringify(b), summary: `${c.sessions} sessions, ${c.statusLog} status changes, ${c.reviews} reviews` })
  const ids = await db.snapshots.orderBy('id').primaryKeys(); if (ids.length > 7) await db.snapshots.bulkDelete(ids.slice(0, ids.length - 7))
}
/** 'replace' makes this device match the backup. 'merge' only adds records this device lacks. Both keep a safety copy first. */
export async function restore(b: Backup, mode: 'replace' | 'merge') {
  await snapshot(mode === 'replace' ? 'Before restoring a backup' : 'Before merging a backup'); let added = 0
  await db.transaction('rw', TABLES.map(table), async () => {
    for (const n of TABLES) {
      const t = table(n), rows = b.tables[n]
      if (mode === 'replace') { await t.clear(); await t.bulkAdd(rows); added += rows.length }
      else if (n === 'baseline') for (const r of rows) { const mine = await t.get(r.surah as number); if (r.status !== 'unknown' && mine?.status === 'unknown') { await t.put(r); added++ } }
      else if (n !== 'pages' && n !== 'meta') { const have = new Set(await t.toCollection().primaryKeys()), fresh = rows.filter(r => !have.has(r[KEY[n]] as string)); await t.bulkAdd(fresh); added += fresh.length }
    }
  })
  await init(); await db.transaction('rw', [db.pages, db.statusLog, db.reviews, db.verifications, db.meta], () => recompute(ALL_PAGES)); return added
}
export const fileName = () => `hifz-backup-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`
/** Opens the iPhone share sheet when available, so the file can go to iCloud Drive. Otherwise downloads it. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const text = JSON.stringify(await createBackup()), file = new File([text], fileName(), { type: 'application/json' })
  let how: 'shared' | 'downloaded' = 'downloaded'
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Hifz backup' }); how = 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; download(file) } } else download(file)
  await saveSettings({ lastBackup: new Date().toISOString() }); return how
}
export function download(file: File) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000) }
/** One automatic copy per day on this device, kept separately from the live records. */
export async function dailySnapshot() { const last = await db.snapshots.orderBy('id').last(); if ((await db.sessions.count()) + (await db.statusLog.count()) === 0) return; if (!last || last.at.slice(0, 10) !== new Date().toISOString().slice(0, 10)) await snapshot('Daily copy') }
