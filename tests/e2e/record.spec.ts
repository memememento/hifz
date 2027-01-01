import { test, expect, go, toast, fact, status, rows, logSession } from './helpers'
const NOT = [4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 20, 21, 22, 26, 27, 28, 29, 30, 33]

test('baseline: 22 named, none invented, then 70 / 22 / 22 confirmed and kept', async ({ app }) => {
  const b = await rows(app, 'baseline'), of = (s: string) => b.filter(r => r.status === s).map(r => r.surah).sort((x, y) => x - y)
  expect(of('none')).toEqual(NOT); expect(of('unknown')).toHaveLength(92); expect(of('full')).toEqual([]); expect(of('partial')).toEqual([])
  await go(app, '/baseline'); const list = app.locator('button.srow'); await expect(list).toHaveCount(92)
  await app.getByRole('button', { name: 'Save', exact: true }).click(); await expect(app.getByRole('dialog')).toContainText('totals differ'); await app.getByRole('button', { name: 'Cancel' }).click()
  for (let i = 0; i < 22; i++) await list.nth(i * 4).click()
  await expect(app.getByText('22 of 22 partial')).toBeVisible(); await expect(app.getByText('70 will be fully memorised')).toBeVisible()
  await app.getByRole('button', { name: 'Save', exact: true }).click(); await expect(app.getByText('The totals match your original assessment.')).toBeVisible()
  await app.reload(); await expect(app.getByText('All 114 are recorded')).toBeVisible()
  // History never becomes current strength.
  await go(app, '/analytics'); await expect(app.locator('body')).toContainText('70 surahs'); expect((await rows(app, 'pages')).filter(r => r.status !== 'unassessed')).toEqual([])
})
test('page status: saved, logged with a reason, undone, kept after reopening', async ({ app }) => {
  await go(app, '/page/50'); await app.getByLabel('Reason for the change').fill('Read it in prayer'); await app.getByRole('radio', { name: 'Secure', exact: true }).click()
  await expect(status(app)).toHaveText('Secure, self-reported'); await expect(app.getByText('Read it in prayer, marked by you')).toBeVisible(); await expect(fact(app, 'Teacher')).toHaveText('Not verified')
  await app.getByRole('radio', { name: 'Forgotten' }).click(); await expect(status(app)).toHaveText('Forgotten'); await app.getByRole('button', { name: 'Undo' }).click(); await expect(status(app)).toHaveText('Secure, self-reported')
  await app.reload(); await expect(status(app)).toHaveText('Secure, self-reported')
  const [e] = (await rows(app, 'statusLog')).filter(r => r.page === 50 && !r.void); expect(e).toMatchObject({ prev: 'unassessed', next: 'secure', reason: 'Read it in prayer', source: 'self' }); expect(e.at).toMatch(/^2027-01-08T/)
})
test('map: several pages at once, then filtered', async ({ app }) => {
  await go(app, '/quran'); await expect(app.locator('.map [data-p]')).toHaveCount(604); await app.getByRole('button', { name: 'Select', exact: true }).click()
  for (const p of [582, 583, 584]) await app.locator(`.map [data-p="${p}"]`).click()
  await expect(app.getByText('3 pages selected')).toBeVisible(); await app.getByRole('region', { name: 'Selected pages' }).getByRole('radio', { name: 'Learning' }).click(); await toast(app, '3 pages: learning')
  expect((await rows(app, 'pages')).filter(r => r.status === 'learning').map(r => r.page)).toEqual([582, 583, 584])
  await app.getByRole('button', { name: 'Filter' }).click(); await app.getByRole('dialog').getByText('Learning', { exact: false }).first().click(); await app.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(app.locator('.map [data-p]:not(.dim)')).toHaveCount(3)
})
test('map: a drag selects every page it crosses', async ({ app, isMobile }) => {
  test.skip(isMobile, 'Uses a mouse. The touch gesture was checked in the iOS Simulator.')
  await go(app, '/quran'); await app.getByRole('button', { name: 'Select', exact: true }).click(); const c = async (p: number) => { const b = (await app.locator(`.map [data-p="${p}"]`).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const }
  await app.mouse.move(...await c(22)); await app.mouse.down(); await app.mouse.move(...await c(33)); await app.mouse.up(); await expect(app.getByText('12 pages selected')).toBeVisible()
})
test('ayah: marked and noted without changing its page', async ({ app }) => {
  await go(app, '/page/77'); await app.locator('.mushaf .w').nth(8).click(); const d = app.getByRole('dialog'); await d.getByLabel('Note').fill('Watch the ending'); await d.getByRole('radio', { name: 'Forgotten' }).click(); await toast(app, 'An-Nisa')
  await expect(status(app)).toHaveText('Not yet memorised'); expect((await rows(app, 'ayahMarks'))[0]).toMatchObject({ status: 'forgotten', note: 'Watch the ending' })
  await app.getByRole('button', { name: 'Add', exact: true }).click(); await app.getByRole('dialog').getByLabel('Note').fill('Like Al-Baqarah 83'); await app.getByRole('button', { name: 'Save note' }).click(); await expect(app.getByText('Like Al-Baqarah 83')).toBeVisible()
  await app.getByRole('button', { name: /^Delete note/ }).click(); await expect(app.getByText('Like Al-Baqarah 83')).toHaveCount(0)
})
test('sessions: overlap counted once, edited, deleted', async ({ app }) => {
  await logSession(app, 'New memorisation', 77, 78, 40); await logSession(app, 'New memorisation', 78, 79, 20)
  await expect(app.locator('.lede')).toContainText('3 new'); await expect(app.locator('.lede')).toContainText('60 min')
  await app.locator('button.row').first().click(); await app.getByRole('button', { name: 'Edit' }).click(); await app.getByRole('dialog').getByLabel('To page').fill('80'); await app.getByRole('button', { name: 'Save changes' }).click(); await expect(app.locator('.lede')).toContainText('4 new')
  await app.locator('button.row').first().click(); await app.getByRole('button', { name: 'Delete' }).click(); await app.getByRole('dialog').getByRole('button', { name: 'Delete' }).click(); await expect(app.locator('.lede')).toContainText('2 new')
  for (const g of ['Weekly', 'Monthly']) { await app.getByRole('radio', { name: g }).click(); await expect(app.locator('.sec').first()).toContainText('2 new') }
  await app.reload(); await expect(app.locator('.lede')).toContainText('2 new')
})
test('sessions: impossible input cannot be saved', async ({ app }) => {
  await go(app, '/sessions'); await app.getByRole('button', { name: 'Log a session' }).click(); const d = app.getByRole('dialog'), save = d.getByRole('button', { name: 'Save session' })
  await d.getByLabel('From page').fill('605'); await expect(save).toBeDisabled(); await d.getByLabel('From page').fill('90'); await d.getByLabel('To page').fill('80'); await expect(save).toBeDisabled(); await d.getByLabel('To page').fill('91'); await expect(save).toBeEnabled()
  await d.getByRole('button', { name: 'Use ayahs' }).click(); await d.getByLabel(/^Ayah/).first().fill('999'); await expect(save).toBeDisabled()
})
test('revision: queue, recall, new intervals and relearning', async ({ app }) => {
  await go(app, '/quran'); await app.getByRole('button', { name: 'Select', exact: true }).click(); for (const p of [2, 3]) await app.locator(`.map [data-p="${p}"]`).click(); await app.getByRole('region', { name: 'Selected pages' }).getByRole('radio', { name: 'Learning' }).click(); await toast(app, '2 pages: learning')
  await app.clock.setFixedTime(new Date('2027-01-12T09:00:00')); await app.reload(); await go(app, '/revision'); await expect(app.locator('.lede')).toContainText('2 pages for today')
  await app.getByRole('button', { name: 'Start', exact: true }).click(); const r = app.getByRole('main', { name: 'Recitation' })
  const seen: number[] = []; for (const g of ['Excellent', 'Forgotten']) { await expect(r.getByText(`${seen.length + 1} of 2`)).toBeVisible(); const h = await r.getByRole('heading', { level: 1 }).innerText(); seen.push(+h.replace(/\D/g, '')); await r.getByRole('radio', { name: new RegExp(`^${g}`) }).click() }
  await expect(app.getByRole('heading', { name: '2 pages recited' })).toBeVisible(); await app.getByRole('button', { name: 'Done' }).click()
  const p = await rows(app, 'pages'), [good, lost] = seen.map(n => p.find(x => x.page === n)!); expect(good.interval).toBeGreaterThan(lost.interval); expect(lost).toMatchObject({ status: 'forgotten', due: '2027-01-13', interval: 1 })
  await go(app, '/today'); await expect(app.getByRole('region', { name: 'Relearn' })).toContainText(String(lost.page)); expect((await rows(app, 'reviews')).filter(x => !x.void).map(x => x.errors)).toEqual([undefined, undefined])
})
test('revision: one tap clears a page, going back changes it, checking is optional', async ({ app }) => {
  await go(app, '/quran'); await app.getByRole('button', { name: 'Select', exact: true }).click(); for (const p of [2, 3, 4]) await app.locator(`.map [data-p="${p}"]`).click(); await app.getByRole('region', { name: 'Selected pages' }).getByRole('radio', { name: 'Learning' }).click(); await toast(app, '3 pages: learning')
  await app.clock.setFixedTime(new Date('2027-01-12T09:00:00')); await app.reload(); await go(app, '/revision'); await app.getByRole('button', { name: 'Start', exact: true }).click(); const r = app.getByRole('main', { name: 'Recitation' }), tap = (g: string) => r.getByRole('radio', { name: new RegExp(`^${g}`) }), live = async () => (await rows(app, 'reviews')).filter(x => !x.void), marks = async () => (await rows(app, 'ayahMarks')).filter(x => !x.void).length
  const first = +(await r.getByRole('heading', { level: 1 }).innerText()).replace(/\D/g, '')
  // A double tap grades one page, not two.
  await tap('Excellent').dblclick(); await expect(r.getByText('2 of 3')).toBeVisible(); expect(await live()).toHaveLength(1)
  await r.getByRole('button', { name: `Back to page ${first}` }).click(); await expect(tap('Excellent')).toBeChecked(); await r.getByRole('button', { name: 'Check the page' }).click(); await r.locator('.mushaf .w').nth(8).click(); await expect(r.getByText('1 ayah marked as missed')).toBeVisible(); await tap('Difficult').click(); await expect(r.getByText('2 of 3')).toBeVisible()
  expect((await live()).map(x => [x.page, x.grade, x.errors])).toEqual([[first, 'difficult', 1]]); expect(await marks()).toBe(1)
  await r.getByRole('button', { name: `Back to page ${first}` }).click(); await r.getByRole('button', { name: 'Keep this result' }).click(); await tap('Good').click(); await tap('Good').click()
  // Still reachable from the finished screen, and clearing the missed ayah takes its mark back.
  await expect(r.getByRole('heading', { name: '3 pages recited' })).toBeVisible(); for (let i = 0; i < 3; i++) await r.getByRole('button', { name: /^Back to page/ }).click()
  await r.getByRole('button', { name: 'Check the page' }).click(); await expect(r.getByText('1 ayah marked as missed')).toBeVisible(); await r.locator('.mushaf .w').nth(8).click(); await tap('Good').click(); await expect(r.getByText('2 of 3')).toBeVisible()
  expect((await live()).map(x => x.grade)).toEqual(['good', 'good', 'good']); expect(await marks()).toBe(0)
})
test('teacher: only a lesson verifies, history is kept, later corrections reopen it', async ({ app }) => {
  await go(app, '/page/60'); await app.getByRole('radio', { name: 'Secure', exact: true }).click(); await expect(fact(app, 'Teacher')).toHaveText('Not verified')
  const lesson = async (taps: number, fb: string) => { await go(app, '/teacher/new?page=60'); const leaf = app.getByRole('button', { name: /^Page 60:/ }); for (let i = 0; i < taps; i++) await leaf.click(); await app.getByLabel('Feedback').fill(fb); await app.getByLabel('Assignment details').fill('Page 61'); await app.getByRole('button', { name: 'Save lesson' }).click(); await expect(app.getByRole('heading', { level: 1, name: 'Teacher' })).toBeVisible(); await toast(app, 'Lesson saved') }
  await lesson(1, 'Clear and steady'); await expect(app.getByText('Clear and steady').first()).toBeVisible(); await expect(app.getByRole('radio', { name: 'Verified 1' })).toBeVisible(); await expect(app.getByText('Page 61', { exact: true })).toBeVisible()
  await go(app, '/page/60'); await expect(status(app)).toHaveText('Secure, teacher-verified'); await expect(fact(app, 'Teacher')).toHaveText('Verified 8 Jan')
  await lesson(2, 'Lengthen the madd'); await go(app, '/page/60'); await expect(fact(app, 'Teacher')).toHaveText('Minor corrections'); await expect(app.getByText('Teacher: verified')).toBeVisible(); await expect(app.getByText('Teacher: minor corrections')).toBeVisible()
  await go(app, '/today'); await expect(app.getByRole('region', { name: 'Teacher' })).toContainText('Page 61')
})
test('plan: targets edited, kept, and study time applied', async ({ app }) => {
  await go(app, '/plan'); await app.getByRole('button', { name: 'Change' }).click(); const d = app.getByRole('dialog'); await d.getByRole('button', { name: 'More: New pages' }).click(); await d.getByRole('button', { name: 'Save' }).click(); await expect(app.getByText(/^Set by you, suggested/)).toBeVisible(); await app.reload(); await expect(app.getByText(/^Set by you, suggested/)).toBeVisible()
  await go(app, '/settings'); await app.getByRole('button', { name: /^Study time/ }).click(); await app.getByRole('dialog').getByRole('button', { name: 'Less: Weekdays' }).click(); await app.getByRole('dialog').getByRole('radio', { name: 'Each day' }).click(); await app.getByRole('dialog').getByRole('button', { name: 'Less: Friday' }).click(); await app.getByRole('dialog').getByRole('button', { name: /^Save/ }).click(); await toast(app, 'Study time saved'); await expect(app.getByRole('button', { name: /^Study time/ })).not.toContainText('assumption')
})
test('plan: each day names its passage, and logging it moves the plan on', async ({ app }) => {
  await go(app, '/plan'); const first = app.locator('.dcard.lead'); await expect(first).toContainText('Today'); await expect(first).toContainText(/An-Nisa, ayahs 1–\d+/); await expect(first).toContainText(/page 77|Pages 77/)
  for (const d of await app.locator('.dcard:not(.past)').all()) await expect(d).toContainText(/An-Nisa/)
  await first.click(); await app.getByRole('dialog').getByRole('link', { name: /An-Nisa/ }).first().click(); await expect(app.getByRole('heading', { level: 1 })).toHaveText('Memorise page 77'); await app.getByRole('button', { name: 'Log as memorised' }).click(); await app.getByRole('dialog').getByRole('button', { name: 'Save session' }).click(); await toast(app, 'Session saved')
  await go(app, '/plan'); await expect(first).toContainText('Done:'); await expect(first).not.toContainText('ayahs 1–'); await expect(app.locator('.dcard').nth(1)).toContainText('Revise')
})
test('plan: another surah for this week only, then the usual order', async ({ app }) => {
  await go(app, '/plan'); await app.getByRole('button', { name: 'Choose surah' }).click(); const d = app.getByRole('dialog'); await d.getByLabel('Surah', { exact: true }).selectOption('20'); await expect(d).toContainText('This week becomes'); await d.getByRole('button', { name: 'Save' }).click(); await expect(app.locator('.dcard.lead')).toContainText('Ta-Ha, ayahs 1–')
  await expect(app.getByRole('region', { name: 'Next week' })).toContainText('An-Nisa'); await app.reload(); await expect(app.locator('.dcard.lead')).toContainText('Ta-Ha'); await go(app, '/today'); await expect(app.getByRole('region', { name: 'Memorise' })).toContainText('Ta-Ha')
  await app.clock.setFixedTime(new Date('2027-01-15T09:00:00')); await app.reload(); await go(app, '/plan'); await expect(app.locator('.dcard.lead')).toContainText('An-Nisa')
  await app.getByRole('button', { name: 'Choose surah' }).click(); await d.getByLabel('Surah', { exact: true }).selectOption('20'); await d.getByRole('radio', { name: 'From now on' }).click(); await d.getByRole('button', { name: 'Save' }).click(); await expect(app.getByRole('region', { name: 'Next week' })).toContainText('Ta-Ha')
  await app.getByRole('button', { name: 'Choose surah' }).click(); await d.getByRole('button', { name: 'Usual order' }).click(); await expect(app.locator('.dcard.lead')).toContainText('An-Nisa')
})
