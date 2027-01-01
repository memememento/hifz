import { checking } from '../../src/lib/analytics'
import { beforeEach, describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { db } from '../../src/db/db'
import * as R from '../../src/db/repo'
import { createBackup, readBackup, restore } from '../../src/db/backup'
import { alignWords, readExport } from '../../src/lib/tarteel/parse'
import { addDays, today } from '../../src/lib/dates'
import { ayahId, pageAyahs } from '../../src/lib/quran'
import { buildLedger } from '../../src/lib/ledger'
const T = today(), pg = (p: number) => db.pages.get(p).then(r => r!)
const draft = (type: R.SessionDraft['type'], a: number, b = a, extra: Partial<R.SessionDraft> = {}): R.SessionDraft => ({ type, date: T, from: pageAyahs(a)[0], to: pageAyahs(b)[1], minutes: 20, notes: '', attention: [], ...extra })
beforeEach(async () => { await Promise.all(db.tables.map(t => t.clear())); await R.init() })
describe('status tracking', () => {
  it('starts with 604 pages, 114 baselines and no invented status', async () => { expect(await db.pages.count()).toBe(604); expect(await db.baseline.count()).toBe(114); expect((await db.pages.toArray()).every(p => p.status === 'unassessed')).toBe(true) })
  it('logs every change with previous status, reason and source', async () => { await R.setStatus([10, 11], { status: 'secure' }); await R.setStatus([10], { status: 'forgotten', reason: 'Blanked' }); const log = (await db.statusLog.where('page').equals(10).toArray()).sort((a, b) => (a.at < b.at ? -1 : 1)); expect(log).toHaveLength(2); expect(log[1]).toMatchObject({ prev: 'secure', next: 'forgotten', reason: 'Blanked', source: 'self' }); expect((await pg(11)).evidence).toBe('self') })
  it('undoes exactly one action and keeps the record', async () => { await R.setStatus([10], { status: 'secure' }); const op = await R.setStatus([10], { status: 'forgotten' }); await R.undo(op); expect((await pg(10)).status).toBe('secure'); expect(await db.statusLog.count()).toBe(2) })
  it('keeps the original assessment separate from current status', async () => { await R.setStatus([77], { status: 'secure' }); expect((await db.baseline.get(4))!.status).toBe('none'); await R.setBaseline({ 18: 'full' }); expect((await db.baseline.get(18))!.log).toMatchObject([{ from: 'unknown', to: 'full' }]); expect((await pg(300)).status).toBe('unassessed') })
  it('never reseeds over saved data', async () => { await R.setStatus([10], { status: 'learning' }); await R.setBaseline({ 18: 'partial' }); await R.init(); expect((await pg(10)).status).toBe('learning'); expect((await db.baseline.get(18))!.status).toBe('partial') })
})
describe('sessions', () => {
  it('schedules new pages for the next day', async () => { await R.saveSession(draft('new', 77, 78)); expect(await pg(77)).toMatchObject({ status: 'learning', due: addDays(T, 1), interval: 1 }) })
  it('applies grades to status and schedule', async () => { await R.setStatus([300], { status: 'secure' }); await R.saveSession(draft('revision', 300, 301, { results: { 300: { grade: 'forgotten', confidence: 3, errors: 9 }, 301: { grade: 'excellent' } } })); expect(await pg(300)).toMatchObject({ status: 'forgotten', due: addDays(T, 1) }); expect((await pg(301)).status).toBe('secure'); expect(await db.reviews.where('page').equals(300).first()).toMatchObject({ grade: 'forgotten', confidence: 3, errors: 9 }) })
  it('counts an unrated revision without inventing a result', async () => { await R.saveSession(draft('revision', 300)); expect(await db.reviews.count()).toBe(0); expect(buildLedger(await db.sessions.toArray()).total.revise).toBeCloseTo(1) })
  it('editing and deleting reverse the effects', async () => { const id = await R.saveSession(draft('new', 77, 78)); const id2 = await R.saveSession(draft('new', 77), id); expect((await pg(78)).status).toBe('unassessed'); expect((await pg(77)).status).toBe('learning'); await R.undo(id2); expect((await pg(77)).status).toBe('unassessed'); expect(buildLedger(await db.sessions.toArray()).total.new).toBe(0) })
  it('rejects impossible entries', async () => { await expect(R.saveSession({ ...draft('new', 77), from: 500, to: 400 })).rejects.toThrow(); await expect(R.saveSession({ ...draft('new', 77), date: addDays(T, 1) })).rejects.toThrow(/future/); expect(await db.sessions.count()).toBe(0) })
  it('back-dated entries do not override newer assessments', async () => { await R.setStatus([77], { status: 'forgotten' }); await R.saveSession(draft('new', 77, 77, { date: addDays(T, -3) })); expect((await pg(77)).status).toBe('forgotten') })
})
describe('teacher', () => {
  it('keeps verification distinct from self-assessment', async () => {
    await R.setStatus([300, 301, 302], { status: 'secure' }); expect((await pg(300)).verified).toBeNull()
    const id = await R.saveSession(draft('teacher', 300, 302, { teacher: { revisionRange: [pageAyahs(300)[0], pageAyahs(302)[1]], assessment: 'Good', mistakes: '', feedback: '', improve: '', assignment: '' }, outcomes: { 300: { outcome: 'verified' }, 301: { outcome: 'again', note: 'Ayah 3' } } }))
    expect(await pg(300)).toMatchObject({ verified: T, evidence: 'teacher' }); expect(await pg(301)).toMatchObject({ outcome: 'again', status: 'learning', verified: null }); expect((await pg(302)).evidence).toBe('self'); expect(await db.verifications.count()).toBe(2)
    await R.undo(id); expect(await pg(300)).toMatchObject({ verified: null, evidence: 'self' }); expect(await db.verifications.count()).toBe(2)
  })
})
describe('backup', () => {
  it('round-trips everything', async () => { await R.saveSession(draft('new', 77, 79)); await R.setBaseline({ 18: 'full' }); await R.addNote(77, 'Similar ending'); const before = await createBackup(); const b = await readBackup(JSON.stringify(before)); await Promise.all(db.tables.map(t => t.clear())); await R.init(); await restore(b, 'replace'); const after = await createBackup(); expect(after.checksum).toBe(before.checksum); expect(await db.snapshots.count()).toBe(1) })
  it('refuses damaged or foreign files and changes nothing', async () => { await R.setStatus([10], { status: 'secure' }); const t = JSON.stringify(await createBackup()); await expect(readBackup(t.slice(0, -40))).rejects.toThrow(/not valid JSON/); await expect(readBackup('{"a":1}')).rejects.toThrow(/not a Hifz backup/); await expect(readBackup(t.replace('"next":"secure"', '"next":"learning"'))).rejects.toThrow(/checksum/); await expect(readBackup(t.replace('"next":"secure"', '"next":"great"'))).rejects.toThrow(/damaged record/); expect((await pg(10)).status).toBe('secure') })
  it('merges without duplicating or overwriting', async () => { await R.setStatus([10], { status: 'secure' }); const b = await createBackup(); await R.setStatus([11], { status: 'learning' }); await restore(b, 'merge'); expect(await db.statusLog.count()).toBe(2); expect((await pg(11)).status).toBe('learning') })
})
describe('Tarteel import', () => {
  // Invented records for testing only. Field names are guesses covering several plausible spellings.
  const sessions = [{ id: 'a1', mode: 'memorization', startedAt: '2027-01-03T06:00:00Z', endedAt: '2027-01-03T06:20:00Z', start: { surahNumber: 2, ayahNumber: 1 }, end: { surahNumber: 2, ayahNumber: 5 } }, { id: 'a2', startedAt: '2027-01-05T06:00:00Z', endedAt: '2027-01-05T06:05:00Z', start: { surahNumber: 18, ayahNumber: 1 }, end: { surahNumber: 18, ayahNumber: 4 } }]
  const mistakes = [{ id: 1, sessionId: 'a1', surahNumber: 2, ayahNumber: 2, wordIndex: 0, mistakeType: 'incorrect', expectedWord: 'ذلك', recitedWord: 'هذا' }, { id: 2, sessionId: 'a1', surahNumber: 2, ayahNumber: 3, wordIndex: 1, mistakeType: 'skipped', expectedWord: 'يؤمنون' }, { id: 3, sessionId: 'a1', surahNumber: 200, ayahNumber: 3 }]
  const zip = (s = sessions, m: unknown[] = mistakes) => new File([zipSync({ 'account/profile.json': strToU8('{"email":"x"}'), 'quran_engagement/recitation_sessions.json': strToU8(JSON.stringify({ data: s })), 'quran_engagement/mistakes.json': strToU8(JSON.stringify(m)), 'quran_engagement/bookmarks.json': strToU8('[{"surah":1,"ayah":1}]') }) as BlobPart], 'tarteel.zip')
  const load = async (f = zip(), id = 'i1') => { const p = await readExport([f]); return R.importTarteel({ id, at: 'now', fileName: p.fileName, hash: p.hash, source: 'tarteel-export', skipped: 0, from: null, to: null, files: [] }, p.sessions, p.mistakes) }
  it('reads the ZIP, skips private parts and links mistakes to ayahs and pages', async () => { const p = await readExport([zip()]); expect(p.excluded).toBe(1); expect(p.sessions).toHaveLength(2); expect(p.sessions[0]).toMatchObject({ from: ayahId(2, 1), to: ayahId(2, 5), minutes: 20 }); expect(p.mistakes).toHaveLength(2); expect(p.mistakes[0]).toMatchObject({ ayah: ayahId(2, 2), page: 2, session: 's:a1', date: '2027-01-03', expected: 'ذلك' }); expect(Object.values(p.skipped)).toEqual([1]); expect(p.found.find(f => f.path.includes('bookmarks'))!.role).toBe('ignored') })
  it('accepts other structures', async () => {
    const nested = new File([JSON.stringify({ export_version: 2, sessions: [{ uuid: 'z', created_at: 1799000000, duration: 300, verse_from: '2:1', verses: ['2:1', '2:2'], mistakes: [{ verse_key: '2:2', word_position: 3, error_type: 'x', expected: 'a', actual: 'b' }] }] })], 'x.json')
    const p = await readExport([nested]); expect(p.sessions[0]).toMatchObject({ from: 8, to: 9, minutes: 5 }); expect(p.mistakes[0]).toMatchObject({ ayah: 9, word: 3, session: 's:z', recited: 'b' })
  })
  it('detects duplicates on repeated and overlapping imports', async () => { expect(await load()).toMatchObject({ sessions: 2, mistakes: 2, duplicates: 0 }); expect(await load(zip(), 'i2')).toMatchObject({ sessions: 0, mistakes: 0, duplicates: 4 }); expect(await db.tMistakes.count()).toBe(2) })
  it('leaves personal records untouched on import and undo', async () => { await R.setStatus([2], { status: 'secure' }); await R.saveSession(draft('new', 77)); const own = async () => JSON.stringify([await db.pages.toArray(), await db.statusLog.toArray(), await db.sessions.toArray()]); const before = await own(); await load(); await load(zip(), 'i2'); expect(await own()).toBe(before); await R.undoImport('i1'); expect(await db.tMistakes.count()).toBe(2); await R.undoImport('i2'); expect(await db.tMistakes.count()).toBe(0); expect(await db.imports.count()).toBe(2); expect(await own()).toBe(before) })
  it('explains unreadable files', async () => { await expect(readExport([new File(['{oops'], 'a.json')])).rejects.toThrow(/not valid JSON/); await expect(readExport([new File(['{"hello":[{"a":1}]}'], 'a.json')])).rejects.toThrow(/No recitation sessions/) })
  it('works out whether words count from zero or one', async () => { const p = await readExport([zip()]); const at = (_: number, i: number) => ['', 'ذَٰلِكَ', 'x'][i]; expect(alignWords(p.mistakes, at)[0].word).toBe(1) })
})
describe('page-by-page recitation', () => {
  it('tells a checked result from one given by feel', async () => {
    await R.setStatus([300, 301], { status: 'secure' }); const id = await R.recitePage({ session: null, type: 'revision', page: 300, result: { grade: 'difficult', errors: 0 }, minutes: 3 }); await R.recitePage({ session: id, type: 'revision', page: 301, result: { grade: 'excellent' }, minutes: 4 })
    expect(checking(await db.reviews.toArray())).toEqual([{ label: 'Checked', n: 1, clean: 0 }, { label: 'By feel', n: 1, clean: 1 }])
  })
  it('saves each page as it is graded, in one session', async () => {
    await R.setStatus([300, 301], { status: 'secure' }); const id = await R.recitePage({ session: null, type: 'revision', page: 300, result: { grade: 'excellent' }, minutes: 3 })
    expect(await R.recitePage({ session: id, type: 'revision', page: 301, result: { grade: 'forgotten' }, minutes: 7 })).toBe(id)
    const all = await db.sessions.toArray(); expect(all).toHaveLength(1); expect(all[0]).toMatchObject({ pages: [300, 301], minutes: 7 }); expect((await pg(301)).status).toBe('forgotten'); expect(buildLedger(all).total.revise).toBeCloseTo(2)
  })
  it('regrading a page replaces the first grade, and undo clears the session', async () => {
    await R.setStatus([300], { status: 'secure' }); const id = await R.recitePage({ session: null, type: 'revision', page: 300, result: { grade: 'forgotten' }, minutes: 3 }); await R.recitePage({ session: id, type: 'revision', page: 300, result: { grade: 'good' }, minutes: 4 })
    expect(await pg(300)).toMatchObject({ status: 'secure', lapses: 0, recent: ['good'] }); await R.undo(id); expect(await pg(300)).toMatchObject({ status: 'secure', recent: [], evidence: 'self' })
  })
  it('replays two entries back-dated to the same day in the order they were made', async () => {
    const d = addDays(T, -5); await R.saveSession(draft('revision', 300, 300, { date: d, results: { 300: { grade: 'forgotten' } } })); await R.saveSession(draft('revision', 300, 300, { date: d, results: { 300: { grade: 'difficult' } } })); expect((await pg(300)).status).toBe('learning')
  })
})
