import { readFileSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
import { test, expect, go, toast, status, rows, logSession } from './helpers'
// SYNTHETIC records in a plausible shape. This is not a real Tarteel export.
const zip = (extra = 0) => { const sessions = Array.from({ length: 4 + extra }, (_, i) => ({ id: `s${i}`, startedAt: `2027-01-0${i + 1}T12:00:00Z`, durationSeconds: 600, start: { surahNumber: 4, ayahNumber: 1 }, end: { surahNumber: 4, ayahNumber: 11 } })), mistakes = sessions.flatMap((s, i) => [{ id: `m${i}`, sessionId: s.id, surahNumber: 4, ayahNumber: 3, wordPosition: 2, mistakeType: 'incorrect' }]); return { name: 'synthetic-export.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'index.html': strToU8('<p>x</p>'), 'quran/sessions.json': strToU8(JSON.stringify(sessions)), 'quran/mistakes.json': strToU8(JSON.stringify(mistakes)) })) } }

test('Tarteel: preview, import, no duplicates, no overwriting, undo', async ({ app }) => {
  await go(app, '/page/77'); await app.getByRole('radio', { name: 'Secure', exact: true }).click(); await go(app, '/import'); const file = app.getByTestId('tarteel-file')
  await file.setInputFiles(zip()); await expect(app.getByText('Check before importing')).toBeVisible(); expect(await rows(app, 'tSessions')).toHaveLength(0)
  await app.getByRole('button', { name: 'Import 8 records' }).click(); await toast(app, 'Imported 4 recitations and 4 mistakes'); await expect(app.getByText('40 recitations')).toHaveCount(0)
  const m = await rows(app, 'tMistakes'); expect(m).toHaveLength(4); expect(m.every(x => x.page === 77 && x.ayah === 496)).toBe(true)
  await go(app, '/import'); await file.setInputFiles(zip()); await expect(app.getByText('This exact export was imported')).toBeVisible(); await expect(app.getByRole('button', { name: 'Nothing new' })).toBeDisabled(); await app.getByRole('button', { name: 'Cancel' }).click()
  await file.setInputFiles(zip(1)); await app.getByRole('button', { name: 'Import 2 records' }).click(); await toast(app, 'Imported 1 recitation'); expect(await rows(app, 'tMistakes')).toHaveLength(5)
  await go(app, '/page/77'); await expect(status(app)).toHaveText('Secure, self-reported')
  for (const [r, t] of [['/tarteel/juz/4', 'Juz 4'], ['/tarteel/surah/4', 'An-Nisa'], ['/tarteel/page/77', 'Page 77']]) { await go(app, r); await expect(app.locator('h1')).toContainText(t) }
  for (let left = 2; left; left--) { await go(app, '/import'); await app.locator('a.row', { hasText: 'Active' }).first().click(); await app.getByRole('button', { name: 'Undo this import' }).click(); await app.getByRole('dialog').getByRole('button', { name: 'Undo import' }).click(); await toast(app, 'Import undone') }
  expect(await rows(app, 'tMistakes')).toHaveLength(0); expect(await rows(app, 'tSessions')).toHaveLength(0); await go(app, '/page/77'); await expect(status(app)).toHaveText('Secure, self-reported')
})
test('Tarteel: files that are not an export are refused', async ({ app }) => {
  await go(app, '/import'); const file = app.getByTestId('tarteel-file')
  for (const [name, buffer] of [['notes.json', Buffer.from('{"hello":[{"a":1}]}')], ['broken.json', Buffer.from('{oops')], ['broken.zip', Buffer.from('not a zip')]] as const) { await file.setInputFiles({ name, mimeType: 'application/octet-stream', buffer }); await expect(app.getByRole('alert')).toContainText('Nothing was saved') }
  expect(await rows(app, 'imports')).toHaveLength(0)
})
test('backup: saved to a file, then restored on a fresh device', async ({ app, browser, isMobile }) => {
  await logSession(app, 'New memorisation', 77, 78); await go(app, '/page/50'); await app.getByRole('radio', { name: 'Secure', exact: true }).click(); await go(app, '/settings/backup')
  await app.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }) })
  const [d] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: 'Save backup file' }).click()]), path = await d.path(); expect(d.suggestedFilename()).toMatch(/hifz.*\.json$/i); const text = readFileSync(path, 'utf8')
  const c = await browser.newContext({ baseURL: 'http://127.0.0.1:4173/', isMobile, viewport: { width: 390, height: 844 } }), p = await c.newPage(); await p.goto('./#/settings/backup'); const f = p.getByTestId('backup-file')
  await f.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(text.replace('"minutes":30', '"minutes":31')) }); await expect(p.getByRole('alert')).toBeVisible()
  await f.setInputFiles({ name: 'cut.json', mimeType: 'application/json', buffer: Buffer.from(text.slice(0, 900)) }); await expect(p.getByRole('alert')).toBeVisible()
  await f.setInputFiles({ name: 'ok.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click(); await expect(p.locator('.toast')).toContainText('Backup restored')
  for (const t of ['sessions', 'statusLog', 'reviews', 'baseline', 'pages']) expect(await rows(p, t)).toEqual(await rows(app, t))
  // On a device that already has records, both choices are explained first.
  await go(p, '/page/9'); await p.getByRole('radio', { name: 'Learning' }).click(); await go(p, '/settings/backup'); await f.setInputFiles({ name: 'ok.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await expect(p.getByRole('dialog')).toContainText('Replace swaps everything'); await p.getByRole('button', { name: 'Merge' }).click(); await expect(p.locator('.toast')).toContainText('Merged')
  const st = await rows(p, 'pages'); expect(st[8].status).toBe('learning'); expect(st[49].status).toBe('secure'); await c.close()
})
test('offline: opens, reads and records with no connection', async ({ app, context }) => {
  await app.evaluate(async () => { await navigator.serviceWorker.ready }); await app.reload(); await expect.poll(() => app.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true); await app.reload(); await expect(app.getByRole('heading', { level: 1 })).toBeVisible(); await go(app, '/page/604'); await expect(app.locator('.mushaf .w')).not.toHaveCount(0); expect(await app.locator('.mushaf').innerText()).toContain('سورة الناس'); expect(await app.evaluate(() => document.fonts.check('24px "Amiri Quran"', 'قل'))).toBe(true)
  await logSession(app, 'New memorisation', 77, 77); await app.reload(); await expect(app.locator('.lede')).toContainText('1 new'); await context.setOffline(false)
})
