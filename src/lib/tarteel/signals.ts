import { addDays, type ISODate } from '../dates'
import { pageOfAyah } from '../quran'
import type { TMistake, TSession } from '../types'
export interface Signal { page: number; mistakes: number; recent: number; repeated: number; worstAyah: number | null; lastTested: ISODate | null; cleanSessions: number }
/** What Tarteel observed on each page. This only ever adjusts revision priority; it never changes a page's status. */
export function tarteelSignals(sessions: TSession[], mistakes: TMistake[], today: ISODate): Map<number, Signal> {
  const out = new Map<number, Signal>(), get = (p: number) => out.get(p) ?? out.set(p, { page: p, mistakes: 0, recent: 0, repeated: 0, worstAyah: null, lastTested: null, cleanSessions: 0 }).get(p)!
  const since = addDays(today, -45), spots = new Map<string, Set<string>>(), ayahs = new Map<number, number>(), hit = new Set<string>()
  for (const m of mistakes) {
    const s = get(m.page); s.mistakes++; ayahs.set(m.ayah, (ayahs.get(m.ayah) ?? 0) + 1)
    if (m.session) hit.add(`${m.session}|${m.page}`)
    if (m.date && m.date > (s.lastTested ?? '')) s.lastTested = m.date
    if (!m.date || m.date < since) continue
    s.recent++; const k = `${m.page}|${m.ayah}|${m.word ?? ''}`; (spots.get(k) ?? spots.set(k, new Set()).get(k)!).add(m.session ?? m.date)
  }
  // The same word missed in two or more separate recitations is a pattern rather than a slip.
  for (const [k, v] of spots) if (v.size >= 2) get(+k.split('|')[0]).repeated++
  for (const [a, n] of ayahs) { const s = get(pageOfAyah(a)); if (!s.worstAyah || n > (ayahs.get(s.worstAyah) ?? 0)) s.worstAyah = a }
  for (const t of sessions) { if (!t.from || !t.to || !t.date) continue
    for (let p = pageOfAyah(t.from); p <= pageOfAyah(t.to); p++) { const s = get(p); if (t.date > (s.lastTested ?? '')) s.lastTested = t.date; if (t.date >= since && !hit.has(`${t.key}|${p}`)) s.cleanSessions++ } }
  return out
}
