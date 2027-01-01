import type { ISODate } from './dates'
export type Status = 'secure' | 'learning' | 'forgotten' | 'unassessed'
/** What the interface shows: the four statuses, plus 'new' for a page known never to have been memorised. */
export type Standing = Status | 'new'
export type Baseline = 'full' | 'partial' | 'none' | 'unknown'
export type Grade = 'excellent' | 'good' | 'difficult' | 'forgotten'
export type Source = 'self' | 'recall' | 'teacher' | 'session'
export type SessionType = 'new' | 'revision' | 'relearn' | 'assessment' | 'teacher'
/** Every record written by one action shares `op`. Undoing or deleting voids them; nothing is destroyed. */
interface Logged { id: string; op: string; at: string; date: ISODate; void?: 0 | 1 }

export interface BaselineRow { surah: number; status: Baseline; origin: 'original-list' | 'confirmed'; recordedAt: string; log: { at: string; from: Baseline; to: Baseline }[] }
export interface StatusEntry extends Logged { page: number; prev: Status; next: Status; reason: string; source: Source; never?: boolean }
export interface Review extends Logged { page: number; grade: Grade | 'learned'; source: 'self' | 'teacher'; confidence?: 1 | 2 | 3; errors?: number }
export type Outcome = 'verified' | 'corrections' | 'again'
export interface Verification extends Logged { page: number; outcome: Outcome; note?: string }
export interface Session extends Logged { type: SessionType; from: number; to: number; minutes: number; notes: string; attention: number[]; origin: 'log' | 'recite' | 'teacher'; pages?: number[]; teacher?: TeacherDetail }
export interface TeacherDetail { newRange?: [number, number]; revisionRange?: [number, number]; assessment: string; mistakes: string; feedback: string; improve: string; assignment: string; assignmentRange?: [number, number]; next?: ISODate; assignmentDone?: boolean }
export interface AyahMark extends Logged { ayah: number; status: Status; note: string }
export interface PageNote extends Logged { page: number; text: string }

export interface PageRow {
  page: number; status: Status; source: Source | null; statusAt: string | null; never: boolean | null
  /** Why a secure page is believed secure. 'self' means it was only marked, not shown. */
  evidence: 'teacher' | 'recall' | 'self' | null
  interval: number; ease: number; due: ISODate | null; last: ISODate | null; learnedOn: ISODate | null
  reps: number; lapses: number; cleanRun: number; cleanSince: ISODate | null; goodRun: number; recent: Grade[]
  verified: ISODate | null; outcome: Outcome | null
}
export interface Targets { new: number; revise: number; relearn: number; assess: number; teacher: number }
export type Why = Partial<Record<keyof Targets, string>>
export interface WeekPlan { start: ISODate; targets: Targets; suggested: Targets; /** A few words beside each target saying where it came from. Weeks saved by older versions have none. */ why?: Why; /** A page the user chose to start from, for this week only. */ focus?: number; edited: boolean; createdAt: string }
export interface Settings {
  start: ISODate; end: ISODate; weekStartsOn: number; minutes: number[]; minutesSet: boolean
  goalPages: number | null; order: 'mushaf' | 'reverse'; nextPage: number | null
  revisionShare: number; maxInterval: number; theme: 'light' | 'dark' | 'auto'; lastBackup: string | null; teacherName: string; dismissed: string[]
}
export const DEFAULT_SETTINGS: Settings = {
  start: '2027-01-01', end: '2027-08-31', weekStartsOn: 5, minutes: Array(7).fill(120), minutesSet: false,
  goalPages: null, order: 'mushaf', nextPage: null, revisionShare: 0.5, maxInterval: 60, theme: 'light', lastBackup: null, teacherName: '', dismissed: [],
}
export interface ImportRow { id: string; at: string; fileName: string; hash: string; source: string; status: 'active' | 'undone'; undoneAt?: string; sessions: number; mistakes: number; duplicates: number; skipped: number; from: ISODate | null; to: ISODate | null; files: { path: string; role: string; count: number }[] }
export interface TSession { key: string; importIds: string[]; at: string | null; date: ISODate | null; from: number | null; to: number | null; minutes: number | null; mode: string | null; accuracy: number | null }
export interface TMistake { key: string; importIds: string[]; session: string | null; at: string | null; date: ISODate | null; ayah: number; page: number; word: number | null; type: string | null; expected: string | null; recited: string | null }
export const STATUS_LABEL: Record<Standing, string> = { secure: 'Secure', learning: 'Learning', forgotten: 'Forgotten', unassessed: 'Not assessed', new: 'Not yet memorised' }
export const BASELINE_LABEL: Record<Baseline, string> = { full: 'Fully memorised', partial: 'Partially memorised', none: 'Not memorised', unknown: 'Awaiting confirmation' }
export const GRADE_LABEL: Record<Grade, string> = { excellent: 'Excellent', good: 'Good', difficult: 'Difficult', forgotten: 'Forgotten' }
export const TYPE_LABEL: Record<SessionType, string> = { new: 'New memorisation', revision: 'Revision', relearn: 'Relearning', assessment: 'Test of old pages', teacher: 'Teacher session' }
export const OUTCOME_LABEL: Record<Outcome, string> = { verified: 'Verified', corrections: 'Minor corrections', again: 'Present again' }
