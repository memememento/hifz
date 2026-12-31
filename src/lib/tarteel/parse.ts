// Reads a Tarteel data export (the ZIP, or JSON files taken from it) into one normalised shape.
// Tarteel documents WHAT the export holds but not its field names, so records are recognised by their content
// and by many spellings of each field. Anything not understood is reported in the preview, never guessed.
import { unzipSync, strFromU8 } from 'fflate'
import { AYAHS, ayahId, pageOfAyah, validRef } from '../quran'
import { toISO } from '../dates'
import type { TMistake, TSession } from '../types'
export interface SourceFile { path: string; json: unknown }
export type Role = 'sessions' | 'mistakes' | 'memorised' | 'ignored' | 'unrecognised'
export interface Found { path: string; role: Role; count: number; fields: string[] }
export interface Parsed { sessions: TSession[]; mistakes: TMistake[]; found: Found[]; skipped: Record<string, number>; hash: string; fileName: string; excluded: number }
/** A future official API only needs to supply this same shape. Storage, analytics and the queue stay as they are. */
export interface RecitationSource { id: string; label: string; read(files: File[]): Promise<Parsed> }

const PRIVATE = /(^|[\/_\-\s.])(account|profile|devices?|sign[-_ ]?in|subscriptions?|payments?|trials?|family|groups?|audio|billing)/i
const MAX = 200 * 1024 * 1024
type Rec = Record<string, unknown>
const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)
const nk = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '')
function hash(s: string) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) }

/** Flattens nested objects: { start: { surah: 2 } } answers to both "startsurah" and "surah". */
function flat(r: Rec): Map<string, unknown> {
  const m = new Map<string, unknown>()
  for (const [k, v] of Object.entries(r)) if (!isObj(v)) m.set(nk(k), v)
  for (const [k, v] of Object.entries(r)) if (isObj(v)) for (const [k2, v2] of Object.entries(v)) { if (isObj(v2)) { for (const [k3, v3] of Object.entries(v2)) if (!m.has(nk(k + k3))) m.set(nk(k + k3), v3) } else { m.set(nk(k + k2), v2); if (!m.has(nk(k2))) m.set(nk(k2), v2) } }
  return m
}
const pick = (m: Map<string, unknown>, names: string[]) => { for (const n of names) { const v = m.get(n); if (v !== undefined && v !== null && v !== '') return v } }
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? +v : NaN)
const SURAH = ['surahnumber', 'suranumber', 'surahid', 'suraid', 'surah', 'sura', 'surahno', 'surahnum', 'chapternumber', 'chapterid', 'chapter', 'soorah']
const AYAH = ['ayahnumber', 'ayanumber', 'ayahno', 'ayahnum', 'ayah', 'aya', 'versenumber', 'verse', 'ayat']
const KEY = ['versekey', 'ayahkey', 'ayakey', 'ayahref', 'verseref', 'location', 'wordlocation', 'wordkey', 'reference', 'position', 'ayah', 'aya', 'verse', 'word']
const affix = (names: string[], a: string) => (a ? names.flatMap(n => [a + n, n + a]) : names)
interface Point { ayah: number; word: number | null }
function point(m: Map<string, unknown>, a = ''): Point | null {
  for (const k of affix(KEY, a)) { const v = m.get(k), x = typeof v === 'string' ? /^\s*(\d{1,3})\s*[:.\-_|]\s*(\d{1,3})(?:\s*[:.\-_|]\s*(\d{1,3}))?\s*$/.exec(v) : null; if (x && validRef(+x[1], +x[2])) return { ayah: ayahId(+x[1], +x[2]), word: x[3] ? +x[3] : null } }
  const ay = num(pick(m, affix(AYAH, a))), s = num(pick(m, affix(SURAH, a)) ?? (a ? pick(m, SURAH) : undefined))
  if (validRef(s, ay)) return { ayah: ayahId(s, ay), word: null }
  const id = num(pick(m, affix(['ayahid', 'verseid', 'globalayah', 'ayahindex'], a))); if (validRef(s, id)) return { ayah: ayahId(s, id), word: null }
  return Number.isNaN(s) && Number.isInteger(id) && id >= 1 && id <= AYAHS ? { ayah: id, word: null } : null
}
function span(m: Map<string, unknown>): [number, number] | null {
  for (const [a, z] of [['start', 'end'], ['from', 'to'], ['first', 'last'], ['begin', 'end']]) { const x = point(m, a), y = point(m, z); if (x && y) return x.ayah <= y.ayah ? [x.ayah, y.ayah] : [y.ayah, x.ayah] }
  const list = pick(m, ['ayahs', 'verses', 'ayahsrecited', 'recitedayahs', 'ayat', 'versekeys', 'ayahkeys', 'ranges'])
  if (Array.isArray(list)) { const s = num(pick(m, SURAH)), ids = list.flatMap(v => { if (isObj(v)) { const f = flat(v), sp = span(f), p = point(f); return sp ?? (p ? [p.ayah] : []) } if (typeof v === 'string' && v.includes(':')) { const p = point(new Map([['versekey', v]])); return p ? [p.ayah] : [] } return validRef(s, num(v)) ? [ayahId(s, num(v))] : [] }); if (ids.length) return [Math.min(...ids), Math.max(...ids)] }
  const p = point(m); return p ? [p.ayah, p.ayah] : null
}
function time(v: unknown): Date | null {
  const n = num(v); let d: Date | null = null
  if (!Number.isNaN(n)) d = new Date(n > 1e14 ? n / 1000 : n > 1e11 ? n : n * 1000); else if (typeof v === 'string') d = new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? v + 'T12:00:00' : v.replace(' UTC', 'Z').replace(/^(\d{4}-\d\d-\d\d) (\d)/, '$1T$2'))
  return d && !Number.isNaN(+d) && d.getFullYear() >= 2015 && d.getFullYear() <= 2100 ? d : null
}
const START = ['startedat', 'starttime', 'startdate', 'start', 'sessiondate', 'date', 'createdat', 'timestamp', 'time', 'recordedat', 'occurredat', 'datetime', 'created'], END = ['endedat', 'endtime', 'enddate', 'finishedat', 'completedat', 'end']
function minutes(m: Map<string, unknown>, a: Date | null, z: Date | null) {
  for (const [k, f] of [['durationms', 6e4], ['durationmilliseconds', 6e4], ['durationminutes', 1], ['durationmins', 1], ['durationseconds', 60], ['durationsec', 60], ['durationsecs', 60], ['durationinseconds', 60], ['lengthseconds', 60], ['elapsedseconds', 60]] as const) { const n = num(m.get(k)); if (n >= 0) return n / f }
  if (a && z && z > a && +z - +a < 864e5) return (+z - +a) / 6e4
  const v = pick(m, ['duration', 'length', 'elapsed', 'totaltime']); const c = typeof v === 'string' ? /^(?:(\d+):)?(\d{1,2}):(\d{2})/.exec(v) : null
  if (c) return +(c[1] ?? 0) * 60 + +c[2] + +c[3] / 60
  const n = num(v); return n >= 0 ? (n > 86400 ? n / 6e4 : n / 60) : null
}
const EXPECTED = ['expectedword', 'expectedtext', 'expectedwords', 'expected', 'correctword', 'correcttext', 'correct', 'wordexpected', 'originalword', 'targetword'], HEARD = ['heardword', 'heard', 'recitedword', 'recitedtext', 'recitedwords', 'recited', 'receivedword', 'received', 'actualword', 'actualtext', 'actual', 'transcribedword', 'transcribed', 'transcript', 'spokenword', 'saidword', 'wordheard', 'detectedword'], KIND = ['mistaketype', 'errortype', 'type', 'category', 'kind', 'mistakecategory']
const WORD = ['wordindex', 'wordposition', 'wordnumber', 'wordno', 'wordnum', 'positioninayah', 'wordpositioninayah', 'position', 'word', 'index']
const words = (v: unknown): string | null => (Array.isArray(v) ? v.map(x => (isObj(x) ? String(pick(flat(x), ['text', 'word', 'value']) ?? '') : String(x))).join(' ').trim() || null : typeof v === 'string' || typeof v === 'number' ? String(v).trim() || null : null)

interface Rows { path: string; rows: Rec[]; parent?: string }
function role(path: string, rows: Rec[]): Role {
  const tail = path.split('/').slice(-1)[0], sample = rows.slice(0, 40).map(flat), share = (n: string[]) => sample.filter(m => pick(m, n) !== undefined).length / sample.length
  const located = sample.filter(m => span(m)).length / sample.length
  if (located > 0 && (/mistake|error/i.test(tail) || share(EXPECTED) > 0.3 || (share(HEARD) > 0.3 && share(KIND) > 0.3))) return 'mistakes'
  if (/bookmark|search|share|badge|goal|plan|streak|recording|audio|setting|notification/i.test(tail)) return 'ignored'
  if (/memori[sz]ed/i.test(tail)) return 'memorised'
  if (/session|recitation|activity|history/i.test(tail) && (share(START) > 0.3 || located > 0.3)) return 'sessions'
  if (share(START) > 0.5 && (share(END) > 0.3 || share(['duration', 'durationseconds', 'durationms', 'durationsec']) > 0.3) && located > 0.3) return 'sessions'
  return 'unrecognised'
}
export function parse(files: SourceFile[], fileName = 'export.json', excluded = 0): Parsed {
  const found: Found[] = [], skipped: Record<string, number> = {}, sessions = new Map<string, TSession>(), mistakes: TMistake[] = [], seen = new Map<string, number>(), linked = new Map<string, string>()
  const skip = (why: string) => { skipped[why] = (skipped[why] ?? 0) + 1 }
  const work: Rows[] = [], later: Rows[] = []
  const collect = (path: string, v: unknown, depth = 0) => {
    if (depth > 6) return
    if (Array.isArray(v)) { const rows = v.filter(isObj); if (rows.length) work.push({ path, rows }) }
    else if (isObj(v)) { const vals = Object.values(v)
      // An object keyed by id ({ "abc": {…}, "def": {…} }) is a list in disguise.
      if (vals.length > 1 && vals.every(isObj) && Object.keys(v).every(k => /\d/.test(k))) work.push({ path, rows: Object.entries(v).map(([id, r]) => ({ id, ...(r as Rec) })) })
      else for (const [k, x] of Object.entries(v)) if (!PRIVATE.test('/' + k)) collect(`${path}/${k}`, x, depth + 1) }
  }
  for (const f of files) collect(f.path, f.json)
  const readMistake = (r: Rec, session: string | null, date: Date | null) => {
    const m = flat(r), p = point(m) ?? (() => { const s = span(m); return s ? { ayah: s[0], word: null } : null })(); if (!p) return skip('Mistakes without a readable ayah reference')
    const raw = pick(m, ['sessionid', 'recitationsessionid', 'recitationid', 'sessionuuid', 'session']), sid = session ?? (raw !== undefined && !isObj(raw) ? `s:${raw}` : null), t = time(pick(m, START)) ?? date, w = p.word ?? num(pick(m, WORD))
    const type = words(pick(m, KIND)), expected = words(pick(m, EXPECTED)), recited = words(pick(m, HEARD)), own = pick(m, ['mistakeid', 'id', 'uuid'])
    let key = own !== undefined && own !== sid?.slice(2) ? `m:${own}` : `m:${hash([sid, p.ayah, w, type, expected, recited, t?.toISOString()].join('|'))}`
    const n = seen.get(key) ?? 0; seen.set(key, n + 1); if (n) { if (own !== undefined) return skip('Mistakes repeated within the export'); key += `#${n}` }
    mistakes.push({ key, importIds: [], session: sid, at: t?.toISOString() ?? null, date: t ? toISO(t) : null, ayah: p.ayah, page: pageOfAyah(p.ayah), word: Number.isInteger(w) ? w : null, type, expected, recited })
  }
  for (const w of work) {
    const kind = role(w.path, w.rows), fields = [...new Set(w.rows.slice(0, 20).flatMap(r => Object.keys(r)))].slice(0, 14)
    found.push({ path: w.path, role: kind, count: w.rows.length, fields })
    if (kind === 'mistakes') later.push(w)
    if (kind === 'sessions') for (const r of w.rows) {
      const m = flat(r), a = time(pick(m, START)), z = time(pick(m, END)), sp = span(m), id = pick(m, ['sessionid', 'id', 'uuid', 'recitationid', 'recitationsessionid'])
      if (!a && !sp) { skip('Sessions without a date or passage'); continue }
      const min = minutes(m, a, z), key = id !== undefined ? `s:${id}` : `s:${hash([a?.toISOString(), sp, min].join('|'))}`, acc = num(pick(m, ['accuracy', 'accuracypercent', 'accuracypercentage', 'score']))
      if (sessions.has(key)) { skip('Sessions repeated within the export'); continue }
      sessions.set(key, { key, importIds: [], at: a?.toISOString() ?? null, date: a ? toISO(a) : null, from: sp?.[0] ?? null, to: sp?.[1] ?? null, minutes: min === null || min > 1440 ? null : Math.round(min * 10) / 10, mode: words(pick(m, ['mode', 'sessionmode', 'sessiontype', 'type'])), accuracy: acc >= 0 && acc <= 100 ? (acc <= 1 ? acc * 100 : acc) : null })
      for (const [k, v] of Object.entries(r)) if (/mistake|error/i.test(k) && Array.isArray(v)) for (const x of v.filter(isObj)) { linked.set(key, k); readMistake(x, key, a) }
    }
  }
  if (linked.size) found.push({ path: 'inside sessions', role: 'mistakes', count: mistakes.length, fields: [] })
  for (const w of later) for (const r of w.rows) readMistake(r, null, null)
  for (const m of mistakes) if (!m.date && m.session) { const s = sessions.get(m.session); if (s) { m.date = s.date; m.at = s.at } }
  if (mistakes.some(m => !m.date)) skipped['Mistakes kept without a date (excluded from trends)'] = mistakes.filter(m => !m.date).length
  const list = [...sessions.values()]; return { sessions: list, mistakes, found, skipped, fileName, excluded, hash: hash(JSON.stringify([list.map(s => s.key).sort(), mistakes.map(m => m.key).sort()])) }
}
const bare = (s: string) => s.normalize('NFD').replace(/[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\s]/g, '').replace(/[ٱأإآا]/g, '').replace(/ى/g, 'ي')
/** Word positions may count from 0 or 1. The expected words themselves settle which. Result counts from 1. */
export function alignWords(list: TMistake[], wordAt: (ayah: number, index: number) => string | undefined): TMistake[] {
  const known = list.filter(m => m.word !== null); if (!known.length) return list
  const score = (shift: number) => known.filter(m => m.expected && bare(wordAt(m.ayah, m.word! + shift) ?? '') === bare(m.expected)).length
  const zero = known.some(m => m.word === 0) || score(0) > score(-1)
  return zero ? list.map(m => (m.word === null ? m : { ...m, word: m.word + 1 })) : list
}
/** Reads the chosen files on this device. Account, payment, device and audio parts of the export are skipped unread. */
export async function readExport(files: File[]): Promise<Parsed> {
  const out: SourceFile[] = []; let excluded = 0
  const json = (path: string, text: string) => { try { out.push({ path: path.replace(/\.json$/i, ''), json: JSON.parse(text.replace(/^\uFEFF/, '')) }) } catch { throw new Error(`“${path}” is not valid JSON. The download may be incomplete.`) } }
  for (const f of files) {
    if (f.size > MAX) throw new Error(`“${f.name}” is too large to read here.`)
    const bytes = new Uint8Array(await f.arrayBuffer())
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      let z: Record<string, Uint8Array>
      try { z = unzipSync(bytes, { filter: e => { const ok = /\.json$/i.test(e.name) && !e.name.includes('__MACOSX') && !PRIVATE.test('/' + e.name); if (!ok && /\.json$/i.test(e.name)) excluded++; return ok && e.originalSize < MAX } }) } catch { throw new Error(`“${f.name}” could not be unzipped. Download it from Tarteel again.`) }
      for (const [n, b] of Object.entries(z)) json(n, strFromU8(b))
    } else json(f.name, new TextDecoder().decode(bytes))
  }
  if (!out.length) throw new Error('No readable data was found. Choose the ZIP or JSON files from your Tarteel export.')
  const p = parse(out, files.map(f => f.name).join(', '), excluded)
  if (!p.sessions.length && !p.mistakes.length) throw Object.assign(new Error('No recitation sessions or mistakes were recognised in this file.'), { parsed: p })
  return p
}
export const tarteelExport: RecitationSource = { id: 'tarteel-export', label: 'Tarteel data export', read: readExport }
