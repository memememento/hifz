import { memo, useCallback, useRef, useState } from 'react'
import { useApp } from './store'
import { go } from './router'
import { Chev, Leaf, Sheet, StatusPicker, failed, statusText, toast } from './kit'
import { standing, pageBaseline } from '../lib/baseline'
import { juzOfPage, juzPages, pageTitle, segLabel, segments, seq, PAGES } from '../lib/quran'
import { relative } from '../lib/dates'
import { setStatus } from '../db/repo'
import { STATUS_LABEL, type Status } from '../lib/types'

export type Lens = 'now' | 'original' | 'teacher' | 'due' | 'tarteel'
export const LENSES: [Lens, string][] = [['now', 'Now'], ['original', 'Original'], ['teacher', 'Teacher'], ['due', 'Due'], ['tarteel', 'Tarteel']]
/** The class and intensity a page's cell takes under a given lens. */
export function useCell(lens: Lens) {
  const a = useApp(); const maxT = Math.max(1, ...[...a.signals.values()].map(s => s.mistakes)); const byScore = new Map(a.queue.all.map(i => [i.page, i.score]))
  return useCallback((p: number): { cls: string; h?: number } => {
    const r = a.rows[p - 1], st = standing(r, a.baseline)
    if (lens === 'original') return { cls: `is-${pageBaseline(p, a.baseline)}` }
    if (lens === 'teacher') return { cls: r.verified ? 'is-secure v' : r.outcome === 'again' ? 'is-forgotten' : r.outcome === 'corrections' ? 'is-learning' : r.status === 'secure' ? 'is-unassessed' : 'is-new' }
    if (lens === 'tarteel') { const s = a.signals.get(p); return s?.mistakes ? { cls: 'heat', h: 25 + (75 * s.mistakes) / maxT } : { cls: s?.lastTested ? 'is-secure self' : 'is-new' } }
    if (lens === 'due') { const s = byScore.get(p); return s && r.due && r.due <= a.today ? { cls: 'duez', h: Math.min(100, 35 + s) } : { cls: r.due ? 'is-unassessed' : 'is-new' } }
    return { cls: `is-${st}${r.evidence === 'self' ? ' self' : ''}${r.verified ? ' v' : ''}` }
  }, [a, lens]) // eslint-disable-line
}
const Cell = memo(({ p, cls, h, dim, sel, label }: { p: number; cls: string; h?: number; dim?: boolean; sel?: boolean; label: string }) => <button type="button" data-p={p} tabIndex={-1} aria-label={label} className={`cell ${cls}${p % 2 === 0 ? ' even' : ''}${dim ? ' dim' : ''}${sel ? ' sel' : ''}`} style={h ? ({ '--h': h } as React.CSSProperties) : undefined} />)
export function useSelection() {
  const [on, setOn] = useState(false), [sel, setSel] = useState<Set<number>>(new Set()), mode = useRef<boolean | null>(null), last = useRef(0), before = useRef<Set<number>>(new Set())
  const paint = (p: number) => setSel(s => { const n = new Set(s); for (const q of last.current && Math.abs(p - last.current) < 40 ? seq(Math.min(p, last.current), Math.max(p, last.current)) : [p]) if (mode.current) n.add(q); else n.delete(q); last.current = p; return n })
  const at = (e: React.PointerEvent) => +((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-p]') as HTMLElement | null)?.dataset.p ?? 0)
  const handlers = on ? { onPointerDown: (e: React.PointerEvent) => { const p = at(e); if (!p) return; before.current = sel; mode.current = !sel.has(p); last.current = 0; paint(p) }, onPointerMove: (e: React.PointerEvent) => { if (mode.current === null || !e.buttons) return; const p = at(e); if (p && p !== last.current) paint(p) }, onPointerUp: (e: React.PointerEvent) => { const p = at(e); if (mode.current !== null && p && p !== last.current) paint(p); mode.current = null }, onPointerCancel: () => { if (mode.current !== null) setSel(before.current); mode.current = null } } : {}
  return { on, sel, handlers, start: (first?: number) => { setOn(true); setSel(new Set(first ? [first] : [])) }, stop: () => { setOn(false); setSel(new Set()) }, set: setSel }
}
export type Selection = ReturnType<typeof useSelection>

/** All 604 pages, one juz to a row, read right to left with facing pages side by side as in the printed Mushaf. */
export function PageMap({ lens, dim, selection }: { lens: Lens; dim?: (p: number) => boolean; selection: Selection }) {
  const a = useApp(), cell = useCell(lens), [peek, setPeek] = useState<number | null>(null), [focus, setFocus] = useState(1), ref = useRef<HTMLDivElement>(null)
  const key = (e: React.KeyboardEvent) => { const d = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 20, ArrowUp: -20 }[e.key]; if (!d) return; e.preventDefault(); const p = Math.min(PAGES, Math.max(1, focus + d)); setFocus(p); ref.current?.querySelector<HTMLElement>(`[data-p="${p}"]`)?.focus() }
  return <>
    <div className={`map${selection.on ? ' paint' : ''}`} role="group" aria-label="Map of all 604 pages. Use arrow keys to move between pages." ref={ref} tabIndex={0} onKeyDown={key} onFocus={e => { if (e.target === ref.current) ref.current.querySelector<HTMLElement>(`[data-p="${focus}"]`)?.focus({ preventScroll: true }) }} {...selection.handlers}
      onClick={e => { const p = +((e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p ?? 0); if (p && !selection.on) { setFocus(p); setPeek(p) } else if (p && e.detail === 0) selection.set(s => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n }) }}>
      {seq(1, 30).map(j => { const [x, y] = juzPages(j); return <div className="mrow" key={j}><a href={`#/juz/${j}`} aria-label={`Juz ${j}`}>{j}</a><div className="cells">{seq(x, y).map(p => { const c = cell(p); return <Cell key={p} p={p} cls={c.cls} h={c.h} dim={dim?.(p)} sel={selection.sel.has(p)} label={`Page ${p}, ${pageTitle(p)}, ${statusText(standing(a.rows[p - 1], a.baseline), a.rows[p - 1])}`} /> })}</div></div> })}
    </div>
    {peek && <Peek page={peek} onClose={() => setPeek(null)} />}
  </>
}
/** Large tappable pages for a juz or surah. */
export function Leaves({ pages, selection }: { pages: number[]; selection: Selection }) {
  const a = useApp(), cell = useCell('now')
  return <div className={`leaves${selection.on ? ' paint' : ''}`} {...selection.handlers} onClick={e => { const p = +((e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p ?? 0); if (!p) return; if (!selection.on) go(`/page/${p}`); else if (e.detail === 0) selection.set(s => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n }) }}>
    {pages.map(p => <button key={p} type="button" data-p={p} aria-pressed={selection.on ? selection.sel.has(p) : undefined} className={`lf ${cell(p).cls}${selection.sel.has(p) ? ' sel' : ''}`} aria-label={`Page ${p}, ${statusText(standing(a.rows[p - 1], a.baseline), a.rows[p - 1])}`}><span>{p}</span></button>)}</div>
}
export function Peek({ page, onClose }: { page: number; onClose: () => void }) {
  const a = useApp(), r = a.rows[page - 1], st = standing(r, a.baseline)
  const pick = async (s: Status) => { try { const op = await setStatus([page], { status: s }); toast(`Page ${page}: ${STATUS_LABEL[s].toLowerCase()}`, op); onClose() } catch (e) { failed(e) } }
  return <Sheet title={`Page ${page}`} onClose={onClose}><div className="stack t">
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center' }}><div><div className="strong">{segments(page).map(s => `${s.surah.name} ${segLabel(s)}`).join(', ')}</div><div className="small muted">Juz {juzOfPage(page)}. {statusText(st, r)}{r.due ? `, due ${relative(r.due, a.today)}` : ''}.</div></div><Leaf s={st} row={r} style={{ width: 24, height: 34 }} /></div>
    <StatusPicker value={st === 'new' ? null : r.status} onPick={pick} />
    <a className="row" href={`#/page/${page}`} onClick={onClose}><span className="grow t">Open page</span><Chev /></a></div></Sheet>
}
/** Bulk status changes for selected pages. */
export function SelectionBar({ selection }: { selection: Selection }) {
  const n = selection.sel.size
  const apply = async (s: Status, never?: boolean) => { try { const op = await setStatus([...selection.sel], { status: s, ...(never ? { never: true, reason: 'Never memorised' } : {}) }); toast(`${n} page${n === 1 ? '' : 's'}: ${never ? 'not yet memorised' : STATUS_LABEL[s].toLowerCase()}`, op); selection.stop() } catch (e) { failed(e) } }
  if (!selection.on) return null
  return <div className="actionbar" role="region" aria-label="Selected pages"><div><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}><b className="strong">{n ? `${n} page${n === 1 ? '' : 's'} selected` : 'Tap or drag across pages'}</b><button className="link" onClick={selection.stop}>Cancel</button></div>
    <div style={n ? undefined : { opacity: .4, pointerEvents: 'none' }} inert={!n}><StatusPicker onPick={s => apply(s)} /><button className="link small" onClick={() => apply('unassessed', true)}>Mark as never memorised</button></div></div></div>
}
