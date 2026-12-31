import { useMemo, useState } from 'react'
import { useApp } from './store'
import { Grades, Leaf, Sheet, failed, toast } from './kit'
import { saveSession, validateDraft, type Result, type SessionDraft } from '../db/repo'
import { standing } from '../lib/baseline'
import { AYAHS, SURAHS, ayahId, ayahRef, pageAyahs, pageOfAyah, seq, surah, validRef, PAGES } from '../lib/quran'
import { TYPE_LABEL, type Grade, type Session, type SessionType } from '../lib/types'
export type LogInit = Partial<Pick<SessionDraft, 'type' | 'from' | 'to' | 'date' | 'minutes'>> & { edit?: Session }
const digits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '')
export const Num = ({ value, onChange, label, max, id }: { value: string; onChange: (s: string) => void; label: string; max?: number; id?: string }) => <label className="field"><span>{label}</span><input id={id} className="inp" inputMode="numeric" enterKeyHint="done" autoComplete="off" value={value} aria-invalid={value !== '' && max !== undefined && (+value < 1 || +value > max)} onFocus={e => e.target.select()} onChange={e => onChange(digits(e.target.value).slice(0, 4))} /></label>

/** Chooses a passage by page, or by surah and ayah when a page is too coarse. Always yields global ayah ids. */
export function PassageFields({ from, to, onChange }: { from: number; to: number; onChange: (from: number, to: number) => void }) {
  const whole = pageAyahs(pageOfAyah(from))[0] === from && pageAyahs(pageOfAyah(to))[1] === to
  const [mode, setMode] = useState<'pages' | 'ayahs'>(whole ? 'pages' : 'ayahs'), a = ayahRef(from), z = ayahRef(to)
  const [p, setP] = useState([String(pageOfAyah(from)), String(pageOfAyah(to))]), [v, setV] = useState([String(a.ayah), String(z.ayah)]), [su, setSu] = useState([a.surah.id, z.surah.id])
  const okP = (n: number) => n >= 1 && n <= PAGES
  const pages = (i: 0 | 1, s: string) => { const n = [...p]; n[i] = s; if (i === 0 && okP(+s) && +n[1] < +s) n[1] = s; setP(n); if (okP(+n[0]) && okP(+n[1])) onChange(pageAyahs(+n[0])[0], pageAyahs(+n[1])[1]); else onChange(0, 0) }
  const ayahs = (s: number[], y: string[]) => { setSu(s); setV(y); onChange(validRef(s[0], +y[0]) ? ayahId(s[0], +y[0]) : 0, validRef(s[1], +y[1]) ? ayahId(s[1], +y[1]) : 0) }
  const flip = () => { if (mode === 'pages') { const f = from || 1, t = to || 1; setSu([ayahRef(f).surah.id, ayahRef(t).surah.id]); setV([String(ayahRef(f).ayah), String(ayahRef(t).ayah)]); setMode('ayahs') } else { const f = pageOfAyah(from || 1), t = pageOfAyah(to || from || 1); setP([String(f), String(t)]); onChange(pageAyahs(f)[0], pageAyahs(t)[1]); setMode('pages') } }
  const sel = (i: 0 | 1, label: string) => <label className="field"><span>{label}</span><select className="inp" value={su[i]} onChange={e => { const id = +e.target.value, s = [...su], y = [...v]; s[i] = id; y[i] = i ? String(surah(id).ayahs) : '1'; if (i === 0) { s[1] = id; y[1] = String(surah(id).ayahs) } ayahs(s, y) }}>{SURAHS.map(s => <option key={s.id} value={s.id}>{s.id}. {s.name}</option>)}</select></label>
  const good = from >= 1 && to >= from && to <= AYAHS
  return <div className="stack t">
    {mode === 'pages' ? <div className="two"><Num label="From page" max={PAGES} value={p[0]} onChange={s => pages(0, s)} /><Num label="To page" max={PAGES} value={p[1]} onChange={s => pages(1, s)} /></div>
      : <><div className="two">{sel(0, 'From surah')}<Num label={`Ayah, 1–${surah(su[0]).ayahs}`} max={surah(su[0]).ayahs} value={v[0]} onChange={s => ayahs(su, [s, v[1]])} /></div><div className="two">{sel(1, 'To surah')}<Num label={`Ayah, 1–${surah(su[1]).ayahs}`} max={surah(su[1]).ayahs} value={v[1]} onChange={s => ayahs(su, [v[0], s])} /></div></>}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>{good ? <span className="small muted">{passageLabel(from, to)}</span> : <span className="err">Check the {mode === 'pages' ? 'page numbers' : 'ayah numbers'}</span>}<button type="button" className="link small nowrap" onClick={flip}>{mode === 'pages' ? 'Use ayahs' : 'Use whole pages'}</button></div></div>
}
export function passageLabel(from: number, to: number) { const a = ayahRef(from), z = ayahRef(to), p = pageOfAyah(from), q = pageOfAyah(to); const ref = a.surah === z.surah ? `${a.surah.name} ${a.ayah === z.ayah ? a.ayah : `${a.ayah}–${z.ayah}`}` : `${a.surah.name} ${a.ayah} to ${z.surah.name} ${z.ayah}`; return `${ref}, ${p === q ? `page ${p}` : `pages ${p}–${q}`}` }

export function LogSheet({ init = {}, onClose }: { init?: LogInit; onClose: () => void }) {
  const app = useApp(), e = init.edit, next = app.scope.nextPages[0] ?? 1
  const [type, setType] = useState<SessionType>(e?.type ?? init.type ?? 'new'), start = (t: SessionType) => { const p = t === 'new' ? next : t === 'relearn' ? app.rows.find(r => r.status === 'forgotten')?.page ?? 1 : t === 'assessment' ? app.assess[0] ?? 1 : app.queue.today[0]?.page ?? app.assess[0] ?? 1; return pageAyahs(p) }
  const [range, setRange] = useState<[number, number]>(() => (e ? [e.from, e.to] : init.from && init.to ? [init.from, init.to] : start(type))), [dirty, setDirty] = useState(!!e || !!init.from), [k, setK] = useState(0)
  const [date, setDate] = useState(e?.date ?? init.date ?? app.today), [min, setMin] = useState(String(e?.minutes ?? init.minutes ?? 30)), [notes, setNotes] = useState(e?.notes ?? ''), [att, setAtt] = useState<Set<number>>(new Set(e?.attention)), [busy, setBusy] = useState(false)
  const old = useMemo(() => Object.fromEntries((e ? app.reviews.filter(r => r.op === e.op && !r.void && r.grade !== 'learned') : []).map(r => [r.page, { grade: r.grade as Grade, confidence: r.confidence, errors: r.errors }])) as Record<number, Result>, [e]) // eslint-disable-line
  const [each, setEach] = useState(Object.keys(old).length > 1), [grades, setGrades] = useState<Record<number, Result>>(old)
  const ok = range[0] >= 1 && range[1] >= range[0], pages = e?.pages ?? (ok ? seq(pageOfAyah(range[0]), pageOfAyah(range[1])) : []), rates = type === 'revision' || type === 'assessment'
  const draft: SessionDraft = { type, date, from: range[0], to: range[1], minutes: +min || 0, notes, attention: [...att].filter(p => pages.includes(p)), origin: e?.origin, ...(e?.pages ? { pages: e.pages } : {}), results: rates ? Object.fromEntries(Object.entries(grades).filter(([p]) => pages.includes(+p))) : undefined }
  const twin = app.sessions.find(s => s.id !== e?.id && s.date === date && s.type === type && s.from <= range[1] && s.to >= range[0]), problem = ok ? validateDraft(draft) : 'Check the passage.'
  const change = (t: SessionType) => { setType(t); if (!dirty) { setRange(start(t)); setK(x => x + 1) } }
  const all = pages.length && pages.every(p => grades[p]?.grade === grades[pages[0]]?.grade) ? grades[pages[0]]?.grade : null
  const save = async () => { setBusy(true); try { const id = await saveSession(draft, e?.id); toast(e ? 'Session updated' : 'Session saved', e ? undefined : id); onClose() } catch (x) { failed(x) } finally { setBusy(false) } }
  return <Sheet title={e ? 'Edit session' : 'Log a session'} onClose={onClose}><form className="stack" onSubmit={x => { x.preventDefault(); if (!problem) void save() }}>
    <div className="chips" role="radiogroup" aria-label="Session type">{(['new', 'revision', 'relearn', 'assessment'] as const).map(t => <button type="button" key={t} className="chip" role="radio" aria-checked={t === type} onClick={() => change(t)}>{TYPE_LABEL[t]}</button>)}</div>
    {!e && type === 'new' && <p className="small muted" style={{ marginTop: -8 }}>For a lesson with your teacher, use <a className="inl" href="#/teacher/new" onClick={onClose}>Record a lesson</a>.</p>}
    {e?.pages ? <p className="muted">{e.pages.length} pages from your revision queue.</p> : <PassageFields key={k} from={range[0]} to={range[1]} onChange={(f, t) => { setDirty(true); setRange([f, t]) }} />}
    <div><span className="lab">Minutes</span><div style={{ display: 'grid', gridTemplateColumns: '84px 1fr', gap: 10 }}><input className="inp" aria-label="Minutes" inputMode="numeric" value={min} onFocus={x => x.target.select()} onChange={x => setMin(digits(x.target.value).slice(0, 4))} /><div className="seg">{['15', '30', '45', '60', '90'].map(m => <button type="button" key={m} aria-label={`${m} minutes`} aria-selected={m === min} role="tab" onClick={() => setMin(m)}>{m}</button>)}</div></div></div>
    {rates && pages.length > 0 && <div><span className="lab">{each ? 'How did each page go?' : pages.length > 1 ? 'How did it go overall?' : 'How did it go?'}</span>
      {each ? <div className="stack t">{pages.slice(0, 40).map(p => <div key={p} style={{ display: 'grid', gridTemplateColumns: '40px 1fr', alignItems: 'center', gap: 8 }}><b className="pno">{p}</b><Grades hints={false} value={grades[p]?.grade} onPick={g => setGrades(x => ({ ...x, [p]: { ...x[p], grade: g } }))} /></div>)}</div> : <Grades value={all} onPick={g => setGrades(Object.fromEntries(pages.map(p => [p, { grade: g }])))} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}><span className="small muted">{Object.keys(draft.results ?? {}).length ? 'This sets each page’s next review.' : 'Without a rating, the schedule stays as it is.'}</span>{pages.length > 1 && <button type="button" className="link small nowrap" onClick={() => setEach(!each)}>{each ? 'Rate together' : 'Rate each page'}</button>}</div></div>}
    {!rates && pages.length > 0 && pages.length <= 30 && <div><span className="lab">Pages needing more attention</span><div className="chips">{pages.map(p => <button type="button" key={p} className="chip" aria-pressed={att.has(p)} onClick={() => setAtt(s => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })}><Leaf s={standing(app.rows[p - 1], app.baseline)} row={app.rows[p - 1]} style={{ width: 9, height: 13 }} />{p}</button>)}</div></div>}
    <label className="field"><span>Date</span><input className="inp" type="date" max={app.today} value={date} onChange={x => x.target.value && setDate(x.target.value)} /></label>
    <label className="field"><span>Notes</span><textarea className="inp" value={notes} onChange={x => setNotes(x.target.value)} placeholder="Similar verses, places you paused…" /></label>
    {twin && <p className="note small">You already logged {TYPE_LABEL[type].toLowerCase()} on this passage that day. The time adds up, but pages are counted once.</p>}
    <div className="foot"><button className="btn wide" type="submit" disabled={!!problem || busy}>{e ? 'Save changes' : 'Save session'}</button>{problem && <p className="err" style={{ marginTop: 8 }}>{problem}</p>}</div></form></Sheet>
}
