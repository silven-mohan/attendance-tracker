// SPDX-License-Identifier: MIT

import fs from 'node:fs'
import { defineConfig } from '@playwright/test'

const localChrome = '/usr/bin/google-chrome'
const executablePath = !process.env.CI && fs.existsSync(localChrome) ? localChrome : undefined

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4188',
    headless: true,
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4188 --strictPort',
    url: 'http://127.0.0.1:4188',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
})
