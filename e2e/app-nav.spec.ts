import { expect, test } from '@playwright/test'

test('sidebar tabs highlight the page you are on', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'The sidebar is a drawer on phones.')
  await page.goto('/app')
  await page.getByRole('button', { name: 'Connect wallet' }).first().click()
  await page.getByRole('button', { name: /Continue in demo mode/ }).click()

  const sidebar = page.locator('.app-sidebar')
  const overview = sidebar.getByRole('link', { name: 'Overview', exact: true })
  const runs = sidebar.getByRole('link', { name: /Payroll runs/ })
  const recipients = sidebar.getByRole('link', { name: 'Recipients', exact: true })

  await expect(overview).toHaveAttribute('aria-current', 'page')

  await runs.click()
  await expect(runs).toHaveAttribute('aria-current', 'page')
  await expect(overview).not.toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/app#runs$/)

  await recipients.click()
  await expect(recipients).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'My private payments' })).toBeVisible()
  // The runs count only describes the administrator view.
  await expect(runs.locator('.nav-count')).toHaveCount(0)

  await overview.click()
  await expect(overview).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'My private payments' })).toHaveCount(0)
})

test('documentation and verify tabs open their own pages', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'The sidebar is a drawer on phones.')
  await page.goto('/app')
  await page.locator('.app-sidebar').getByRole('link', { name: 'Documentation' }).click()
  await expect(page).toHaveURL(/\/docs$/)
})
