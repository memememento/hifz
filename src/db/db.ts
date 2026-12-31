import Dexie, { type Table } from 'dexie'
import type { AyahMark, BaselineRow, ImportRow, PageNote, PageRow, Review, Session, Settings, StatusEntry, TMistake, TSession, Verification, WeekPlan } from '../lib/types'
export interface Snapshot { id?: number; at: string; reason: string; json: string; summary: string }
export class HifzDB extends Dexie {
  meta!: Table<{ key: string; value: unknown }, string>
  baseline!: Table<BaselineRow, number>
  pages!: Table<PageRow, number>
  statusLog!: Table<StatusEntry, string>
  reviews!: Table<Review, string>
  verifications!: Table<Verification, string>
  sessions!: Table<Session, string>
  ayahMarks!: Table<AyahMark, string>
  notes!: Table<PageNote, string>
  weeks!: Table<WeekPlan, string>
  imports!: Table<ImportRow, string>
  tSessions!: Table<TSession, string>
  tMistakes!: Table<TMistake, string>
  snapshots!: Table<Snapshot, number>
  constructor(name = 'hifz') {
    super(name)
    // Never edit a released version. Add version(2) with an upgrade() so existing data is migrated, not lost.
    this.version(1).stores({
      meta: 'key', baseline: 'surah', pages: 'page', statusLog: 'id, page, op', reviews: 'id, page, op, date', verifications: 'id, page, op',
      sessions: 'id, op, date', ayahMarks: 'id, ayah, op', notes: 'id, page, op', weeks: 'start',
      imports: 'id, hash', tSessions: 'key, *importIds', tMistakes: 'key, *importIds, page, ayah', snapshots: '++id',
    })
  }
}
export const db = new HifzDB()
export type { Settings }
