import { useMemo, useState } from 'react'
import { useApp } from '../ui/store'
import { go } from '../ui/router'
import { BackBar, Confirm, Leaf, failed, toast } from '../ui/kit'
import { ORIGINAL_TOTALS, baselineCounts } from '../lib/baseline'
import { setBaseline } from '../db/repo'
import { SURAHS } from '../lib/quran'
import { BASELINE_LABEL, type Baseline as B } from '../lib/types'
import { plural } from './Today'

const height = (n: number) => 8 + 92 * Math.sqrt(n / 48)
export function Spines({ of }: { of: (id: number) => B }) { return <div className="spines" aria-label="All 114 surahs, right to left. Taller means longer.">{SURAHS.map(s => <button key={s.id} aria-label={`${s.name}: ${BASELINE_LABEL[of(s.id)]}`} tabIndex={-1} onClick={() => go(`/surah/${s.id}`)}><i className={of(s.id)} style={{ height: `${height(s.to - s.from + 1)}%` }} /></button>)}</div> }
export function Baseline() {
  const a = useApp(), saved = baselineCounts(a.baseline), waiting = useMemo(() => SURAHS.filter(s => (a.baseline[s.id] ?? 'unknown') === 'unknown'), [a.baseline])
  const [part, setPart] = useState<Set<number>>(new Set()), [skip, setSkip] = useState<Set<number>>(new Set()), [ask, setAsk] = useState(false), open = waiting.length > 0
  const partial = saved.partial + part.size, full = saved.full + waiting.length - part.size - skip.size, of = (id: number): B => (part.has(id) ? 'partial' : a.baseline[id] ?? 'unknown')
  // Tap once for partial, again for unsure, again to clear.
  const tap = (id: number) => { const p = new Set(part), k = new Set(skip); if (p.has(id)) { p.delete(id); k.add(id) } else if (k.has(id)) k.delete(id); else p.add(id); setPart(p); setSkip(k) }
  const save = async () => { try { await setBaseline(Object.fromEntries(waiting.filter(s => !skip.has(s.id)).map(s => [s.id, part.has(s.id) ? 'partial' : 'full'] as const))); setPart(new Set()); setSkip(new Set()); toast('Original assessment saved'); scrollTo(0, 0) } catch (e) { failed(e) } }
  const match = partial === ORIGINAL_TOTALS.partial && full === ORIGINAL_TOTALS.full && !skip.size
  return <><BackBar to="/quran" /><h1 className="h1">Surah assessment</h1><p className="lede">What you had memorised before the programme began. Current strength is tracked separately, page by page.</p>
    <div style={{ margin: '22px 0 14px' }}><Spines of={of} /></div>
    <div className="tally">{([['full', 'Fully', saved.full], ['partial', 'Partially', partial], ['none', 'Not memorised', saved.none], ['unknown', 'To confirm', waiting.length - part.size]] as const).map(([k, l, n]) => <div key={k} style={{ borderColor: k === 'full' ? 'var(--c-secure)' : k === 'partial' ? 'var(--c-learning)' : k === 'none' ? 'var(--c-forgotten)' : undefined }}><b>{n}</b><span>{l}</span></div>)}</div>
    {open ? <><section className="sec"><h2 className="h2">Tap the surahs you know in part</h2><p className="lede">You recorded {ORIGINAL_TOTALS.full} fully, {ORIGINAL_TOTALS.partial} partially and {ORIGINAL_TOTALS.none} not memorised. Only the last {ORIGINAL_TOTALS.none} were named, so those are filled in. Mark the {ORIGINAL_TOTALS.partial} partial ones and the rest are saved as fully memorised.</p><p className="small muted" style={{ marginTop: 6 }}>Tap a second time if you are unsure, and that surah will be left for later.</p></section>
      <div style={{ marginTop: 14, paddingBottom: 90 }}>{waiting.map(s => { const st = part.has(s.id) ? 'Partial' : skip.has(s.id) ? 'Unsure' : ''; return <button key={s.id} className="srow" aria-pressed={part.has(s.id)} onClick={() => tap(s.id)} style={part.has(s.id) ? { background: 'color-mix(in srgb,var(--c-learning-bg) 45%,transparent)' } : undefined}><span className="muted small">{s.id}</span><span className="strong">{s.name}<span className="small muted" style={{ display: 'block', fontWeight: 400 }}>{plural(s.to - s.from + 1, 'page')}</span></span><span className="ar">{s.ar}</span><span style={{ width: 62, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7 }} className="small strong">{st}<Leaf s={part.has(s.id) ? 'partial' : skip.has(s.id) ? 'unknown' : 'full'} style={st ? undefined : { opacity: .28 }} /></span></button> })}</div>
      <div className="actionbar" style={{ bottom: 'calc(var(--tab) + var(--sab))', paddingBottom: 12, zIndex: 10 }}><div style={{ display: 'flex', alignItems: 'center', gap: 14 }}><span className="grow" style={{ flex: 1 }}><b className="strong">{partial} of {ORIGINAL_TOTALS.partial} partial</b><span className="small muted" style={{ display: 'block' }}>{full} will be fully memorised</span></span><button className="btn" disabled={full + part.size === 0} onClick={() => (match ? save() : setAsk(true))}>Save</button></div></div></>
      : <section className="sec"><h2 className="h2">All 114 are recorded</h2><p className="lede">{saved.full === ORIGINAL_TOTALS.full && saved.partial === ORIGINAL_TOTALS.partial && saved.none === ORIGINAL_TOTALS.none ? 'The totals match your original assessment.' : `Your original totals were ${ORIGINAL_TOTALS.full}, ${ORIGINAL_TOTALS.partial} and ${ORIGINAL_TOTALS.none}. You can correct any surah below.`} Changes are kept in its history.</p>
        <div style={{ marginTop: 14 }}>{SURAHS.map(s => <a key={s.id} className="srow" href={`#/surah/${s.id}`}><span className="muted small">{s.id}</span><span className="strong">{s.name}<span className="small muted" style={{ display: 'block', fontWeight: 400 }}>{BASELINE_LABEL[of(s.id)]}</span></span><span className="ar">{s.ar}</span><Leaf s={of(s.id)} /></a>)}</div></section>}
    {ask && <Confirm title="The totals differ from your list" action="Save anyway" onClose={() => setAsk(false)} onYes={save} body={<p>This gives {full} fully and {partial} partially memorised{skip.size ? `, with ${skip.size} left to confirm` : ''}. Your original assessment had {ORIGINAL_TOTALS.full} and {ORIGINAL_TOTALS.partial}. You can correct any surah later.</p>} />}</>
}
