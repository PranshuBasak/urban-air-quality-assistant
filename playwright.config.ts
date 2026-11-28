import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL: 'http://127.0.0.1:4173', ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: 'node .output/server/index.mjs',
    env: { PORT: '4173', HOST: '127.0.0.1' },
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
})
