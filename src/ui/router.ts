import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
// Hash routes work on any static host and offline without server rules.
const read = () => location.hash.replace(/^#/, '') || '/today'
let current = read(); const subs = new Set<() => void>(), scroll = new Map<string, number>(); let forward = false
const emit = () => { const next = read(); if (next === current) return
  const apply = () => { current = next; subs.forEach(f => f()) }, y = forward ? 0 : scroll.get(next) ?? 0; forward = false
  const run = () => { flushSync(apply); scrollTo(0, y); requestAnimationFrame(() => scrollTo(0, y)) }
  run()
  // The new screen rises in while the dome behind it moves to its own view.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelector('.main')?.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' }) }
addEventListener('hashchange', emit); if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
export const go = (to: string, replace = false) => { if (to === current) return; scroll.set(current, scrollY); forward = true; if (replace) { history.replaceState(null, '', '#' + to); emit() } else location.hash = to }
export const back = (fallback = '/today') => { scroll.set(current, scrollY); if (history.length > 1) history.back(); else go(fallback, true) }
addEventListener('click', e => { const a = (e.target as Element).closest?.('a[href^="#/"]'); if (a) { scroll.set(current, scrollY); forward = true } })
export const useRoute = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => current)
