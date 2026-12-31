import { defineConfig } from '@playwright/test'
// Runs against the production build, service worker included. Uses the installed Chrome.
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: true, workers: 4, timeout: 25_000, expect: { timeout: 5_000 }, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173/', channel: 'chrome', actionTimeout: 6_000, timezoneId: 'America/Toronto', locale: 'en-GB' },
  webServer: { command: 'npm run preview', url: 'http://127.0.0.1:4173/', reuseExistingServer: true },
  projects: [
    { name: 'iphone', use: phone },
    { name: 'small', use: { ...phone, viewport: { width: 320, height: 568 } }, testMatch: /layout/ },
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } } },
  ],
})
