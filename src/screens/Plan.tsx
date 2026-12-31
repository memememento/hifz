import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../ui/store'
import { Chev, Page, Section, Sheet, Step, toast } from '../ui/kit'
import { scenes } from '../ui/Stage'
import { CourseLine, KINDS, WeekBars, plural } from './Today'
import { saveWeek } from '../db/repo'
import { addDays, daysBetween, fmtDay, fmtFull, fmtWeekday, range, relative, weekday, weekStart } from '../lib/dates'
import { pages, totals } from '../lib/ledger'
import { forecast, suggestWeek } from '../lib/planner'
import type { Targets, Why } from '../lib/types'

export function Plan() {
  const a = useApp(), { plan, settings: s, today, projection: p } = a, [edit, setEdit] = useState(false), end = addDays(a.week, 6)
  const latest = useMemo(() => suggestWeek({ ...a.input, start: a.week }), [a.input, a.week]), nextStart = addDays(a.week, 7), next = useMemo(() => suggestWeek({ ...a.input, start: nextStart }), [a.input, nextStart])
  const changed = (Object.keys(latest.targets) as (keyof Targets)[]).some(k => Math.abs(latest.targets[k] - plan.targets[k]) > (k === 'revise' ? 5 : 1)), past = a.weeks.filter(w => w.start < a.week).sort((x, y) => (x.start < y.start ? 1 : -1))
  const due = forecast(a.rows.filter(r => r.status !== 'forgotten'), a.baseline, today > a.week ? today : a.week, end), study = range(a.week, end).filter(d => d <= s.end), open = study.filter(d => d >= today && s.minutes[weekday(d)] > 0), left = Math.max(0, plan.targets.new - a.weekDone.new)
  // A target the user changed says so. A week saved without captions borrows today's, but only where the number still agrees.
  const why: Why = Object.fromEntries((Object.keys(plan.targets) as (keyof Targets)[]).map(k => [k, plan.targets[k] !== plan.suggested[k] ? `Set by you, suggested ${pages(plan.suggested[k])}` : plan.why ? plan.why[k] : latest.targets[k] === plan.targets[k] ? latest.why[k] : undefined]))
  const replan = async () => { await saveWeek({ ...plan, targets: latest.targets, suggested: latest.targets, why: latest.why, edited: false, createdAt: new Date().toISOString() }); toast('Week recalculated') }
  return <><Page className="planhero" scene={scenes.ceiling(0.4)} hero={<><h1 className="h1" style={{ paddingTop: 12 }}>{today < s.start ? 'Your first week' : 'This week'}</h1><p className="lede">{fmtDay(a.week)} to {fmtDay(end)}</p><Arcade /></>}>
    <div className="cols"><div>
      <Section title="Targets" aside={<button className="inl" onClick={() => setEdit(true)}>Change</button>}>{Object.values(plan.targets).some(Boolean) ? <WeekBars targets={plan.targets} done={a.weekDone} why={why} /> : <p className="muted">Nothing planned for these dates.</p>}
        {changed && today >= a.week && <div className="note g" style={{ marginTop: 14 }}><p>Things have moved since this plan was made. A fresh one would be {pages(latest.targets.new)} new and {latest.targets.revise} revision pages.</p><button className="link" onClick={replan}>Recalculate the week</button></div>}</Section>
      <Section title="Day by day"><div className="days">{study.map(d => { const t = totals(a.ledger, d, d), gone = d < today, rest = s.minutes[weekday(d)] === 0, share = open.includes(d) ? Math.round((left / open.length) * 2) / 2 : 0
        const did = KINDS.filter(k => t[k.k] > 0).map(k => `${pages(t[k.k])} ${k.label.toLowerCase()}`); const will = [share > 0 && `${pages(share)} new`, (due.get(d) ?? 0) > 0 && `${due.get(d)} due for revision`].filter(Boolean)
        return <a key={d} className="row" href={`#/sessions?day=${d}`} style={{ margin: 0, ...(gone ? { color: 'var(--ink-2)' } : d === today ? { boxShadow: 'inset 0 0 0 2.5px var(--gold)' } : {}) }}><span style={{ width: 48, lineHeight: 1.1 }}><b className="pno" style={{ display: 'block' }}>{+d.slice(8)}</b><span className="tiny muted">{fmtWeekday(d)}</span></span><span className="grow small">{did.length ? did.join(', ') : gone ? 'Nothing logged' : rest ? 'Rest day' : will.length ? will.join(', ') : 'Open'}{d === today && did.length > 0 && will.length > 0 && <span className="muted"> · to do: {will.join(', ')}</span>}</span>{d === today && <span className="tiny strong greent">Today</span>}</a> })}</div></Section>
    </div><div>
      <Section title="The whole programme"><CourseLine />
        <dl className="facts" style={{ marginTop: 14 }}><dt>Memorised so far</dt><dd>{pages(a.scope.done)} of {pages(a.scope.goal)} pages</dd><dt>Needed from here</dt><dd>{pages(p.required)} a week</dd><dt>Your usual week</dt><dd>{p.pace === null ? 'Known after two weeks' : `${pages(p.pace)} pages`}</dd><dt>At that pace</dt><dd>{p.pace === null ? 'Not enough data yet' : p.finish ? (p.finish <= s.end ? `Done by ${fmtFull(p.finish)}` : `${pages(p.byEnd!)} pages by ${fmtDay(s.end)}`) : p.pace === 0 ? 'No new pages lately' : 'Complete'}</dd></dl>
        {p.sustainable && <p className={`note ${p.sustainable.ok ? 'g' : ''}`} style={{ marginTop: 14 }}>{p.sustainable.text}</p>}
        <a className="row" href="#/settings" style={{ marginTop: 14 }}><span className="grow"><span className="t">Dates, goal and study time</span><span className="s" style={{ display: 'block' }}>{s.minutesSet ? `${Math.round(s.minutes.reduce((x, y) => x + y, 0) / 6) / 10} hours a week` : 'Assuming two hours a day'}</span></span><Chev /></a></Section>
      {p.recovery.length > 0 && <Section title="Getting back on course"><ol className="steps">{p.recovery.map(r => <li key={r.do}><b>{r.do}</b><small>{r.why}</small></li>)}</ol></Section>}
      {nextStart <= s.end && <Section title="Next week" aside="Provisional"><dl className="facts">{KINDS.filter(k => next.targets[k.k]).map(k => <Fragment key={k.k}><dt>{k.label}</dt><dd>{pages(next.targets[k.k])} pages</dd></Fragment>)}</dl></Section>}
      {past.length > 0 && <Section title="Past weeks">{past.slice(0, 12).map(w => { const t = totals(a.ledger, w.start, addDays(w.start, 6)); return <div className="row" key={w.start}><span className="grow"><span className="t">{fmtDay(w.start)}</span><span className="s" style={{ display: 'block' }}>{pages(t.revise)} of {w.targets.revise} revised, {plural(t.teacher, 'lesson')}</span></span><span><b className="strong">{pages(t.new)}</b> <span className="muted">of {pages(w.targets.new)} new</span></span></div> })}</Section>}
    </div></div></Page>{edit && <EditWeek onClose={() => setEdit(false)} />}</>
}
const SPAN = 'M9 148V74C9 44 33 34 42 12 51 34 75 44 75 74V148Z'
/** Every week of the programme as an arch. Light rises in it with the new pages memorised that week. */
function Arcade() {
  const a = useApp(), { settings: s, today } = a, first = weekStart(s.start, s.weekStartsOn), weeks = useMemo(() => range(first, s.end).filter((_, i) => i % 7 === 0), [first, s.end]), now = Math.max(0, weeks.indexOf(a.week)), [at, setAt] = useState(now), box = useRef<HTMLDivElement>(null), far = useRef<HTMLDivElement>(null)
  const even = a.scope.goal / Math.max(1, weeks.length), info = (w: string) => { const t = totals(a.ledger, w, addDays(w, 6)), goal = (w === a.week ? a.plan : a.weeks.find(x => x.start === w))?.targets.new ?? (w > today ? a.projection.required : even); return { t, goal, f: w > today ? 0 : Math.min(1, goal ? t.new / goal : t.new ? 1 : 0) } }
  useEffect(() => { const b = box.current!; b.scrollLeft = now * 84; const f = () => { if (far.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) far.current.style.transform = `translateX(${b.scrollLeft * 0.45}px)` }; f(); b.addEventListener('scroll', f, { passive: true }); return () => b.removeEventListener('scroll', f) }, [now])
  const w = weeks[at] ?? weeks[0], x = info(w)
  return <><div className="arcade" ref={box}><div className="far" ref={far} aria-hidden="true">{weeks.map(k => <svg key={k} width={84} height={164} viewBox="0 0 84 150"><path d={SPAN} fill="none" stroke="#3E8C6C" strokeWidth={3} /></svg>)}</div>
    <div className="near" role="group" aria-label="Weeks of the programme">{weeks.map((k, i) => { const { t, goal, f } = info(k), lit = 148 - 136 * f, id = `w${i}`; return <button key={k} className="arch" aria-pressed={i === at} aria-label={`Week of ${fmtDay(k)}: ${pages(t.new)} of ${pages(goal)} new pages`} onClick={() => { setAt(i); box.current?.scrollTo({ left: i * 84, behavior: 'smooth' }) }}>
      <svg viewBox="0 0 84 150" aria-hidden="true"><defs><clipPath id={id}><path d={SPAN} /></clipPath><linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#FFF0C2" /><stop offset="1" stopColor="#D08E2C" /></linearGradient></defs>
        <path d={SPAN} fill={k > today ? '#0A3728' : '#051D16'} /><g clipPath={`url(#${id})`}>{f > 0 && <rect x={0} y={lit} width={84} height={150} fill={`url(#${id}g)`} />}{f > 0 && f < 1 && <rect x={0} y={lit - 22} width={84} height={22} fill="#F6DFA6" opacity={0.18} />}</g>
        <path d={SPAN} fill="none" stroke={i === at ? '#F6DFA6' : k > today ? '#1E5B45' : '#2F7A5E'} strokeWidth={i === at ? 4 : 3} strokeLinejoin="round" />{i === now && <path d="M42-4C44-4 50 2 50 4S44 12 42 12 34 6 34 4 40-4 42-4Z" fill="#E9BE62" />}</svg><span>{fmtDay(k)}</span></button> })}</div></div>
    <div className="weeknote" aria-live="polite"><b>{w > today && w !== a.week ? `${pages(x.goal)} new pages to come` : `${pages(x.t.new)} of ${pages(x.goal)} new pages`}</b><span className="muted small">{fmtDay(w)} to {fmtDay(addDays(w, 6))}{w <= today ? `, ${pages(x.t.revise)} revised` : `, ${daysBetween(today, w) < 7 ? `starts ${relative(w, today)}` : `${plural(Math.round(daysBetween(today, w) / 7), 'week')} from now`}`}</span></div></>
}
function EditWeek({ onClose }: { onClose: () => void }) {
  const { plan, pace, settings } = useApp(), [t, set] = useState(plan.targets), rows: [keyof Targets, string, number, string][] = [['new', 'New pages', 0.5, pace.new + ' min each'], ['revise', 'Revision pages', 5, pace.revise + ' min each'], ['relearn', 'Relearning pages', 1, pace.relearn + ' min each'], ['assess', 'Reassessment pages', 5, pace.assess + ' min each'], ['teacher', 'Teacher lessons', 1, '']]
  const need = t.new * pace.new + t.revise * pace.revise + t.relearn * pace.relearn + t.assess * pace.assess, have = settings.minutes.reduce((a, b) => a + b, 0), h = (m: number) => `${Math.round(m / 6) / 10} h`
  return <Sheet title="Weekly targets" onClose={onClose}><div>{rows.map(([k, l, step, d]) => <div className="row" key={k}><span className="grow"><span className="t">{l}</span>{d && <span className="s" style={{ display: 'block' }}>{d}</span>}</span><Step label={l} value={t[k]} step={step} format={n => (k === 'new' ? pages(n) : String(n))} onChange={n => set({ ...t, [k]: n })} /></div>)}</div>
    <p className={need > have ? 'note' : 'small muted'} style={{ marginTop: 14 }}>{need > have ? `This needs about ${h(need)}, more than the ${h(have)} you have set aside.` : `About ${h(need)} of your ${h(have)}.`}</p>
    <div className="foot btns"><button className="btn line" onClick={() => set(plan.suggested)}>Use suggestion</button><button className="btn" onClick={async () => { await saveWeek({ ...plan, targets: t, edited: JSON.stringify(t) !== JSON.stringify(plan.suggested), createdAt: plan.createdAt || new Date().toISOString() }); toast('Targets saved'); onClose() }}>Save</button></div></Sheet>
}
