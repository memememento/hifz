import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../ui/store'
import { go } from '../ui/router'
import { BackBar, Grades, Icon, Leaf, Seg, failed, toast, Page } from '../ui/kit'
import { scenes, useScene } from '../ui/Stage'
import { Mushaf, useOpening } from '../ui/Mushaf'
import { LogSheet } from '../ui/LogSheet'
import { keepRecital, loadRecital, type Recital } from '../ui/recital'
import { markAyah, patchSession, recitePage, undo } from '../db/repo'
import { standing } from '../lib/baseline'
import { toLearn } from '../lib/planner'
import { relative } from '../lib/dates'
import { ayahLabel, ayahRef, juzOfPage, pageAyahs, pageTitle, segLabel, segments, seq } from '../lib/quran'
import { GRADE_LABEL, type Grade } from '../lib/types'
import { plural } from './Today'

/** Keeps the screen on while reciting, where the device allows it. */
function useAwake() { useEffect(() => { let lock: { release(): Promise<void> } | null = null, off = false; const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(l => { if (off) void l.release(); else lock = l }, () => {}) }; ask(); document.addEventListener('visibilitychange', ask); return () => { off = true; document.removeEventListener('visibilitychange', ask); void lock?.release() } }, []) }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
/** Counts only time with the app on screen, so a phone left in a pocket does not inflate a session. */
function useSeconds(initial = 0) { const [s, set] = useState(initial); useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') set(x => x + 1) }, 1000); return () => clearInterval(t) }, []); return s }

const missedOn = (r: Recital | null) => new Set(r?.missed?.[r.pages[r.at]]?.ayahs)
export function Recite() {
  const a = useApp(), [r, setR] = useState<Recital | null>(loadRecital), secs = useSeconds(), base = useRef<number | null>(null)
  const [open, setOpen] = useState(false), [lines, setLines] = useState(0), [bad, setBad] = useState(() => missedOn(r)), [busy, setBusy] = useState(false), top = useRef<HTMLDivElement>(null)
  useAwake(); const page = r?.pages[r.at] ?? r?.pages.at(-1) ?? 1, opening = useOpening(page), over = !!r && r.at >= r.pages.length, started = r ? Object.keys(r.done).length : 0
  // The camera waits on the tile that was just recited while its colour changes, then moves to the next one. At the end it draws back to show them all.
  const about = useMemo(() => new Set(over ? r!.pages.filter(p => r!.done[p]) : [page]), [over, page]) // eslint-disable-line react-hooks/exhaustive-deps
  useScene(over ? v => ({ x: v.w / 2, y: Math.min(230, v.h * 0.26), r: Math.min(v.w, 440) * 0.5, rot: 0, tilt: 0, dim: 0, only: started ? 0.8 : 0 }) : scenes.tile(page, 0.5, 176, 72), about, [page, over], started ? 750 : 0)
  useEffect(() => { if (!r) go('/revision', true) }, [r])
  if (base.current === null) base.current = a.sessions.find(s => s.id === r?.session)?.minutes ?? 0
  if (!r) return null
  const minutes = () => base.current! + Math.max(1, Math.round(secs / 60)), finished = r.at >= r.pages.length, last = r.at > 0 ? r.pages[r.at - 1] : 0
  const move = (n: Recital) => { keepRecital(n); setR(n); setOpen(false); setLines(0); setBad(missedOn(n)); top.current?.scrollTo(0, 0) }, leave = async () => { if (r.session) { await patchSession(r.session, { minutes: minutes() }); if (!finished) toast(`${plural(Object.keys(r.done).length, 'page')} saved`) } keepRecital(null); go(r.type === 'assessment' ? '/today' : '/revision', true) }
  // The next page's results sit where this page's were, so a double tap must not grade both.
  const grade = async (g: Grade) => { if (busy) return; setBusy(true); try { const session = await recitePage({ session: r.session, type: r.type, page, result: { grade: g, ...(open || bad.size ? { errors: bad.size } : {}) }, minutes: minutes() }), { [page]: was, ...missed } = r.missed ?? {}, ops: string[] = []
    for (const op of was?.ops ?? []) await undo(op); for (const id of bad) ops.push(await markAyah(id, 'learning', 'Missed in recitation'))
    move({ ...r, session, at: r.at + 1, done: { ...r.done, [page]: g }, missed: ops.length ? { ...missed, [page]: { ayahs: [...bad], ops } } : missed }) } catch (e) { failed(e) } finally { setTimeout(() => setBusy(false), 350) } }
  const seg = segments(page), row = a.rows[page - 1]
  return <main className="recite night" aria-label="Recitation"><div className="rt"><button className="icon" aria-label="Finish and close" onClick={leave}><Icon name="close" /></button>{last > 0 && <button className="icon" aria-label={`Back to page ${last}`} onClick={() => move({ ...r, at: r.at - 1 })}><Icon name="left" /></button>}<span className="small muted" style={{ flex: 1, textAlign: 'center' }}>{finished ? 'Finished' : `${r.at + 1} of ${r.pages.length}`}</span><span className="small muted" style={{ minWidth: 44, textAlign: 'right', paddingRight: 8 }}>{clock(secs)}</span></div><div className="prog" aria-hidden="true">{r.pages.slice(0, 60).map((p, i) => <i key={p} className={i < r.at ? 'done' : i === r.at ? 'now' : undefined} />)}</div>
    {finished ? <Done r={r} onClose={leave} minutes={minutes()} /> : <>
      <div className="rb" ref={top}>{!open && !lines ? <div className="cue"><div className="ar" lang="ar">{seg[0].surah.ar}</div><h1 className="h1">Page {page}</h1><p className="muted">{seg.map(s => `${s.surah.name} ${segLabel(s)}`).join(', ')}. Juz {juzOfPage(page)}{row.last ? `, recited ${relative(row.last, a.today)}` : ''}</p>{opening && <p className="q" lang="ar">{opening} …</p>}</div>
        : <div style={{ paddingTop: 8 }}><p className="small strong" style={{ marginBottom: 12, textAlign: 'center' }}>{open ? (bad.size ? `${plural(bad.size, 'ayah')} marked as missed` : 'Tap any ayah you missed') : `Page ${page}. Tap the page for the next line.`}</p><div className="openpage vellum pagewrap" style={{ margin: 0 }}><Mushaf page={page} shown={open ? undefined : lines} onTap={open ? undefined : () => setLines(lines + 1)} onAyah={open ? id => setBad(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n }) : undefined} marks={new Map([...bad].map(i => [i, 'forgotten']))} /></div></div>}</div>
      <div className="rf">{open ? <Grades value={r.done[page] as Grade} wait={busy} onPick={grade} /> : <div className="stack t"><div><span className="lab" style={{ textAlign: 'center' }}>Recite it, then tap how it went</span><Grades value={r.done[page] as Grade} wait={busy} onPick={grade} /></div><div className="btns"><button className="btn line" onClick={() => setLines(lines + 1)}>{lines ? 'Next line' : 'Hint'}</button><button className="btn line" style={{ flex: 2 }} onClick={() => setOpen(true)}>Check the page</button></div><button className="link small" style={{ justifyContent: 'center' }} onClick={() => move({ ...r, at: r.at + 1 })}>{r.done[page] ? 'Keep this result' : 'Skip for now'}</button></div>}</div></>}</main>
}
function Done({ r, onClose, minutes }: { r: Recital; onClose: () => void; minutes: number }) {
  const a = useApp(), done = r.pages.filter(p => r.done[p]), lost = done.filter(p => r.done[p] === 'forgotten')
  return <><div className="rb"><h1 className="h1 finish">{done.length ? `${plural(done.length, 'page')} recited` : 'Nothing recorded'}</h1><p className="lede">{done.length ? `${plural(minutes, 'minute')}. Each page’s next review is set.` : 'You skipped every page, so nothing changed.'}</p><div style={{ marginTop: 20 }}>{done.map(p => { const row = a.rows[p - 1]; return <div className="row" key={p}><Leaf s={standing(row, a.baseline)} row={row} /><span className="pno">{p}</span><span className="grow"><span className="t">{pageTitle(p)}</span><span className="s" style={{ display: 'block' }}>{GRADE_LABEL[r.done[p] as Grade]}</span></span><span className="small muted">{row.due ? relative(row.due, a.today) : ''}</span></div> })}</div></div><div className="rf btns">{lost.length > 0 && <button className="btn line" onClick={() => { onClose(); setTimeout(() => go(`/memorise/${lost[0]}`), 0) }}>Relearn page {lost[0]}</button>}<button className="btn" onClick={onClose}>Done</button></div></>
}

/** Reading and self-testing on one page, then recording how far you got. */
export function Memorise({ page, to }: { page: number; to?: number }) {
  const a = useApp(), [lo, hi] = pageAyahs(page), st = standing(a.rows[page - 1], a.baseline), todo = useMemo(() => toLearn(page, a.rows[page - 1], a.baseline, a.ledger), [page, a.rows, a.baseline, a.ledger]), relearn = st !== 'new' && !todo.length
  const ids = seq(lo, hi), first = todo[0] ?? lo, last = todo.at(-1) ?? hi, [end, setEnd] = useState(to && to >= lo && to <= hi ? to : last), [hide, setHide] = useState<'none' | 'tails' | 'all'>('none'), [log, setLog] = useState(false), secs = useSeconds()
  // Once a part is logged, offer what is left rather than the part just done.
  const was = useRef(first); useEffect(() => { if (was.current !== first) { was.current = first; setEnd(last) } }, [first, last])
  useAwake(); const from = end < first ? lo : first
  return <><Page scene={scenes.tile(page, 0.82, 118, 52)} about={new Set([page])} deps={[page]} hero={<><BackBar><span className="strong" style={{ paddingRight: 8 }} aria-label="Time on this page">{clock(secs)}</span></BackBar><div style={{ minHeight: 118, maxWidth: 230 }}><h1 className="h1">{relearn ? 'Relearn' : 'Memorise'} page {page}</h1><p className="lede">{segments(page).map(s => `${s.surah.name} ${segLabel(s)}`).join(', ')}</p></div></>}>
    <div style={{ margin: '8px auto 16px' }}><Seg label="Text" value={hide} options={[['none', 'Read'], ['tails', 'First words'], ['all', 'From memory']]} onChange={setHide} /></div>
    <div className="mushafbox"><div className="pagewrap"><Mushaf page={page} hideWords={hide} onAyah={setEnd} selected={end === hi ? null : end} marks={new Map(ids.filter(i => a.ledger.newAyahs.has(i) && !relearn).map(i => [i, 'secure']))} /></div></div>
    <p className="small muted" style={{ marginTop: 12 }}>{end === last && from === lo && last === hi ? 'Finished part of the page? Tap the last ayah you reached.' : `Recording ${ayahLabel(from)} to ${ayahRef(end).ayah}.`}{end !== last && <> <button className="inl" onClick={() => setEnd(last)}>{last === hi && first === lo ? 'Use the whole page' : 'Use all that is left'}</button></>}</p>
    <div className="btns" style={{ marginTop: 16 }}><button className="btn" onClick={() => setLog(true)}>{relearn ? 'Log as relearned' : 'Log as memorised'}</button><a className="btn line" href={`#/page/${page}`}>Page details</a></div></Page>
    {log && <LogSheet init={{ type: relearn ? 'relearn' : 'new', from, to: end, minutes: Math.max(1, Math.round(secs / 60)) }} onClose={() => setLog(false)} />}</>
}
