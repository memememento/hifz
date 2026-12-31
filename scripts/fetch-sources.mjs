// Downloads the two independent Qur'an sources the app is built from.
//   1. Tanzil Project  – Uthmani text v1.1 and metadata (pages, juz, hizb quarters). Primary source.
//   2. Quran.com API v4 – page, juz, hizb and *line* number per word. Used to cross-check Tanzil
//      and to lay each page out in its 15 Mushaf lines.
import { writeFile, mkdir, access } from 'node:fs/promises'
import path from 'node:path'
const out = path.resolve(import.meta.dirname, '../data-src')
await mkdir(path.join(out, 'pages'), { recursive: true })
const exists = (p) => access(p).then(() => true, () => false)
const get = async (url) => {
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.text(); throw new Error(r.status) }
    catch (e) { if (i === 4) throw new Error(`${url}: ${e.message}`); await new Promise(r => setTimeout(r, 800 * (i + 1))) }
  }
}
const save = async (name, url) => { const f = path.join(out, name); if (!(await exists(f))) await writeFile(f, await get(url)) }
await save('quran-data.xml', 'https://tanzil.net/res/text/metadata/quran-data.xml')
await save('uthmani.txt', 'https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2&agree=true&marks=true&sajdah=true&rub=true&tatweel=true')
await save('chapters.json', 'https://api.quran.com/api/v4/chapters?language=en')
const todo = Array.from({ length: 604 }, (_, i) => i + 1)
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let p; (p = todo.shift()); )
    await save(`pages/${p}.json`, `https://api.quran.com/api/v4/verses/by_page/${p}?words=true&per_page=50&word_fields=text_uthmani,line_number,page_number,v1_page,v2_page&fields=text_uthmani,v1_page,v2_page`)
}))
console.log('sources ready')
