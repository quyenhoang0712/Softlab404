import { expect, test, type Page } from '@playwright/test'
import { watch } from './helpers'

// The intro every load of "/" plays before the Terminal. The other specs press through it (see helpers.ts).

// Each test has its own page and clock.
test.describe.configure({ mode: 'parallel' })

const EN = ["hi, I'm casablanca.", 'this is my softlab.', 'I build and learn things here.', '', '[ press enter ]']
const VI = ['chào, mình là casablanca.', 'đây là softlab của mình.', 'mình mày mò và học ở đây.', '', '[ nhấn enter ]']

const intro = (page: Page) => page.locator('.terminal-intro')
const prompt = (page: Page) => page.getByLabel('Terminal command input')
const popups = (page: Page) => page.locator('.intro-error')
const typedLines = (page: Page) => page.locator('.terminal-intro-text .term-line')
  .evaluateAll(els => els.map(el => (el.textContent ?? '').trim()))

/** Opens "/" with the page's clock stopped: typing, errors and boot move only when `tick` says so. */
async function openPaused(page: Page) {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.goto('/')
  await expect(intro(page)).toBeVisible()
}

/** Moves the clock in small steps, so React renders between timers; a chain of timers then runs a little slow. */
async function tick(page: Page, ms: number) {
  for (let left = ms; left > 0; left -= 20) await page.clock.runFor(Math.min(20, left))
}

/** The Terminal is up and its boot has not been skipped: no prompt, and the logo still to come. */
async function expectBootNotSkipped(page: Page) {
  await expect(intro(page)).toHaveCount(0)
  await expect(page.locator('.ascii-logo')).toBeVisible()
  await expect(page.locator('.ascii-logo-line.is-visible')).toHaveCount(0)
  await expect(prompt(page)).toHaveCount(0)
}

test('the greeting types itself, Enter sets off the errors, and the Terminal behind them boots with PIP', async ({ page }) => {
  const problems = await watch(page)
  await openPaused(page)
  // A blank screen with a cursor for about a second, then one character at a time.
  await tick(page, 960)
  expect(await typedLines(page)).toEqual([''])
  await expect(page.locator('.terminal-intro .blink-cursor')).toBeVisible()
  // Text in the middle of a bare screen: no window before the errors.
  await expect(page.locator('.terminal-window')).toHaveCount(0)
  const block = page.locator('.terminal-intro-block')
  const before = (await block.boundingBox())!
  expect(Math.abs(before.x + before.width / 2 - 720)).toBeLessThan(1)
  expect(Math.abs(before.y + before.height / 2 - 450)).toBeLessThan(1)
  await tick(page, 80)
  expect("hi, I'm".startsWith((await typedLines(page))[0])).toBe(true)
  expect((await typedLines(page))[0]).not.toBe('')
  await tick(page, 5500)
  await expect.poll(() => typedLines(page)).toEqual(EN)
  // It did not drift while the text grew.
  expect(await block.boundingBox()).toEqual(before)
  await expect(popups(page)).toHaveCount(0)

  // The errors open faster and faster for two seconds, hidden from screen readers.
  await page.keyboard.press('Enter')
  await expect(page.locator('.intro-errors')).toHaveAttribute('aria-hidden', 'true')
  await tick(page, 1000)
  const halfway = await popups(page).count()
  // The real Terminal is drawn behind them already, out of reach and not booting.
  await expect(page.locator('.terminal-page[inert] .ascii-logo')).toBeAttached()
  await tick(page, 1040)
  const all = await popups(page).count()
  expect(all - halfway).toBeGreaterThan(halfway * 2)
  await expect(page.locator('.intro-error-count')).toHaveText('errors: 4,096')
  await expect(page.locator('.pip-creature')).toHaveCount(0)

  // They hold for 0.3 s, then all close at once on the Terminal, whose boot starts only now.
  await tick(page, 200)
  await expect(popups(page)).toHaveCount(all)
  await tick(page, 80)
  await expect(popups(page)).toHaveCount(0)
  await expectBootNotSkipped(page)
  await expect(page.locator('.terminal-page[inert]')).toHaveCount(0)
  await tick(page, 1000)
  await expect(prompt(page)).toBeFocused()
  await expect(prompt(page)).toHaveValue('')
  await expect(page.locator('.pip-creature')).toBeVisible()
  expect(problems.console).toEqual([])
  expect(problems.failed).toEqual([])
})

for (const [width, height] of [[390, 844], [844, 390], [1440, 900], [3840, 2160]]) {
  test(`the errors leave nothing uncovered at ${width}×${height}, with at most 120 of them`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await watch(page)
    await openPaused(page)
    await page.keyboard.press('Enter')
    await expect.poll(() => typedLines(page)).toEqual(EN)
    await page.keyboard.press('Enter')
    await tick(page, 2100)
    const count = await popups(page).count()
    expect(count).toBeGreaterThanOrEqual(40)
    expect(count).toBeLessThanOrEqual(120)
    const gaps = await page.evaluate(() => {
      const found: string[] = []
      for (let x = 1; x < innerWidth; x += 8) {
        for (let y = 1; y < innerHeight; y += 8) {
          if (!document.elementFromPoint(x, y)?.closest('.intro-error, .intro-error-count')) found.push(`${x},${y}`)
        }
      }
      return found
    })
    expect(gaps).toEqual([])
  })
}

for (const [name, press] of [
  ['Enter', (page: Page) => page.keyboard.press('Enter')],
  ['Space', (page: Page) => page.keyboard.press('Space')],
  ['a click', (page: Page) => intro(page).click()],
] as const) {
  test(`${name} shows the rest at once, and only the next one goes on`, async ({ page }) => {
    await watch(page)
    await openPaused(page)
    await tick(page, 1200)
    expect(await typedLines(page)).not.toEqual(EN)
    await press(page)
    await expect.poll(() => typedLines(page)).toEqual(EN)
    await tick(page, 500)
    await expect(popups(page)).toHaveCount(0)
    await press(page)
    await tick(page, 100)
    await expect(popups(page)).not.toHaveCount(0)
  })
}

test('Enter held down counts as one press, and does not skip the boot', async ({ page }) => {
  await watch(page)
  await openPaused(page)
  // A second down() without an up() is sent as an auto-repeat.
  await page.keyboard.down('Enter')
  await expect.poll(() => typedLines(page)).toEqual(EN)
  await page.keyboard.down('Enter')
  await tick(page, 100)
  await expect(popups(page)).toHaveCount(0)
  await page.keyboard.up('Enter')

  await page.keyboard.down('Enter')
  await tick(page, 1000)
  await page.keyboard.down('Enter')
  await tick(page, 1320)
  await expect(intro(page)).toHaveCount(0)
  await page.keyboard.down('Enter')
  await expectBootNotSkipped(page)
})

test('it has no skip and no Esc, and plays again on the next load', async ({ page }) => {
  await watch(page)
  await openPaused(page)
  await expect(page.getByRole('button', { name: 'skip' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await tick(page, 100)
  expect(await typedLines(page)).toEqual([''])
  await page.keyboard.press('Enter')
  await expect.poll(() => typedLines(page)).toEqual(EN)
  await page.keyboard.press('Enter')
  await tick(page, 20)
  await page.keyboard.press('Escape')
  await tick(page, 100)
  await expect(popups(page)).not.toHaveCount(0)
  await tick(page, 3000)
  await expect(intro(page)).toHaveCount(0)
  await page.reload()
  await expect(intro(page)).toBeVisible()
})

test('the greeting follows the language, and Enter still answers after switching it', async ({ page }) => {
  await watch(page)
  await openPaused(page)
  await page.getByRole('button', { name: 'vi', exact: true }).click()
  await tick(page, 6500)
  await expect.poll(() => typedLines(page)).toEqual(VI)
  await page.keyboard.press('Enter')
  await tick(page, 100)
  await expect(popups(page)).not.toHaveCount(0)
})

test('reduced motion shows the greeting whole and goes to the Terminal without the errors', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await watch(page)
  await openPaused(page)
  expect(await typedLines(page)).toEqual(EN)
  await page.keyboard.press('Enter')
  await expect(intro(page)).toHaveCount(0)
  await expect(page.locator('.intro-errors')).toHaveCount(0)
  await expect(prompt(page)).toBeFocused()
  await expect(prompt(page)).toHaveValue('')
})

test('/admin has no intro', async ({ page }) => {
  await watch(page)
  await page.goto('/admin')
  await expect(page.locator('.admin-terminal')).toBeVisible()
  await expect(intro(page)).toHaveCount(0)
})
