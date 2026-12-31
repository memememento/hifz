import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import * as Q from '../../src/lib/quran'
import { ORIGINAL_NOT_MEMORISED, ORIGINAL_TOTALS, baselineCounts, pageBaseline, seedBaseline } from '../../src/lib/baseline'
const text = JSON.parse(readFileSync('public/quran/pages.json', 'utf8')) as { basmala: string; pages: Q.Line[][] }
describe('Qur’an structure', () => {
  it('has 114 surahs, 30 juz, 604 pages and 6236 ayahs', () => {
    expect(Q.SURAHS).toHaveLength(114); expect(Q.SURAHS.reduce((n, s) => n + s.ayahs, 0)).toBe(6236); expect(text.pages).toHaveLength(604)
    expect(Q.SURAHS.map(s => s.id)).toEqual(Q.seq(1, 114))
  })
  it('covers every ayah exactly once across pages', () => { let next = 1; for (const p of Q.ALL_PAGES) { const [a, z] = Q.pageAyahs(p); expect(a).toBe(next); expect(z).toBeGreaterThanOrEqual(a); next = z + 1 } expect(next).toBe(6237) })
  it('matches known landmarks of the printed Madinah Mushaf', () => {
    const at = (s: number, a: number) => Q.pageOfAyah(Q.ayahId(s, a))
    expect([at(1, 1), at(2, 1), at(2, 255), at(2, 286), at(3, 1), at(4, 1), at(9, 1), at(18, 1), at(19, 1), at(36, 1), at(55, 1), at(67, 1), at(78, 1), at(114, 6)]).toEqual([1, 2, 42, 49, 50, 77, 187, 293, 305, 440, 531, 562, 582, 604])
  })
  it('starts each juz on the standard page', () => expect(Q.seq(1, 30).map(j => Q.juzPages(j)[0])).toEqual([1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582]))
  it('places juz and hizb boundaries correctly', () => { const r = (j: number) => { const x = Q.juzStartRef(j); return `${x.surah.id}:${x.ayah}` }; expect([r(2), r(4), r(7), r(15), r(23), r(30)]).toEqual(['2:142', '3:93', '5:82', '17:1', '36:28', '78:1']); expect(Q.hizbOfPage(604)).toBe(60); expect(Q.rubOfAyah(Q.ayahId(15, 49))).toBe(106) })
  it('gives page shares that sum to one', () => { for (const p of [1, 42, 77, 121, 604]) { const [a, z] = Q.pageAyahs(p); expect(Q.seq(a, z).reduce((n, id) => n + Q.ayahWeight(id), 0)).toBeCloseTo(1) } })
  it('lists every surah on shared pages', () => { expect(Q.pageTitle(604)).toBe('Al-Ikhlas, Al-Falaq, An-Nas'); expect(Q.segments(106).map(s => s.surah.id)).toEqual([4, 5]) })
  it('lays out text in 15 lines, in order, with one heading per surah', () => {
    const heads: number[] = [], bas: number[] = []; let last = 0
    text.pages.forEach((lines, i) => { expect(lines).toHaveLength(i < 2 ? 8 : 15); for (const l of lines) { if (l.h) heads.push(l.h); if (l.b) bas.push(l.b); l.w?.forEach(([a, , , e]) => { expect(a).toBeGreaterThanOrEqual(last); last = a; expect(Q.pageOfAyah(a)).toBe(i + 1); void e }) } })
    expect(heads).toEqual(Q.seq(1, 114)); expect(bas).toEqual(Q.seq(1, 114).filter(s => s !== 1 && s !== 9))
  })
  it('reproduces the Tanzil source text verbatim', () => {
    const got = new Map<number, string>(); for (const l of text.pages.flat()) l.w?.forEach(([a, , t]) => { if (t) got.set(a, got.has(a) ? `${got.get(a)} ${t}` : t) })
    for (const row of readFileSync('data-src/uthmani.txt', 'utf8').split('\n')) { const m = /^(\d+)\|(\d+)\|(.*)$/.exec(row.trimEnd()); if (!m) continue; const t = got.get(Q.ayahId(+m[1], +m[2]))!; if (m[2] === '1' && !['1', '9'].includes(m[1])) expect(m[3].endsWith(' ' + t)).toBe(true); else expect(t).toBe(m[3]) }
  })
  it('understands searches', () => {
    expect(Q.search('2:255')).toEqual([{ kind: 'ayah', id: 262 }]); expect(Q.search('p 77')).toEqual([{ kind: 'page', page: 77 }]); expect(Q.search('juz 5')).toEqual([{ kind: 'juz', juz: 5 }])
    expect(Q.search('nisa')[0]).toMatchObject({ kind: 'surah', surah: { id: 4 } }); expect(Q.search('النساء')[0]).toMatchObject({ surah: { id: 4 } }); expect(Q.search('kahf 10')[0]).toEqual({ kind: 'ayah', id: Q.ayahId(18, 10) }); expect(Q.search('2:999')).toEqual([])
  })
})
describe('original assessment', () => {
  const b = Object.fromEntries(seedBaseline('x').map(r => [r.surah, r.status]))
  it('classifies exactly the 22 named surahs as not memorised', () => {
    const names = ['An-Nisa', 'Al-Ma’idah', 'Al-An’am', 'Al-A’raf', 'Al-Anfal', 'At-Tawbah', 'Yunus', 'Hud', 'Ar-Ra’d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Ta-Ha', 'Al-Anbiya', 'Al-Hajj', 'Ash-Shu’ara', 'An-Naml', 'Al-Qasas', 'Al-Ankabut', 'Ar-Rum', 'Al-Ahzab']
    expect(ORIGINAL_NOT_MEMORISED.map(i => Q.surah(i).name)).toEqual(names)
  })
  it('keeps the 70/22/22 totals and invents nothing for the other 92', () => { expect(ORIGINAL_TOTALS).toEqual({ full: 70, partial: 22, none: 22 }); expect(baselineCounts(b)).toEqual({ full: 0, partial: 0, none: 22, unknown: 92 }) })
  it('derives page baselines from every surah on the page', () => { expect(pageBaseline(80, b)).toBe('none'); expect(pageBaseline(106, b)).toBe('none'); expect(pageBaseline(300, b)).toBe('unknown'); expect(pageBaseline(293, b)).toBe('unknown'); expect(pageBaseline(293, { ...b, 18: 'full' })).toBe('partial') })
})
