import { expect, test } from '@playwright/test'
import { run, watch } from './helpers'

// PIP in the front Terminal. No 3D room here, so this file can run beside smoke.spec.ts.

test('mute, hide, sleep and auto off are still set after a reload', async ({ page }) => {
  const problems = await watch(page)
  await page.goto('/')
  await run(page, 'pip settings mute')
  await run(page, 'pip settings auto off')
  await run(page, 'pip interact sleep')
  await page.reload()
  await run(page, 'pip dev status')
  await expect(page.getByText(/visible +yes · asleep · muted/)).toBeVisible()
  await expect(page.getByText(/animation +sleep/)).toBeVisible()
  await expect(page.getByText(/auto mode +off/)).toBeVisible()

  await run(page, 'pip settings hide')
  await page.reload()
  // Out of sight, but for the button that calls it back.
  await expect(page.locator('.pip-hidden-peek')).toBeVisible()
  await expect(page.locator('.pip-creature')).toHaveCount(0)
  await page.locator('.pip-hidden-peek').click()
  await expect(page.locator('.pip-creature')).toBeVisible()
  await run(page, 'pip dev status')
  await expect(page.getByText(/visible +yes · muted/)).toBeVisible()
  expect(problems.console).toEqual([])
})
