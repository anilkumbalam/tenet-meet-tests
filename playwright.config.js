const { defineConfig } = require('@playwright/test')
const os = require('os')
const { BASE_URL } = require('./tests/env')

module.exports = defineConfig({
  globalTeardown: require.resolve('./global-teardown.js'),
  testDir: './tests',
  // 17 Nov: load tests (dozens of browsers) only when asked for: HEAVY=1 npx playwright test tests/heavy/<name>
  testIgnore: process.env.HEAVY ? [] : ['**/heavy/concurrent-meetings.spec.js', '**/heavy/large-meeting.spec.js', '**/heavy/long-meeting.spec.js'],
  snapshotPathTemplate: '{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}-' + os.hostname() + '{ext}',
  timeout: Number(process.env.PW_TIMEOUT || 120000),
  globalTimeout: Number(process.env.PW_GLOBAL_TIMEOUT || 5400000),   // default 90 min; India: 3 h
  retries: 1,
  workers: 1,
  use: {
    baseURL: BASE_URL,
    headless: true,
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: true,
    actionTimeout: Number(process.env.PW_ACTION_TIMEOUT || 30000),
    launchOptions: {
      executablePath: process.env.CHROME_PATH || '/root/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
      ],
    },
  },
})
