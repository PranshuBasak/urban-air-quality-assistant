import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL: 'http://127.0.0.1:4173', ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: 'node --import ./tests/fixtures/air-quality-providers.mjs .output/server/index.mjs',
    env: { PORT: '4173', HOST: '127.0.0.1', WAQI_TOKEN: 'playwright-fixture' },
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
})
