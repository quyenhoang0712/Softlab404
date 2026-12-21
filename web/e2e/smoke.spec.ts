import { expect, test, type Page } from '@playwright/test'

// One pass through the product: the Terminal and PIP, 'join lab', the 3D room and objects whose model replaced their
// stand-in, and Vision Studio with a camera. Positions are screen points at 1440×900 found by scanning the room once;
// the camera's home view is fixed.
const SNAKE_PLANT = { x: 880, y: 420 }
const BENCH_LAMP = { x: 752, y: 480 }
const ROBOT_ARM = { x: 784, y: 444 }
const MAIN_DISPLAY = { x: 592, y: 360 }

interface Problems {
  console: string[]
  failed: string[]
}

async function watch(page: Page): Promise<Problems> {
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

/** Moves the pointer onto a point (and a few pixels around it) until the room's tooltip names the object. */
async function hover(page: Page, point: { x: number; y: number }, name: string) {
  const label = page.locator('.object-tooltip-label')
  await expect(async () => {
    for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) {
      await page.mouse.move(point.x + dx, point.y + dy)
      if ((await label.textContent({ timeout: 300 }).catch(() => null)) === name) return
    }
    throw new Error(`no ${name} under the pointer`)
  }).toPass({ timeout: 30_000 })
}

async function joinLab(page: Page) {
  await page.goto('/')
  const input = page.getByLabel('Terminal command input')
  await input.fill('join lab')
  await input.press('Enter')
  // Software WebGL is slow: the room waits for every model before it reveals, which can take most of a minute.
  await expect(page.locator('.lab.view-room.is-visible')).toBeVisible({ timeout: 60_000 })
}

test('the Terminal loads clean', async ({ page }) => {
  const problems = await watch(page)
  const response = await page.goto('/')
  // The server applies vercel.json, so every test here runs under the production CSP; a violation is a console error.
  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
  await expect(page.getByLabel('Terminal command input')).toBeVisible()
  await page.waitForTimeout(1500)
  expect(problems.console).toEqual([])
  expect(problems.failed).toEqual([])
})

test('PIP answers in the Terminal', async ({ page }) => {
  const problems = await watch(page)
  await page.goto('/')
  const input = page.getByLabel('Terminal command input')
  for (const [command, answer] of [['pip dev status', 'PIP status:'], ['pip interact play list', 'PIP animation catalog'], ['pip ml model', 'PIP ML model specification:']]) {
    await input.fill(command)
    await input.press('Enter')
    await expect(page.getByText(answer).first()).toBeVisible()
  }
  expect(problems.console).toEqual([])
})

test('the prompt completes, recalls history and clears from the keyboard', async ({ page }) => {
  const problems = await watch(page)
  await page.goto('/')
  const input = page.getByLabel('Terminal command input')
  await input.click()
  // Tab completes the suggestion; Enter runs it.
  await input.pressSequentially('sta')
  await input.press('Tab')
  await expect(input).toHaveValue('status')
  await input.press('Enter')
  await expect(input).toHaveValue('')
  await expect(page.locator('.term-line', { hasText: ':~$ status' })).toHaveCount(1)
  // The arrows walk back through what was run.
  await input.fill('help')
  await input.press('Enter')
  await input.press('ArrowUp')
  await expect(input).toHaveValue('help')
  await input.press('ArrowUp')
  await expect(input).toHaveValue('status')
  // Ctrl+L clears the screen and the line.
  await input.press('Control+l')
  await expect(input).toHaveValue('')
  await expect(page.locator('.term-line', { hasText: ':~$ help' })).toHaveCount(0)
  expect(problems.console).toEqual([])
})

test('join lab opens the room, and objects drawn by their models take hover and click', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)

  // Both stand-ins are hidden once their .glb loads; the pointer must find the model, not a hidden box.
  await hover(page, SNAKE_PLANT, 'Snake Plant')
  await hover(page, BENCH_LAMP, 'Bench Lamp')
  await hover(page, ROBOT_ARM, 'Robotic Arm')
  // A click moves the arm and offers its details; those open the station's preview.
  await page.mouse.click(ROBOT_ARM.x, ROBOT_ARM.y)
  // The toast slides in and leaves on its own: press its button as soon as it is there, not once it holds still.
  await page.getByRole('button', { name: 'Details' }).dispatchEvent('click')
  await expect(page.getByRole('dialog')).toBeVisible()

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})

test('Vision Studio runs the camera, the hand-tracking worker and the draw loop', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  await hover(page, MAIN_DISPLAY, 'Main Display')
  await page.mouse.click(MAIN_DISPLAY.x, MAIN_DISPLAY.y)
  // Chromium's fake camera stands in for a webcam (see playwright.config.ts).
  await page.getByRole('button', { name: 'Start camera' }).dispatchEvent('click')
  const camera = page.locator('.hand-camera')
  await expect(camera).toContainText('CAMERA LIVE')
  // The MediaPipe model loads in its worker; the notice goes away once it is ready, and none says it failed.
  await expect(camera.locator('.vision-model-status')).toHaveCount(0, { timeout: 60_000 })
  await expect(camera.locator('.vision-model-status.is-error')).toHaveCount(0)
  // The draw loop paints the frame onto the monitor's canvas.
  const painted = () => camera.locator('.hand-viewport canvas').first().evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let opaque = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]) opaque++
    return opaque / (c.width * c.height)
  })
  await expect.poll(painted).toBeGreaterThan(0.9)
  await page.getByRole('button', { name: 'Stop camera' }).dispatchEvent('click')
  await expect(camera).toContainText('CAMERA OFF')

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})
