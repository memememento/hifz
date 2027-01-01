import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { undo } from '../db/repo'
import { back } from './router'
import { useScene, type Scene } from './Stage'
import { GRADE_LABEL, STATUS_LABEL, type Baseline, type Grade, type PageRow, type Standing, type Status } from '../lib/types'

const P = {
  today: <path fillRule="evenodd" className="fill" d="M12 1.500 14.900 5H19v4.100L22.500 12 19 14.900V19h-4.100L12 22.500 9.100 19H5v-4.100L1.500 12 5 9.100V5h4.100ZM12 8.200c-.9 0-3.800 2.900-3.800 3.800s2.900 3.800 3.800 3.800 3.800-2.900 3.800-3.800-2.900-3.800-3.800-3.800Z" />,
  plan: <path fillRule="evenodd" className="fill" d="M3 21.500V11.200C3 6.500 8 4.800 12 1.500c4 3.300 9 5 9 9.700v10.300ZM7.200 18.500h9.600v-6.900c0-2.600-2.500-3.900-4.800-5.900-2.300 2-4.800 3.300-4.800 5.900Z" />,
  quran: <path className="fill" d="M11 6.300C8.500 4.700 5.400 4.200 2 4.700v14c3.400-.5 6.500 0 9 1.600Zm2 0c2.500-1.600 5.600-2.100 9-1.600v14c-3.400-.5-6.500 0-9 1.600Z" />,
  revision: <path strokeWidth={2.600} d="M4 12a8 8 0 0 1 13.700-5.600L20 8.700M20 3.500v5.200h-5.200M20 12a8 8 0 0 1-13.700 5.600L4 15.300M4 20.500v-5.200h5.200" />,
  analytics: <path className="fill" d="M2.500 21.500v-6l2.500-2.600 2.500 2.600v6Zm7 0V9.900l2.500-2.600 2.500 2.600v11.600Zm7 0V4.600L19 2l2.500 2.600v16.900Z" />,
  teacher: <><circle cx="12" cy="7.500" r="4.500" className="fill" /><path className="fill" d="M3.500 21.500c.5-5 3.900-7.500 8.500-7.500s8 2.500 8.500 7.500Z" /></>,
sessions: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />, settings: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" />, close: <path d="M6 6l12 12M18 6 6 18" />, more: <path d="M4 7h16M4 12h16M4 17h16" />, left: <path d="M14.500 5.500 8 12l6.500 6.500" />, right: <path d="m9.500 5.500 6.500 6.500-6.500 6.500" />, tarteel: <path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2" />, plus: <path d="M12 5v14M5 12h14" />, assess: <path strokeWidth={2.600} d="M5 21V8M9.700 21v-8M14.300 21V4M19 21V11" /> }
export type IconName = keyof typeof P
export const Icon = ({ name }: { name: IconName }) => <svg viewBox="0 0 24 24" aria-hidden="true">{P[name]}</svg>
export const Chev = () => <span className="chev"><Icon name="right" /></span>

export const Leaf = ({ s, row, style }: { s: Standing | Baseline; row?: PageRow; style?: React.CSSProperties }) => <i className={`leaf is-${s}${row?.evidence === 'self' ? ' self' : ''}${row?.verified ? ' v' : ''}`} style={style} aria-hidden="true" />
export const statusText = (s: Standing, row?: PageRow) => (s === 'secure' ? (row?.evidence === 'teacher' ? 'Secure, teacher-verified' : row?.evidence === 'recall' ? 'Secure, shown by recall' : 'Secure, self-reported') : STATUS_LABEL[s])
export const Key = () => <div className="key"><span><i className="leaf is-secure v" />Teacher-verified</span><span><Leaf s="secure" />Secure</span><span><i className="leaf is-secure self" />Self-reported</span><span><Leaf s="learning" />Learning</span><span><Leaf s="forgotten" />Forgotten</span><span><Leaf s="unassessed" />Not assessed</span><span><Leaf s="new" />Not yet memorised</span></div>

export const Section = ({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) => { const id = useId(); return <section className={`sec ${className}`} aria-labelledby={id}><header><h2 className="h2" id={id}>{title}</h2>{aside && <div className="aside">{aside}</div>}</header>{children}</section> }
/** A screen: its heading on the night ground over the dome, then its content on the page that slides across. */
export function Page({ hero, scene, about = null, deps = [], className = '', bare, children }: { hero: ReactNode; scene: Scene; about?: ReadonlySet<number> | null; deps?: unknown[]; className?: string; bare?: boolean; children?: ReactNode }) {
  useScene(scene, about, deps)
  return <><div className={`hero night ${className}`}>{hero}</div>{bare ? <div className="nightbody night">{children}</div> : <div className="leafbody">{children}</div>}</>
}
export const BackBar = ({ children, to, label = 'Back' }: { children?: ReactNode; to?: string; label?: string }) => <div className="top"><button className="back" onClick={() => back(to)}><Icon name="left" />{label}</button><span className="sp" />{children}</div>
export const Empty = ({ title, children }: { title: string; children: ReactNode }) => <div className="empty"><b>{title}</b>{children}</div>

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const key = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const i = (options.findIndex(o => o[0] === value) + d + options.length) % options.length; onChange(options[i][0]); (ref.current?.children[i] as HTMLElement)?.focus() }
  return <div className="seg" role="radiogroup" aria-label={label} ref={ref} onKeyDown={key}>{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}>{l}</button>)}</div>
}
export const Step = ({ value, onChange, min = 0, max = 999, step = 1, label, format = String }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; label: string; format?: (n: number) => string }) => <div className="step" role="group" aria-label={label}><button type="button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button><output aria-live="polite">{format(value)}</output><button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button></div>

const STATUSES: Status[] = ['secure', 'learning', 'forgotten', 'unassessed']
export const StatusPicker = ({ value, onPick }: { value?: Status | null; onPick: (s: Status) => void }) => <div className="pick" role="radiogroup" aria-label="Memorisation status">{STATUSES.map(s => <button key={s} type="button" role="radio" aria-checked={value === s} onClick={() => onPick(s)}><Leaf s={s} />{STATUS_LABEL[s]}</button>)}</div>
const HINT: Record<Grade, string> = { excellent: 'Sure and exact', good: 'Minor slips', difficult: 'Many slips', forgotten: 'Could not recall' }
export const Grades = ({ value, onPick, hints = true, wait }: { value?: Grade | null; onPick: (g: Grade) => void; hints?: boolean; wait?: boolean }) => <div className="grades" role="radiogroup" aria-label="How did it go?">{(Object.keys(GRADE_LABEL) as Grade[]).map(g => <button key={g} type="button" role="radio" aria-checked={value === g} aria-disabled={wait || undefined} data-g={g} onClick={() => { if (!wait) onPick(g) }}>{GRADE_LABEL[g]}{hints && <small>{HINT[g]}</small>}</button>)}</div>

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), close = useRef(onClose); close.current = onClose
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); d.focus(); document.documentElement.style.overflow = 'hidden'; dispatchEvent(new CustomEvent('hifz-sheet', { detail: 'open' })); return () => { document.documentElement.style.overflow = ''; d.close(); setTimeout(() => dispatchEvent(new Event('hifz-sheet'))) } }, [])
  return createPortal(<dialog tabIndex={-1} className="sheet" ref={ref} aria-labelledby={id} onCancel={e => { e.preventDefault(); close.current() }} onMouseDown={e => { if (e.target === ref.current) close.current() }}><header><h2 className="h2" id={id}>{title}</h2><button className="icon" aria-label="Close" onClick={() => close.current()}><Icon name="close" /></button></header><div className="body">{children}</div></dialog>, document.body)
}
export function Confirm({ title, body, action, danger, onYes, onClose }: { title: string; body: ReactNode; action: string; danger?: boolean; onYes: () => unknown; onClose: () => void }) {
  const [busy, set] = useState(false)
  return <Sheet title={title} onClose={onClose}><div className="stack"><div className="muted">{body}</div><div className="btns"><button className="btn line" onClick={onClose}>Cancel</button><button className={`btn${danger ? ' danger' : ''}`} disabled={busy} onClick={async () => { set(true); try { await onYes() } finally { set(false); onClose() } }}>{action}</button></div></div></Sheet>
}

interface T { text: string; op?: string; id: number }
let push: (t: T | null) => void = () => {}; let tid = 0
/** Confirms an action. When given the action's id it also offers Undo. */
export const toast = (text: string, op?: string) => push({ text, op, id: ++tid })
export const failed = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong. Nothing was saved.')
export function Toaster() {
  const [t, set] = useState<T | null>(null), [, moved] = useState(0); push = set
  // An older message would cover the buttons of a sheet that opens after it. When a sheet closes, its message moves out.
  useEffect(() => { const f = (e: Event) => ((e as CustomEvent).detail === 'open' ? set(null) : moved(n => n + 1)); addEventListener('hifz-sheet', f); return () => removeEventListener('hifz-sheet', f) }, [])
  useEffect(() => { if (!t) return; const h = setTimeout(() => set(null), t.op ? 7000 : 4000); return () => clearTimeout(h) }, [t])
  // Rendered inside an open sheet when there is one, because a modal covers everything else.
  const host = t ? [...document.querySelectorAll('dialog[open]')].pop() ?? document.body : null
  return t && host ? createPortal(<div className="toast" role="status" key={t.id}><span>{t.text}</span>{t.op && <button onClick={async () => { await undo(t.op!); set({ text: 'Undone', id: ++tid }) }}>Undo</button>}</div>, host) : null
}
