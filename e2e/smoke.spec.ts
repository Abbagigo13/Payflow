import { expect, test } from '@playwright/test'

test('landing overview navigates to the documentation page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Pay people onchain without publishing/i })).toBeVisible()
  const menuButton = page.getByRole('button', { name: 'Toggle menu' })
  if (await menuButton.isVisible()) await menuButton.click()
  await page.locator('.lp-header').getByRole('link', { name: 'Overview', exact: true }).click()
  await expect(page).toHaveURL(/\/docs$/)
  await expect(page.getByRole('heading', { name: 'Confidential payroll, verifiable onchain.' })).toBeVisible()
})

test('docs sidebar switches to how it works', async ({ page }) => {
  await page.goto('/docs')
  await expect(page.getByRole('heading', { name: 'Confidential payroll, verifiable onchain.' })).toBeVisible()
  await page.locator('.dp-sidebar').getByRole('link', { name: 'How it works', exact: true }).click()
  await expect(page).toHaveURL(/\/docs#how-it-works$/)
  await expect(page.getByRole('heading', { name: 'A private payment path in four moves.' })).toBeVisible()
})

test('app demo mode connects through wallet modal and creates a run', async ({ page }) => {
  await page.goto('/app')
  await page.getByRole('button', { name: 'Connect wallet' }).first().click()
  await expect(page.getByRole('heading', { name: 'Choose your wallet' })).toBeVisible()
  await expect(page.getByRole('button', { name: /OKX Wallet/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /MetaMask/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /WalletConnect/ })).toBeVisible()
  await page.getByRole('button', { name: /Continue in demo mode/ }).click()
  await expect(page.getByRole('button', { name: /New payroll run/ })).toBeVisible()
  await page.getByRole('button', { name: /New payroll run/ }).click()
  await expect(page.getByText('RUN-2049')).toBeVisible()
  const roleToggle = page.getByRole('button', { name: /View as recipient/ })
  if (await roleToggle.isVisible()) await roleToggle.click()
  else await page.locator('.mobile-bottom-nav').getByRole('link', { name: 'Payments' }).click()
  await expect(page.getByRole('heading', { name: 'My private payments' })).toBeVisible()
  await page.getByRole('button', { name: 'Reveal authorized amount' }).first().click()
  await expect(page.getByText('Visible to you').first()).toBeVisible()
})
