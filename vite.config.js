// SPDX-License-Identifier: MIT

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const DEFAULT_SITE_URL = 'https://attendance-tracker.vercel.app'

function resolveSiteUrl() {
  const explicit = process.env.VITE_SITE_URL
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : ''
  const vercelPreview = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : ''
  return (explicit || vercelProd || vercelPreview || DEFAULT_SITE_URL).replace(/\/$/, '')
}

function siteUrlPlugin() {
  const siteUrl = resolveSiteUrl()
  return {
    name: 'attendance-site-url',
    transformIndexHtml(html) {
      return html.replaceAll(DEFAULT_SITE_URL, siteUrl)
    },
    closeBundle() {
      if (siteUrl === DEFAULT_SITE_URL) return
      for (const rel of ['dist/sitemap.xml', 'dist/robots.txt']) {
        const file = resolve(process.cwd(), rel)
        if (existsSync(file)) {
          const text = readFileSync(file, 'utf8')
          writeFileSync(file, text.replaceAll(DEFAULT_SITE_URL, siteUrl))
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), siteUrlPlugin()],
  test: {
    include: ['src/**/*.test.js', 'api/**/*.test.js', 'scripts/**/*.test.js'],
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/domain/**/*.js', 'src/services/**/*.js', 'api/**/*.js', 'scripts/send-notifications.mjs'],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'firebase'
          }
        },
      },
    },
  },
})
