import { go } from './router'
/** The pages being recited, kept for the browser session so a reload resumes where it stopped. */
export interface Recital { pages: number[]; type: 'revision' | 'assessment'; at: number; session: string | null; started: number; done: Record<number, string>; /** Ayahs marked as missed, with the actions that marked them, so a changed result can take them back. */ missed?: Record<number, { ayahs: number[]; ops: string[] }> }
const KEY = 'hifz-recital'
export const loadRecital = (): Recital | null => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') } catch { return null } }
export const keepRecital = (r: Recital | null) => { try { if (r) sessionStorage.setItem(KEY, JSON.stringify(r)); else sessionStorage.removeItem(KEY) } catch { /* storage blocked */ } }
export function startRecite(pages: number[], type: Recital['type']) { if (!pages.length) return; keepRecital({ pages, type, at: 0, session: null, started: Date.now(), done: {} }); go('/recite') }
