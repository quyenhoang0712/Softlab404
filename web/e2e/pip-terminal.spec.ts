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

test("PIP's question model is fetched when PIP is touched or a pip command is typed, not before", async ({ page }) => {
  let fetched = 0
  page.on('request', r => { if (/intent-?model/i.test(r.url())) fetched += 1 })
  await watch(page)
  await page.goto('/')
  await run(page, 'somebody show me around')
  await run(page, 'about')
  // Longer than the browser ever waited for an idle moment before fetching it.
  await page.waitForTimeout(6000)
  expect(fetched).toBe(0)
  await page.getByLabel('Terminal command input').fill('pip a')
  await expect.poll(() => fetched).toBe(1)

  await page.reload()
  await expect(page.locator('.pip-creature')).toBeVisible()
  await page.waitForTimeout(3000)
  expect(fetched).toBe(1)
  await page.locator('.pip-creature').dispatchEvent('pointerdown')
  await expect.poll(() => fetched).toBe(2)
})
