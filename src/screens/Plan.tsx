import { useMemo, useState } from 'react'
import { useApp } from '../ui/store'
import { Chev, Section, Sheet, Step, toast } from '../ui/kit'
import { CourseLine, KINDS, WeekBars, plural } from './Today'
import { saveWeek } from '../db/repo'
import { addDays, fmtDay, fmtFull, fmtWeekday, range, weekday } from '../lib/dates'
import { pages, totals } from '../lib/ledger'
import { forecast, suggestWeek } from '../lib/planner'
import type { Targets } from '../lib/types'

export function Plan() {
  const a = useApp(), { plan, settings: s, today, projection: p } = a, [edit, setEdit] = useState(false), end = addDays(a.week, 6)
  const latest = useMemo(() => suggestWeek({ ...a.input, start: a.week }), [a.input, a.week]), nextStart = addDays(a.week, 7), next = useMemo(() => suggestWeek({ ...a.input, start: nextStart }), [a.input, nextStart])
  const changed = (Object.keys(latest.targets) as (keyof Targets)[]).some(k => Math.abs(latest.targets[k] - plan.targets[k]) > (k === 'revise' ? 5 : 1)), past = a.weeks.filter(w => w.start < a.week).sort((x, y) => (x.start < y.start ? 1 : -1))
  const due = forecast(a.rows.filter(r => r.status !== 'forgotten'), a.baseline, today > a.week ? today : a.week, end), study = range(a.week, end).filter(d => d <= s.end), open = study.filter(d => d >= today && s.minutes[weekday(d)] > 0), left = Math.max(0, plan.targets.new - a.weekDone.new)
  const replan = async () => { await saveWeek({ ...plan, targets: latest.targets, suggested: latest.targets, reasons: latest.reasons, edited: false, createdAt: new Date().toISOString() }); toast('Week recalculated') }
  return <>
    <h1 className="h1">{today < s.start ? 'Your first week' : 'This week'}</h1><p className="lede">{fmtDay(a.week)} to {fmtDay(end)}</p>
    <div className="cols"><div>
      <Section title="Targets" aside={<button className="inl" onClick={() => setEdit(true)}>Change</button>}><WeekBars targets={plan.targets} done={a.weekDone} />
        <ul className="stack t small muted" style={{ marginTop: 16, gap: 6 }}>{(plan.edited ? ['You set these targets yourself.'] : plan.reasons).map(r => <li key={r}>{r}</li>)}</ul>
        {changed && today >= a.week && <div className="note g" style={{ marginTop: 14 }}><p>Things have moved since this plan was made. A fresh one would be {pages(latest.targets.new)} new and {latest.targets.revise} revision pages.</p><button className="link" onClick={replan}>Recalculate the week</button></div>}</Section>
      <Section title="Day by day"><div>{study.map(d => { const t = totals(a.ledger, d, d), gone = d < today, rest = s.minutes[weekday(d)] === 0, share = open.includes(d) ? Math.round((left / open.length) * 2) / 2 : 0
        const did = KINDS.filter(k => t[k.k] > 0).map(k => `${pages(t[k.k])} ${k.label.toLowerCase()}`); const will = [share > 0 && `${pages(share)} new`, (due.get(d) ?? 0) > 0 && `${due.get(d)} due for revision`].filter(Boolean)
        return <a key={d} className="row" href={`#/sessions?day=${d}`} style={gone ? { color: 'var(--ink-2)' } : undefined}><span style={{ width: 62 }}><b className="strong">{fmtWeekday(d)}</b> <span className="muted">{+d.slice(8)}</span></span><span className="grow small">{did.length ? did.join(', ') : gone ? 'Nothing logged' : rest ? 'Rest day' : will.length ? will.join(', ') : 'Open'}{d === today && did.length > 0 && will.length > 0 && <span className="muted"> · to do: {will.join(', ')}</span>}</span>{d === today && <span className="tiny strong greent">Today</span>}</a> })}</div></Section>
    </div><div>
      <Section title="The whole programme"><CourseLine />
        <dl className="facts" style={{ marginTop: 14 }}><dt>Memorised in programme</dt><dd>{pages(a.scope.done)} of {pages(a.scope.goal)} pages</dd><dt>Needed from here</dt><dd>{pages(p.required)} a week</dd><dt>Your usual week</dt><dd>{p.pace === null ? 'Known after two weeks' : `${pages(p.pace)} pages`}</dd><dt>At that pace</dt><dd>{p.pace === null ? 'Not enough data yet' : p.finish ? (p.finish <= s.end ? `Done by ${fmtFull(p.finish)}` : `${pages(p.byEnd!)} pages by ${fmtDay(s.end)}`) : p.pace === 0 ? 'No new pages lately' : 'Complete'}</dd></dl>
        {p.sustainable && <p className={`note ${p.sustainable.ok ? 'g' : ''}`} style={{ marginTop: 14 }}>{p.sustainable.text}</p>}
        <a className="row" href="#/settings" style={{ marginTop: 14 }}><span className="grow"><span className="t">Dates, goal and study time</span><span className="s" style={{ display: 'block' }}>{s.minutesSet ? `${Math.round(s.minutes.reduce((x, y) => x + y, 0) / 6) / 10} hours a week` : 'Assuming two hours a day'}</span></span><Chev /></a></Section>
      {p.recovery.length > 0 && <Section title="Getting back on course"><ol className="stack t">{p.recovery.map(r => <li key={r}>{r}</li>)}</ol></Section>}
      {nextStart <= s.end && <Section title="Next week" aside="Provisional"><p>{pages(next.targets.new)} new, {next.targets.revise} revision{next.targets.relearn ? `, ${next.targets.relearn} relearning` : ''}{next.targets.assess ? `, ${next.targets.assess} reassessment` : ''} pages.</p><p className="small muted">It is settled when the week begins, from how this one goes.</p></Section>}
      {past.length > 0 && <Section title="Past weeks">{past.slice(0, 12).map(w => { const t = totals(a.ledger, w.start, addDays(w.start, 6)); return <div className="row" key={w.start}><span className="grow"><span className="t">{fmtDay(w.start)}</span><span className="s" style={{ display: 'block' }}>{pages(t.revise)} of {w.targets.revise} revised, {plural(t.teacher, 'lesson')}</span></span><span><b className="strong">{pages(t.new)}</b> <span className="muted">of {pages(w.targets.new)} new</span></span></div> })}</Section>}
    </div></div>{edit && <EditWeek onClose={() => setEdit(false)} />}</>
}
function EditWeek({ onClose }: { onClose: () => void }) {
  const { plan, pace, settings } = useApp(), [t, set] = useState(plan.targets), rows: [keyof Targets, string, number, string][] = [['new', 'New pages', 0.5, pace.new + ' min each'], ['revise', 'Revision pages', 5, pace.revise + ' min each'], ['relearn', 'Relearning pages', 1, pace.relearn + ' min each'], ['assess', 'Reassessment pages', 5, pace.assess + ' min each'], ['teacher', 'Teacher lessons', 1, '']]
  const need = t.new * pace.new + t.revise * pace.revise + t.relearn * pace.relearn + t.assess * pace.assess, have = settings.minutes.reduce((a, b) => a + b, 0), h = (m: number) => `${Math.round(m / 6) / 10} h`
  return <Sheet title="Weekly targets" onClose={onClose}><div>{rows.map(([k, l, step, d]) => <div className="row" key={k}><span className="grow"><span className="t">{l}</span>{d && <span className="s" style={{ display: 'block' }}>{d}</span>}</span><Step label={l} value={t[k]} step={step} format={n => (k === 'new' ? pages(n) : String(n))} onChange={n => set({ ...t, [k]: n })} /></div>)}</div>
    <p className={need > have ? 'note' : 'small muted'} style={{ marginTop: 14 }}>{need > have ? `This needs about ${h(need)}, more than the ${h(have)} you have set aside.` : `About ${h(need)} of your ${h(have)}.`}</p>
    <div className="foot btns"><button className="btn line" onClick={() => set(plan.suggested)}>Use suggestion</button><button className="btn" onClick={async () => { await saveWeek({ ...plan, targets: t, edited: JSON.stringify(t) !== JSON.stringify(plan.suggested), createdAt: plan.createdAt || new Date().toISOString() }); toast('Targets saved'); onClose() }}>Save</button></div></Sheet>
}
