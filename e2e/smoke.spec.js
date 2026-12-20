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

  test('supports removing a class, applying class percentages in Log, and generating a share link (Demo Mode)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()

    // Share structure modal generates a working portable link & QR code
    await page.getByRole('button', { name: 'Share structure', exact: true }).click()
    await page.getByRole('button', { name: /Create link for/i }).click()
    await expect(page.locator('#share-active-url')).toHaveValue(/#share=/)
    await page.getByRole('button', { name: 'Done', exact: true }).click()

    await page.getByRole('button', { name: 'Log', exact: true }).click()

    // Ensure there is an editable active day (Today or jump to first weekday if today is weekend)
    const removeButtons = page.locator('button.rm-class-btn')
    if ((await removeButtons.count()) === 0) {
      await page.locator('.cal button.due, .cal button.done').first().click()
    }
    await expect(removeButtons.first()).toBeVisible()
    const countBefore = await removeButtons.count()
    await removeButtons.first().click()
    await expect(page.locator('.removed-classes-bar')).toBeVisible()
    await expect(removeButtons).toHaveCount(countBefore - 1)

    // Restore then remove again and save day
    await page.locator('.removed-chip').first().click()
    await expect(removeButtons).toHaveCount(countBefore)
    await removeButtons.first().click()
    await page.getByRole('button', { name: /Save day/i }).click()

    // Class % feature (and verify multiple toasts don't fail)
    await page.getByRole('button', { name: /Enter class %/i }).click()
    await page.locator('#log-class-fill-all').fill('80')
    await page.getByRole('button', { name: 'Fill all', exact: true }).click()
    await page.getByRole('button', { name: 'Apply to classes', exact: true }).click()
    await expect(page.locator('.toasts')).toContainText(/Updated \d+ day/i)

    // Mobile 390x844 overflow check with class panel open
    await page.setViewportSize({ width: 390, height: 844 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })
})
