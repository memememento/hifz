import { test as base, expect, type Page } from '@playwright/test'
export const go = async (p: Page, route: string) => { await p.evaluate(r => { location.hash = r }, route); await p.waitForTimeout(60) }
/** Opens the app on a fixed day, and fails the test on any page error, console error or request to another site. */
export const test = base.extend<{ app: Page; day: string }>({
  day: ['2027-01-08T09:00:00', { option: true }],
  app: async ({ page, day, baseURL }, use) => {
    const bad: string[] = [], home = new URL(baseURL!).origin
    page.on('pageerror', e => bad.push(String(e))); page.on('console', m => { if (m.type() === 'error') bad.push(m.text()) })
    page.on('request', r => { const u = r.url(); if (!/^(data|blob):/.test(u) && new URL(u).origin !== home) bad.push(`Left the site: ${u}`) })
    await page.clock.install({ time: new Date(day) }); await page.goto('./'); await page.getByRole('heading', { level: 1 }).waitFor()
    await use(page); expect(bad).toEqual([])
  },
})
export { expect }
export const toast = (p: Page, text: string | RegExp) => expect(p.locator('.toast')).toContainText(text)
export const fact = (p: Page, name: string) => p.locator('dl.facts dt', { hasText: new RegExp(`^${name}$`) }).locator('xpath=following-sibling::dd[1]')
export const status = (p: Page) => p.getByRole('region', { name: 'Status' }).locator('b.h2')
/** Reads the app's own database. */
export const rows = (p: Page, table: string): Promise<Record<string, any>[]> => p.evaluate(t => new Promise((ok, no) => { indexedDB.databases().then(l => { const r = indexedDB.open(l.find(d => d.name && /hifz/i.test(d.name))!.name!); r.onerror = () => no(r.error); r.onsuccess = () => { const q = r.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result) } } }) }), table)
export const logSession = async (p: Page, type: string, from: number, to: number, minutes = 30, grade?: string) => {
  await go(p, '/sessions'); await p.getByRole('button', { name: 'Log a session' }).click(); const d = p.getByRole('dialog')
  await d.getByRole('radio', { name: type, exact: true }).click(); await d.getByLabel('From page').fill(String(from)); await d.getByLabel('To page').fill(String(to)); await d.getByRole('textbox', { name: 'Minutes' }).fill(String(minutes))
  if (grade) await d.getByRole('radio', { name: new RegExp(`^${grade}`) }).click()
  await d.getByRole('button', { name: 'Save session' }).click(); await toast(p, 'Session saved') }
