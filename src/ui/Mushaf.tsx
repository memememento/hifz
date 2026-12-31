import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { arabicDigits, ayahRef, loadText, surah, type Line } from '../lib/quran'
let cache: Awaited<ReturnType<typeof loadText>> | null = null
export function useText() { const [t, set] = useState(cache), [error, setError] = useState<string | null>(null); useEffect(() => { if (!cache) loadText().then(x => { cache = x; set(x) }, e => setError((e as Error).message)) }, []); return { text: t, error } }
export interface MushafProps { page: number; shown?: number; hideWords?: 'none' | 'tails' | 'all'; onAyah?: (id: number) => void; selected?: number | null; marks?: Map<number, string>; missed?: Set<string>; onTap?: () => void }
/** One page set in its fifteen printed lines. The type size is measured so the widest line exactly fits. */
export function Mushaf({ page, shown, hideWords = 'none', onAyah, selected, marks, missed, onTap }: MushafProps) {
  const { text, error } = useText(), ref = useRef<HTMLDivElement>(null), [fs, setFs] = useState(22)
  const lines: Line[] | undefined = text?.pages[page - 1]
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !lines) return
    const fit = () => { const base = 20; el.style.setProperty('--fs', `${base}px`); el.dataset.measure = '1'
      const w = [...el.querySelectorAll<HTMLElement>('.mline.w0')].map(l => [...l.children].reduce((n, c) => n + (c as HTMLElement).getBoundingClientRect().width, 0) + (l.children.length - 1) * base * (l.classList.contains('c') ? 0.28 : 0.16))
      delete el.dataset.measure; const max = Math.max(...w, 1); const size = Math.min(34, Math.floor((el.clientWidth / max) * base * 10) / 10); el.style.setProperty('--fs', `${size}px`); setFs(size) }
    fit(); document.fonts?.ready.then(fit); void document.fonts?.load("20px 'Amiri Quran'", 'بسم').then(fit); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect()
  }, [lines])
  if (error) return <p className="err">{error} Open the app once while online to store the text on this device.</p>
  if (!lines) return <div style={{ height: 480 }} role="status" aria-label="Loading page" />
  let row = 0; const centred = page <= 2
  return <div className="mushaf" lang="ar" ref={ref} style={{ '--fs': `${fs}px` } as React.CSSProperties} onClick={onTap}>{lines.map(l => {
    if (l.h) return <div key={l.n} className="mline h c">سورة {surah(l.h).ar}</div>
    const n = row++, off = shown !== undefined && n >= shown
    if (l.b) return <div key={l.n} className={`mline c${off ? ' off' : ''}`} aria-hidden={off}><span className="w">{l.t ?? text!.basmala}</span></div>
    const natural = l.w!.reduce((n, w) => n + w[2].length, 0)
    return <div key={l.n} className={`mline w0${centred || natural < 34 ? ' c' : ''}${off ? ' off' : ''}`} aria-hidden={off}>{l.w!.flatMap(([a, i, t, e]) => {
      const cls = `${marks?.has(a) ? ` m-${marks.get(a)}` : ''}${selected === a ? ' sel' : ''}`, tap = onAyah ? { onClick: () => onAyah(a) } : {}
      const out = t ? splitWords(t).map((w, k) => <span key={`${a}-${i + k}`} className={`w${cls}${missed?.has(`${a}:${i + k + 1}`) || missed?.has(`${a}:`) ? ' t' : ''}${hideWords === 'all' || (hideWords === 'tails' && i + k > 0) ? ' hid' : ''}`} {...tap}>{marked(w)}</span>) : []
      if (e) out.push(onAyah ? <button key={`${a}-e`} type="button" className={`w end${cls}`} aria-label={`Ayah ${ayahRef(a).ayah}`} onClick={() => onAyah(a)}>{`\u06DD${arabicDigits(ayahRef(a).ayah)}`}</button> : <span key={`${a}-e`} className="w end">{`\u06DD${arabicDigits(ayahRef(a).ayah)}`}</span>)
      return out })}</div> })}</div>
}
/** The font sets pause marks so high that they read as part of the line above. They are lowered by styling; the text itself is unchanged. */
const marked = (w: string) => { const m = /^(.+)( [\u06D6-\u06DC])$/.exec(w); return m ? <>{m[1]}<span className="wq">{m[2]}</span></> : w }
/** Splits on spaces but keeps stand-alone recitation marks with their word. */
export const splitWords = (t: string) => { const out: string[] = []; let pre = ''; for (const w of t.split(' ')) { if (w === '\u06DE') pre = `${w} `; else if (/^[\u06D6-\u06E9]+$/.test(w) && out.length) out[out.length - 1] += ` ${w}`; else { out.push(pre + w); pre = '' } } return out }
export function useOpening(page: number, count = 4) { const { text } = useText(); const l = text?.pages[page - 1].find(x => x.w); return l ? splitWords(l.w!.filter(w => w[2]).map(w => w[2]).join(' ')).slice(0, count).join(' ') : null }
