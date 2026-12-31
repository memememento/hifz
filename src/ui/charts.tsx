import { useEffect, useRef, useState, type ReactNode } from 'react'
function useWidth() { const ref = useRef<HTMLDivElement>(null), [w, set] = useState(340); useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.max(240, e.contentRect.width))); o.observe(ref.current!); return () => o.disconnect() }, []); return [ref, w] as const }
export function niceMax(n: number, min = 4) { const m = Math.max(n, min), p = 10 ** Math.floor(Math.log10(m)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(x => x * p).find(x => x >= m)! }
interface Tip { x: number; y: number; body: ReactNode }
const TipBox = ({ t, w }: { t: Tip | null; w: number }) => (t ? <div className="tip" style={{ left: Math.min(w - 76, Math.max(76, t.x)), top: Math.max(30, t.y - 8) }}>{t.body}</div> : null)
export const Legend = ({ items }: { items: [string, string][] }) => <div className="key" style={{ marginBottom: 10 }}>{items.map(([l, c]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div>
/** The figures behind a chart, for reading exactly or with a screen reader. */
export const DataTable = ({ head, rows }: { head: string[]; rows: (string | number)[][] }) => <details><summary className="small">Show figures</summary><table className="data"><thead><tr>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></details>

export interface Series { name: string; color: string; values: (number | null)[]; area?: boolean }
/** Lines over time on one axis, with an optional dashed reference. Touch or hover reads off a date. */
export function Lines({ label, dates, series, reference, format, ticks, height = 190 }: { label: string; dates: string[]; series: Series[]; reference?: { name: string; values: number[] }; format: (d: string) => string; ticks: [number, string][]; height?: number }) {
  const [ref, w] = useWidth(), [at, setAt] = useState<number | null>(null), L = 30, R = 12, T = 12, B = 22, n = dates.length, max = niceMax(Math.max(0, ...series.flatMap(s => s.values.map(v => v ?? 0)), ...(reference?.values ?? [])))
  const x = (i: number) => L + ((w - L - R) * i) / Math.max(1, n - 1), y = (v: number) => T + (height - T - B) * (1 - v / max), path = (v: (number | null)[]) => { let d = '', pen = false; v.forEach((q, i) => { if (q === null) { pen = false; return } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`; pen = true }); return d }
  const read = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); setAt(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - b.left - L) / (w - L - R)) * (n - 1))))) }
  return <div className="chart" ref={ref} onPointerDown={read} onPointerMove={e => (e.pointerType === 'mouse' || e.buttons) && read(e)} onPointerLeave={() => setAt(null)} style={{ touchAction: 'pan-y' }}><svg viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label}>
    {[0, 0.5, 1].map(f => <g key={f}><line x1={L} x2={w - R} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" /><text x={L - 6} y={y(max * f) + 4} textAnchor="end">{+(max * f).toFixed(1)}</text></g>)}
    {ticks.map(([i, t]) => <text key={i} x={x(i)} y={height - 5} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{t}</text>)}
    {reference && <path d={path(reference.values)} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />}
    {series.map(s => { const last = s.values.findLastIndex(v => v !== null); return <g key={s.name}>{s.area && last > 0 && <path d={`${path(s.values)}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={s.color} opacity={0.1} />}<path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />{last >= 0 && <circle cx={x(last)} cy={y(s.values[last]!)} r={4.5} fill={s.color} stroke="var(--paper)" strokeWidth={2} />}</g> })}
    {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={height - B} stroke="var(--ink-3)" />}</svg>
    <TipBox w={w} t={at === null ? null : { x: x(at), y: T + 30, body: <><b>{format(dates[at])}</b>{series.map(s => <div key={s.name}>{s.name}: {s.values[at] === null ? 'to come' : +s.values[at]!.toFixed(1)}</div>)}{reference && <div>{reference.name}: {+reference.values[at].toFixed(1)}</div>}</> }} /></div>
}
export interface Bar { label: string; title: string; parts: number[] }
/** Stacked columns. With `share`, every column is drawn as a proportion of its own total. */
export function Columns({ label, bars, keys, share, unit, height = 170, onPick }: { label: string; bars: Bar[]; keys: [string, string][]; share?: boolean; unit: string; height?: number; onPick?: (i: number) => void }) {
  const [ref, w] = useWidth(), [at, setAt] = useState<number | null>(null), L = share ? 38 : 30, T = 10, B = 22, sum = bars.map(b => b.parts.reduce((a, c) => a + c, 0)), max = share ? 1 : niceMax(Math.max(0, ...sum)), slot = (w - L) / bars.length, bw = Math.min(24, slot * 0.66), H = height - T - B, every = Math.ceil(bars.length / Math.max(2, Math.floor((w - L) / 52)))
  return <div className="chart" ref={ref} onPointerLeave={() => setAt(null)}><svg viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label}>
    {[0, 0.5, 1].map(f => <g key={f}><line x1={L} x2={w} y1={T + H * (1 - f)} y2={T + H * (1 - f)} stroke="var(--line)" /><text x={L - 6} y={T + H * (1 - f) + 4} textAnchor="end">{share ? `${f * 100}%` : +(max * f).toFixed(1)}</text></g>)}
    {bars.map((b, i) => { let y = T + H; const cx = L + slot * (i + 0.5), top = b.parts.findLastIndex(v => v > 0), scale = share ? (sum[i] ? 1 / sum[i] : 0) : 1 / max
      return <g key={i} opacity={at === null || at === i ? 1 : 0.45}>{b.parts.map((v, k) => { if (!v) return null; const h = v * scale * H, y0 = y - h; y = y0; const hh = Math.max(1, h - (k === top ? 0 : 2)), yy = k === top ? y0 : y0 + 2, r = k === top ? Math.min(4, hh, bw / 2) : 0, x = cx - bw / 2; return <path key={k} fill={keys[k][1]} d={`M${x} ${yy + hh}V${yy + r}Q${x} ${yy} ${x + r} ${yy}H${x + bw - r}Q${x + bw} ${yy} ${x + bw} ${yy + r}V${yy + hh}Z`} /> })}
        {(bars.length - 1 - i) % every === 0 && <text x={Math.min(cx, w - 18)} y={height - 5} textAnchor="middle">{b.label}</text>}<rect x={L + slot * i} y={0} width={slot} height={height} fill="transparent" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} onClick={() => onPick?.(i)} /></g> })}</svg>
    <TipBox w={w} t={at === null ? null : { x: L + slot * (at + 0.5), y: 36, body: <><b>{bars[at].title}</b>{bars[at].parts.map((v, k) => (v ? <div key={k}>{keys[k][0]}: {+v.toFixed(1)}</div> : null))}{!sum[at] && <div>No {unit}</div>}</> }} /></div>
}
