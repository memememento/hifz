import { addDays, daysBetween, type ISODate } from './dates'
import { isStruggling } from './engine'
import { juzOfPage } from './quran'
import { standing, type BaselineMap } from './baseline'
import type { PageRow } from './types'
import type { Signal } from './tarteel/signals'
export type Tag = 'forgotten' | 'overdue' | 'due' | 'weak' | 'mistakes' | 'soon' | 'stale' | 'teacher'
export interface QueueItem { page: number; row: PageRow; score: number; tags: Tag[]; reason: string }
export interface QueueContext { today: ISODate; baseline: BaselineMap; signals?: Map<number, Signal>; assigned?: Set<number>; doneToday?: Set<number> }
export const TAG_LABEL: Record<Tag, string> = { forgotten: 'Forgotten', overdue: 'Overdue', due: 'Due today', weak: 'Weak', mistakes: 'Repeated mistakes', soon: 'Due soon', stale: 'Not tested recently', teacher: 'For your teacher' }
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function assess(row: PageRow, c: QueueContext): QueueItem | null {
  const st = standing(row, c.baseline); if (st === 'new' || (st === 'unassessed' && !row.due)) return null
  const tags: Tag[] = [], sig = c.signals?.get(row.page); let score = 0
  const late = row.due ? daysBetween(row.due, c.today) : -999
  // Condition: how badly the page needs attention.
  if (st === 'forgotten') { tags.push('forgotten'); score += 40 } else if (st === 'learning') score += 15
  if (isStruggling(row)) { tags.push('weak'); score += 25 }
  // Lateness is judged against the page's own interval: 3 days late matters far more at 3 days than at 30.
  if (late > 0) { tags.push('overdue'); score += 10 + Math.min(20, (late / Math.max(1, row.interval)) * 15) } else if (late === 0) { tags.push('due'); score += 10 } else if (late >= -2) tags.push('soon')
  // Importance: freshly memorised pages fade fastest, and the teacher's requests come first.
  if (row.learnedOn && daysBetween(row.learnedOn, c.today) <= 14) score += 12
  if (row.outcome === 'again') { tags.push('teacher'); score += 25 } else if (c.assigned?.has(row.page)) { tags.push('teacher'); score += 15 }
  if (sig?.repeated) { tags.push('mistakes'); score += Math.min(20, 8 + sig.repeated * 4) } else if (sig && !sig.recent && sig.cleanSessions >= 2) score -= 8
  const tested = [row.last, sig?.lastTested].filter(Boolean).sort().pop()
  if (row.status === 'secure' && tested && daysBetween(tested, c.today) > 45) { tags.push('stale'); score += 6 }
  const reason = row.outcome === 'again' ? 'Your teacher asked to hear it again'
    : st === 'forgotten' ? (late > 0 ? `Forgotten, ${plural(late, 'day')} overdue` : 'Forgotten, needs relearning')
    : isStruggling(row) ? 'Difficult in recent recalls'
    : late > 0 ? `${plural(late, 'day')} overdue`
    : sig?.repeated ? `Tarteel: ${plural(sig.repeated, 'word')} missed repeatedly`
    : late === 0 ? (row.learnedOn && row.reps <= 2 ? 'Newly memorised, due today' : 'Due today')
    : tags.includes('teacher') ? 'Part of your next assignment' : tags.includes('stale') ? 'Not tested for over 45 days' : row.due ? `Due in ${plural(-late, 'day')}` : 'No review scheduled'
  return { page: row.page, row, score, tags, reason }
}
/** Mixes juz so consecutive prompts come from different places, while keeping short runs of neighbouring pages together. */
export function interleave(items: QueueItem[], run = 2): QueueItem[] {
  const groups = new Map<number, QueueItem[]>()
  for (const i of items) { const j = juzOfPage(i.page); (groups.get(j) ?? groups.set(j, []).get(j)!).push(i) }
  const lanes = [...groups.values()].sort((a, b) => Math.max(...b.map(x => x.score)) - Math.max(...a.map(x => x.score))).map(l => l.sort((a, b) => a.page - b.page))
  const out: QueueItem[] = []; while (lanes.some(l => l.length)) for (const l of lanes) out.push(...l.splice(0, run))
  return out
}
export interface Queue { today: QueueItem[]; held: QueueItem[]; soon: QueueItem[]; all: QueueItem[]; overdue: number }
/** `capacity` caps the day. Anything beyond it waits, lowest priority first, rather than piling up as a demand. */
export function buildQueue(rows: PageRow[], c: QueueContext, capacity: number): Queue {
  const all = rows.flatMap(r => assess(r, c) ?? []).sort((a, b) => b.score - a.score || a.page - b.page)
  const wanted = all.filter(i => !c.doneToday?.has(i.page) && (i.tags.some(t => t === 'due' || t === 'overdue') || ((i.tags.includes('mistakes') || i.tags.includes('stale') || i.tags.includes('teacher')) && i.row.last !== c.today)))
  const left = Math.max(0, capacity - (c.doneToday?.size ?? 0)), picked = wanted.slice(0, left), ids = new Set(wanted.map(i => i.page))
  return { today: interleave(picked), held: wanted.slice(left), soon: all.filter(i => !ids.has(i.page) && i.row.due && i.row.due > c.today && i.row.due <= addDays(c.today, 7)).sort((a, b) => (a.row.due! < b.row.due! ? -1 : 1)), all, overdue: wanted.filter(i => i.tags.includes('overdue')).length }
}
/** Pages whose memorisation is only historical, ready to be tested, grouped in mushaf order. */
export const assessable = (rows: PageRow[], b: BaselineMap) => rows.filter(r => standing(r, b) === 'unassessed').map(r => r.page)
