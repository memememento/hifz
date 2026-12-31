import { expect, go, test } from './helpers'

test('dome: a tap opens the page under it, a drag turns it', async ({ app }) => {
  await app.waitForTimeout(2500); const hit = app.locator('.domehit'), b = (await hit.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2, r = Math.min(b.width, b.height) * 0.28
  await app.mouse.click(x - r, y - r * 0.4); const first = await app.getByRole('dialog').getByRole('heading').textContent(); expect(first).toMatch(/^Page \d+$/); await app.keyboard.press('Escape'); await expect(app.getByRole('dialog')).toHaveCount(0)
  await app.mouse.move(x - r, y - r * 0.4); await app.mouse.down(); await app.mouse.move(x - r * 0.3, y - r, { steps: 8 }); await app.mouse.move(x + r, y - r * 0.2, { steps: 8 }); await app.waitForTimeout(150); await app.mouse.up(); await expect(app.getByRole('dialog')).toHaveCount(0)
  await app.waitForTimeout(1200); await app.mouse.click(x - r, y - r * 0.4); expect(await app.getByRole('dialog').getByRole('heading').textContent()).not.toBe(first)
})
test('dome: nothing is drawn while the screen is still', async ({ app }) => {
  await app.waitForTimeout(3500)
  const frames = await app.evaluate(async () => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => { n++; return raf(f) }; await new Promise(r => setTimeout(r, 800)); window.requestAnimationFrame = raf; return n }); expect(frames).toBe(0)
})
test('dome: still drawn, and still opens pages, without WebGL', async ({ browser }) => {
  const c = await browser.newContext(), p = await c.newPage(); await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return /webgl/.test(k) ? null : (g as Function).call(this, k, ...a) } as typeof g })
  await p.goto('./'); await p.locator('.domehit').waitFor(); await p.waitForTimeout(2500)
  const lit = await p.evaluate(() => { const s = document.querySelector<HTMLCanvasElement>('.stage')!, d = s.getContext('2d')!.getImageData(0, 0, s.width, s.height).data, k = new Set<number>(); for (let i = 0; i < d.length; i += 404) k.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return k.size }); expect(lit).toBeGreaterThan(3)
  const b = (await p.locator('.domehit').boundingBox())!, r = Math.min(b.width, b.height) * 0.28; await p.mouse.click(b.x + b.width / 2 - r, b.y + b.height / 2 - r * 0.4); await expect(p.getByRole('dialog').getByRole('heading')).toContainText('Page'); await c.close()
})
test('dome: scrolling the juz dial lights the juz in the middle', async ({ app }) => {
  await go(app, '/quran/juz'); const on = app.locator('.dial .on b'); await expect(on).toHaveText('1'); await app.evaluate(() => scrollTo(0, 118 * 14)); await expect.poll(async () => Number(await on.textContent())).toBeGreaterThan(9)
  await app.evaluate(() => scrollTo(0, 99999)); await expect(on).toHaveText('30')
})
