import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../ui/store'
import { go } from '../ui/router'
import { BackBar, Chev, Empty, Key, Leaf, Page, Seg, Section, Sheet, failed, toast } from '../ui/kit'
import { LENSES, Leaves, PageMap, SelectionBar, useSelection, type Lens } from '../ui/PageMap'
import { scenes, useScene, type Scene } from '../ui/Stage'
import { rotFor } from '../ui/dome'
import { startRecite } from '../ui/recital'
import { setBaseline } from '../db/repo'
import { standing } from '../lib/baseline'
import { fmtFull, fmtDay } from '../lib/dates'
import { SURAHS, ayahLabel, hizbOfPage, juzOfPage, juzPages, juzStartRef, pageOfAyah, pageTitle, search, seq, surah } from '../lib/quran'
import { BASELINE_LABEL, STATUS_LABEL, type Baseline, type Standing } from '../lib/types'
import { plural } from './Today'

type View = 'map' | 'juz' | 'surahs'
const ORDER: Standing[] = ['secure', 'learning', 'forgotten', 'unassessed', 'new']
export const FILL: Record<Standing, string> = { secure: 'var(--c-secure)', learning: 'var(--c-learning)', forgotten: 'var(--c-forgotten)', unassessed: 'var(--c-none)', new: 'transparent' }
export const useTally = () => { const a = useApp(); return (ps: number[]) => { const c = { secure: 0, learning: 0, forgotten: 0, unassessed: 0, new: 0 } as Record<Standing, number>; for (const p of ps) c[standing(a.rows[p - 1], a.baseline)]++; return c } }
export const Strip = ({ c, height = 6 }: { c: Record<Standing, number>; height?: number }) => <span className="strip" style={{ height }} aria-hidden="true">{ORDER.filter(s => c[s]).map(s => <i key={s} style={{ flexGrow: c[s], background: FILL[s], boxShadow: s === 'new' ? 'inset 0 0 0 1px var(--c-new)' : undefined }} />)}</span>
export const summary = (c: Record<Standing, number>) => ORDER.filter(s => c[s]).map(s => `${c[s]} ${STATUS_LABEL[s].toLowerCase()}`).join(', ')

export function Quran({ view }: { view?: string }) {
  const v: View = view === 'juz' || view === 'surahs' ? view : 'map', [q, setQ] = useState(''), hits = useMemo(() => (q.trim() ? search(q).slice(0, 12) : null), [q])
  const open = (h: NonNullable<typeof hits>[number]) => (h.kind === 'page' ? `/page/${h.page}` : h.kind === 'juz' ? `/juz/${h.juz}` : h.kind === 'surah' ? `/surah/${h.surah.id}` : `/page/${pageOfAyah(h.id)}`)
  const hero = <><h1 className="h1" style={{ paddingTop: 12 }}>Qur’an</h1><p className="lede">604 pages, 30 juz, 114 surahs</p>
    <form role="search" style={{ marginTop: 92 }} onSubmit={e => { e.preventDefault(); if (hits?.[0]) go(open(hits[0])) }}><input className="inp" type="search" enterKeyHint="go" autoComplete="off" autoCorrect="off" aria-label="Go to surah, ayah, page or juz" placeholder="Surah, 2:255, page 77, juz 5" value={q} onChange={e => setQ(e.target.value)} /></form>
    {!hits && <div style={{ marginTop: 9 }}><Seg label="View" value={v} options={[['map', 'Pages'], ['juz', 'Juz'], ['surahs', 'Surahs']]} onChange={x => go(x === 'map' ? '/quran' : `/quran/${x}`, true)} /></div>}</>
  if (!hits && v === 'juz') return <Dial hero={hero} />
  return <Page hero={hero} scene={scenes.low(v === 'surahs' ? 2 : 0.5)} deps={[v]}>
    {hits ? hits.length ? hits.map((h, i) => <a key={i} className="row" href={`#${open(h)}`}><span className="grow"><span className="t">{h.kind === 'page' ? `Page ${h.page}` : h.kind === 'juz' ? `Juz ${h.juz}` : h.kind === 'surah' ? `${h.surah.id}. ${h.surah.name}` : ayahLabel(h.id)}</span><span className="s" style={{ display: 'block' }}>{h.kind === 'page' ? pageTitle(h.page) : h.kind === 'juz' ? `Pages ${juzPages(h.juz).join('–')}` : h.kind === 'surah' ? `${h.surah.meaning}, page ${h.surah.from}` : `Page ${pageOfAyah(h.id)}`}</span></span>{h.kind === 'surah' && <span className="ar" style={{ fontSize: 22 }}>{h.surah.ar}</span>}<Chev /></a>)
      : <Empty title="Nothing matches">Try a surah name, a reference such as 18:10, or a page number from 1 to 604.</Empty>
      : v === 'map' ? <MapView /> : <SurahList />}</Page>
}
interface Filter { status: Set<Standing>; juz: number; surah: number; urgent: boolean }
const NONE: Filter = { status: new Set(), juz: 0, surah: 0, urgent: false }
const LENS_NOTE: Record<Lens, string> = { now: '', original: 'Your original assessment. It never changes with later progress.', teacher: 'Pages your teacher has verified, corrected or asked to hear again. Grey pages are secure but not yet verified.', due: 'Darker pages need revision more urgently.', tarteel: 'Darker pages had more mistakes in your imported Tarteel recitations.' }
function MapView() {
  const a = useApp(), [lens, setLens] = useState<Lens>('now'), [f, setF] = useState<Filter>(NONE), [open, setOpen] = useState(false), sel = useSelection()
  const urgent = useMemo(() => new Set([...a.queue.today, ...a.queue.held].map(i => i.page)), [a.queue]), on = f.status.size > 0 || !!f.juz || !!f.surah || f.urgent
  const match = (p: number) => (!f.status.size || f.status.has(standing(a.rows[p - 1], a.baseline))) && (!f.juz || juzOfPage(p) === f.juz) && (!f.surah || (p >= surah(f.surah).from && p <= surah(f.surah).to)) && (!f.urgent || urgent.has(p))
  const n = on ? a.rows.filter(r => match(r.page)).length : 604, words = [...[...f.status].map(s => STATUS_LABEL[s]), f.juz && `Juz ${f.juz}`, f.surah && surah(f.surah).name, f.urgent && 'Needs revision'].filter(Boolean).join(', ')
  return <><div className="chips" role="radiogroup" aria-label="What the map shows">{LENSES.map(([l, t]) => <button key={l} className="chip" role="radio" aria-checked={l === lens} onClick={() => setLens(l)}>{t}</button>)}</div>
    {LENS_NOTE[lens] ? <p className="small muted" style={{ margin: '10px 0' }}>{LENS_NOTE[lens]}</p> : <div style={{ height: 14 }} />}
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><span className="small">{on ? <><b className="strong">{plural(n, 'page')}</b> <span className="muted">{words}</span></> : <span className="muted">Each row is a juz, read right to left.</span>}</span><span className="nowrap"><button className="link" style={{ marginRight: 16 }} onClick={() => (on ? setF(NONE) : setOpen(true))}>{on ? 'Clear' : 'Filter'}</button><button className="link" onClick={() => (sel.on ? sel.stop() : sel.start())}>{sel.on ? 'Done' : 'Select'}</button></span></div>
    <PageMap lens={lens} dim={on ? p => !match(p) : undefined} selection={sel} />
    <div style={{ marginTop: 16 }}>{lens === 'now' ? <Key /> : lens === 'original' ? <div className="key">{(['full', 'partial', 'none', 'unknown'] as const).map(b => <span key={b}><Leaf s={b} />{BASELINE_LABEL[b]}</span>)}</div> : lens === 'teacher' ? <div className="key"><span><Leaf s="secure" />Verified</span><span><Leaf s="learning" />Minor corrections</span><span><Leaf s="forgotten" />Present again</span><span><Leaf s="unassessed" />Awaiting</span></div> : lens === 'tarteel' && !a.tSessions.length && !a.tMistakes.length ? <p className="muted">Nothing imported yet. <a className="inl" href="#/import">Import from Tarteel</a></p> : null}</div>
    <SelectionBar selection={sel} />
    {open && <Sheet title="Filter pages" onClose={() => setOpen(false)}><div className="stack"><div><span className="lab">Status</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{ORDER.map(s => <button key={s} className="chip" aria-pressed={f.status.has(s)} onClick={() => { const n = new Set(f.status); if (n.has(s)) n.delete(s); else n.add(s); setF({ ...f, status: n }) }}><Leaf s={s} style={{ width: 16 }} />{STATUS_LABEL[s]}</button>)}</div></div>
      <div><span className="lab">Priority</span><button className="chip" aria-pressed={f.urgent} onClick={() => setF({ ...f, urgent: !f.urgent })}>Needs revision now</button></div>
      <div className="two"><label className="field"><span>Juz</span><select className="inp" value={f.juz} onChange={e => setF({ ...f, juz: +e.target.value })}><option value={0}>All</option>{seq(1, 30).map(j => <option key={j} value={j}>Juz {j}</option>)}</select></label><label className="field"><span>Surah</span><select className="inp" value={f.surah} onChange={e => setF({ ...f, surah: +e.target.value })}><option value={0}>All</option>{SURAHS.map(s => <option key={s.id} value={s.id}>{s.id}. {s.name}</option>)}</select></label></div>
      <button className="btn wide" onClick={() => setOpen(false)}>Show {plural(n, 'page')}</button></div></Sheet>}</>
}
const ROW = 118
/** The thirty juz as a dial. Scrolling the list turns the dome, and the juz in the middle of the screen is the one that lights. */
function Dial({ hero }: { hero: React.ReactNode }) {
  const tally = useTally(), ref = useRef<HTMLDivElement>(null), [on, setOn] = useState(1)
  const where = () => { const b = ref.current?.getBoundingClientRect(); return b ? Math.min(30, Math.max(0, (innerHeight * 0.5 - b.top) / ROW)) : 0 }
  const scene: Scene = v => ({ x: v.desk ? v.w * 0.96 : v.w * 1.1, y: v.h * 0.5, r: v.unit * (v.desk ? 1.05 : 0.86), rot: rotFor(where() + 0.5, Math.PI / 2), tilt: 0, dim: 0, only: 1 })
  const [x, y] = juzPages(on), about = useMemo(() => new Set(seq(x, y)), [x, y])
  useEffect(() => { const f = () => setOn(Math.min(30, Math.max(1, Math.floor(where()) + 1))); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  useScene(scene, about, [on])
  return <><div className="hero night bare">{hero}</div><div className="nightbody night"><div className="dial" ref={ref}>{seq(1, 30).map(j => { const [f, t] = juzPages(j), c = tally(seq(f, t)), r = juzStartRef(j); return <a key={j} href={`#/juz/${j}`} className={j === on ? 'on' : undefined} aria-label={`Juz ${j}: ${summary(c)}`}><b>{j}</b><span className="s">{r.surah.name} {r.ayah}<br />{c.secure ? `${c.secure} of ${t - f + 1} secure` : `Pages ${f}–${t}`}</span></a> })}</div></div></>
}
function SurahList() {
  const a = useApp(), tally = useTally(), [f, setF] = useState<Baseline | 'all'>('all'), list = SURAHS.filter(s => f === 'all' || (a.baseline[s.id] ?? 'unknown') === f), n = (b: Baseline) => SURAHS.filter(s => (a.baseline[s.id] ?? 'unknown') === b).length
  return <><div className="chips" role="radiogroup" aria-label="Original assessment">{(['all', 'full', 'partial', 'none', 'unknown'] as const).map(b => <button className="chip" key={b} role="radio" aria-checked={f === b} onClick={() => setF(b)}>{b === 'all' ? 'All 114' : `${BASELINE_LABEL[b]} ${n(b)}`}</button>)}</div>
    {n('unknown') > 0 && <p className="small muted" style={{ margin: '12px 0' }}>{n('unknown')} surahs are awaiting confirmation. <a className="inl" href="#/baseline">Confirm them</a></p>}
    <div style={{ marginTop: 12 }}>{list.map(s => { const c = tally(seq(s.from, s.to)); return <a key={s.id} className="srow" href={`#/surah/${s.id}`} aria-label={`${s.name}: ${summary(c)}`}><span className="muted small">{s.id}</span><span style={{ minWidth: 0 }}><span className="strong">{s.name}</span><Strip c={c} /></span><span className="ar" lang="ar">{s.ar}</span><Leaf s={a.baseline[s.id] ?? 'unknown'} /></a> })}{!list.length && <Empty title="None here">No surah has this classification in your original assessment.</Empty>}</div>
    <p className="tiny muted" style={{ marginTop: 14 }}>The bar shows pages today. The leaf shows your original assessment.</p></>
}
function PagesBlock({ pages }: { pages: number[] }) {
  const a = useApp(), sel = useSelection(), c = useTally()(pages), known = pages.filter(p => standing(a.rows[p - 1], a.baseline) !== 'new')
  return <><div style={{ margin: '6px 0 24px' }}><Strip c={c} height={26} /><p className="small muted" style={{ marginTop: 8 }}>{summary(c)}</p></div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2 className="h2">Pages</h2><span><button className="link" onClick={() => (sel.on ? sel.set(new Set(sel.sel.size === pages.length ? [] : pages)) : sel.start())}>{sel.on ? (sel.sel.size === pages.length ? 'Clear all' : 'Select all') : 'Select'}</button></span></div>
    <Leaves pages={pages} selection={sel} /><div style={{ marginTop: 14 }}><Key /></div>
    {known.length > 0 && !sel.on && <div className="btns" style={{ marginTop: 20 }}><button className="btn quiet" onClick={() => startRecite(known, known.some(p => a.rows[p - 1].status !== 'unassessed') ? 'revision' : 'assessment')}>Recite {plural(known.length, 'page')}</button></div>}<SelectionBar selection={sel} /></>
}
const Neighbours = ({ kind, n, max }: { kind: string; n: number; max: number }) => <>{n > 1 && <a className="link" style={{ padding: '0 10px' }} href={`#/${kind}/${n - 1}`} aria-label="Previous">{n - 1}</a>}{n < max && <a className="link" style={{ padding: '0 10px' }} href={`#/${kind}/${n + 1}`} aria-label="Next">{n + 1}</a>}</>
export function JuzPage({ juz }: { juz: number }) {
  const [x, y] = juzPages(juz), r = juzStartRef(juz), here = SURAHS.filter(s => s.to >= x && s.from <= y)
  return <Page scene={scenes.juz(juz)} about={new Set(seq(x, y))} deps={[juz]} hero={<><BackBar to="/quran/juz"><Neighbours kind="juz" n={juz} max={30} /></BackBar><div style={{ minHeight: 190, maxWidth: 205 }}><h1 className="h1" style={{ fontSize: 56 }}>Juz {juz}</h1><p className="lede">Begins at {r.surah.name} {r.ayah}. Pages {x}–{y}, hizb {juz * 2 - 1} and {juz * 2}.</p></div></>}><PagesBlock pages={seq(x, y)} />
    <Section title="Surahs">{here.map(s => <a key={s.id} className="row" href={`#/surah/${s.id}`}><span className="grow t">{s.id}. {s.name}</span><span className="ar" style={{ fontSize: 21 }}>{s.ar}</span><Chev /></a>)}</Section></Page>
}
export function SurahPage({ id }: { id: number }) {
  const a = useApp(), s = surah(id), b = a.baselineRows.find(r => r.surah === id)!, [edit, setEdit] = useState(false), ps = seq(s.from, s.to)
  return <><Page scene={scenes.juz(juzOfPage(Math.round((s.from + s.to) / 2)))} about={new Set(ps)} deps={[id]} hero={<><BackBar to="/quran/surahs"><Neighbours kind="surah" n={id} max={114} /></BackBar><div style={{ minHeight: 190, maxWidth: 250 }}><span className="ar" lang="ar" style={{ fontSize: 60, lineHeight: 1.35, display: 'block', textAlign: 'left' }}>{s.ar}</span><h1 className="h1">{s.name}</h1><p className="lede">{s.meaning}</p></div></>}>
    <PagesBlock pages={ps} />
    <Section title="About this surah"><dl className="facts"><dt>Ayahs</dt><dd>{s.ayahs}</dd><dt>Pages</dt><dd>{s.from === s.to ? s.from : `${s.from}–${s.to}`}</dd><dt>Juz</dt><dd>{juzOfPage(s.from) === juzOfPage(s.to) ? juzOfPage(s.from) : `${juzOfPage(s.from)}–${juzOfPage(s.to)}`}</dd><dt>Ends in hizb</dt><dd>{hizbOfPage(s.to)}</dd><dt>Revealed in</dt><dd>{/mad|med/i.test(s.type) ? 'Madinah' : 'Makkah'}</dd></dl></Section>
    <Section title="Original assessment" aside={<button className="inl" onClick={() => setEdit(true)}>Change</button>}><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Leaf s={b.status} /><span><b className="strong">{BASELINE_LABEL[b.status]}</b><span className="small muted" style={{ display: 'block' }}>{b.origin === 'original-list' ? (b.status === 'unknown' ? 'Not named in the list you gave.' : 'From the list you gave.') : `Confirmed by you on ${fmtFull((b.log.at(-1)?.at ?? b.recordedAt).slice(0, 10))}.`}</span></span></div>
      {b.log.length > 0 && <ul className="small muted" style={{ marginTop: 10 }}>{b.log.map(l => <li key={l.at}>{fmtDay(l.at.slice(0, 10))}: {BASELINE_LABEL[l.from]} to {BASELINE_LABEL[l.to].toLowerCase()}</li>)}</ul>}</Section></Page>
    {edit && <Sheet title={`Original assessment of ${s.name}`} onClose={() => setEdit(false)}><p className="small muted" style={{ marginBottom: 10 }}>This records what you had memorised before the programme. It does not change any page’s current status.</p>{(['full', 'partial', 'none', 'unknown'] as const).map(x => <button key={x} className="row" aria-pressed={x === b.status} onClick={async () => { try { await setBaseline({ [id]: x }); toast(`${s.name}: ${BASELINE_LABEL[x].toLowerCase()}`); setEdit(false) } catch (e) { failed(e) } }}><Leaf s={x} /><span className="grow t">{BASELINE_LABEL[x]}</span>{x === b.status && <span className="small muted">Current</span>}</button>)}</Sheet>}</>
}
