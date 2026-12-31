import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { undo } from '../db/repo'
import { back } from './router'
import { GRADE_LABEL, STATUS_LABEL, type Baseline, type Grade, type PageRow, type Standing, type Status } from '../lib/types'

const P = { today: <><circle cx="12" cy="12" r="4" className="fill" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></>, plan: <><path d="M4 19V9M10 19V5M16 19v-7M21 19H3" /></>, quran: <path className="fill" d="M12 6.5C9.5 4.8 6.4 4.3 3 4.8V18c3.4-.5 6.500 0 9 1.700 2.500-1.700 5.600-2.200 9-1.700V4.800c-3.400-.5-6.500 0-9 1.700Zm0 0V19.700" />, revision: <><path d="M4 12a8 8 0 0 1 13.700-5.600L20 8.700M20 4v4.700h-4.700M20 12a8 8 0 0 1-13.700 5.600L4 15.300M4 20v-4.700h4.700" /></>, analytics: <path d="M3 17l5.500-6 4 3.500L21 6M21 11V6h-5" />, teacher: <><circle cx="12" cy="8" r="3.500" /><path d="M5 20c.6-4 3.300-6 7-6s6.400 2 7 6" /></>, sessions: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />, settings: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" />, close: <path d="M6 6l12 12M18 6 6 18" />, more: <path d="M4 7h16M4 12h16M4 17h16" />, left: <path d="M14.500 5.500 8 12l6.500 6.500" />, right: <path d="m9.500 5.500 6.500 6.500-6.500 6.500" />, tarteel: <path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2" />, plus: <path d="M12 5v14M5 12h14" />, assess: <path d="M5 21V8M9.700 21v-8M14.300 21V4M19 21V11" /> }
export type IconName = keyof typeof P
export const Icon = ({ name }: { name: IconName }) => <svg viewBox="0 0 24 24" aria-hidden="true">{P[name]}</svg>
export const Chev = () => <span className="chev"><Icon name="right" /></span>

export const Leaf = ({ s, row, style }: { s: Standing | Baseline; row?: PageRow; style?: React.CSSProperties }) => <i className={`leaf is-${s}${row?.evidence === 'self' ? ' self' : ''}`} style={style} aria-hidden="true" />
export const statusText = (s: Standing, row?: PageRow) => (s === 'secure' ? (row?.evidence === 'teacher' ? 'Secure, teacher-verified' : row?.evidence === 'recall' ? 'Secure, shown by recall' : 'Secure, self-reported') : STATUS_LABEL[s])
export const Key = () => <div className="key"><span><Leaf s="secure" />Secure</span><span><i className="leaf is-secure self" />Self-reported</span><span><Leaf s="learning" />Learning</span><span><Leaf s="forgotten" />Forgotten</span><span><Leaf s="unassessed" />Not assessed</span><span><Leaf s="new" />Not yet memorised</span></div>

export const Section = ({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) => { const id = useId(); return <section className={`sec ${className}`} aria-labelledby={id}><header><h2 className="h2" id={id}>{title}</h2>{aside && <div className="aside">{aside}</div>}</header>{children}</section> }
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
export const Grades = ({ value, onPick, hints = true }: { value?: Grade | null; onPick: (g: Grade) => void; hints?: boolean }) => <div className="grades" role="radiogroup" aria-label="How did it go?">{(Object.keys(GRADE_LABEL) as Grade[]).map(g => <button key={g} type="button" role="radio" aria-checked={value === g} data-g={g} onClick={() => onPick(g)}>{GRADE_LABEL[g]}{hints && <small>{HINT[g]}</small>}</button>)}</div>

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), close = useRef(onClose); close.current = onClose
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); document.documentElement.style.overflow = 'hidden'; dispatchEvent(new CustomEvent('hifz-sheet', { detail: 'open' })); return () => { document.documentElement.style.overflow = ''; d.close(); setTimeout(() => dispatchEvent(new Event('hifz-sheet'))) } }, [])
  return createPortal(<dialog className="sheet" ref={ref} aria-labelledby={id} onCancel={e => { e.preventDefault(); close.current() }} onMouseDown={e => { if (e.target === ref.current) close.current() }}><header><h2 className="h2" id={id}>{title}</h2><button className="icon" aria-label="Close" onClick={() => close.current()}><Icon name="close" /></button></header><div className="body">{children}</div></dialog>, document.body)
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
