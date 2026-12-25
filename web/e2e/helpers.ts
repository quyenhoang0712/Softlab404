import type { Page } from '@playwright/test'

export interface Problems {
  console: string[]
  failed: string[]
}

export async function watch(page: Page): Promise<Problems> {
  const problems: Problems = { console: [], failed: [] }
  page.on('console', m => {
    // The mocked API answers /api/site/config with 503 on purpose: the browser logs that response.
    if (m.type() === 'error' && !m.text().includes('503')) problems.console.push(m.text())
  })
  page.on('pageerror', e => problems.console.push(e.message))
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) problems.failed.push(`${r.status()} ${r.url()}`)
  })
  page.on('requestfailed', r => problems.failed.push(`failed ${r.url()}`))
  // No database here: the API says it is not configured, the way a fresh local checkout does.
  await page.route('**/api/**', route =>
    route.request().url().includes('/api/site/config')
      ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'CLOUD_NOT_CONFIGURED' }) })
      : route.fulfill({ status: 204, body: '' }),
  )
  return problems
}

/** Runs a command at the front Terminal's prompt. */
export async function run(page: Page, command: string) {
  const input = page.getByLabel('Terminal command input')
  await input.fill(command)
  await input.press('Enter')
}
