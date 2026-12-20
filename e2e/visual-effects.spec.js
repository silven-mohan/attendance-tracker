// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'

test.describe('Scene effects, capability tiers, accessibility & motion', () => {
  test('UI clicks never trigger scene effects while background clicks do', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?season=monsoon&t=13:00&fx=high')
    const canvas = page.locator('canvas.scene-canvas')
    await expect(canvas).toBeVisible()
    await expect(canvas).toHaveAttribute('data-season', 'monsoon')

    const before = Number((await canvas.getAttribute('data-fx-count')) || '0')

    // Click inside interactive UI surfaces (buttons, card)
    await page.getByRole('button', { name: /Forgot password\?/i }).click()
    await page.locator('.login.card').click({ position: { x: 24, y: 24 } })
    const afterUi = Number((await canvas.getAttribute('data-fx-count')) || '0')
    expect(afterUi).toBe(before)

    // Click on empty background area near top-left edge outside any card/header
    await page.mouse.click(12, 12)
    await page.waitForTimeout(120)
    const afterBg = Number((await canvas.getAttribute('data-fx-count')) || '0')
    expect(afterBg).toBeGreaterThan(before)
  })

  test('respects ?fx=low|med|high tier override on .app', async ({ page }) => {
    for (const [param, expectedTier, expectedLow] of [
      ['low', 'low', 'true'],
      ['med', 'medium', 'false'],
      ['high', 'high', 'false'],
    ]) {
      await page.goto(`/?season=winter&t=13:00&fx=${param}`)
      const app = page.locator('.app')
      await expect(app).toHaveAttribute('data-fx-tier', expectedTier)
      await expect(app).toHaveAttribute('data-low-power', expectedLow)
    }
  })

  test('season switch from Winter to Monsoon reaches full rain target within 2s with no stale particles', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?season=winter&t=13:00&fx=high')
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()

    const canvas = page.locator('canvas.scene-canvas')
    await expect(canvas).toHaveAttribute('data-season', 'winter')

    // Switch season to Monsoon via Settings modal
    await page.getByRole('button', { name: /Settings and account/i }).click()
    await page.getByRole('button', { name: 'Monsoon', exact: true }).click()
    await page.getByRole('button', { name: 'Done', exact: true }).click()

    await expect(canvas).toHaveAttribute('data-season', 'monsoon')

    // Wait up to 2.1s for active particle count to reach exact target with 0 stale particles
    await page.waitForFunction(
      () => {
        const c = document.querySelector('canvas.scene-canvas')
        if (!c) return false
        const active = Number(c.dataset.activeParticles || '0')
        const target = Number(c.dataset.targetParticles || '0')
        const stale = Number(c.dataset.staleParticles || '999')
        return target > 0 && active >= target && stale === 0
      },
      null,
      { timeout: 2200 }
    )
  })

  test('resumes cleanly after tab hide/show and bfcache pageshow restore', async ({ page }) => {
    await page.goto('/?season=summer&t=13:00&fx=high')
    const app = page.locator('.app')
    await expect(app).toHaveAttribute('data-paused', 'false')

    // Simulate hidden -> visible visibilitychange
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(app).toHaveAttribute('data-paused', 'true')

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(app).toHaveAttribute('data-paused', 'false')

    // Simulate pagehide -> pageshow (bfcache restore)
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    })
    await expect(app).toHaveAttribute('data-paused', 'true')

    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    await expect(app).toHaveAttribute('data-paused', 'false')
  })

  test('scrolling never sets data-paused or freezes one-shot entrance animations', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/?season=autumn&t=13:00&fx=low')
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()

    const app = page.locator('.app')
    await page.evaluate(() => window.scrollTo(0, 420))
    await page.waitForTimeout(80)
    await expect(app).toHaveAttribute('data-paused', 'false')

    const pageEnterPlayState = await page.evaluate(() => {
      const el = document.querySelector('main.page-enter')
      return el ? getComputedStyle(el).animationPlayState : 'running'
    })
    expect(pageEnterPlayState).toBe('running')
  })

  test('has zero horizontal overflow at 360px across all 4 seasons on Overview and Log', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 })
    for (const s of ['summer', 'monsoon', 'autumn', 'winter']) {
      await page.goto(`/?season=${s}&t=13:00&fx=med`)
      await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()
      await expect(page.locator('.app')).toHaveAttribute('data-season', s)
      const ovOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(ovOverflow).toBeLessThanOrEqual(1)

      await page.getByRole('button', { name: 'Log', exact: true }).click()
      const logOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(logOverflow).toBeLessThanOrEqual(1)
    }
  })

  test('reduced-motion renders a static frame with low tier', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/?season=winter&t=23:00')
    const app = page.locator('.app')
    await expect(app).toHaveAttribute('data-fx-tier', 'low')
    const canvas = page.locator('canvas.scene-canvas')
    await expect(canvas).toBeVisible()
    // Animation duration should be effectively disabled
    const animDur = await page.evaluate(() => {
      const el = document.querySelector('.login')
      return el ? getComputedStyle(el).animationDuration : '0s'
    })
    expect(parseFloat(animDur)).toBeLessThanOrEqual(0.01)
  })

  test('keyboard focus ring is visible in all 4 seasons x light/dark', async ({ page }) => {
    for (const s of ['summer', 'monsoon', 'autumn', 'winter']) {
      for (const tone of ['dark', 'light']) {
        await page.goto(`/?season=${s}&tone=${tone}&t=13:00`)
        await page.waitForSelector('button.demo-launch-btn')
        // Press Tab from the preceding button so the browser genuinely engages :focus-visible
        await page.getByRole('button', { name: /New here\? Create an account/i }).focus()
        await page.keyboard.press('Tab')
        const btn = page.locator('button.demo-launch-btn')
        await expect(btn).toBeFocused()
        const outline = await btn.evaluate((el) => {
          const cs = getComputedStyle(el)
          return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) }
        })
        expect(outline.style).not.toBe('none')
        expect(outline.width).toBeGreaterThanOrEqual(2)
      }
    }
  })

  test('desktop modal backdrop is visible and clicking outside dismisses modal', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?season=autumn&tone=dark&t=18:30&fx=med')
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()
    await page.getByRole('button', { name: /Settings and account/i }).click()

    const backdrop = page.locator('.modal-backdrop')
    await expect(backdrop).toBeVisible()
    await expect(backdrop).toHaveCSS('display', 'block')
    await page.mouse.click(16, 16)
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('Log calendar browses previous month without snapping back and supports arrow keys', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?season=autumn&t=13:00&fx=med')
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()
    await page.getByRole('button', { name: 'Log', exact: true }).click()

    const heading = page.locator('.mhead-mid b')
    const initialMonth = (await heading.textContent())?.trim()
    await page.getByRole('button', { name: 'Previous month' }).click()
    await page.waitForTimeout(120)
    const prevMonth = (await heading.textContent())?.trim()
    expect(prevMonth).not.toBe(initialMonth)

    await page.getByRole('button', { name: 'Next month' }).click()
    await page.waitForTimeout(80)
    const dayBtn = page.locator('.cal button:not([disabled])').nth(10)
    await dayBtn.focus()
    const beforeDate = await dayBtn.getAttribute('data-date')
    await page.keyboard.press('ArrowRight')
    const focusedDate = await page.evaluate(() => document.activeElement?.getAttribute('data-date'))
    expect(focusedDate).not.toBe(beforeDate)
  })

  test('dark-mode print emulation overrides inline CSS variables for readable contrast', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?season=autumn&tone=dark&t=18:30&fx=med')
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()
    await page.getByRole('button', { name: 'Reports', exact: true }).click()
    await page.emulateMedia({ media: 'print' })

    const colors = await page.evaluate(() => {
      const app = document.querySelector('.app')
      const cs = app ? getComputedStyle(app) : null
      return {
        ink: cs?.getPropertyValue('--ink').trim(),
        mut: cs?.getPropertyValue('--mut').trim(),
        colorScheme: cs?.colorScheme,
      }
    })
    expect(colors.ink).toBe('#111827')
    expect(colors.mut).toBe('#4b5563')
    expect(colors.colorScheme).toBe('light')
  })

  test('QA fixes: password toggle, inline email check, 404 route, greeting clock, 100% card copy, dial caution', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?season=summer&tone=dark&t=06:00&fx=med')

    // Password show/hide toggle & inline email validation (BUG-012)
    const pwInput = page.locator('#auth-password')
    await expect(pwInput).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(pwInput).toHaveAttribute('type', 'text')
    await page.locator('#auth-email').fill('not-an-email')
    await page.locator('#auth-password').fill('secret123')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('valid email')

    // Greeting honors ?t=06:00 (BUG-016) + color-scheme: dark (BUG-005)
    await page.getByRole('button', { name: /Explore B\.Tech CSE Sample Workspace/i }).click()
    await expect(page.locator('.hero-top .mono-tag')).toContainText('Good morning')
    const scheme = await page.evaluate(() => getComputedStyle(document.querySelector('.app')).colorScheme)
    expect(scheme).toBe('dark')

    // 100% lab card avoids warning "! Attend next" (BUG-010) & dial uses caution state when overall >= target (BUG-018)
    await expect(page.locator('.ring-wrap')).toHaveAttribute('data-state', 'caution')
    const labCard = page.locator('article.sub', { hasText: 'DBMS Laboratory' })
    await expect(labCard.locator('.advice')).not.toHaveClass(/warn/)
    await expect(labCard.locator('.advice')).not.toContainText('Attend next')

    // Settings has no duplicate bottom "Sign in / Create account" in demo mode + Notification center spelling (BUG-019)
    await page.getByRole('button', { name: /Settings and account/i }).click()
    await expect(page.getByRole('button', { name: 'Sign in / Create account' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    await page.getByRole('button', { name: /Notifications/i }).click()
    await expect(page.getByRole('heading', { name: 'Notification center' })).toBeVisible()
    await page.getByRole('button', { name: 'Done', exact: true }).click()

    // Share modal enlarges QR (BUG-015)
    await page.getByRole('button', { name: 'Share structure' }).click()
    await page.getByRole('button', { name: /Create link for/i }).click()
    const qrSvg = page.locator('.qr-box svg')
    await expect(qrSvg).toHaveAttribute('width', '132')
    await page.getByRole('button', { name: 'Enlarge QR', exact: true }).click()
    await expect(qrSvg).toHaveAttribute('width', '248')

    // Unknown route shows friendly 404 card (BUG-013)
    await page.goto('/nonexistent-qa-route-12345')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await page.getByRole('button', { name: 'Go to Attendance Tracker' }).click()
    await expect(page.locator('.login.card')).toBeVisible()
  })
})
