import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const viewports = [
  { name: 'phone-360', width: 360, height: 800 },
  { name: 'phone-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
]

const routes = ['/', '/docs', '/app', '/verify', '/privacy', '/terms', '/workspace']

const SCREENSHOT_DIR = 'test-results/responsive'

// The app runs in demo mode here (no contract address), so no live chain is needed.
for (const viewport of viewports) {
  test.describe(`${viewport.name} (${viewport.width}x${viewport.height})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    for (const route of routes) {
      test(`${route}: no horizontal overflow, menu, footer`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'chromium', 'Viewport sizes are set by this spec, so it runs once.')
        await page.goto(route, { waitUntil: 'domcontentloaded' })
        await expect(page.locator('main').first()).toBeVisible()
        await page.waitForTimeout(400)

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }))
        expect(overflow.scrollWidth, `page is ${overflow.scrollWidth}px wide in a ${overflow.innerWidth}px viewport`).toBeLessThanOrEqual(overflow.innerWidth)

        if (viewport.width <= 1024) {
          await expect(page.locator('.lp-menu-button:visible, .mobile-nav-trigger:visible').first()).toBeVisible()
        }

        await expect(page.getByText(/© \d{4} PayFlow Private\. Released under the MIT License\./).first()).toBeVisible()

        mkdirSync(SCREENSHOT_DIR, { recursive: true })
        const slug = route === '/' ? 'home' : route.slice(1)
        await page.screenshot({ path: `${SCREENSHOT_DIR}/${viewport.name}-${slug}.png`, fullPage: true })
      })
    }
  })
}
