// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'

test.describe('Attendance Tracker public & responsive smoke tests', () => {
  test('renders landing page, SEO meta tags, live preview toggle, and password reset toggle', async ({ page }) => {
    await page.goto('/')

    await expect(page.locator('h1')).toContainText(/Know exactly how many classes you can miss/i)
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /Track subject-wise college and school attendance/i
    )
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-image\.png/)

    const forgotBtn = page.getByRole('button', { name: /Forgot password\?/i })
    await forgotBtn.click()
    await expect(page.getByRole('alert')).toContainText(/Enter your email above first/i)
  })

  test('has zero horizontal overflow at 320x568 and 390x844 viewports and toggles mobile preview', async ({ page }) => {
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport)
      await page.goto('/')
      await page.waitForSelector('h1')

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)

      const previewBtn = page.getByRole('button', { name: /Show live preview/i })
      await previewBtn.click()
      await expect(page.getByRole('button', { name: /Hide live preview/i })).toBeVisible()
    }
  })

  test('renders unavailable message for invalid /s/ share routes', async ({ page }) => {
    await page.goto('/s/invalid-short')
    await expect(page.getByRole('heading', { name: /Share link not found/i })).toBeVisible()
    await page.getByRole('button', { name: /Go to Attendance Tracker/i }).click()
    await expect(page.locator('h1')).toContainText(/Know exactly how many classes you can miss/i)
  })
})
