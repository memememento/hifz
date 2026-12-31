// Calendar dates are plain 'YYYY-MM-DD' strings in the user's own time zone. Arithmetic is done in UTC so
// daylight-saving changes can never shift a day.
export type ISODate = string
const pad = (n: number) => String(n).padStart(2, '0')
export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = (): ISODate => toISO(new Date())
const utc = (s: ISODate) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) }
export const addDays = (s: ISODate, n: number): ISODate => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10)
/** Whole days from a to b (positive when b is later). */
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((utc(b) - utc(a)) / 864e5)
export const weekday = (s: ISODate) => new Date(utc(s)).getUTCDay()
export const weekStart = (s: ISODate, startsOn: number): ISODate => addDays(s, -((weekday(s) - startsOn + 7) % 7))
export const isISODate = (s: unknown): s is ISODate => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s
export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b)
export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b)
export const range = (from: ISODate, to: ISODate): ISODate[] => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i))

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }); return (s: ISODate) => f.format(utc(s)) }
export const fmtDay = fmt({ day: 'numeric', month: 'short' })
export const fmtLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtFull = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
export const fmtWeekday = fmt({ weekday: 'short' })
export const fmtMonth = fmt({ month: 'short' })
const hijri = (() => { try { return fmt({ calendar: 'islamic-umalqura', day: 'numeric', month: 'long', year: 'numeric' } as Intl.DateTimeFormatOptions) } catch { return () => '' } })()
export const fmtHijri = (s: ISODate) => hijri(s)
export function relative(s: ISODate, now: ISODate) {
  const d = daysBetween(now, s)
  if (d === 0) return 'today'; if (d === 1) return 'tomorrow'; if (d === -1) return 'yesterday'
  if (d < 0) return -d < 14 ? `${-d} days ago` : fmtDay(s)
  return d < 14 ? `in ${d} days` : fmtDay(s)
}
/** Timestamp for an event on a given calendar day: now for today, evening for a back-dated entry. */
export const stamp = (date: ISODate, seq = 0) => (date === today() ? new Date(Date.now() + seq).toISOString() : new Date(new Date(`${date}T20:00:00`).getTime() + seq).toISOString())
