import data from '../data/quran-index.json'

export interface Surah { id: number; ar: string; name: string; meaning: string; ayahs: number; start: number; from: number; to: number; type: string }
export interface Segment { surah: Surah; from: number; to: number; first: number; last: number }
export const SURAHS = data.surahs as Surah[]
export const PAGES = 604, AYAHS = 6236
const { pageStart, juzStart, rubStart, words } = data

/** 1-based index of the last start that is <= id. */
const locate = (starts: number[], id: number) => {
  let lo = 0, hi = starts.length - 1
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= id) lo = m; else hi = m - 1 }
  return lo + 1
}
const surahStarts = SURAHS.map(s => s.start + 1)
export const surah = (id: number) => SURAHS[id - 1]
/** Ayahs are identified by their global number, 1 to 6236. */
export const ayahId = (s: number, a: number) => surah(s).start + a
export const validRef = (s: number, a: number) => Number.isInteger(s) && Number.isInteger(a) && s >= 1 && s <= 114 && a >= 1 && a <= surah(s).ayahs
export const ayahRef = (id: number) => { const s = surah(locate(surahStarts, id)); return { surah: s, ayah: id - s.start } }
export const pageOfAyah = (id: number) => locate(pageStart, id)
export const juzOfAyah = (id: number) => locate(juzStart, id)
export const rubOfAyah = (id: number) => locate(rubStart, id)
export const pageAyahs = (p: number): [number, number] => [pageStart[p - 1], p === PAGES ? AYAHS : pageStart[p] - 1]
const juzFirstPage = juzStart.map(pageOfAyah)
/** A page on which a juz begins belongs to that juz, as in the printed Madinah Mushaf index. */
export const juzOfPage = (p: number) => locate(juzFirstPage, p)
export const juzPages = (j: number): [number, number] => [juzFirstPage[j - 1], j === 30 ? PAGES : juzFirstPage[j] - 1]
export const juzStartRef = (j: number) => ayahRef(juzStart[j - 1])
export const hizbOfPage = (p: number) => Math.ceil(rubOfAyah(pageAyahs(p)[1]) / 4)
/** The hizb-quarter boundaries that fall on a page. */
export const quartersOnPage = (p: number) => { const [a, z] = pageAyahs(p); return rubStart.flatMap((id, i) => (id >= a && id <= z ? [i + 1] : [])) }

const segmentCache: Segment[][] = Array.from({ length: PAGES }, (_, i) => {
  const out: Segment[] = []; const [a, z] = pageAyahs(i + 1)
  for (let id = a; id <= z;) { const { surah: s, ayah } = ayahRef(id); const last = Math.min(z, s.start + s.ayahs); out.push({ surah: s, from: ayah, to: last - s.start, first: id, last }); id = last + 1 }
  return out
})
export const segments = (p: number) => segmentCache[p - 1]
export const pageTitle = (p: number) => segments(p).map(s => s.surah.name).join(', ')
export const segLabel = (s: Segment) => (s.from === s.to ? `${s.from}` : `${s.from}–${s.to}`)
export const ayahLabel = (id: number) => { const r = ayahRef(id); return `${r.surah.name} ${r.surah.id}:${r.ayah}` }
export const wordsInAyah = (id: number) => words[id - 1]
const pageWords = Array.from({ length: PAGES }, (_, i) => { const [a, z] = pageAyahs(i + 1); let n = 0; for (let id = a; id <= z; id++) n += words[id - 1]; return n })
/** The share of its page that an ayah occupies, by word count. All ayahs of a page sum to 1. */
export const ayahWeight = (id: number) => words[id - 1] / pageWords[pageOfAyah(id) - 1]
export const seq = (a: number, z: number) => Array.from({ length: Math.max(0, z - a + 1) }, (_, i) => a + i)
export const ALL_PAGES = seq(1, PAGES)

export type Jump = { kind: 'page'; page: number } | { kind: 'surah'; surah: Surah } | { kind: 'juz'; juz: number } | { kind: 'ayah'; id: number }
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’'ʿʾ\s-]/g, '')
const foldAr = (s: string) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s/g, '')
/** Interprets "77", "p 77", "2:255", "juz 5", "nisa", "nisa 12" or an Arabic surah name. */
export function search(q: string): Jump[] {
  const t = q.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))); if (!t) return []
  const out: Jump[] = []; let m
  if ((m = /^(\d+)\s*[:.]\s*(\d+)$/.exec(t))) { if (validRef(+m[1], +m[2])) out.push({ kind: 'ayah', id: ayahId(+m[1], +m[2]) }); return out }
  if ((m = /^juz['’]?\s*(\d+)$/i.exec(t))) { if (+m[1] >= 1 && +m[1] <= 30) out.push({ kind: 'juz', juz: +m[1] }); return out }
  if ((m = /^p(?:age)?\.?\s*(\d+)$/i.exec(t))) { if (+m[1] >= 1 && +m[1] <= PAGES) out.push({ kind: 'page', page: +m[1] }); return out }
  if (/^\d+$/.test(t)) { const n = +t
    if (n >= 1 && n <= PAGES) out.push({ kind: 'page', page: n }); if (n >= 1 && n <= 114) out.push({ kind: 'surah', surah: surah(n) }); if (n >= 1 && n <= 30) out.push({ kind: 'juz', juz: n }); return out }
  const tail = /^(.*?)[\s:]+(\d+)$/.exec(t); const name = tail ? tail[1] : t; const f = fold(name), ar = foldAr(name)
  for (const s of SURAHS) if ((f && fold(s.name).includes(f)) || (/[\u0600-\u06ff]/.test(name) && foldAr(s.ar).includes(ar)) || (f.length > 3 && fold(s.meaning).includes(f)))
    out.push(tail && validRef(s.id, +tail[2]) ? { kind: 'ayah', id: ayahId(s.id, +tail[2]) } : { kind: 'surah', surah: s })
  return out.slice(0, 12)
}

// ---- Page text, loaded on demand and cached offline by the service worker
export type Word = [ayah: number, firstWord: number, text: string, endsAyah: 0 | 1]
export interface Line { n: number; h?: number; b?: number; t?: string; w?: Word[] }
export interface TextFile { notice: string; basmala: string; pages: Line[][] }
let textPromise: Promise<TextFile> | null = null
export const loadText = (): Promise<TextFile> => (textPromise ??= fetch(`${import.meta.env.BASE_URL}quran/pages.json`).then(r => { if (!r.ok) throw new Error(`Qur’an text unavailable (${r.status})`); return r.json() }).catch(e => { textPromise = null; throw e }))
export const arabicDigits = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d])
