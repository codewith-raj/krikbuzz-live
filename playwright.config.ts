import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  // Each project owns its test database pool for the worker lifetime.
  projects: [
    { name: 'transition', testMatch: '**/transition.spec.ts' },
    { name: 'match', testMatch: '**/browser.spec.ts' },
    { name: 'broadcast', testMatch: '**/broadcast.spec.ts' },
  ],
  workers: 1,
  timeout: 60000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3195',
    channel:
      process.env.CHROME_CHANNEL ||
      (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined),
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
