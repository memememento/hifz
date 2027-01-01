import { useMemo, useState, type ReactNode } from 'react'
import { useApp } from './store'
import { Chev, Seg, Sheet, failed, toast } from './kit'
import { startRecite } from './recital'
import { saveSettings, saveWeek } from '../db/repo'
import { ahead, runPages, runs, spanPages, spanTitle, spans, take, type AgendaDay, type Run, type Span } from '../lib/agenda'
import { daysBetween, fmtDay, fmtLong, fmtWeekday, type ISODate } from '../lib/dates'
import { pages, totals, type DayTotals } from '../lib/ledger'
import { scope, toLearn } from '../lib/planner'
import { ayahRef, pageAyahs, pageOfAyah, segments, seq, surah } from '../lib/quran'

const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
export const time = (m: number) => (m < 60 ? `${Math.max(5, Math.round(m / 5) * 5)} min` : `${Math.floor(Math.round(m / 5) / 12)} h${Math.round(m / 5) % 12 ? ` ${(Math.round(m / 5) % 12) * 5}` : ''}`)
/** What was recorded, in words. */
export const didText = (t: DayTotals) => [t.new && `${pages(t.new)} new`, t.revise && `${pages(t.revise)} revised`, t.relearn && `${pages(t.relearn)} relearned`, t.assess && `${pages(t.assess)} old tested`, t.teacher && count(t.teacher, 'lesson')].filter(Boolean).join(', ')
/** The first few passages by name, and how many pages that leaves out. */
function brief(list: number[], show = 3) {
  const r = runs(list), rest = r.slice(show).reduce((n, x) => n + x.to - x.from + 1, 0), by = new Map<string, Run[]>(); for (const x of r.slice(0, show)) by.set(x.name, [...(by.get(x.name) ?? []), x])
  return [...by].map(([name, x]) => `${name} ${x.length > 1 || x[0].to > x[0].from ? 'pages' : 'page'} ${x.map(y => (y.from === y.to ? y.from : `${y.from}–${y.to}`)).join(', ')}`).join('; ') + (rest ? `, and ${rest} more` : '')
}
/** One link for each page of a passage, opening it with the day's last ayah already chosen. */
const byPage = ({ from, to }: Span) => seq(pageOfAyah(from), pageOfAyah(to)).map(p => { const [a, z] = pageAyahs(p); return { page: p, span: { from: Math.max(a, from), to: Math.min(z, to) } } })
export const memoriseLink = (page: number, s?: Span) => `#/memorise/${page}${s && s.to < pageAyahs(page)[1] ? `?to=${s.to}` : ''}`

type Kind = 'new' | 'revise' | 'relearn' | 'assess' | 'teacher'
const COLOR: Record<Kind, string> = { new: 'var(--k-new)', revise: 'var(--k-revise)', relearn: 'var(--k-relearn)', assess: 'var(--ink-3)', teacher: 'var(--k-teacher)' }
const Line = ({ k, label, t, s }: { k: Kind; label: string; t: ReactNode; s?: string }) => <span className={`do ${k}`}><span className="k">{label && <i style={{ background: COLOR[k] }} />}{label}</span><span><b>{t}</b>{s && <small>{s}</small>}</span></span>
const nothing = (d: AgendaDay) => !d.fresh.length && !d.revise.length && !d.relearn.length && !d.assess.length && !d.lesson

/** The week as days. Each says what to memorise by surah, ayah and page, and opens to the full list. */
export function Days({ week }: { week: ISODate[] }) {
  const a = useApp(), { today } = a, [open, setOpen] = useState<AgendaDay | null>(null), lead = a.days[0]?.date
  return <><div className="days">{week.map(date => {
    const d = a.days.find(x => x.date === date), did = didText(totals(a.ledger, date, date)), name = date === today ? 'Today' : daysBetween(today, date) === 1 ? 'Tomorrow' : null
    if (!d) return <a key={date} className="dcard past" href={`#/sessions?day=${date}`}><b>{fmtWeekday(date)} {+date.slice(8)}</b><span>{did || 'Nothing logged'}</span></a>
    const empty = nothing(d), body = <><span className="dh"><b>{fmtWeekday(date)} {fmtDay(date)}</b>{name && <em>{name}</em>}<span className="about">{d.minutes > 0 ? `About ${time(d.minutes)}` : ''}</span></span>
      {d.fresh.map((s, i) => <Line key={s.from} k="new" label={i ? '' : 'Memorise'} t={spanTitle(s)} s={spanPages(s)} />)}
      {d.revise.length > 0 && <Line k="revise" label="Revise" t={count(d.revise.length, 'page')} s={brief(d.revise)} />}
      {d.relearn.length > 0 && <Line k="relearn" label="Relearn" t={count(d.relearn.length, 'forgotten page')} s={brief(d.relearn)} />}
      {d.assess.length > 0 && <Line k="assess" label="Test" t={count(d.assess.length, 'old page')} s={brief(d.assess)} />}
      {d.lesson && <Line k="teacher" label="Lesson" t="With your teacher" />}
      {empty && <span className="rest">{did ? 'Finished' : a.settings.minutes[new Date(date + 'T00:00:00Z').getUTCDay()] ? 'Nothing planned' : 'Rest day'}</span>}
      {did && <span className="rest">Done: {did}</span>}</>
    return <button key={date} className={`dcard${date === lead ? ' lead night' : ''}`} disabled={empty} onClick={() => setOpen(d)}>{date === lead && d.fresh[0] && <span className="ar" lang="ar">{ayahRef(d.fresh[0].from).surah.ar}</span>}{body}</button> })}</div>
    {open && <DaySheet d={open} onClose={() => setOpen(null)} />}</>
}
function DaySheet({ d, onClose }: { d: AgendaDay; onClose: () => void }) {
  const a = useApp(), now = d.date === a.today, Group = ({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) => <section className="group"><h3><span>{title}</span>{aside && <span className="muted">{aside}</span>}</h3>{children}</section>
  const List = ({ list }: { list: number[] }) => <>{runs(list).map(r => <a className="row" key={r.from} href={`#/page/${r.from}`}><span className="grow t">{r.name}</span><span className="muted">{runPages(r)}</span><Chev /></a>)}</>
  return <Sheet title={fmtLong(d.date)} onClose={onClose}>
    {d.fresh.length > 0 && <Group title="Memorise" aside={count0(d.size)}>{d.fresh.flatMap(byPage).map(({ page, span }) => <a className="row" key={page} href={memoriseLink(page, span)}><span className="grow"><span className="t">{spanTitle(span)}</span><span className="s" style={{ display: 'block' }}>{spanPages(span)}</span></span><Chev /></a>)}</Group>}
    {d.revise.length > 0 && <Group title="Revise" aside={count(d.revise.length, 'page')}><List list={d.revise} />{now && <div className="btns"><button className="btn" onClick={() => startRecite(a.queue.today.map(i => i.page), 'revision')}>Start revision</button></div>}</Group>}
    {d.relearn.length > 0 && <Group title="Relearn" aside={count(d.relearn.length, 'forgotten page')}>{d.relearn.map(p => <a className="row" key={p} href={memoriseLink(p)}><span className="grow t">{segments(p)[0].surah.name}</span><span className="muted">page {p}</span><Chev /></a>)}</Group>}
    {d.assess.length > 0 && <Group title="Test" aside={count(d.assess.length, 'old page')}><List list={d.assess} />{now && <div className="btns"><button className="btn quiet" onClick={() => startRecite(d.assess, 'assessment')}>Start testing</button></div>}</Group>}
    {d.lesson && <Group title="Lesson"><a className="row" href="#/teacher"><span className="grow t">With your teacher</span><Chev /></a></Group>}</Sheet>
}
const count0 = (n: number) => `${pages(n)} ${n > 1.25 ? 'pages' : 'page'}`

/** Lets the user work on another surah, for this week alone or from now on. */
export function ChooseSurah({ onClose }: { onClose: () => void }) {
  const a = useApp(), { plan, settings: s } = a, left = useMemo(() => [...new Set(a.scope.nextPages)].sort((x, y) => x - y), [a.scope.nextPages])
  const by = useMemo(() => { const m = new Map<number, number[]>(); for (const p of left) for (const id of new Set(toLearn(p, a.rows[p - 1], a.baseline, a.ledger).map(x => ayahRef(x).surah.id))) (m.get(id) ?? m.set(id, []).get(id)!).push(p); return m }, [left, a.rows, a.baseline, a.ledger])
  const now = a.scope.nextPages[0], [id, setId] = useState(() => segments(now).find(x => by.has(x.surah.id))?.surah.id ?? [...by.keys()][0]), [page, setPage] = useState(now), [how, setHow] = useState<'week' | 'always'>(s.nextPage && !plan.focus ? 'always' : 'week')
  const need = Math.max(0, plan.targets.new - a.weekDone.new), preview = useMemo(() => { const ids = ahead(scope(a.rows, a.baseline, a.ledger, s, page).nextPages, a.rows, a.baseline, a.ledger); return spans(ids.slice(0, take(ids, 0, need).end)) }, [a, s, page, need])
  const save = async (focus: number | undefined, always: number | null | undefined) => { try { if (always !== undefined) await saveSettings({ nextPage: always }); const { focus: _, ...rest } = plan; await saveWeek({ ...rest, ...(focus ? { focus } : {}), createdAt: plan.createdAt || new Date().toISOString() }); toast(focus || always ? `Now working on ${surah(id).name}` : 'Back to the usual order'); onClose() } catch (e) { failed(e) } }
  return <Sheet title="Choose a surah" onClose={onClose}><div className="stack">
    <label className="field"><span>Surah</span><select className="inp" aria-label="Surah" value={id} onChange={e => { const n = +e.target.value; setId(n); setPage(by.get(n)![0]) }}>{[...by].map(([k, v]) => <option key={k} value={k}>{surah(k).name}, {count(v.length, 'page')} left</option>)}</select></label>
    <label className="field"><span>Start from</span><select className="inp" aria-label="Start from" value={page} onChange={e => setPage(+e.target.value)}>{(by.get(id) ?? []).map(p => { const x = segments(p).find(y => y.surah.id === id)!; return <option key={p} value={p}>Page {p}, ayahs {x.from}–{x.to}</option> })}</select></label>
    <div><span className="lab">For how long</span><Seg label="For how long" value={how} options={[['week', 'Just this week'], ['always', 'From now on']]} onChange={setHow} /></div>
    {need > 0 && preview.length > 0 && <div><span className="lab">This week becomes</span>{preview.map(x => <div className="row" key={x.from}><span className="grow"><span className="t">{spanTitle(x)}</span><span className="s" style={{ display: 'block' }}>{spanPages(x)}</span></span></div>)}</div>}
    <a className="row" href="#/quran"><span className="grow"><span className="t">Surah not listed?</span><span className="s" style={{ display: 'block' }}>Mark its new pages as never memorised</span></span><Chev /></a></div>
    <div className="foot btns">{(plan.focus || s.nextPage) && <button className="btn line" onClick={() => save(undefined, null)}>Usual order</button>}<button className="btn" onClick={() => (how === 'week' ? save(page, undefined) : save(undefined, page))}>Save</button></div></Sheet>
}
