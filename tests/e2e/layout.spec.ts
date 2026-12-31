import AxeBuilder from '@axe-core/playwright'
import { test, expect, go, logSession } from './helpers'
const ROUTES = ['/today', '/plan', '/quran', '/quran/juz', '/quran/surahs', '/revision', '/analytics', '/analytics/activity', '/analytics/retention', '/analytics/tarteel', '/teacher', '/teacher/new', '/sessions', '/baseline', '/surah/2', '/juz/30', '/page/1', '/page/77', '/page/604', '/memorise/77', '/import', '/settings', '/settings/backup', '/settings/about', '/settings/install', '/nonsense']
test('every screen fits, has a title, and shows no error', async ({ app }) => {
  for (const r of ROUTES) { await go(app, r); await expect(app.getByRole('heading', { level: 1 }), r).toBeVisible(); expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(0) }
})
test('the text on screen is exactly the published text', async ({ app }) => {
  for (const p of [42, 293, 604]) { await go(app, `/page/${p}`); await app.locator('.mushaf .w').first().waitFor()
    const [shown, source] = await app.evaluate(async n => { const d = await (await fetch('quran/pages.json')).json(); return [[...document.querySelectorAll('.mushaf .w0 .w:not(.end)')].map(e => e.textContent).join(' '), d.pages[n - 1].flatMap((l: { w?: [number, number, string][] }) => (l.w ?? []).map(w => w[2]).filter(Boolean)).join(' ')] }, p)
    expect(shown, `page ${p}`).toBe(source) }
})
test('Mushaf lines never spill or wrap', async ({ app }) => {
  for (const p of [1, 2, 3, 50, 77, 106, 187, 255, 293, 377, 440, 502, 528, 585, 596, 604]) { await go(app, `/page/${p}`); await app.locator('.mushaf .w').first().waitFor(); await app.evaluate(() => document.fonts.ready); await app.waitForTimeout(80)
    expect(await app.evaluate(() => { const m = document.querySelector('.mushaf')!, b = m.getBoundingClientRect(); return [...m.querySelectorAll('.w')].filter(e => [...e.getClientRects()].some(r => r.left < b.left - 3 || r.right > b.right + 3)).length }), `page ${p}`).toBe(0) }
})
// Split in two so that each test stays short.
for (const theme of ['Light', 'Dark']) for (const [name, routes] of [['daily', ['/today', '/plan', '/quran', '/revision', '/page/77']], ['other', ['/quran/surahs', '/analytics', '/teacher/new', '/settings', '/import']]] as const) test(`accessibility, ${theme.toLowerCase()}, ${name} screens`, async ({ app }) => {
  await logSession(app, 'New memorisation', 77, 78); await go(app, '/settings'); await app.getByRole('radio', { name: theme }).click(); await expect(app.locator('.toast')).toHaveCount(0, { timeout: 100 }).catch(() => app.clock.runFor(8000))
  const found: string[] = []; for (const r of routes) { await go(app, r); await app.waitForTimeout(150); const { violations } = await new AxeBuilder({ page: app }).withTags(['wcag2a', 'wcag2aa']).analyze(); found.push(...violations.map(v => `${r} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)) }
  expect(found).toEqual([])
})
test('sections never slide over each other', async ({ app }) => {
  for (const r of ['/today', '/plan', '/revision', '/analytics']) { await go(app, r); const hits = await app.evaluate(async () => {
    const out: string[] = [], frame = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)))
    for (let y = 0; y < document.documentElement.scrollHeight; y += 260) { scrollTo(0, y); await frame()
      for (const col of document.querySelectorAll('.leafbody .cols>*')) { const next = col.nextElementSibling?.querySelector('.sec'), last = [...col.querySelectorAll('.sec')].at(-1); if (!next || !last) continue; const a = last.getBoundingClientRect(), b = next.getBoundingClientRect(); if (b.left < a.right && b.top < a.bottom + 4) out.push(`${last.querySelector('h2')?.textContent} over ${next.querySelector('h2')?.textContent}`) } }
    return [...new Set(out)] }); expect(hits, r).toEqual([]) }
})
test('navigation: search, tabs and back', async ({ app }) => {
  for (const [q, h] of [['2:255', 'Page 42'], ['page 300', 'Page 300'], ['juz 5', 'Juz 5'], ['yusuf', 'Yusuf'], ['604', 'Page 604']]) { await go(app, '/quran'); await app.getByRole('searchbox').fill(q); await app.getByRole('searchbox').press('Enter'); await expect(app.getByRole('heading', { level: 1 })).toContainText(h) }
  for (const t of ['Today', 'Plan', 'Revision', 'Analytics', 'Qur’an']) await app.getByRole('navigation').getByRole('link', { name: t }).first().click()
  await app.locator('.map [data-p="300"]').click(); await app.getByRole('link', { name: 'Open page' }).click(); await expect(app.getByRole('heading', { level: 1 })).toHaveText('Page 300'); await app.getByRole('link', { name: 'Next page' }).click(); await expect(app.getByRole('heading', { level: 1 })).toHaveText('Page 301'); await app.getByRole('button', { name: 'Back' }).click(); await expect(app.locator('.map')).toBeVisible()
})
