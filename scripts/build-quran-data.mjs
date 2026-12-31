// Builds src/data/quran-index.json (structure) and public/quran/pages.json (text laid out in Mushaf lines).
// The build FAILS if the two independent sources disagree on structure, or if the text is not reproduced verbatim.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
const root = path.resolve(import.meta.dirname, '..')
const src = (f) => readFile(path.join(root, 'data-src', f), 'utf8')
const fail = (m) => { console.error('✗ ' + m); process.exitCode = 1; throw new Error(m) }
const assert = (c, m) => c || fail(m)

const xml = await src('quran-data.xml')
const attrs = (tag) => [...xml.matchAll(new RegExp(`<${tag} ([^>]*?)/>`, 'g'))].map(m =>
  Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1], a[2]])))
const tSuras = attrs('sura').filter(s => s.ayas), tJuz = attrs('juz'), tRub = attrs('quarter'), tPage = attrs('page')
const chapters = JSON.parse(await src('chapters.json')).chapters
// Four surah names in the source put the hamza where standard spelling does not. Ayah text is never altered.
const SPELLING = { 'ابراهيم': 'إبراهيم', 'الانسان': 'الإنسان', 'الإنفطار': 'الانفطار', 'الإنشقاق': 'الانشقاق' }
assert(tSuras.length === 114 && chapters.length === 114, '114 surahs'); assert(tJuz.length === 30, '30 juz')
assert(tRub.length === 240, '240 hizb quarters'); assert(tPage.length === 604, '604 pages')

const offset = tSuras.map(s => +s.start)                      // ayahs before each surah
const gid = (s, a) => offset[s - 1] + +a                       // global ayah id 1..6236
const total = offset[113] + +tSuras[113].ayas; assert(total === 6236, '6236 ayahs')
tSuras.forEach((s, i) => assert(+s.ayas === chapters[i].verses_count, `ayah count surah ${i + 1}`))
const pageStart = tPage.map(p => gid(p.sura, p.aya)), juzStart = tJuz.map(p => gid(p.sura, p.aya)), rubStart = tRub.map(p => gid(p.sura, p.aya))
// Known metadata slip: Tanzil's XML starts quarter 106 at 15:50, but the ۞ in Tanzil's own text and Quran.com both put it at 15:49.
assert(rubStart[105] === gid(15, 50), 'quarter 106 correction no longer needed'); rubStart[105] = gid(15, 49)
const locate = (starts, id) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; starts[m] <= id ? lo = m : hi = m - 1 } return lo + 1 }

const tRubSigns = () => [...text].filter(([, t]) => t.includes('\u06DE')).map(([id]) => id)
// ---- Tanzil text, split into words with stand-alone marks attached to their word (spacing preserved)
const text = new Map()
for (const l of (await src('uthmani.txt')).split('\n')) { const m = /^(\d+)\|(\d+)\|(.*)$/.exec(l.trimEnd()); if (m) text.set(gid(+m[1], +m[2]), m[3].trim()) }
assert(text.size === 6236, 'text has 6236 ayahs')
const basmala = text.get(1), basmalaVariant = new Map(); let stripped = 0
for (let s = 2; s <= 114; s++) { if (s === 9) continue
  const id = gid(s, 1), t = text.get(id), words = t.split(' ')
  // Tanzil prefixes the basmala to ayah 1; the Mushaf prints it on its own line.
  if (t.startsWith(basmala + ' ')) { text.set(id, t.slice(basmala.length + 1)); stripped++ }
  // 95 and 97 carry a shadda on the first letter (assimilation); that spelling is kept for their basmala line.
  else if (words.slice(1, 4).join(' ') === basmala.split(' ').slice(1).join(' ')) { basmalaVariant.set(s, words.slice(0, 4).join(' ')); text.set(id, words.slice(4).join(' ')); stripped++ } }
const isMark = (w) => /^[\u06D6-\u06DC\u06DE\u06E9\u06DF-\u06E8]+$/.test(w)
const wordsOf = (t) => { const out = []; let pre = ''
  for (const w of t.split(' ')) { if (w === '\u06DE') pre = w + ' '; else if (isMark(w) && out.length) out[out.length - 1] += ' ' + w; else { out.push(pre + w); pre = '' } }
  return out }

// ---- Quran.com cross-check + line numbers
const wordCount = new Array(6236).fill(0), pages = [], diffs = { page: [], v2: [], juz: [], rub: [], words: [] }
const seen = new Set()
for (let p = 1; p <= 604; p++) {
  const { verses } = JSON.parse(await src(`pages/${p}.json`)); const lines = new Map()
  for (const v of verses) {
    const [s, a] = v.verse_key.split(':').map(Number), id = gid(s, a)
    assert(!seen.has(id), `ayah ${v.verse_key} appears on two pages`); seen.add(id)
    if (locate(pageStart, id) !== p) diffs.page.push(v.verse_key)
    if (v.v2_page !== v.v1_page) diffs.v2.push(v.verse_key)
    if (locate(juzStart, id) !== v.juz_number) diffs.juz.push(v.verse_key)
    if (locate(rubStart, id) !== v.rub_el_hizb_number) diffs.rub.push(v.verse_key)
    const tw = wordsOf(text.get(id)), qw = v.words.filter(w => w.char_type_name === 'word'), end = v.words.find(w => w.char_type_name === 'end')
    wordCount[id - 1] = tw.length
    // Quran.com groups "بعد ما" and "إل ياسين" as one word in four ayahs; both halves share a line, so split them.
    if (tw.length !== qw.length) { const i = qw.findIndex(w => ['بَعْدَ مَا', 'إِلْ يَاسِينَ'].includes(w.text_uthmani)); if (i >= 0) qw.splice(i, 0, qw[i]) }
    if (tw.length !== qw.length) { diffs.words.push(`${v.verse_key} tanzil=${tw.length} qc=${qw.length}`); continue }
    v.words.forEach(w => assert(w.page_number === p || w.v1_page === p, `word page ${v.verse_key}`))
    tw.forEach((w, i) => { const n = qw[i].line_number, L = lines.get(n) ?? lines.set(n, []).get(n), last = L.at(-1)
      if (last && last.a === id) last.t += ' ' + w; else L.push({ a: id, i, t: w }) })
    const L = lines.get(end.line_number) ?? lines.set(end.line_number, []).get(end.line_number), last = L.at(-1)
    if (last && last.a === id) last.e = 1; else L.push({ a: id, i: tw.length, t: '', e: 1 })
  }
  pages.push(lines)
}
assert(seen.size === 6236, 'every ayah is on exactly one page')
console.log('disagreements', Object.fromEntries(Object.entries(diffs).map(([k, v]) => [k, v.length])), diffs.words.slice(0, 20), diffs.page.slice(0, 10), 'v1/v2 edition', diffs.v2.slice(0, 40).join(' '), 'basmala stripped', stripped)
assert(stripped === 112, '112 basmalas separated'); assert(tRubSigns().every(id => rubStart.includes(id)), 'every ۞ in the text starts a quarter')
for (const k of ['page', 'juz', 'rub', 'words']) assert(diffs[k].length === 0, `sources disagree on ${k}`)

// ---- Surah headers and basmala occupy the lines without words
const headers = new Map()    // `${page}:${line}` -> {h:surah} | {b:surah}
for (let s = 1; s <= 114; s++) {
  let p = locate(pageStart, gid(s, 1)); const first = Math.min(...[...pages[p - 1]].filter(([, L]) => L.some(x => x.a === gid(s, 1))).map(([n]) => n))
  const need = s === 1 || s === 9 ? [{ h: s }] : [{ b: s }, { h: s }]; let n = first
  for (const item of need) { n--; if (n < 1) { p--; n = 15 } ; assert(!pages[p - 1].has(n), `header line for surah ${s} collides on ${p}:${n}`); headers.set(`${p}:${n}`, item) }
}
const outPages = pages.map((lines, i) => { const p = i + 1, all = []
  for (let n = 1; n <= 15; n++) { const h = headers.get(`${p}:${n}`); if (h) all.push({ n, ...h, ...(h.b && basmalaVariant.has(h.b) ? { t: basmalaVariant.get(h.b) } : {}) }); else if (lines.has(n)) all.push({ n, w: lines.get(n).map(x => [x.a, x.i, x.t, x.e ? 1 : 0]) }) }
  return all })
const short = outPages.map((l, i) => [i + 1, l.length]).filter(x => x[1] !== 15); console.log('pages without 15 lines', JSON.stringify(short))
// verbatim check: joining the lines gives back Tanzil's text exactly
const re = new Map(); outPages.flat().forEach(l => l.w?.forEach(([a, , t]) => t && re.set(a, re.has(a) ? re.get(a) + ' ' + t : t)))
for (const [id, t] of text) assert(re.get(id) === t, `text of ayah ${id} not verbatim`)

const names = { 3: 'Aal Imran', 20: 'Ta-Ha', 21: 'Al-Anbiya', 29: 'Al-Ankabut', 42: 'Ash-Shura', 61: 'As-Saff', 93: 'Ad-Duha' }
const surahs = tSuras.map((s, i) => { const id = i + 1, a = offset[i] + 1, z = offset[i] + +s.ayas
  assert(chapters[i].pages[0] === locate(pageStart, a) && chapters[i].pages[1] === locate(pageStart, z), `surah ${id} page span`)
  return { id, ar: SPELLING[chapters[i].name_arabic] ?? chapters[i].name_arabic, name: (names[id] ?? chapters[i].name_simple).replace(/'/g, '’'), meaning: chapters[i].translated_name.name, ayahs: +s.ayas, start: offset[i], from: locate(pageStart, a), to: locate(pageStart, z), type: s.type } })
await mkdir(path.join(root, 'src/data'), { recursive: true }); await mkdir(path.join(root, 'public/quran'), { recursive: true })
await writeFile(path.join(root, 'src/data/quran-index.json'), JSON.stringify({ source: 'Tanzil metadata 1.0 (CC BY), cross-checked with Quran.com API v4', surahs, pageStart, juzStart, rubStart, words: wordCount }))
await writeFile(path.join(root, 'public/quran/pages.json'), JSON.stringify({ notice: 'Tanzil Quran Text (Uthmani, Version 1.1). Copyright (C) 2007-2026 Tanzil Project. License: Creative Commons Attribution 3.0. Text is verbatim and must not be changed. https://tanzil.net', basmala, pages: outPages }))
console.log('✓ built: 114 surahs, 30 juz, 240 quarters, 604 pages, 6236 ayahs,', wordCount.reduce((a, b) => a + b), 'words')
