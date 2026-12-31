import { useEffect, useRef, useState } from 'react'
import { useApp } from '../ui/store'
import { go } from '../ui/router'
import { BackBar, Grades, Icon, Leaf, Seg, failed, toast } from '../ui/kit'
import { Mushaf, useOpening } from '../ui/Mushaf'
import { LogSheet } from '../ui/LogSheet'
import { keepRecital, loadRecital, type Recital } from '../ui/recital'
import { markAyah, patchSession, recitePage } from '../db/repo'
import { standing } from '../lib/baseline'
import { relative } from '../lib/dates'
import { ayahLabel, ayahRef, juzOfPage, pageAyahs, pageTitle, segLabel, segments, seq } from '../lib/quran'
import { GRADE_LABEL, type Grade } from '../lib/types'
import { plural } from './Today'

/** Keeps the screen on while reciting, where the device allows it. */
function useAwake() { useEffect(() => { let lock: { release(): Promise<void> } | null = null, off = false; const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(l => { if (off) void l.release(); else lock = l }, () => {}) }; ask(); document.addEventListener('visibilitychange', ask); return () => { off = true; document.removeEventListener('visibilitychange', ask); void lock?.release() } }, []) }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
/** Counts only time with the app on screen, so a phone left in a pocket does not inflate a session. */
function useSeconds(initial = 0) { const [s, set] = useState(initial); useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') set(x => x + 1) }, 1000); return () => clearInterval(t) }, []); return s }

export function Recite() {
  const a = useApp(), [r, setR] = useState<Recital | null>(loadRecital), secs = useSeconds(), base = useRef<number | null>(null)
  const [open, setOpen] = useState(false), [lines, setLines] = useState(0), [sure, setSure] = useState<1 | 2 | 3 | null>(null), [bad, setBad] = useState<Set<number>>(new Set()), [busy, setBusy] = useState(false), top = useRef<HTMLDivElement>(null)
  useAwake(); const page = r?.pages[r.at] ?? 1, opening = useOpening(page)
  useEffect(() => { if (!r) go('/revision', true) }, [r])
  if (base.current === null) base.current = a.sessions.find(s => s.id === r?.session)?.minutes ?? 0
  if (!r) return null
  const minutes = () => base.current! + Math.max(1, Math.round(secs / 60)), finished = r.at >= r.pages.length, reset = () => { setOpen(false); setLines(0); setSure(null); setBad(new Set()); top.current?.scrollTo(0, 0) }
  const move = (n: Recital) => { keepRecital(n); setR(n); reset() }, leave = async () => { if (r.session) { await patchSession(r.session, { minutes: minutes() }); if (!finished) toast(`${plural(Object.keys(r.done).length, 'page')} saved`) } keepRecital(null); go(r.type === 'assessment' ? '/today' : '/revision', true) }
  const grade = async (g: Grade) => { if (busy) return; setBusy(true); try { const session = await recitePage({ session: r.session, type: r.type, page, result: { grade: g, ...(sure ? { confidence: sure } : {}), errors: bad.size }, minutes: minutes() }); for (const id of bad) await markAyah(id, 'learning', 'Missed in recitation'); move({ ...r, session, at: r.at + 1, done: { ...r.done, [page]: g } }) } catch (e) { failed(e) } finally { setBusy(false) } }
  const seg = segments(page), row = a.rows[page - 1]
  return <main className="recite" aria-label="Recitation"><div className="rt"><button className="icon" aria-label="Finish and close" onClick={leave}><Icon name="close" /></button><span className="small muted" style={{ flex: 1, textAlign: 'center' }}>{finished ? 'Finished' : `${r.at + 1} of ${r.pages.length}`}</span><span className="small muted" style={{ minWidth: 44, textAlign: 'right', paddingRight: 8 }}>{clock(secs)}</span></div><div className="prog"><i style={{ width: `${(100 * r.at) / r.pages.length}%` }} /></div>
    {finished ? <Done r={r} onClose={leave} minutes={minutes()} /> : <>
      <div className="rb" ref={top}>{!open && !lines ? <div className="cue"><div className="ar" lang="ar">{seg[0].surah.ar}</div><h1 className="h2" style={{ marginTop: 6 }}>Page {page}</h1><p className="muted">{seg.map(s => `${s.surah.name} ${segLabel(s)}`).join(', ')}. Juz {juzOfPage(page)}.</p>{opening && <p className="q" lang="ar">{opening} …</p>}<p className="small muted" style={{ marginTop: 12 }}>{row.last ? `Last recited ${relative(row.last, a.today)}` : 'First time tested here'}</p></div>
        : <div style={{ paddingTop: 8 }}><p className="small muted" style={{ marginBottom: 12 }}>{open ? (bad.size ? `${plural(bad.size, 'ayah')} marked as missed` : 'Tap any ayah you missed') : `Page ${page}. Tap the page for the next line.`}</p><Mushaf page={page} shown={open ? undefined : lines} onTap={open ? undefined : () => setLines(lines + 1)} onAyah={open ? id => setBad(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n }) : undefined} marks={new Map([...bad].map(i => [i, 'forgotten']))} /></div>}</div>
      <div className="rf">{open ? <Grades onPick={grade} /> : <div className="stack t"><div><span className="lab" style={{ textAlign: 'center' }}>Recite the page, then say how sure you felt</span><Seg label="How sure did you feel?" value={sure ? String(sure) : ''} options={[['1', 'Unsure'], ['2', 'Fairly'], ['3', 'Certain']]} onChange={v => setSure(+v as 1)} /></div><div className="btns"><button className="btn line" onClick={() => setLines(lines + 1)}>{lines ? 'Next line' : 'Hint'}</button><button className="btn" style={{ flex: 2 }} onClick={() => setOpen(true)}>Check the page</button></div><button className="link small" style={{ justifyContent: 'center' }} onClick={() => move({ ...r, at: r.at + 1 })}>Skip for now</button></div>}</div></>}</main>
}
function Done({ r, onClose, minutes }: { r: Recital; onClose: () => void; minutes: number }) {
  const a = useApp(), done = r.pages.filter(p => r.done[p]), lost = done.filter(p => r.done[p] === 'forgotten')
  return <><div className="rb"><h1 className="h1" style={{ marginTop: 24 }}>{done.length ? `${plural(done.length, 'page')} recited` : 'Nothing recorded'}</h1><p className="lede">{done.length ? `${plural(minutes, 'minute')}. Each page’s next review is set.` : 'You skipped every page, so nothing changed.'}</p><div style={{ marginTop: 20 }}>{done.map(p => { const row = a.rows[p - 1]; return <div className="row" key={p}><Leaf s={standing(row, a.baseline)} row={row} /><span className="pno">{p}</span><span className="grow"><span className="t">{pageTitle(p)}</span><span className="s" style={{ display: 'block' }}>{GRADE_LABEL[r.done[p] as Grade]}</span></span><span className="small muted">{row.due ? relative(row.due, a.today) : ''}</span></div> })}</div></div><div className="rf btns">{lost.length > 0 && <button className="btn line" onClick={() => { onClose(); setTimeout(() => go(`/memorise/${lost[0]}`), 0) }}>Relearn page {lost[0]}</button>}<button className="btn" onClick={onClose}>Done</button></div></>
}

/** Reading and self-testing on one page, then recording how far you got. */
export function Memorise({ page }: { page: number }) {
  const a = useApp(), [lo, hi] = pageAyahs(page), st = standing(a.rows[page - 1], a.baseline), relearn = st !== 'new' && !(a.ledger.newByPage.get(page)! < 0.995)
  const ids = seq(lo, hi), first = relearn ? lo : ids.find(i => !a.ledger.newAyahs.has(i)) ?? lo, [end, setEnd] = useState(hi), [hide, setHide] = useState<'none' | 'tails' | 'all'>('none'), [log, setLog] = useState(false), secs = useSeconds()
  useAwake(); const from = end < first ? lo : first
  return <><BackBar /><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}><div><h1 className="h1">{relearn ? 'Relearn' : 'Memorise'} page {page}</h1><p className="lede">{segments(page).map(s => `${s.surah.name} ${segLabel(s)}`).join(', ')}</p></div><span className="muted" aria-label="Time on this page">{clock(secs)}</span></div>
    <div style={{ margin: '16px 0 14px' }}><Seg label="Text" value={hide} options={[['none', 'Read'], ['tails', 'First words'], ['all', 'From memory']]} onChange={setHide} /></div>
    <div className="mushafbox"><div className="pagewrap"><Mushaf page={page} hideWords={hide} onAyah={setEnd} selected={end === hi ? null : end} marks={new Map(ids.filter(i => a.ledger.newAyahs.has(i) && !relearn).map(i => [i, 'secure']))} /></div></div>
    <p className="small muted" style={{ marginTop: 12 }}>{end === hi && from === lo ? 'Finished part of the page? Tap the last ayah you reached.' : `Recording ${ayahLabel(from)} to ${ayahRef(end).ayah}.`}{end !== hi && <> <button className="inl" onClick={() => setEnd(hi)}>Use the whole page</button></>}</p>
    <div className="btns" style={{ marginTop: 16 }}><button className="btn" onClick={() => setLog(true)}>{relearn ? 'Log as relearned' : 'Log as memorised'}</button><a className="btn line" href={`#/page/${page}`}>Page details</a></div>
    {log && <LogSheet init={{ type: relearn ? 'relearn' : 'new', from, to: end, minutes: Math.max(1, Math.round(secs / 60)) }} onClose={() => setLog(false)} />}</>
}
