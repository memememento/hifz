import { useState } from 'react'
import { useApp } from '../ui/store'
import { Chev, Icon, Leaf, Section, toast, type IconName } from '../ui/kit'
import { LogSheet, passageLabel, type LogInit } from '../ui/LogSheet'
import { startRecite } from '../ui/recital'
import { patchSession, saveSettings } from '../db/repo'
import { addDays, daysBetween, fmtDay, fmtFull, fmtHijri, fmtLong, minDate, range, relative, weekday, type ISODate } from '../lib/dates'
import { COURSE_LABEL } from '../lib/planner'
import { baselineCounts, standing } from '../lib/baseline'
import { pages, totals, type DayTotals } from '../lib/ledger'
import { pageTitle, segLabel, segments } from '../lib/quran'
import type { Targets } from '../lib/types'

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** Position in the programme: time gone on the line, with the course in words beside it. */
export function CourseLine() {
  const { settings: s, today, projection: p } = useApp(), total = daysBetween(s.start, s.end), at = Math.min(1, Math.max(0, daysBetween(s.start, today) / total)), left = daysBetween(today, s.end)
  const months = range(s.start, s.end).filter(d => d.endsWith('-01'))
  return <a className="course" href="#/plan" aria-label={`${COURSE_LABEL[p.course]}. Open plan`}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'baseline' }}><b className={`strong ${p.course === 'behind' || p.course === 'slightly' ? 'amber' : 'greent'}`}>{p.course === 'before' ? `Starts ${relative(s.start, today)}` : COURSE_LABEL[p.course]}</b><span className="small muted">{left >= 0 ? `${plural(left, 'day')} to ${fmtDay(s.end)}` : `Ended ${fmtDay(s.end)}`}</span></div>
    <div className="track" aria-hidden="true">{months.slice(1).map(m => <u key={m} style={{ left: `${(100 * daysBetween(s.start, m)) / total}%` }} />)}<i style={{ width: `${at * 100}%` }} /><b style={{ left: `calc(5px + (100% - 10px) * ${at})` }} /></div>
    <div className="small muted">{p.explanation}</div></a>
}
export const KINDS: { k: 'new' | 'revise' | 'relearn' | 'assess'; label: string; color: string }[] = [{ k: 'new', label: 'New', color: 'var(--k-new)' }, { k: 'revise', label: 'Revision', color: 'var(--k-revise)' }, { k: 'relearn', label: 'Relearning', color: 'var(--k-relearn)' }, { k: 'assess', label: 'Reassessment', color: 'var(--ink-3)' }]
export function WeekBars({ targets, done }: { targets: Targets; done: DayTotals }) {
  const rows = [...KINDS.map(x => ({ label: x.label, color: x.color, t: targets[x.k], d: done[x.k], unit: 'pages' })), { label: 'Teacher', color: 'var(--k-teacher)', t: targets.teacher, d: done.teacher, unit: 'lessons' }].filter(r => r.t || r.d)
  return <div className="weekbars">{rows.map(r => <div className="wb" key={r.label}><span>{r.label}</span><div className="bar" role="progressbar" aria-label={`${r.label}: ${pages(r.d)} of ${pages(r.t)} ${r.unit}`} aria-valuemin={0} aria-valuemax={Math.max(r.t, r.d)} aria-valuenow={Math.round(r.d * 10) / 10}><i style={{ width: `${Math.min(100, (100 * r.d) / Math.max(r.t, r.d, 0.01))}%`, background: r.color }} /></div><span className="n">{pages(r.d)} <span>of {pages(r.t)}</span></span></div>)}</div>
}
/** What is left of a weekly amount, spread over the study days still to come. */
export function shareToday(left: number, today: ISODate, weekEnd: ISODate, minutes: number[]) { const days = range(today, weekEnd).filter(d => minutes[weekday(d)] > 0).length; return left <= 0 || !days || !minutes[weekday(today)] ? 0 : Math.max(0.5, Math.round((left / days) * 2) / 2) }

export function Today() {
  const a = useApp(), { settings: s, today } = a, [log, setLog] = useState<LogInit | null>(null), before = today < s.start
  const next = a.scope.nextPages[0], q = a.queue.today, end = minDate(addDays(a.week, 6), s.end), done = totals(a.ledger, today, today)
  const fresh = before ? 0 : shareToday(a.plan.targets.new - a.weekDone.new + done.new, today, end, s.minutes), goal = Math.max(0, fresh - done.new)
  const assess = before ? Math.min(a.assess.length, 10) : Math.min(a.assess.length, Math.ceil(shareToday(a.plan.targets.assess - a.weekDone.assess, today, end, s.minutes))), lesson = a.assignment?.teacher
  const seg = next ? segments(next).find(x => a.baseline[x.surah.id] === 'none') ?? segments(next)[0] : null, lost = a.rows.filter(r => r.status === 'forgotten')
  const did = [done.new && `${pages(done.new)} new`, done.revise && `${pages(done.revise)} revised`, done.relearn && `${pages(done.relearn)} relearned`, done.assess && `${pages(done.assess)} reassessed`].filter(Boolean)
  return <>
    <div className="top root"><span className="sp" /><a className="icon more" href="#/teacher" aria-label="Teacher"><Icon name="teacher" /></a><a className="icon more" href="#/more" aria-label="More"><Icon name="more" /></a></div>
    <h1 className="h1">{fmtLong(today)}</h1><p className="lede">{fmtHijri(today)}</p>
    <CourseLine />
    <Setup />
    <div className="cols"><div>
      {next && seg && <Section title="Memorise" aside={before ? `From ${fmtDay(s.start)}` : goal > 0 ? `About ${pages(goal)} ${goal > 1 ? 'pages' : 'page'} today` : done.new ? 'Done for today' : 'Nothing planned today'}>
        <div className="rule"><div className="passage"><span className="p">Page {next}</span><span className="ar" lang="ar">{seg.surah.ar}</span><span className="muted">{seg.surah.name} {segLabel(seg)}</span></div></div>
        <div className="btns"><a className={`btn${before || goal <= 0 ? ' quiet' : ''}`} href={`#/memorise/${next}`}>{before ? 'Look ahead' : 'Begin'}</a></div></Section>}
      <Section title="Revise" aside={q.length ? `${plural(q.length, 'page')}, about ${Math.max(1, Math.round(q.length * a.pace.revise))} min` : undefined}>
        {q.length ? <><div>{q.slice(0, 4).map(i => <a key={i.page} className="row" href={`#/page/${i.page}`}><Leaf s={standing(i.row, a.baseline)} row={i.row} /><span className="pno">{i.page}</span><span className="grow"><span className="t" style={{ display: 'block', whiteSpace: 'nowrap' }}>{pageTitle(i.page)}</span><span className="s">{i.reason}</span></span><Chev /></a>)}</div>
          <div className="btns" style={{ marginTop: 14 }}><button className="btn" onClick={() => startRecite(q.map(i => i.page), 'revision')}>Start revision</button>{q.length > 4 && <a className="btn line" href="#/revision">See all</a>}</div>
          {a.queue.held.length > 0 && <p className="small muted" style={{ marginTop: 10 }}>{plural(a.queue.held.length, 'less urgent page')} can wait for another day.</p>}</>
          : <p className="muted">{a.doneToday.size ? `Finished. ${plural(a.doneToday.size, 'page')} recalled today.` : a.rows.some(r => r.due) ? 'Nothing is due today.' : 'Pages appear here once they are memorised or assessed.'}</p>}</Section>
      {lost.length > 0 && <Section title="Relearn" aside={plural(lost.length, 'forgotten page')}><a className="row" href={`#/memorise/${lost[0].page}`}><Leaf s="forgotten" /><span className="pno">{lost[0].page}</span><span className="grow t">{pageTitle(lost[0].page)}</span><Chev /></a></Section>}
      {assess > 0 && <Section title="Reassess" aside={`${plural(a.assess.length, 'page')} not assessed`}><p className="muted">Recite pages you once knew and see what still holds.</p><div className="btns" style={{ marginTop: 12 }}><button className="btn quiet" onClick={() => startRecite(a.assess.slice(0, assess), 'assessment')}>Test {plural(assess, 'page')}</button></div></Section>}
    </div><div>
      <Section title={before ? 'First week' : 'This week'} aside={<a className="inl" href="#/plan">Plan</a>}><WeekBars targets={a.plan.targets} done={a.weekDone} />{did.length > 0 && <p className="small muted" style={{ marginTop: 12 }}>Today: {did.join(', ')}, {done.minutes} min.</p>}</Section>
      <Section title="Teacher" aside={a.lesson ? `Last lesson ${relative(a.lesson.date, today)}` : undefined}>
        {lesson ? <div className="stack t"><div><div className="strong pre">{lesson.assignment || 'Next assignment'}</div>{lesson.assignmentRange && <div className="muted">{passageLabel(...lesson.assignmentRange)}</div>}{lesson.next && <div className="small muted">For {fmtFull(lesson.next)}, {relative(lesson.next, today)}</div>}</div><div className="btns"><button className="btn quiet" onClick={async () => { await patchSession(a.assignment!.id, { teacher: { ...lesson, assignmentDone: true } }); toast('Assignment marked as prepared') }}>Mark as prepared</button><a className="btn line" href="#/teacher/new">Record a lesson</a></div></div>
          : <a className="row" href="#/teacher/new"><span className="grow"><span className="t">Record a lesson</span><span className="s" style={{ display: 'block' }}>{a.lesson ? 'No assignment waiting' : 'Results, feedback and the next assignment'}</span></span><Chev /></a>}</Section>
      <Section title="Quick log"><div className="btns">{([['new', 'Memorised'], ['revision', 'Revised'], ['relearn', 'Relearned']] as const).map(([t, l]) => <button key={t} className="btn line sm" onClick={() => setLog({ type: t })}>{l}</button>)}</div></Section>
    </div></div>
    {log && <LogSheet init={log} onClose={() => setLog(null)} />}</>
}
/** Steps that make the plan accurate. Each disappears once done, and the rest can be put away. */
function Setup() {
  const { baseline, settings: s, sessions, log } = useApp(), c = baselineCounts(baseline), hide = (k: string) => saveSettings({ dismissed: [...s.dismissed, k] })
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true, phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(min-width: 900px)').matches
  const old = !s.lastBackup || Date.now() - Date.parse(s.lastBackup) > 7 * 864e5, data = sessions.length + log.length > 0
  const items = [phone && !installed && !s.dismissed.includes('install') && { to: '/settings/install', t: 'Add to your Home Screen', d: 'Do this first. Records entered in Safari do not carry over.', k: 'install' },
    c.unknown > 0 && { to: '/baseline', t: 'Confirm your surahs', d: `${c.unknown} surahs are waiting. It takes about two minutes.` },
    !s.minutesSet && { to: '/settings', t: 'Set your study time', d: 'The plan assumes two hours a day until you do.' },
    data && old && { to: '/settings/backup', t: 'Save a backup', d: s.lastBackup ? `Last saved ${fmtDay(s.lastBackup.slice(0, 10))}.` : 'Your records exist only on this device.' }].filter(Boolean) as { to: string; t: string; d: string; k?: string }[]
  if (!items.length) return null
  return <Section title={data ? 'Needs you' : 'Before you begin'}>{items.map(i => <div key={i.to} className="setup"><a className="row" href={`#${i.to}`}><span className="grow"><span className="t">{i.t}</span><span className="s" style={{ display: 'block' }}>{i.d}</span></span><Chev /></a>{i.k && <button className="icon" aria-label={`Dismiss: ${i.t}`} onClick={() => hide(i.k!)}><Icon name="close" /></button>}</div>)}</Section>
}
export function Menu({ items }: { items: [string, string, IconName][] }) { return <><div className="top"><a className="back" href="#/today"><Icon name="left" />Today</a></div><h1 className="h1" style={{ marginBottom: 18 }}>More</h1>{items.map(([to, l]) => <a className="row" key={to} href={`#${to}`}><span className="grow t">{l}</span><Chev /></a>)}</> }
