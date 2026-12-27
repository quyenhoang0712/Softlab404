import { expect, test, type Page } from '@playwright/test'
import { INTERACTIVE_LIST } from '../src/rooms/node_01/vision/interactions'
import { openTerminal, run, watch } from './helpers'

// One pass through the product: the Terminal and PIP, 'join lab', the 3D room and objects whose model replaced their
// stand-in, and Vision Studio with a camera. Positions are screen points at 1440×900 found by scanning the room once;
// the camera's home view is fixed.
const SNAKE_PLANT = { x: 880, y: 420 }
const BENCH_LAMP = { x: 752, y: 480 }
const ROBOT_ARM = { x: 784, y: 444 }
const MAIN_DISPLAY = { x: 592, y: 360 }

/** Presses an object's keyboard button, which does what a click on it in the room does. */
const press = (page: Page, object: string) => page.getByRole('button', { name: new RegExp(`^${object} —`) }).dispatchEvent('click')

/** The popup of an object: its name and the close button, nothing else. */
async function expectEmptyPopup(page: Page, object: string) {
  const popup = page.getByRole('dialog', { name: object, exact: true })
  await expect(popup).toBeVisible()
  await expect(popup.locator('.ws-body')).toBeEmpty()
  await expect(popup.getByRole('button')).toHaveCount(1)
  return popup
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
  await openTerminal(page)
  const input = page.getByLabel('Terminal command input')
  await input.fill('join lab')
  await input.press('Enter')
  // Software WebGL is slow: the room waits for every model before it reveals, which takes 50-60 s on an M1.
  await expect(page.locator('.lab.view-room.is-visible')).toBeVisible({ timeout: 120_000 })
}

test('the Terminal loads clean', async ({ page }) => {
  const problems = await watch(page)
  const response = await openTerminal(page)
  // The server applies vercel.json, so every test here runs under the production CSP; a violation is a console error.
  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
  await expect(page.getByLabel('Terminal command input')).toBeVisible()
  await page.waitForTimeout(1500)
  expect(problems.console).toEqual([])
  expect(problems.failed).toEqual([])
})

test('PIP answers in the Terminal', async ({ page }) => {
  const problems = await watch(page)
  await openTerminal(page)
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
  await openTerminal(page)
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
  // A click moves the arm and opens its popup.
  await page.mouse.click(ROBOT_ARM.x, ROBOT_ARM.y)
  await expect(page.getByRole('status').filter({ hasText: 'Robot arm · Checking the board' })).toBeVisible()
  await (await expectEmptyPopup(page, 'Robotic Arm')).getByRole('button').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await hover(page, MAIN_DISPLAY, 'Main Display')
  await page.mouse.click(MAIN_DISPLAY.x, MAIN_DISPLAY.y)
  await expectEmptyPopup(page, 'Main Display')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // So does every other object, but the door, which leads out. What a click switches still switches, and music plays on.
  const music = page.locator('.hud-music-btn')
  await music.dispatchEvent('click')
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  for (const { id, name } of INTERACTIVE_LIST) {
    if (id === 'lab-door') continue
    await press(page, name.en)
    if (id === 'lighting_lamp') await expect(page.locator('.room-action-toast')).toHaveText(/^Desk lamp: (On|Off)$/)
    await expectEmptyPopup(page, name.en)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await expect(music).toHaveAttribute('aria-pressed', 'true')

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})

test('Vision Studio runs the camera, the hand-tracking worker and the draw loop', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  // The Main Display opens an empty popup for now; the studio opens from the dock of small screens.
  await page.locator('.dock-card.is-primary').dispatchEvent('click')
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

test('3D PIP keeps to what was set in the Terminal: muted it says nothing, unmuted it answers, hidden it comes when called', async ({ page }) => {
  const problems = await watch(page)
  await openTerminal(page)
  await run(page, 'pip settings mute')
  await expect(page.getByText('PIP dialogue · off')).toBeVisible()
  // Kept across the reload joinLab makes.
  await joinLab(page)

  const presence = () => page.evaluate(() => JSON.parse(localStorage.getItem('softlab.pip.presence.v1') ?? '{}'))
  const bubble = page.locator('.pip-3d-bubble')
  // Its line comes once the dock's popup is closed.
  const pressDock = async () => {
    await press(page, 'PIP Charging Dock')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  // The dock's switch always gets a line out of PIP. The greeting would have come by now, too.
  await pressDock()
  await page.waitForTimeout(3000)
  await expect(bubble).toHaveCount(0)

  // Leaving the room goes back to the Terminal, not through the intro again.
  await page.locator('.hud-terminal-btn').dispatchEvent('click')
  await expect(page.getByLabel('Terminal command input')).toBeVisible()
  await expect(page.locator('.terminal-intro')).toHaveCount(0)
  // The room frees what it holds on the GPU as it goes: in the wrong order, three.js throws.
  await expect(page.locator('.lab')).toHaveCount(0)
  await page.waitForTimeout(1000)
  expect(problems.console).toEqual([])

  await run(page, 'pip settings unmute')
  await run(page, 'pip settings hide')
  await expect.poll(async () => (await presence()).visible).toBe(false)
  await run(page, 'join lab')
  await expect(page.locator('.lab.view-room.is-visible')).toBeVisible({ timeout: 120_000 })
  await page.waitForTimeout(3000)
  await expect(bubble).toHaveCount(0)
  await pressDock()
  await expect(bubble).toBeVisible()
  expect(await presence()).toEqual({ muted: false, visible: true, asleep: false, autoMode: true })
})
