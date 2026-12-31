import { useEffect, useLayoutEffect, useRef } from 'react'
import { ROWS, W, createDome, createFlat, pageAt, placeOf, rotFor, type Dome, type Pose } from './dome'
import { useApp } from './store'
import { standing } from '../lib/baseline'
import { juzOfPage, juzPages } from '../lib/quran'
import type { PageRow, Standing } from '../lib/types'

/** What a scene may react to: the window, the scroll position, and where its own anchor element sits. */
export interface View { w: number; h: number; y: number; left: number; desk: boolean; unit: number; at: DOMRect | null }
export type Scene = (v: View) => Pose
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (n: number) => Math.min(1, Math.max(0, n))

export const scenes = {
  /** The whole dome. Scrolling leans it back and turns it, as if walking in beneath it. */
  face: (turn = 0): Scene => v => { const b = v.at, t = clamp(v.y / (v.h * 0.75)), r = b ? Math.min(b.width, b.height) / 1.74 : v.unit * 0.5; return { x: b ? b.left + b.width / 2 : v.left + (v.w - v.left) / 2, y: (b ? b.top + b.height / 2 : v.h * 0.35) + v.y * 0.42, r: r * (1 + 0.55 * t), rot: turn + t * 0.9, tilt: t * 0.85, dim: t * 0.35, only: 0 } },
  /** Seen from a low angle, filling the width. */
  low: (turn = 0, only = 0): Scene => v => { const t = clamp(v.y / 420); return { x: v.desk ? mix(v.left, v.w, 0.72) : v.w * 0.7, y: (v.desk ? 170 : 150) + v.y * -0.35, r: v.unit * (v.desk ? 0.92 : 1.06), rot: turn + t * 0.7, tilt: 0.92 - t * 0.2, dim: 0.12 + t * 0.4, only } },
  /** Entering from the right edge, leaving room for words on the left. */
  side: (turn = 0, only = 0): Scene => v => ({ x: v.w * (v.desk ? 0.94 : 1.0), y: (v.desk ? 150 : 128) - v.y * 0.4, r: v.unit * 0.8, rot: turn + clamp(v.y / 500) * 0.6, tilt: 0, dim: 0.06, only }),
  /** A quiet corner for secondary screens. */
  corner: (turn = 0): Scene => v => ({ x: v.w * 0.97, y: 26 - v.y * 0.4, r: v.unit * 0.58, rot: turn, tilt: 0, dim: 0.3, only: 0 }),
  /** Tiles as a distant ceiling. */
  ceiling: (turn = 0): Scene => v => ({ x: v.left + (v.w - v.left) * 0.5, y: -v.unit * 0.24 - v.y * 0.3, r: v.unit * 1.3, rot: turn, tilt: 0, dim: 0.62, only: 0 }),
  /** One page's own tile, close up. */
  tile: (page: number, x = 0.8, y = 150, half = 64): Scene => v => { const { r, a } = placeOf(page), R = half / (W * r); return { x: v.desk ? mix(v.left, v.w, x === 0.5 ? 0.5 : 0.82) : v.w * x, y: y + r * R - v.y * 0.5, r: R, rot: a, tilt: 0, dim: 0, only: 0.55 } },
  /** One juz, its wedge pointing in from the right. */
  juz: (juz: number): Scene => v => ({ x: v.w * 1.03, y: 204 - v.y * 0.45, r: v.unit * 0.84, rot: rotFor(juz, Math.PI / 2), tilt: 0, dim: 0, only: 1 }),
}

let scene: Scene = scenes.face(), subject: ReadonlySet<number> | null = null, anchor: Element | null = null
let wake = () => {}, reload = () => {}, waiting = 0
const cur: Pose = { x: 0, y: 0, r: 0, rot: -1.1, tilt: 0.5, dim: 0, only: 0 }, spin = { a: 0, v: 0, held: false }
/** Points the camera. `about` names the pages the scene is about; `hold` lets the last scene finish first. */
export function useScene(next: Scene, about: ReadonlySet<number> | null, deps: unknown[], hold = 0) {
  useLayoutEffect(() => {
    const set = () => { scene = next; subject = about; anchor = document.querySelector('[data-dome]'); cur.rot += spin.a; spin.a = spin.v = 0; reload(); wake() }
    clearTimeout(waiting); if (hold && !calm()) waiting = window.setTimeout(set, hold); else set()
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
}
/** 0 not memorised, 1 not assessed, 2 forgotten, 3 learning, 4 self-reported, 5 shown by recall, 6 verified by the teacher. */
export const glaze = (s: Standing, r: PageRow) => (s === 'new' ? 0 : s === 'unassessed' ? 1 : s === 'forgotten' ? 2 : s === 'learning' ? 3 : r.verified || r.evidence === 'teacher' ? 6 : r.evidence === 'recall' ? 5 : 4)

export function Stage() {
  const a = useApp(), ref = useRef<HTMLCanvasElement>(null), live = useRef(a); live.current = a
  useEffect(() => { reload(); wake() }, [a.rows, a.baseline, a.queue])
  useEffect(() => {
    let el = ref.current!, dome: Dome | null = createDome(el), raf = 0, last = 0, w = 0, h = 0, intro = calm() ? 1 : 0, light = -2.2
    if (!dome) { const c = el.cloneNode() as HTMLCanvasElement; el.replaceWith(c); el = c; dome = createFlat(c) }
    reload = () => { const { rows, baseline, queue } = live.current, due = new Set(queue.today.map(i => i.page)), d = new Uint8Array(30 * ROWS * 4)
      for (const r of rows) { const j = juzOfPage(r.page), i = ((r.page - juzPages(j)[0]) * 30 + j - 1) * 4; d[i] = glaze(standing(r, baseline), r); d[i + 1] = subject?.size === 1 ? (subject.has(r.page) ? 255 : 0) : due.has(r.page) ? 255 : 0; d[i + 2] = !subject || subject.has(r.page) ? 255 : 0; d[i + 3] = 255 }
      dome?.data(d) }
    const size = () => { const b = el.getBoundingClientRect(); if (!b.width || (b.width === w && b.height === h)) return; w = b.width; h = b.height; dome?.size(w, h); reload(); wake() }
    const aim = (): Pose => { const desk = w >= 900, left = desk ? 232 : 0; return scene({ w, h, y: scrollY, left, desk, unit: Math.min(w - left, desk ? 560 : 480, h * 0.62), at: anchor?.isConnected ? anchor.getBoundingClientRect() : null }) }
    const tick = (now: number) => {
      const still = calm(), dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now
      const to = aim(), first = !cur.r; if (first) Object.assign(cur, to, still ? {} : { r: to.r * 0.72, rot: to.rot - 1.3, tilt: 0.6 })
      if (!spin.held) { spin.a += spin.v * dt; spin.v *= Math.exp(-dt * 2.4); if (Math.abs(spin.v) < 0.02) spin.v = 0 }
      const turn = to.rot + spin.a; cur.rot += Math.round((turn - cur.rot) / (2 * Math.PI)) * 2 * Math.PI
      const k = still ? 1 : 1 - Math.exp(-dt * 6.5), q = spin.held || spin.v ? 1 - Math.exp(-dt * 26) : k; intro = Math.min(1, intro + dt / 1.7)
      cur.x += (to.x - cur.x) * k; cur.y += (to.y - cur.y) * k; cur.r = Math.exp(mix(Math.log(cur.r), Math.log(to.r), k)); cur.rot += (turn - cur.rot) * q; cur.tilt += (to.tilt - cur.tilt) * k; cur.dim += (to.dim - cur.dim) * k; cur.only += (to.only - cur.only) * k
      light = -2.2 + scrollY * 0.0014 + cur.rot * 0.35 + (1 - intro) * 2.2
      // Nothing is drawn once the content covers it, and nothing at all while it is still.
      const cover = document.querySelector('.leafbody')?.getBoundingClientRect().top ?? 1
      if (cover > 0 || first) dome?.draw(cur, { t: 0, intro: 1 - (1 - intro) ** 2, light, glow: live.current.queue.today.length ? 0.55 : 0.25 })
      const moving = intro < 1 || spin.held || spin.v !== 0 || Math.abs(to.x - cur.x) + Math.abs(to.y - cur.y) > 0.4 || Math.abs(to.r / cur.r - 1) > 0.002 || Math.abs(turn - cur.rot) + Math.abs(to.tilt - cur.tilt) + Math.abs(to.dim - cur.dim) + Math.abs(to.only - cur.only) > 0.003
      raf = moving && !document.hidden ? requestAnimationFrame(tick) : 0 }
    wake = () => { if (raf || !w) return; last = performance.now(); raf = requestAnimationFrame(tick) }
    const lost = (e: Event) => { e.preventDefault(); dome = null }, back = () => { dome = createDome(el); dome?.size(w, h); reload(); wake() }, seen = () => { if (!document.hidden) wake() }
    // iOS discards graphics memory when the app is in the background, so the drawing is rebuilt on return.
    el.addEventListener('webglcontextlost', lost); el.addEventListener('webglcontextrestored', back); document.addEventListener('visibilitychange', seen)
    const o = new ResizeObserver(size); o.observe(el); addEventListener('scroll', wake, { passive: true }); size()
    return () => { o.disconnect(); cancelAnimationFrame(raf); wake = reload = () => {}; removeEventListener('scroll', wake); document.removeEventListener('visibilitychange', seen) }
  }, [])
  return <canvas className="stage" ref={ref} aria-hidden="true" />
}
/** The area over the dome that can be turned with a finger. A tap opens the page beneath it. */
export function DomeTouch({ label, onPage }: { label: string; onPage: (p: number) => void }) {
  const g = useRef({ a: 0, t: 0, x: 0, y: 0, moved: false })
  const angle = (e: React.PointerEvent) => Math.atan2(cur.x - e.clientX, cur.y - e.clientY)
  const end = () => { spin.held = false; wake() }
  return <div className="domehit" data-dome role="img" aria-label={label}
    onPointerDown={e => { g.current = { a: angle(e), t: e.timeStamp, x: e.clientX, y: e.clientY, moved: false }; spin.v = 0 }}
    onPointerMove={e => { if (!e.buttons) return; const s = g.current; if (!s.moved) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 7) return; s.moved = true; s.a = angle(e); spin.held = true; e.currentTarget.setPointerCapture(e.pointerId) }
      const n = angle(e); let d = s.a - n; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const dt = Math.max(8, e.timeStamp - s.t) / 1000; spin.a += d; spin.v = calm() ? 0 : mix(spin.v, Math.max(-6, Math.min(6, d / dt)), 0.5); s.a = n; s.t = e.timeStamp; wake() }}
    onPointerUp={e => { if (g.current.moved && e.timeStamp - g.current.t > 90) spin.v = 0; end() }} onPointerCancel={end}
    onClick={e => { if (g.current.moved) return; const p = pageAt(e.clientX, e.clientY, cur); if (p) onPage(p) }} />
}
