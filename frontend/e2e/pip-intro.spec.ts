import { expect, test, type Page } from '@playwright/test'
import { openTerminal, reloadTerminal, run, watch as watchPage } from './helpers'

// PIP's greeting in the front Terminal: its two choices, the hands-on tour, and when it keeps quiet.
// No test here waits for the 3D room.
test.describe.configure({ mode: 'parallel' })

/** The room's code never arrives: these tests end at its door, and several rooms drawn without a GPU stall them all. */
const watch = async (page: Page) => {
  await page.route(/\/assets\/VisionRoom[^/]*\.js/, () => {})
  return watchPage(page)
}

const bubble = (page: Page) => page.locator('.pip-speech')
const prompt = (page: Page) => page.getByLabel('Terminal command input')
const choice = (page: Page, name: string) => bubble(page).getByRole('button', { name, exact: true })
const entering = (page: Page) => expect(page.locator('.connection-sequence')).toBeVisible()

const ASK = "hi, I'm PIP, your guide. what would you like to do?"
const HELP = 'type help and press enter.'
const KEYS = 'tab to autocomplete, up and down arrows for past commands.'
const JOIN = 'now type join lab to enter the room.'
const NUDGE = "that works, let's carry on."

test("'enter the room' runs join lab, and PIP asks again on the next load", async ({ page }) => {
  const problems = await watch(page)
  await openTerminal(page)
  await expect(bubble(page)).toContainText(ASK)
  await choice(page, 'enter the room').click()
  await expect(page.locator('.term-line', { hasText: ':~$ join lab' })).toHaveCount(1)
  await entering(page)
  await expect(page.getByText(ASK)).toHaveCount(0)

  await reloadTerminal(page)
  await expect(bubble(page)).toContainText(ASK)
  await expect(choice(page, 'show me around')).toBeVisible()
  expect(problems.console).toEqual([])
})

test("'show me around' waits for the visitor to type each command, and cheers them into the room", async ({ page }) => {
  const problems = await watch(page)
  await openTerminal(page)
  await choice(page, 'show me around').click()
  await expect(bubble(page)).toContainText(HELP)
  // PIP types nothing for them.
  await expect(prompt(page)).toHaveValue('')
  await expect(page.locator('.term-line', { hasText: ':~$' })).toHaveCount(0)

  // Another command still runs, and the step stays. One the Terminal does not know is no reason to say it worked.
  await run(page, 'nonsense')
  await expect(bubble(page)).toContainText(HELP)
  await expect(bubble(page)).not.toContainText(NUDGE)
  await run(page, 'about')
  await expect(page.locator('.term-line', { hasText: 'crafted by casablanca.' })).toBeVisible()
  await expect(bubble(page)).toContainText(`${NUDGE} ${HELP}`)

  await run(page, 'help')
  await expect(bubble(page)).toContainText(KEYS)
  await expect(bubble(page)).not.toContainText(NUDGE)
  await choice(page, 'next').click()
  await expect(bubble(page)).toContainText(JOIN)
  await run(page, 'join lab')
  await expect(bubble(page)).toContainText("nice, let's go!")
  await entering(page)
  expect(problems.console).toEqual([])
})

interface Moment { ms: number; value: string; locked: boolean; sunk: boolean; entering: boolean }

/** Watches the prompt and the join button every few milliseconds, from the next press on the page. */
const record = (page: Page) => page.evaluate(() => {
  const moments: Moment[] = []
  Object.assign(window, { moments })
  document.addEventListener('click', () => {
    const start = performance.now()
    const id = setInterval(() => {
      const input = document.querySelector<HTMLInputElement>('#terminal-cmd')
      const button = document.querySelector<HTMLButtonElement>('.enter-node-btn')
      const entering = Boolean(document.querySelector('.connection-sequence')) || !document.querySelector('.terminal-window:not(.is-dissolving)')
      moments.push({
        ms: performance.now() - start, value: input?.value ?? '', entering,
        locked: Boolean(input?.readOnly && button?.disabled), sunk: Boolean(button?.classList.contains('is-sunk')),
      })
      if (entering) clearInterval(id)
    }, 5)
  }, { once: true, capture: true })
})
const recorded = async (page: Page) => {
  const moments = () => page.evaluate(() => (window as unknown as { moments: Moment[] }).moments)
  await expect.poll(async () => (await moments()).at(-1)?.entering).toBe(true)
  return moments()
}

// By design 4.1 s with PIP's run to the button and 1.1 s without; the rest is for a busy machine.
for (const [who, limitMs, press] of [
  ["PIP, after 'enter the room',", 6000, (page: Page) => choice(page, 'enter the room').click()],
  ['the visitor', 2500, (page: Page) => page.locator('.enter-node-btn').click()],
] as const) {
  test(`${who} presses the join button: it sinks, the command types itself, and then it runs`, async ({ page }) => {
    await watch(page)
    await openTerminal(page)
    await expect(bubble(page)).toContainText(ASK)
    await record(page)
    await press(page)
    const moments = await recorded(page)
    const values = moments.map(m => m.value).filter((v, i, all) => v && v !== all[i - 1])
    expect(values.length).toBeGreaterThan(3)
    expect(values.every(v => 'join lab'.startsWith(v))).toBe(true)
    expect(values.at(-1)).toBe('join lab')
    // Sunk before the first letter; locked for as long as it types.
    const sunk = moments.findIndex(m => m.sunk)
    expect(sunk).toBeGreaterThanOrEqual(0)
    expect(sunk).toBeLessThan(moments.findIndex(m => m.value))
    expect(moments.filter(m => m.value && !m.entering).every(m => m.locked)).toBe(true)
    expect(moments.at(-1)!.ms).toBeLessThan(limitMs)
    await expect(page.locator('.term-line', { hasText: ':~$ join lab' })).toHaveCount(1)
  })
}

test('typed and entered by hand, join lab runs at once', async ({ page }) => {
  await watch(page)
  await openTerminal(page)
  await run(page, 'join lab')
  await expect(page.locator('.term-line', { hasText: ':~$ join lab' })).toHaveCount(1, { timeout: 500 })
})

test('reduced motion runs join lab without the show', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await watch(page)
  await page.goto('/')
  // Pressed again if the first press came before the page was listening.
  await expect(async () => {
    await page.keyboard.press('Enter')
    await expect(prompt(page)).toBeVisible({ timeout: 500 })
  }).toPass()
  await record(page)
  await page.locator('.enter-node-btn').click()
  const moments = await recorded(page)
  expect(moments.some(m => m.sunk || m.value)).toBe(false)
})

test('the greeting and the tour follow the language button', async ({ page }) => {
  await watch(page)
  await openTerminal(page)
  await expect(bubble(page)).toContainText(ASK)
  const vi = page.locator('.terminal-window .lang-btn', { hasText: 'vi' })
  await vi.click()
  await expect(bubble(page)).toContainText('chào, mình là PIP, người hướng dẫn. bạn muốn làm gì?')
  await expect(choice(page, 'vào phòng luôn')).toBeVisible()
  await choice(page, 'chỉ mình cách dùng').click()
  await expect(bubble(page)).toContainText('gõ help rồi nhấn enter nha.')
  await run(page, 'about')
  await expect(bubble(page)).toContainText('chạy được rồi đó, mình tiếp nha.')
  await run(page, 'help')
  await expect(bubble(page)).toContainText('tab để tự hoàn thành, mũi tên lên xuống để xem lại lệnh.')
  await choice(page, 'tiếp').click()
  await expect(bubble(page)).toContainText('giờ gõ join lab để vô phòng.')
  await run(page, 'join lab')
  await expect(bubble(page)).toContainText('giỏi lắm, vô thôi!')
})

test('a command typed without choosing hides the greeting until the next load', async ({ page }) => {
  await watch(page)
  await openTerminal(page)
  await expect(bubble(page)).toContainText(ASK)
  await run(page, 'about')
  await expect(page.getByText(ASK)).toHaveCount(0)
  await reloadTerminal(page)
  await expect(bubble(page)).toContainText(ASK)
})

test('muted, PIP does not greet', async ({ page }) => {
  await watch(page)
  await openTerminal(page)
  await run(page, 'pip settings mute')
  await reloadTerminal(page)
  await expect(page.locator('.pip-creature')).toBeVisible()
  // Longer than PIP ever takes to come in and speak.
  await page.waitForTimeout(5000)
  await expect(bubble(page)).toHaveCount(0)
})

test('the join lab button enters the room in the middle of the tour', async ({ page }) => {
  await watch(page)
  await openTerminal(page)
  await choice(page, 'show me around').click()
  await expect(bubble(page)).toContainText(HELP)
  await page.locator('.enter-node-btn').click()
  await expect(bubble(page)).toContainText("nice, let's go!")
  await entering(page)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the site asks to be opened on another device, and loads no more than that', async ({ page }) => {
    const loaded: string[] = []
    page.on('request', request => loaded.push(request.url()))
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Open softlab on another device' })).toBeVisible()
    await expect(page.locator('.terminal-shell, .terminal-intro')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    expect(loaded.filter(url => /public-|three|\.glb/.test(url))).toEqual([])
  })
})

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true })

  test('the tour points at the buttons instead of the keys', async ({ page }) => {
    await watch(page)
    await openTerminal(page)
    await choice(page, 'show me around').tap()
    await expect(bubble(page)).toContainText(HELP)
    await page.locator('.quick-commands').getByRole('button', { name: 'help', exact: true }).tap()
    await expect(bubble(page)).toContainText('tap the buttons below.')
    await expect(bubble(page)).not.toContainText('arrows')
    await choice(page, 'next').tap()
    await expect(bubble(page)).toContainText(JOIN)
  })
})
