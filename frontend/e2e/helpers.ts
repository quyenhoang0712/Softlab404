import { expect, type Page } from '@playwright/test'

export interface Problems {
  console: string[]
  failed: string[]
}

export async function watch(page: Page): Promise<Problems> {
  const problems: Problems = { console: [], failed: [] }
  page.on('console', m => {
    // The mocked API answers /api/site/config with 503 on purpose: the browser logs that response.
    // TensorFlow Lite announces its CPU delegate on the error channel, at the first hand detection.
    if (m.type() === 'error' && !m.text().includes('503') && !m.text().startsWith('INFO: Created TensorFlow Lite')) problems.console.push(m.text())
  })
  page.on('pageerror', e => problems.console.push(e.message))
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) problems.failed.push(`${r.status()} ${r.url()}`)
  })
  page.on('requestfailed', r => {
    // A music file let go of once its length is read, or when its song stops, counts as aborted.
    if (r.url().startsWith('blob:') && r.failure()?.errorText === 'net::ERR_ABORTED') return
    problems.failed.push(`failed ${r.url()}`)
  })
  // No database here: the API says it is not configured, the way a fresh local checkout does.
  await page.route('**/api/**', route =>
    route.request().url().includes('/api/site/config')
      ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'CLOUD_NOT_CONFIGURED' }) })
      : route.fulfill({ status: 204, body: '' }),
  )
  return problems
}

/** Every load of "/" plays the intro: this presses through it, to the Terminal. */
async function passIntro(page: Page) {
  const text = page.locator('.terminal-intro-text')
  // Pressed again if the first press came before the page was listening.
  await expect(async () => {
    await page.keyboard.press('Enter')
    await expect(text).toContainText('[ press enter ]', { timeout: 500 })
  }).toPass()
  await page.keyboard.press('Enter')
  await expect(page.locator('.terminal-intro')).toHaveCount(0)
}

/** Opens "/" and goes past the intro. */
export async function openTerminal(page: Page) {
  const response = await page.goto('/')
  await passIntro(page)
  return response
}

/** Reloads "/" and goes past the intro. */
export async function reloadTerminal(page: Page) {
  await page.reload()
  await passIntro(page)
}

/** Runs a command at the front Terminal's prompt, in either language. */
export async function run(page: Page, command: string) {
  const input = page.getByLabel(/^(Terminal command input|Ô nhập lệnh Terminal)$/)
  await input.fill(command)
  await input.press('Enter')
}
