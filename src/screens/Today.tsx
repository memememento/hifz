import { useState } from 'react'
import { useApp } from '../ui/store'
import { Chev, Icon, Leaf, Page, Section, toast, type IconName } from '../ui/kit'
import { DomeTouch, scenes } from '../ui/Stage'
import { Peek } from '../ui/PageMap'
import { LogSheet, passageLabel, type LogInit } from '../ui/LogSheet'
import { startRecite } from '../ui/recital'
import { patchSession, saveSettings } from '../db/repo'
import { daysBetween, fmtDay, fmtFull, fmtHijri, fmtLong, range, relative } from '../lib/dates'
import { COURSE_LABEL } from '../lib/planner'
import { baselineCounts, standing } from '../lib/baseline'
import { pages, totals, type DayTotals } from '../lib/ledger'
import { pageAyahs, pageOfAyah, pageTitle, segLabel, segments } from '../lib/quran'
import { runPages, runs, spanPages, spanTitle } from '../lib/agenda'
import { memoriseLink } from '../ui/Days'
import type { Targets, Why } from '../lib/types'

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** Position in the programme, drawn as a day's arc from the first day to the last, with the course in words beneath. */
export function CourseLine() {
  const { settings: s, today, projection: p } = useApp(), total = daysBetween(s.start, s.end), at = Math.min(1, Math.max(0, daysBetween(s.start, today) / total)), left = daysBetween(today, s.end)
  const months = range(s.start, s.end).filter(d => d.endsWith('-01')).slice(1), on = (t: number, r = 0) => { const a = Math.PI * (1 - t); return [160 + (146 + r) * Math.cos(a), 104 - (88 + r) * Math.sin(a)] as const }, [x, y] = on(at)
  return <a className="course" href="#/plan" aria-label={`${COURSE_LABEL[p.course]}. Open plan`}>
    <svg className="arc" viewBox="0 0 320 118" aria-hidden="true"><path d="M14 104A146 88 0 0 1 306 104" fill="none" stroke="var(--wash)" strokeWidth={13} strokeLinecap="round" />
      {at > 0 && <path d={`M14 104A146 88 0 0 1 ${x} ${y}`} fill="none" stroke="var(--c-secure)" strokeWidth={13} strokeLinecap="round" />}
      {months.map(m => { const [u, v] = on(daysBetween(s.start, m) / total); return <circle key={m} cx={u} cy={v} r={2} fill="var(--ink-3)" opacity={0.6} /> })}
      <g transform={`translate(${x} ${y})`}><path d="M0-17C4-17 17-4 17 0S4 17 0 17-17 4-17 0-4-17 0-17Z" fill="#E9BE62" stroke="var(--paper)" strokeWidth={4} /></g>
      <text x={160} y={76} textAnchor="middle" fontSize={44} fontWeight={800} letterSpacing={-2} fill="var(--ink)">{Math.max(0, left)}</text><text x={160} y={95} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--ink-2)">{left >= 0 ? `days to ${fmtDay(s.end)}` : `Ended ${fmtDay(s.end)}`}</text></svg>
    <div className="under"><b className={p.course === 'behind' || p.course === 'slightly' ? 'amber' : 'greent'}>{p.course === 'before' ? `Starts ${relative(s.start, today)}` : COURSE_LABEL[p.course]}</b></div><div className="small muted">{p.explanation}</div></a>
}
export const KINDS: { k: 'new' | 'revise' | 'relearn' | 'assess'; label: string; full: string; color: string }[] = [{ k: 'new', label: 'New', full: 'New pages', color: 'var(--k-new)' }, { k: 'revise', label: 'Revision', full: 'Revision', color: 'var(--k-revise)' }, { k: 'relearn', label: 'Relearning', full: 'Relearning', color: 'var(--k-relearn)' }, { k: 'assess', label: 'Old pages', full: 'Old pages to test', color: 'var(--ink-3)' }]
export function WeekBars({ targets, done, why }: { targets: Targets; done: DayTotals; why?: Why }) {
  const rows = [...KINDS.map(x => ({ k: x.k as keyof Targets, label: why ? x.full : x.label, color: x.color, t: targets[x.k], d: done[x.k], unit: 'pages' })), { k: 'teacher' as const, label: why ? 'Teacher lessons' : 'Lessons', color: 'var(--k-teacher)', t: targets.teacher, d: done.teacher, unit: targets.teacher === 1 ? 'lesson' : 'lessons' }].filter(r => r.t || r.d)
  return <div className={why ? 'weekbars full' : 'weekbars'}>{rows.map(r => <div className="wb" key={r.label}><span>{r.label}{why?.[r.k] && <small>{why[r.k]}</small>}</span><div className="bar" role="progressbar" aria-label={`${r.label}: ${pages(r.d)} of ${pages(r.t)} ${r.unit}`} aria-valuemin={0} aria-valuemax={Math.max(r.t, r.d)} aria-valuenow={Math.round(r.d * 10) / 10}><i style={{ width: `${Math.min(100, (100 * r.d) / Math.max(r.t, r.d, 0.01))}%`, background: r.color }} /></div><span className="n">{pages(r.d)} <span>of {pages(r.t)}{why && ` ${r.unit}`}</span></span></div>)}</div>
}

export function Today() {
  const a = useApp(), { settings: s, today } = a, [log, setLog] = useState<LogInit | null>(null), [peek, setPeek] = useState<number | null>(null), before = today < s.start
  const next = a.scope.nextPages[0], q = a.queue.today, day = a.days[0], plan = day?.date === today ? day : null, done = totals(a.ledger, today, today)
  const goal = plan?.size ?? 0, span = day?.fresh[0]
  const assess = before ? Math.min(a.assess.length, 10) : plan?.assess.length ?? 0, lesson = a.assignment?.teacher
  const seg = next ? segments(next).find(x => a.baseline[x.surah.id] === 'none') ?? segments(next)[0] : null, lost = a.rows.filter(r => r.status === 'forgotten')
  const did = [done.new && `${pages(done.new)} new`, done.revise && `${pages(done.revise)} revised`, done.relearn && `${pages(done.relearn)} relearned`, done.assess && `${pages(done.assess)} old tested`].filter(Boolean)
  const mins = Math.max(1, Math.round(q.length * a.pace.revise)), started = !!q.length || goal > 0
  const call = q.length ? `${plural(q.length, 'page')} to revise` : before ? `You start ${relative(s.start, today)}` : goal > 0 ? `${pages(goal)} ${goal > 1 ? 'pages' : 'page'} to memorise` : a.doneToday.size || done.new ? 'Finished for today' : 'Nothing due today'
  const sub = q.length ? `About ${mins} minutes from memory${goal > 0 ? `, then ${pages(goal)} new` : ''}.` : before ? 'Every tile above is a page of the Qur’an.' : goal > 0 && span ? `${spanTitle(span)}. ${spanPages(span)}.` : a.doneToday.size ? `${plural(a.doneToday.size, 'page')} recalled. They will return when it is time.` : 'Pages return here just before they would fade.'
  const c = a.counts.standing, begin = next && <a className={`btn${q.length || (!before && !started) ? ' quiet' : ''}`} href={memoriseLink(next, span && pageOfAyah(span.from) === next ? { from: span.from, to: Math.min(span.to, pageAyahs(next)[1]) } : undefined)}>{before ? 'Look ahead' : 'Begin'}</a>
  return <><Page className="today" scene={scenes.face(-0.25)} deps={[]} hero={<>
    <div className="top root"><div style={{ paddingLeft: 8 }}><h1 className="h1 date">{fmtLong(today)}</h1><p className="lede">{fmtHijri(today)}</p></div><span className="sp" /><a className="icon more" href="#/teacher" aria-label="Teacher"><Icon name="teacher" /></a><a className="icon more" href="#/more" aria-label="More"><Icon name="more" /></a></div>
    <DomeTouch label={`Your 604 pages: ${c.secure} secure, ${c.learning} learning, ${c.forgotten} forgotten, ${c.unassessed} not assessed, ${c.new} not yet memorised.`} onPage={setPeek} />
    <div className="callbox"><div className="call">{call}</div><p>{sub}</p><div className="btns">{q.length > 0 ? <><button className="btn" style={{ flex: 2 }} onClick={() => startRecite(q.map(i => i.page), 'revision')}>Start revision</button><a className="btn line" href="#/quran">Map</a></> : begin || <a className="btn" href="#/quran">Open the map</a>}</div></div></>}>
    <Setup />
    <div className="cols"><div>
      {q.length > 0 && <Section title="Revise" aside={<a className="inl" href="#/revision">See all {a.queue.today.length + a.queue.held.length}</a>}><div className="rail">{q.map(i => <a key={i.page} className="folio" href={`#/page/${i.page}`}><span className="ar" lang="ar">{segments(i.page)[0].surah.ar}</span><Leaf s={standing(i.row, a.baseline)} row={i.row} /><b>{i.page}</b><span className="s">{i.reason}</span></a>)}</div></Section>}
      {next && seg && <Section title="Memorise" aside={before ? `From ${fmtDay(s.start)}` : goal > 0 ? `About ${pages(goal)} ${goal > 1 ? 'pages' : 'page'} today` : done.new ? 'Done for today' : 'Nothing planned today'}>
        <div className="slab night passage"><span className="ar" lang="ar">{seg.surah.ar}</span><span className="p">{span ? spanPages(span) : `Page ${next}`}</span><span className="muted">{span ? spanTitle(span) : `${seg.surah.name} ${segLabel(seg)}`}</span>{q.length > 0 && <div className="btns">{begin}</div>}</div></Section>}
      {lost.length > 0 && <Section title="Relearn" aside={plural(lost.length, 'forgotten page')}><a className="row" href={`#/memorise/${lost[0].page}`}><Leaf s="forgotten" style={{ width: 30 }} /><span className="pno">{lost[0].page}</span><span className="grow t">{pageTitle(lost[0].page)}</span><Chev /></a></Section>}
      {assess > 0 && <Section title="Test old pages" aside={`${a.assess.length} left`}>{runs(a.assess.slice(0, assess)).slice(0, 3).map(r => <a className="row" key={r.from} href={`#/page/${r.from}`}><span className="grow t">{r.name}</span><span className="muted">{runPages(r)}</span><Chev /></a>)}<div className="btns" style={{ marginTop: 12 }}><button className="btn quiet" onClick={() => startRecite(a.assess.slice(0, assess), 'assessment')}>Test {plural(assess, 'page')}</button></div></Section>}
      <Section title={before ? 'First week' : 'This week'} aside={<a className="inl" href="#/plan">Plan</a>}><WeekBars targets={a.plan.targets} done={a.weekDone} />{did.length > 0 && <p className="small muted" style={{ marginTop: 14 }}>Today: {did.join(', ')}, {done.minutes} min.</p>}</Section>
    </div><div>
      <Section title="The whole programme" className="road"><CourseLine /></Section>
      <Section title="Teacher" aside={a.lesson ? `Last lesson ${relative(a.lesson.date, today)}` : undefined}>
        {lesson ? <div className="stack t"><div><div className="h2 pre">{lesson.assignment || 'Next assignment'}</div>{lesson.assignmentRange && <div className="muted">{passageLabel(...lesson.assignmentRange)}</div>}{lesson.next && <div className="small muted">For {fmtFull(lesson.next)}, {relative(lesson.next, today)}</div>}</div><div className="btns"><button className="btn quiet" onClick={async () => { await patchSession(a.assignment!.id, { teacher: { ...lesson, assignmentDone: true } }); toast('Assignment marked as prepared') }}>Mark as prepared</button><a className="btn line" href="#/teacher/new">Record a lesson</a></div></div>
          : <a className="row" href="#/teacher/new"><span className="grow"><span className="t">Record a lesson</span><span className="s" style={{ display: 'block' }}>{a.lesson ? 'No assignment waiting' : 'Results, feedback and the next assignment'}</span></span><Chev /></a>}</Section>
      <Section title="Quick log"><div className="btns">{([['new', 'Memorised'], ['revision', 'Revised'], ['relearn', 'Relearned']] as const).map(([t, l]) => <button key={t} className="btn line sm" onClick={() => setLog({ type: t })}>{l}</button>)}</div></Section>
    </div></div></Page>
    {log && <LogSheet init={log} onClose={() => setLog(null)} />}{peek && <Peek page={peek} onClose={() => setPeek(null)} />}</>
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
export function Menu({ items }: { items: [string, string, IconName][] }) { return <Page scene={scenes.corner(1)} hero={<><div className="top"><a className="back" href="#/today"><Icon name="left" />Today</a></div><h1 className="h1">More</h1></>}>{items.map(([to, l]) => <a className="row" key={to} href={`#${to}`}><span className="grow t">{l}</span><Chev /></a>)}</Page> }
