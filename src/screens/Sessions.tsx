import { useMemo, useState } from 'react'
import { useApp } from '../ui/store'
import { go } from '../ui/router'
import { BackBar, Chev, Confirm, Empty, Seg, Sheet, failed, toast, Page } from '../ui/kit'
import { scenes } from '../ui/Stage'
import { LogSheet, passageLabel } from '../ui/LogSheet'
import { undo } from '../db/repo'
import { addDays, fmtFull, fmtLong, weekStart, fmtDay } from '../lib/dates'
import { pages, sessionPages, totals, type DayTotals } from '../lib/ledger'
import { TYPE_LABEL, type Session, type SessionType } from '../lib/types'
import { KINDS, plural } from './Today'
export const COLOR: Record<SessionType, string> = { new: 'var(--k-new)', revision: 'var(--k-revise)', relearn: 'var(--k-relearn)', assessment: 'var(--ink-3)', teacher: 'var(--k-teacher)' }
export const time = (m: number) => (m < 120 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`)
export const TotalsText = ({ t }: { t: DayTotals }) => <>{[...KINDS.filter(k => t[k.k] > 0).map(k => `${pages(t[k.k])} ${k.label.toLowerCase()}`), t.teacher ? plural(t.teacher, 'lesson') : '', t.minutes ? time(t.minutes) : ''].filter(Boolean).join(', ') || 'Nothing logged'}</>
export const what = (s: Session) => (s.pages ? `${plural(s.pages.length, 'page')}: ${s.pages.slice(0, 6).join(', ')}${s.pages.length > 6 ? '…' : ''}` : passageLabel(s.from, s.to))
export function SessionRow({ s, onOpen }: { s: Session; onOpen: () => void }) { return <button className="row" onClick={onOpen}><i style={{ width: 4, height: 30, borderRadius: 2, background: COLOR[s.type], flex: 'none' }} /><span className="grow"><span className="t">{TYPE_LABEL[s.type]}</span><span className="s" style={{ display: 'block' }}>{what(s)}</span></span><span className="small muted nowrap">{s.minutes} min</span><Chev /></button> }
export function SessionSheet({ s, onClose }: { s: Session; onClose: () => void }) {
  const a = useApp(), [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view'), g = a.reviews.filter(r => r.op === s.op && !r.void && r.grade !== 'learned')
  if (mode === 'edit') return <LogSheet init={{ edit: s }} onClose={onClose} />
  if (mode === 'delete') return <Confirm title="Delete this session?" danger action="Delete" onClose={onClose} onYes={async () => { try { await undo(s.op); toast('Session deleted. Totals and schedules are updated.') } catch (e) { failed(e) } }} body={<p>Its pages, grades and schedule changes will be reversed. The original entry stays in your backup history.</p>} />
  return <Sheet title={TYPE_LABEL[s.type]} onClose={onClose}><dl className="facts"><dt>Date</dt><dd>{fmtFull(s.date)}</dd><dt>Passage</dt><dd>{what(s)}</dd><dt>Pages touched</dt><dd>{sessionPages(s).length}</dd><dt>Time</dt><dd>{s.minutes} min</dd>{g.length > 0 && <><dt>Results</dt><dd>{(['excellent', 'good', 'difficult', 'forgotten'] as const).map(x => [x, g.filter(r => r.grade === x).length] as const).filter(x => x[1]).map(([x, n]) => `${n} ${x}`).join(', ')}</dd></>}{s.attention.length > 0 && <><dt>Need attention</dt><dd>{s.attention.join(', ')}</dd></>}</dl>{s.notes && <p className="pre" style={{ marginTop: 14 }}>{s.notes}</p>}
    <div className="btns" style={{ marginTop: 20 }}><button className="btn danger" onClick={() => setMode('delete')}>Delete</button><button className="btn" onClick={() => setMode('edit')}>Edit</button></div></Sheet>
}
export function Sessions({ day }: { day?: string }) {
  const a = useApp(), [open, setOpen] = useState<Session | null>(null), [add, setAdd] = useState(false), [by, setBy] = useState<'day' | 'week' | 'month'>('day'), [n, setN] = useState(30), list = day ? a.sessions.filter(s => s.date === day) : a.sessions
  const groups = useMemo(() => { const m = new Map<string, Session[]>(); for (const s of list) { const k = by === 'day' || day ? s.date : by === 'week' ? weekStart(s.date, a.settings.weekStartsOn) : s.date.slice(0, 7); (m.get(k) ?? m.set(k, []).get(k)!).push(s) } return [...m] }, [list, by, day, a.settings.weekStartsOn])
  const show = (s: Session) => (s.type === 'teacher' ? go(`/teacher/${s.id}`) : setOpen(s)), span = (k: string): [string, string] => (k.length === 7 ? [`${k}-01`, `${k}-31`] : by === 'week' && !day ? [k, addDays(k, 6)] : [k, k])
  return <Page scene={scenes.corner(0.7)} hero={<><BackBar><button className="link" style={{ padding: '0 8px' }} onClick={() => setAdd(true)} disabled={!!day && day > a.today}>Log a session</button></BackBar><h1 className="h1">{day ? fmtLong(day) : 'Session history'}</h1></>}>{!day && a.sessions.length > 0 && <><p className="lede">All time: <TotalsText t={a.ledger.total} />.</p><div style={{ margin: '16px 0 0' }}><Seg label="Group by" value={by} options={[['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']]} onChange={setBy} /></div></>}
    {groups.slice(0, n).map(([k, ss]) => { const [x, y] = span(k); return <section className="sec" style={{ marginTop: 26 }} key={k}><header style={{ marginBottom: 6, display: 'block' }}>{!day && <h2 className="h2">{k.length === 7 ? new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${k}-02`)) : by === 'week' ? `${fmtDay(k)} to ${fmtDay(addDays(k, 6))}` : fmtLong(k)}</h2>}<p className="small muted"><TotalsText t={totals(a.ledger, x, y)} /></p></header>{(by === 'day' || day) && ss.map(s => <SessionRow key={s.id} s={s} onOpen={() => show(s)} />)}</section> })}
    {groups.length > n && <button className="link" onClick={() => setN(n + 60)}>Show earlier</button>}{!list.length && <Empty title={day ? 'Nothing logged on this day' : 'No sessions yet'}>{day && day > a.today ? 'This day has not come yet.' : 'Sessions you log or recite are listed here, and can be edited or removed.'}</Empty>}
    {open && <SessionSheet s={open} onClose={() => setOpen(null)} />}{add && <LogSheet init={day ? { date: day } : {}} onClose={() => setAdd(false)} />}</Page>
}
