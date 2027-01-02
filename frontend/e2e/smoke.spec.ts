import { expect, test, type Page } from '@playwright/test'
import { COMES_APART, INTERACTIVE_LIST, LOOK_AT, NO_POPUP, OBJECT_PANELS, STAYS_PUT, ZOOM_TO } from '../src/room3d/lab/interactions'
import { MODEL_CREDITS } from '../src/room3d/scene/props/modelCredits'
import { OWNER_LINKS } from '../src/shared/config/owner'
import { openTerminal, reloadTerminal, run, watch } from './helpers'

// One pass through the product: the Terminal and PIP, 'join lab', the 3D room and objects whose model replaced their
// stand-in, the popups, and Vision Studio with a camera. Positions are screen points at 1440×900 found by scanning the room once;
// the camera's home view is fixed.
const SNAKE_PLANT = { x: 880, y: 420 }
const BENCH_LAMP = { x: 752, y: 480 }
const ROBOT_ARM = { x: 784, y: 444 }
const MAIN_DISPLAY = { x: 592, y: 360 }

/** Presses an object's keyboard button, which does what a click on it in the room does. */
const press = (page: Page, object: string) => page.getByRole('button', { name: new RegExp(`^${object} —`) }).dispatchEvent('click')

/** The popup of an object: one tab, named after it. */
async function expectPopup(page: Page, object: string) {
  const popup = page.getByRole('dialog', { name: object, exact: true })
  await expect(popup).toBeVisible()
  await expect(popup.locator('#popup-title')).toHaveText(object)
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

/** 80 seconds of silence: empty MPEG frames of 26 ms, 128 kbit/s at 44.1 kHz. */
function silentMp3() {
  const frame = Buffer.alloc(417)
  frame.set([0xff, 0xfb, 0x90, 0x64])
  return Buffer.concat(Array.from({ length: 3070 }, () => frame))
}

/** Stands in for Spotify's player: it says when it plays and pauses, and pauses when told to, as the real one does. */
const SPOTIFY = `<button>Play</button><script>
  const say = isPaused => parent.postMessage({ type: 'playback_update', payload: { isPaused } }, '*')
  document.querySelector('button').onclick = () => say(false)
  onmessage = e => { if (e.data.command === 'pause') { document.body.dataset.paused = 'yes'; say(true) } }
</script>`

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
  for (const [command, answer] of [['pip help all', 'pip settings mute'], ['pip mute', 'PIP dialogue · off'], ['pip play dance', 'That one is in the lab']]) {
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

// The room is walked through in three tests, each in a room of its own: under software WebGL every frame takes
// seconds, and the whole walk (about four minutes on an M1) is more than one test's three minutes.
test('join lab opens the room, and objects drawn by their models take hover and click', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)

  // A pinch (a wheel with ctrlKey) zooms the room and never the page, over the canvas and over a button.
  const pinch = (selector: string) => page.locator(selector).evaluate(el => {
    const event = new WheelEvent('wheel', { deltaY: -12, ctrlKey: true, bubbles: true, cancelable: true })
    el.dispatchEvent(event)
    return event.defaultPrevented
  })
  const zoomed = page.locator('.zoom-readout')
  await expect(zoomed).toHaveText('100%')
  expect(await pinch('.scene-viewport canvas')).toBe(true)
  await expect(zoomed).toHaveText('113%')
  expect(await pinch('.hud-terminal-btn')).toBe(true)
  await expect(zoomed).toHaveText('127%')
  await page.getByRole('button', { name: 'Reset camera' }).click()
  await expect(zoomed).toHaveText('100%')

  // Both stand-ins are hidden once their .glb loads; the pointer must find the model, not a hidden box.
  await hover(page, SNAKE_PLANT, 'Snake Plant')
  await hover(page, BENCH_LAMP, 'Bench Lamp')
  await hover(page, ROBOT_ARM, 'Robotic Arm')
  // A click takes the arm out of the room; Escape puts it back.
  const dialogs = page.getByRole('dialog')
  await page.locator('.scene-viewport canvas').evaluate(canvas => { canvas.dataset.kept = 'yes' })
  await page.mouse.click(ROBOT_ARM.x, ROBOT_ARM.y)
  await expect(page.getByRole('region', { name: 'Robotic Arm', exact: true })).toBeVisible()
  await expect(dialogs).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  // The objects are where they were. The display is still being made, and its popup says so; the button under the top bar closes it, and so does a click outside.
  await hover(page, MAIN_DISPLAY, 'Main Display')
  await page.mouse.click(MAIN_DISPLAY.x, MAIN_DISPLAY.y)
  const display = await expectPopup(page, 'Main Display')
  await expect(display.getByRole('heading', { name: 'Still crafting!' })).toBeVisible()
  await expect(display.getByRole('img', { name: 'PIP in a yellow hard hat, holding a wrench' })).toBeVisible()
  await expect(display.locator('.corner-pip')).toHaveCount(0)
  expect((await display.boundingBox())!.width).toBe(900)
  await display.getByRole('button', { name: 'Close' }).click()
  await expect(dialogs).toHaveCount(0)
  await press(page, 'Main Display')
  await expectPopup(page, 'Main Display')
  await page.mouse.click(8, 450)
  await expect(dialogs).toHaveCount(0)

  // Every other object opens its popup, but the door, which leads out, those that come out of the room, and those that act on the spot. Music plays on.
  const music = page.locator('.hud-sound-btn')
  // One button for every sound in the room: off, and on again.
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  await music.click()
  await expect(music).toHaveAttribute('aria-pressed', 'false')
  await expect(music).toHaveAccessibleName('Turn the room’s sound on')
  await music.click()
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  const asked: string[] = []
  await page.route('https://open.spotify.com/**', route => {
    asked.push(route.request().url())
    return route.fulfill({ contentType: 'text/html', body: SPOTIFY })
  })
  await press(page, 'Vinyl Turntable')
  const deck = page.getByRole('region', { name: 'Vinyl Turntable', exact: true })
  await expect(deck.getByText('Add music to listen')).toBeVisible()
  await deck.getByLabel('Choose mp3 files from device').setInputFiles([
    { name: 'Nujabes - Feather.mp3', mimeType: 'audio/mpeg', buffer: silentMp3() },
    { name: 'rec_0042.mp3', mimeType: 'audio/mpeg', buffer: silentMp3() },
  ])
  // The playlist starts folded, out of reach.
  const fold = deck.locator('.turntable-fold')
  const playlist = deck.getByRole('button', { name: 'Playlist (2)' })
  await expect(playlist).toHaveAttribute('aria-expanded', 'false')
  await expect(fold).toHaveCSS('height', '0px')
  await expect(fold).toHaveJSProperty('inert', true)
  await playlist.click()
  await expect(fold).toHaveJSProperty('inert', false)
  await expect(deck.locator('.turntable-group-name')).toHaveText(['Nujabes', 'Unknown artist'])
  await deck.getByRole('button', { name: 'Edit rec 0042' }).click()
  await deck.getByLabel('Artist', { exact: true }).fill('Bonobo')
  await deck.getByLabel('Artist', { exact: true }).press('Enter')
  await expect(deck.locator('.turntable-group-name')).toHaveText(['Bonobo', 'Nujabes'])
  // Spotify has a card on the left, clear of the panel. Nothing is asked of Spotify until the visitor opens it.
  const card = page.getByRole('complementary', { name: 'Spotify' })
  await expect(card).toContainText('I often listen to this artist while I work.')
  const [left, middle] = [(await card.boundingBox())!, (await deck.boundingBox())!]
  expect(left.x + left.width).toBeLessThan(middle.x)
  await expect(card.locator('iframe')).toHaveCount(0)
  expect(asked).toHaveLength(0)
  await card.getByRole('button', { name: 'Open Spotify' }).click()
  await expect.poll(() => asked.length).toBe(1)
  const spotify = card.frameLocator('iframe')
  await deck.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(deck.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await spotify.getByRole('button', { name: 'Play' }).click()
  await expect(deck.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await deck.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(spotify.locator('body')).toHaveAttribute('data-paused', 'yes')
  await deck.getByRole('button', { name: 'Pause', exact: true }).click()
  // On a narrow screen it is a button, and loads once that is pressed.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(card).toHaveCount(0)
  await expect(page.locator('iframe')).toHaveCount(0)
  await deck.getByRole('button', { name: 'Spotify' }).click()
  await expect(page.locator('iframe')).toBeVisible()
  await expect(playlist).toHaveAttribute('aria-expanded', 'false')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.lab.view-room')).toBeVisible()
  for (const { id, name } of INTERACTIVE_LIST) {
    if (id === 'lab-door' || LOOK_AT.has(id) || ZOOM_TO.has(id)) continue
    await press(page, name.en)
    if (NO_POPUP.has(id)) {
      await expect(page.locator('.room-action-toast')).toContainText({ 'office-chair': 'Office chair', 'window-blind': 'Window blind', 'desk-drawer': 'Desk drawer' }[id as string]!)
      await expect(dialogs).toHaveCount(0)
      continue
    }
    const popup = await expectPopup(page, OBJECT_PANELS[id] === 'lights' ? 'Lights' : name.en)
    if (OBJECT_PANELS[id] === 'lights') {
      await expect(popup.getByRole('listitem')).toHaveCount(3)
      await expect(popup.locator('li[aria-current]')).toHaveCount(1)
      await expect(popup.locator('li[aria-current]')).toContainText(name.en)
    }
    if (OBJECT_PANELS[id] === 'pip') await expect(popup.getByLabel('Message to PIP')).toBeVisible()
    else if (OBJECT_PANELS[id]) await expect(popup.locator('.popup-page')).not.toBeEmpty()
    else await expect(popup.getByRole('heading', { name: 'Still crafting!' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialogs).toHaveCount(0)
  }
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  await music.dispatchEvent('click')
  await expect(music).toHaveAttribute('aria-pressed', 'false')

  // All in one browser tab, and in the canvas the room began with.
  expect(page.context().pages()).toHaveLength(1)
  await expect(page.locator('.scene-viewport canvas')).toHaveAttribute('data-kept', 'yes')

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})

test('the circuit bench: wired by mouse, switched on, passed, and there again after a reload', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  await press(page, 'PCB & Breadboard')
  const bench = page.locator('.circuit')
  await bench.getByRole('button', { name: 'Skip' }).click()
  await expect(bench.getByRole('heading', { name: "Making the robot's brain" })).toBeVisible()
  await bench.getByRole('button', { name: 'On my own' }).click()
  // Places on the drawing (lab/circuit/layout.ts), as a hand would find them.
  const at = (x: number, y: number) => bench.locator('.cb-svg').evaluate((svg, [px, py]) => {
    const { x: left, y: top } = new DOMPoint(px, py).matrixTransform((svg as SVGSVGElement).getScreenCTM()!)
    return [left, top] as const
  }, [x, y])
  const top = 104, topMinus = 132, bottom = 508, bottomMinus = 536, header = 216
  const column = (n: number) => 296 + (n - 1) * 20
  const wire = async (from: readonly [number, number], to: readonly [number, number]) => {
    await page.mouse.move(...await at(...from))
    await page.mouse.down()
    await page.mouse.move(...await at(...to), { steps: 5 })
    await page.mouse.up()
  }
  await wire([header, 134], [column(1), top])
  await wire([header, 166], [column(1), topMinus])
  await wire([column(2), top], [header, 250])
  await wire([column(2), topMinus], [header, 310])
  await bench.getByRole('button', { name: 'Power OFF' }).click()
  await expect(bench.locator('.cb-log')).toContainText('The bottom rail reads 0.0 V.')
  await bench.getByRole('button', { name: 'Power ON' }).click()
  await wire([column(30), top], [column(30), bottom])
  await wire([column(30), topMinus], [column(30), bottomMinus])
  await bench.getByRole('button', { name: 'Power OFF' }).click()
  await expect(bench.locator('.cb-log')).toContainText('Circuit passed')
  await bench.getByRole('button', { name: 'Next circuit' }).click()
  await expect(bench.locator('.cb-circuit-tab.is-current')).toContainText('Light the eyes')
  // The first Esc puts down what is in hand; the next one closes the bench.
  await bench.getByRole('button', { name: 'LED' }).click()
  await page.keyboard.press('Escape')
  await expect(bench).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bench).toHaveCount(0)

  await reloadTerminal(page)
  await run(page, 'join lab')
  await expect(page.locator('.lab.view-room.is-visible')).toBeVisible({ timeout: 60_000 })
  await press(page, 'PCB & Breadboard')
  await expect(bench.locator('.cb-circuit-tab.is-passed')).toHaveCount(1)

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})

test('the visitor’s own robot: one part out of each drawer, the arm builds it, it gets a name and is there after a reload', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  // With nothing built yet, the robot's place leads to the first drawer.
  await press(page, 'Your Robot')
  const panel = page.locator('.object-view.is-robot')
  for (const [slot, part] of [['Head', 'Screen face'], ['Body', 'Hatch box'], ['Wheels', 'Tracks'], ['Arms', 'Grippers']]) {
    await expect(panel.getByRole('heading')).toHaveText(`Build a robot · ${slot}`)
    await panel.getByRole('button', { name: part, exact: true }).click()
    await expect(panel.getByRole('button', { name: part, exact: true })).toHaveAttribute('aria-pressed', 'true')
    if (slot !== 'Arms') await panel.getByRole('button', { name: 'Next drawer' }).click()
  }
  await panel.getByRole('button', { name: 'Build it' }).click()
  await expect(panel.getByRole('status')).toContainText('The arm is fitting: wheels (1/4)')
  await panel.getByRole('button', { name: 'Skip' }).click()
  await panel.getByLabel('What is its name?').fill('Bolt')
  await page.keyboard.press('Enter')
  await expect(panel.getByRole('heading')).toHaveText('Bolt')
  // Bare metal: it goes to the spray booth first. The gun is dead until the glass is down.
  await panel.getByRole('button', { name: 'To the spray booth' }).click()
  const booth = page.getByRole('dialog', { name: 'Spray booth · Bolt' })
  await booth.getByRole('button', { name: 'Close the glass, fan on' }).click({ timeout: 60_000 })
  const dry = booth.getByRole('button', { name: 'Done, dry it' })
  await booth.getByRole('button', { name: 'Teal' }).click()
  const stage = booth.getByRole('application')
  await expect(async () => {
    await stage.focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.down(' ')
    await page.waitForTimeout(400)
    await page.keyboard.up(' ')
    await expect(dry).toBeEnabled({ timeout: 500 })
  }).toPass({ timeout: 60_000 })
  await booth.getByRole('button', { name: 'Take apart' }).click()
  await expect(booth.getByRole('button', { name: 'Put together' })).toBeVisible()
  // Escape leaves the booth, not the robot, and the paint is still there when one comes back.
  await page.keyboard.press('Escape')
  await expect(booth).toHaveCount(0)
  await panel.getByRole('button', { name: 'To the spray booth' }).click()
  await booth.getByRole('button', { name: 'Close the glass, fan on' }).click({ timeout: 60_000 })
  await dry.click({ timeout: 60_000 })
  await booth.getByRole('button', { name: 'Pull all of it off' }).click({ timeout: 60_000 })
  await booth.getByRole('button', { name: 'Back to the bench' }).click({ timeout: 60_000 })
  // It stands there without a brain: that is made on the circuit bench first.
  await expect(panel.getByText('No brain yet. Its circuits: 0 of 5.')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Fit the brain' })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Make its brain' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // All five circuits passed: the brain is ready, and goes in last of all.
  await page.evaluate(() => localStorage.setItem('softlab.circuit', JSON.stringify({ version: 1, passed: ['power', 'eyes', 'wheels', 'arms', 'sense'] })))
  await reloadTerminal(page)
  await run(page, 'join lab')
  await expect(page.locator('.lab.view-room.is-visible')).toBeVisible({ timeout: 60_000 })
  await press(page, 'Your Robot')
  await expect(panel.getByRole('heading')).toHaveText('Bolt')
  await panel.getByRole('button', { name: 'Fit the brain' }).click()
  await expect(panel.getByRole('heading')).toHaveText('Fitting the brain')
  await panel.getByRole('button', { name: 'Skip' }).click()
  await expect(panel.getByText('Brain wired: 5 of 5')).toBeVisible()
  // Built anew only once that is said twice; then the drawers are full again.
  await panel.getByRole('button', { name: 'Rebuild' }).click()
  await panel.getByRole('button', { name: 'Keep it' }).click()
  await panel.getByRole('button', { name: 'Rebuild' }).click()
  await panel.getByRole('button', { name: 'Take it apart' }).click()
  await expect(panel.getByRole('heading')).toHaveText('Build a robot · Head')
  await expect(panel.locator('[aria-pressed="true"]')).toHaveCount(0)
  expect(problems.console).toEqual([])
  expect(problems.failed).toEqual([])
})

test('the MacBook is PIP’s app: PIP in 3D answers in its box, does what it is told, and opens books and the game', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  const open = async () => {
    await press(page, 'MacBook & PIP')
    const popup = await expectPopup(page, 'MacBook & PIP')
    await expect(popup.locator('.pip-stage canvas')).toBeVisible()
    return popup
  }
  let app = await open()
  const message = app.getByLabel('Message to PIP')
  const says = app.locator('.pip-chat-says')
  await expect(message).toBeFocused()
  // One of the things to ask: what is in the room, PIP knows by heart.
  await app.getByRole('button', { name: 'Who is casablanca.?' }).click()
  await expect(says.getByRole('status')).toContainText('Mac Studio')
  await message.fill('What is an embedding?')
  await message.press('Enter')
  await expect(says.getByRole('button', { name: 'Open the book' })).toBeVisible()
  await expect(says.getByRole('status')).toContainText('embedding')
  await expect(message).toHaveValue('')
  // Told it got a question wrong, it asks what was meant, and knows it from then on.
  await message.fill('where do I leave a message')
  await message.press('Enter')
  await says.getByRole('button', { name: 'Not quite' }).click()
  await says.getByRole('button', { name: 'Guestbook', exact: true }).click()
  await expect(says.getByRole('status')).toContainText('The guestbook:')
  await message.fill('where do I leave a message please')
  await message.press('Enter')
  await expect(says.getByRole('button', { name: 'That’s it' })).toBeVisible()
  await expect(says.getByRole('status')).toContainText('The guestbook:')
  await app.getByText('What you taught PIP').click()
  await app.getByRole('button', { name: /^Forget/ }).click()
  await expect(app.getByText('Nothing yet.')).toBeVisible()
  await app.getByText('Have PIP do a move').click()
  await app.getByRole('button', { name: 'full backward flip' }).click()
  await expect(says.getByRole('status')).toHaveText('Watch this!')
  // Asleep until it is called, or spoken to.
  const awake = app.getByRole('switch', { name: 'PIP is awake' })
  await awake.click()
  await expect(awake).not.toBeChecked()
  await expect(app.getByRole('button', { name: 'Wake PIP', exact: true })).toBeVisible()
  await message.fill('hello')
  await message.press('Enter')
  await expect(awake).toBeChecked()
  await app.getByRole('group', { name: 'Open a book' }).getByRole('button', { name: 'Python' }).click()
  await expect(page.locator('.pip-app')).toHaveCount(0)
  await expect(page.locator('.book3d').first()).toBeVisible()
  // Open one lesson so it counts as read, then review it with PIP.
  await page.locator('.book-page:not(.is-copy) .book-contents').first().getByRole('list').getByRole('button').first().click()
  await expect(page.locator(':focus')).toHaveAttribute('data-flow-title', '2')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()

  app = await open()
  await app.getByRole('button', { name: 'Review with PIP' }).click()
  const quiz = app.getByRole('region', { name: 'Review with PIP' })
  await expect(quiz).toBeVisible()
  await expect(quiz.locator('.pip-quiz-question')).toBeFocused()
  await page.keyboard.press('1')
  await expect(quiz.locator('.pip-quiz-why')).toBeVisible()
  await expect(quiz.getByRole('button', { name: 'Open lesson' })).toBeVisible()
  await quiz.getByRole('button', { name: 'Leave' }).click()
  await expect(quiz).toHaveCount(0)

  await app.getByRole('button', { name: 'Rock-paper-scissors with PIP' }).click()
  // The game is a popup of its own, with nothing of Vision Studio in it.
  const game = page.getByRole('dialog', { name: /^(Rock-paper-scissors with PIP|Play “PIP says”)$/ })
  await expect(game.locator('.pip-stage canvas')).toBeVisible()
  await expect(page.locator('.vision-mode')).toHaveCount(0)
  await expect(game.getByRole('button', { name: /fullscreen|close game/i })).toHaveCount(0)
  await game.getByRole('button', { name: 'Start camera' }).click()
  await expect.poll(() => game.locator('.rps-you-view > canvas').evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3])).toBe(255)
  await game.getByRole('button', { name: 'Start round' }).click()
  await page.keyboard.press('1')
  await expect(game.locator('.rps-sign-chip', { hasText: 'You: Rock' })).toBeVisible()
  // The other game, in the same popup and on the same camera: the first call is never a trick.
  await game.getByRole('button', { name: 'PIP says', exact: true }).click()
  await game.getByRole('button', { name: 'Start', exact: true }).click()
  const call = game.locator('.rps-call')
  await expect(call).toContainText('PIP says:')
  const key = { 'make a fist': '1', 'open your hand': '2', 'two fingers up': '3', 'thumbs up': '4' }[/PIP says: (.+)!/.exec(await call.innerText())![1]]!
  await page.keyboard.press(key)
  await expect(call).toContainText('Right! +1')
  await expect(game.getByRole('button', { name: 'Stop camera' })).toBeVisible()
  await game.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(game).toHaveCount(0)
  await expect(page.locator('.lab.view-room')).toBeVisible()
  expect(problems.console).toEqual([])
})

test('pip read opens the book at the lesson asked for, and a window of another size keeps it there', async ({ page }) => {
  await openTerminal(page)
  await run(page, 'pip read cv 40')
  const title = page.locator('.book-page:not(.is-copy) .book-lesson h2:not([aria-hidden])')
  await expect(title.filter({ hasText: 'Cứu ảnh' }).first()).toBeInViewport({ timeout: 30_000 })
  await page.setViewportSize({ width: 1180, height: 760 })
  await expect(title.filter({ hasText: 'Cứu ảnh' }).first()).toBeInViewport()
})

test('a study session with PIP: the clock and a book on a yes, three questions over the open book once time is up, then today’s page', async ({ page }) => {
  const problems = await watch(page)
  // The visit can be moved on to the end of the session.
  await page.addInitScript(() => {
    const now = Date.now.bind(Date)
    const shifted = window as unknown as { later: number }
    shifted.later = 0
    Date.now = () => now() + shifted.later
  })
  await openTerminal(page)
  await run(page, 'join lab')
  await expect(page.locator('.lab.view-room.is-visible')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: /^MacBook & PIP —/ }).first().dispatchEvent('click')
  const message = page.locator('.pip-composer textarea')
  await message.fill('study with me for 25 minutes')
  await message.press('Enter')
  await expect(page.locator('.pip-chat-says')).toContainText('25 minutes')
  // A bare yes takes up what PIP has just offered.
  await message.fill('sure')
  await message.press('Enter')
  await expect(page.locator('.book3d').first()).toBeVisible({ timeout: 15_000 })

  await page.evaluate(() => { (window as unknown as { later: number }).later = 25 * 60_000 + 1000 })
  // The book is a modal window: PIP asks from inside it, or its buttons could not be pressed.
  await page.locator('.pip-peek').getByRole('button', { name: 'Ask me' }).click()
  const quiz = page.getByRole('region', { name: 'Review with PIP' })
  for (let n = 1; n <= 3; n++) {
    await expect(quiz.locator('.pip-quiz-meta')).toContainText(`Python · Lesson 1 · ${n}/3`)
    await page.keyboard.press('1')
    await expect(quiz.locator('.pip-quiz-why')).toBeVisible()
    await quiz.getByRole('button', { name: /^(Next|Finish)$/ }).click()
  }
  await quiz.getByRole('button', { name: 'Open the notebook' }).click()
  await expect(page.locator('.notebook [data-write="day"]')).toBeFocused({ timeout: 15_000 })
  expect(problems).toEqual({ console: [], failed: [] })
})

test('PIP stands in the corner of every popup with something in it, once, and goes back to the room as it closes', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  const pip = page.locator('.corner-pip')
  for (const object of ['Flip Clock', 'Mac Studio', 'Porsche 911', 'Electric Guitar', 'Study Notebook', 'Desk Lamp']) {
    await press(page, object)
    await expect(pip, object).toHaveCount(1)
    await expect(pip.locator('svg')).toBeInViewport()
    await expect(pip.getByRole('status'), object).not.toBeEmpty()
    await page.keyboard.press('Escape')
    await expect(pip, object).toHaveCount(0)
    await expect(page.locator('.lab.view-room')).toBeVisible()
  }
  // From the shelf into a book and back, it is there all along.
  await press(page, 'Bookshelf')
  await expect(pip).toHaveCount(1)
  await page.getByRole('button', { name: 'Open Python' }).press('Enter')
  await expect(page.getByRole('region', { name: 'Python', exact: true })).toBeVisible()
  await expect(pip).toHaveCount(1)
  // PIP's own app has PIP itself.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Python', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  await press(page, 'MacBook & PIP')
  await expect(page.locator('.pip-stage canvas')).toBeVisible()
  await expect(pip).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  // In the popup of what is still being made PIP is at work instead; back in the room, it has a word about it.
  await press(page, 'Soldering Station')
  await expect(page.locator('.crafting').getByRole('status')).not.toBeEmpty()
  await expect(pip).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.pip-3d-bubble')).toContainText('Soldering Station')
  expect(problems.console).toEqual([])
})

test('what comes out of the room turns under the hand, and the car and the arm come apart', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  const dialogs = page.getByRole('dialog')
  await page.locator('.scene-viewport canvas').evaluate(canvas => { canvas.dataset.kept = 'yes' })

  // The Porsche and the plant are just to look at: they come out of the room, with their name and a way back, and all but two turn under the hand.
  for (const [name, leave] of [['Porsche 911', 'button'], ['Robotic Arm', 'button'], ['Coffee', 'button'], ['Vinyl Turntable', 'button'], ['SoftLab Glass Board', 'button'], ['Snake Plant', 'Escape']] as const) {
    await press(page, name)
    await expect(page.locator('.lab.view-focused')).toBeVisible()
    const label = page.getByRole('region', { name, exact: true })
    await expect(label.getByRole('heading', { level: 2 })).toHaveText(name)
    const picture = () => page.locator('.scene-viewport canvas:not(.room-behind)').evaluate(c => (c as HTMLCanvasElement).toDataURL())
    const { id } = INTERACTIVE_LIST.find(meta => meta.name.en === name)!
    const before = await picture()
    await page.mouse.move(600, 400)
    await page.mouse.down()
    await page.mouse.move(760, 430, { steps: 3 })
    await page.mouse.up()
    // The board is there to be read and the turntable to play: neither turns.
    if (STAYS_PUT.has(id)) expect(await picture()).toBe(before)
    else await expect.poll(async () => (await picture()) === before).toBe(false)
    await expect(dialogs).toHaveCount(0)
    // The car and the arm come apart, say which piece is tapped, and go back together; the others stay whole.
    await expect(label.getByRole('button', { name: 'Take apart' })).toHaveCount(COMES_APART.has(id) ? 1 : 0)
    if (COMES_APART.has(id)) {
      await label.getByRole('button', { name: 'Take apart' }).click()
      await expect(label.getByRole('status')).toHaveText('Point at a piece')
      await expect(async () => {
        for (const [x, y] of [[720, 420], [650, 400], [790, 420], [720, 340], [600, 460], [720, 500]]) {
          await page.mouse.click(x, y)
          await page.waitForTimeout(400)
          if ((await label.getByRole('status').textContent()) !== 'Point at a piece') return
        }
        throw new Error('no piece under the pointer')
      }).toPass()
      await label.getByRole('button', { name: 'Put together' }).click()
      await expect(label.getByRole('status')).toHaveText('Drag to turn')
    }
    if (leave === 'button') await page.getByRole('button', { name: 'Close', exact: true }).click()
    else await page.keyboard.press('Escape')
    await expect(page.locator('.lab.view-room')).toBeVisible()
    await expect(label).toHaveCount(0)
  }

  // All in one browser tab, and in the canvas the room began with.
  expect(page.context().pages()).toHaveLength(1)
  await expect(page.locator('.scene-viewport canvas')).toHaveAttribute('data-kept', 'yes')

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})

test('the Mac Studio: cables at the back, the CV card at the front, and a button that turns on the screen or puts the room to sleep', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  await press(page, 'Mac Studio')
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  const mac = page.getByRole('region', { name: 'Mac Studio', exact: true })
  const status = mac.locator('.object-view-status')
  // What PIP says of it, from the corner.
  const pip = page.locator('.corner-pip').getByRole('status')
  await expect(pip).not.toBeEmpty()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // The card: nothing to download while the site has no such file, and then the file.
  const card = mac.getByRole('button', { name: 'CV', exact: true })
  await page.route('**/cv.pdf', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await card.click()
  await expect(status).toContainText('The card is empty')
  await expect(pip).toContainText('casablanca.')
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'false')
  await page.unroute('**/cv.pdf')
  await page.route('**/cv.pdf', route => route.fulfill({ contentType: 'application/pdf', headers: { 'content-disposition': 'attachment' }, body: '%PDF-1.4' }))
  const download = page.waitForEvent('download')
  await card.click()
  expect((await download).suggestedFilename()).toBe('cv.pdf')

  // Turned round by the button, and by hand: the panel follows the side that is seen.
  await mac.getByRole('button', { name: 'Turn to the back' }).click()
  await expect(card).toHaveCount(0)
  // Each link opens in a tab of its own, and the room is never loaded again.
  await page.evaluate(() => { document.body.dataset.kept = 'yes' })
  await page.context().route(/github\.com|linkedin\.com|mail\.google\.com/, route => route.fulfill({ contentType: 'text/html', body: 'elsewhere' }))
  for (const [name, link, host] of [['GitHub', OWNER_LINKS.github, 'github.com'], ['LinkedIn', OWNER_LINKS.linkedin, 'linkedin.com'], ['Email', OWNER_LINKS.email, 'mail.google.com']]) {
    const plug = mac.getByRole('button', { name, exact: true })
    const opened = link ? page.waitForEvent('popup') : null
    await plug.click()
    await expect(plug).toHaveAttribute('aria-pressed', 'true')
    if (opened) {
      const tab = await opened
      await expect.poll(() => tab.url()).toContain(host)
      await tab.close()
    } else await expect(status).toContainText(`has not put a ${name} link`)
  }
  await expect(page.locator('body')).toHaveAttribute('data-kept', 'yes')
  await page.mouse.move(400, 300)
  await page.mouse.down()
  await page.mouse.move(710, 300, { steps: 6 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(card).toBeVisible()
  await mac.getByRole('button', { name: 'Turn to the back' }).click()

  // The big display is black, with nothing on it, until the Mac Studio is on.
  const display = page.locator('.monitor-surface .monitor-os')
  await expect(display).toHaveClass(/is-off/)
  await expect(display).toBeEmpty()
  // Whatever the time of day does to the light.
  await expect(display).toHaveCSS('background-color', 'rgb(5, 5, 5)')
  // Without its power cord the button does nothing; with it, a short press: the screen.
  const power = mac.getByRole('button', { name: 'Power', exact: true })
  await power.click()
  await expect(status).toContainText('plug the power cord in first')
  await expect(pip).not.toBeEmpty()
  await mac.getByRole('button', { name: 'Power cord' }).click()
  await expect(status).toContainText('It has power')
  await power.click()
  await expect(status).toContainText('screen is on')
  await mac.getByRole('button', { name: 'See the screen' }).click()
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await expect(page.locator('.monitor-surface .vision-screen')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // Held two seconds: the whole room sleeps, and goes on sleeping with the Mac Studio put back.
  await press(page, 'Mac Studio')
  await mac.getByRole('button', { name: 'Turn to the back' }).click()
  await power.focus()
  await page.keyboard.down('Enter')
  await expect(page.locator('.lab[data-asleep]')).toHaveCount(1)
  await page.keyboard.up('Enter')
  await expect(status).toContainText('The room is asleep')
  await expect(pip).toContainText(/yawn/i)
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  await expect(page.locator('.room-action-toast')).toContainText('wakes it')
  await expect(display).toBeEmpty()
  await expect(page.locator('.lab[data-asleep]')).toHaveCount(1)
  // And a press wakes it, the screen still on.
  await press(page, 'Mac Studio')
  await mac.getByRole('button', { name: 'Turn to the back' }).click()
  await power.click()
  await expect(page.locator('.lab[data-asleep]')).toHaveCount(0)
  await expect(pip).toContainText(/stretch|dreaming|I’m up/)
  await expect(power).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  expect(problems.console).toEqual([])
  expect(problems.failed).toEqual([])
})

test('a typing lesson: the keyboard comes out of the room, its keys follow the visitor’s, and no shortcut of the room hears them', async ({ page }) => {
  const problems = await watch(page)
  const sounds = new Set<string>()
  page.on('response', response => {
    const [, id] = /\/sounds\/switches\/(\w+)\/.*\.mp3$/.exec(new URL(response.url()).pathname) ?? []
    if (id && response.ok()) sounds.add(id)
  })
  await joinLab(page)
  await press(page, 'Keyboard')
  const lesson = page.getByRole('region', { name: 'Learn to type with ten fingers', exact: true })
  await expect(lesson).toBeVisible()
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Only the switch in use is fetched.
  await expect.poll(() => [...sounds]).toEqual(['alpaca'])

  // The first lesson starts with f, which the left index finger presses.
  const hint = lesson.locator('.typing-hint p')
  await expect(hint).toHaveText('Key F: left index finger')
  // A key held down is down on the drawn keyboard too, and comes up with it. Shift types nothing: nothing else changes there.
  const spot = (await lesson.locator('.typing-spot').boundingBox())!
  const clip = { x: spot.x + 0.11 * spot.width, y: spot.y + spot.height / 2 + 0.01 * spot.width, width: 40, height: 24 }
  await page.waitForTimeout(800)
  const up = await page.screenshot({ clip })
  const isUp = async () => (await page.screenshot({ clip })).equals(up)
  await page.keyboard.down('ShiftLeft')
  await expect.poll(isUp).toBe(false)
  await page.keyboard.up('ShiftLeft')
  await expect.poll(isUp).toBe(true)

  await page.keyboard.press('KeyQ')
  await expect(lesson.locator('.typing-text .is-wrong')).toHaveText('f')
  await expect(lesson.getByRole('region', { name: 'Results' })).toContainText('F 1 time')
  for (const key of ['KeyF', 'KeyF', 'KeyF', 'Space', 'KeyJ']) await page.keyboard.press(key)
  await expect(lesson.locator('.typing-text .is-missed')).toHaveText('f')
  await expect(lesson.locator('.typing-text .is-done')).toHaveCount(4)
  await expect(lesson.getByRole('region', { name: 'Results' })).toContainText('83%')

  // None of the keys gets out; the browser's own shortcuts do, and so does Escape.
  await page.evaluate(() => {
    const heard: string[] = []
    Object.assign(window, { heard })
    window.addEventListener('keydown', event => heard.push(event.key))
  })
  for (const key of ['1', 'ArrowLeft', '/', 'Space', 'Backspace']) await page.keyboard.press(key)
  expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual([])
  await expect(page.locator('.lab.view-focused')).toBeVisible()

  // Another switch goes in and is fetched; the next key is typed, not pressed on its button.
  await lesson.getByRole('button', { name: /^Cherry MX Blue/ }).click()
  await expect(lesson.getByRole('button', { name: /^Cherry MX Blue/ })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => [...sounds]).toEqual(['alpaca', 'mxblue'])
  await page.keyboard.press('KeyJ')
  await expect(lesson.locator('.typing-text .is-missed')).toHaveText(['f', 'j'])

  // An input method caught at work: PIP asks to turn it off.
  const words = page.locator('.corner-pip-says')
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Process', bubbles: true, cancelable: true })))
  await expect(words).toContainText('Unikey')
  // Clicked, PIP in the corner says one more thing to know, and the lesson keeps the keyboard.
  const ask = page.getByRole('button', { name: 'Ask PIP how to use this' })
  await ask.click()
  await expect(words).toHaveClass(/is-on/)
  const first = await words.textContent()
  await ask.click()
  await expect(words).not.toHaveText(first!)
  await expect(lesson.locator('.typing-text .is-done, .typing-text .is-missed')).toHaveCount(6)
  await page.keyboard.press('KeyJ')
  await expect(lesson.locator('.typing-text .is-done, .typing-text .is-missed')).toHaveCount(7)

  // The list of lessons is the room's own. Escape closes it and nothing else; the arrows go through it.
  const lessons = lesson.getByRole('button', { name: /^Lesson: / })
  await lessons.click()
  const list = lesson.getByRole('listbox', { name: 'Lesson' })
  await expect(list.getByRole('option')).toHaveCount(21)
  await expect(list.getByRole('option', { selected: true })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(list.locator('[data-lesson="en-home-2"]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await lessons.click()
  await list.locator('[data-lesson="en-sentences-1"]').click()
  await expect(list).toHaveCount(0)
  await expect(hint).toHaveText('Key K: right middle finger, with Shift held by the left little finger')
  await page.keyboard.press('Shift+KeyK')
  await expect(hint).toHaveText('Key E: left middle finger')
  await lessons.click()
  await list.getByRole('group', { name: 'Short essays' }).getByRole('option').first().click()
  await expect(hint).toHaveText('Key R: left index finger, with Shift held by the right little finger')

  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  await expect(lesson).toHaveCount(0)
  // What was chosen is still there the next time.
  await press(page, 'Keyboard')
  await expect(lessons).toHaveText('A rainy morning at home')
  await expect(lesson.getByRole('button', { name: /^Cherry MX Blue/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.lab.view-room')).toBeVisible()
  expect(problems).toEqual({ console: [], failed: [] })
})

test('the guitar, the speakers, the clock, the lamps, the notebook and the bookshelf', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  const dialogs = page.getByRole('dialog')
  await page.locator('.scene-viewport canvas').evaluate(canvas => { canvas.dataset.kept = 'yes' })
  // Work at the clock puts the visitor's music on: there must be some.
  await press(page, 'Vinyl Turntable')
  const deck = page.getByRole('region', { name: 'Vinyl Turntable', exact: true })
  await deck.getByLabel('Choose mp3 files from device').setInputFiles([
    { name: 'Nujabes - Feather.mp3', mimeType: 'audio/mpeg', buffer: silentMp3() },
  ])
  await expect(deck.getByRole('button', { name: 'Playlist (1)' })).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // The guitar comes after the room is open. A click brings the camera up to it: its name and a close button, no popup, nothing held.
  await expect(page.getByRole('button', { name: /^Electric Guitar —/ })).toBeAttached({ timeout: 90_000 })
  await press(page, 'Electric Guitar')
  const guitar = page.getByRole('region', { name: 'Electric Guitar', exact: true })
  await expect(page.locator('.top-actions')).toHaveAttribute('inert', '')
  await expect(guitar.getByRole('heading')).toHaveText('Electric Guitar')
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await expect(page.locator('.room-behind')).toHaveCount(0)
  await expect(guitar.getByRole('button')).toHaveCount(0)
  await expect(dialogs).toHaveCount(0)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // The speakers come out side by side, with the volume of the music and nothing else.
  await press(page, 'Speakers')
  const speakers = page.getByRole('region', { name: 'Speakers', exact: true })
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await expect(page.locator('.room-behind')).toHaveCount(1)
  await expect(dialogs).toHaveCount(0)
  await expect(speakers.getByRole('button')).toHaveCount(0)
  await speakers.getByRole('slider', { name: 'Volume' }).fill('0.3')
  await expect(speakers.locator('output')).toHaveText('30%')
  expect(await page.evaluate(() => localStorage.getItem('softlab.room.volume.v1'))).toBe('0.3')
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // The clock: a small panel under it, no popup. Work puts music on and turns the bench lamp off, and runs on with the panel closed.
  await page.getByLabel('Lighting mode').selectOption('day')
  await page.getByLabel('Lighting mode').selectOption('night')
  await press(page, 'Flip Clock')
  const clock = page.getByRole('region', { name: 'Clock', exact: true })
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await expect(dialogs).toHaveCount(0)
  expect((await clock.boundingBox())!.width).toBeLessThanOrEqual(480)
  const count = clock.getByRole('timer')
  await clock.getByRole('button', { name: '50 min' }).click()
  await expect(count).toHaveText('50:00')
  await clock.getByRole('button', { name: '25 min' }).click()
  await clock.getByRole('button', { name: 'Start' }).click()
  await expect(count).toHaveText(/^24:\d\d$/)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.lab.view-room')).toBeVisible()
  await expect(page.locator('.pip-3d-bubble')).toContainText('I’ll watch the clock')
  // It put the music on.
  await press(page, 'Vinyl Turntable')
  await expect(deck.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.lab.view-room')).toBeVisible()
  // It turned the bench lamp off.
  await press(page, 'Bench Lamp')
  const lights = await expectPopup(page, 'Lights')
  const benchSwitch = lights.getByRole('switch', { name: 'Bench Lamp' })
  await expect(benchSwitch).not.toBeChecked()
  await page.keyboard.press('Escape')
  // Paused it stands still, and gives the room back; reset it is whole again.
  await press(page, 'Flip Clock')
  await clock.getByRole('button', { name: 'Pause' }).click()
  const paused = await count.textContent()
  expect(paused).toMatch(/^24:\d\d$/)
  await page.waitForTimeout(1500)
  await expect(count).toHaveText(paused!)
  await clock.getByRole('button', { name: 'Reset' }).click()
  await expect(count).toHaveText('25:00')
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // Each lamp has its brightness, seen in the room at once and kept.
  await press(page, 'Bench Lamp')
  await expect(benchSwitch).toBeChecked()
  const brightness = lights.getByRole('slider', { name: 'Bench Lamp brightness' })
  // How light the canvas is around the lamp.
  const glow = () => page.locator('.scene-viewport canvas').evaluate((source, { x, y }) => {
    const canvas = source as HTMLCanvasElement
    const { left, top, width } = canvas.getBoundingClientRect()
    const scale = canvas.width / width
    const copy = Object.assign(document.createElement('canvas'), { width: 60, height: 60 }).getContext('2d')!
    copy.drawImage(canvas, (x - left - 60) * scale, (y - top - 60) * scale, 120 * scale, 120 * scale, 0, 0, 60, 60)
    return copy.getImageData(0, 0, 60, 60).data.reduce((sum, value, i) => (i % 4 === 3 ? sum : sum + value), 0) / (60 * 60 * 3)
  }, BENCH_LAMP)
  // It fades: dark once two looks in a row agree, two seconds apart.
  await brightness.fill('0')
  let dark = Infinity
  await expect.poll(async () => {
    const before = dark
    dark = await glow()
    return Math.abs(dark - before)
  }, { intervals: [2000] }).toBeLessThan(0.2)
  await brightness.fill('100')
  await expect.poll(glow).toBeGreaterThan(dark + 3)
  await brightness.fill('35')
  await expect(lights.locator('li[aria-current]')).toContainText('35%')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('softlab.room.settings.v1')!).lighting.benchLampLevel)).toBe(0.35)
  await page.keyboard.press('Escape')

  // A task is added, ticked, and still there the next time.
  await press(page, 'Study Notebook')
  const notebook = page.getByRole('group', { name: 'Study Notebook', exact: true })
  const task = notebook.getByRole('checkbox', { name: 'Solder the servo board' })
  await expect(notebook.getByLabel('New task')).toBeFocused({ timeout: 15_000 })
  await page.keyboard.type('Solder the servo board')
  await page.keyboard.press('Enter')
  await task.check()
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  await press(page, 'Study Notebook')
  await expect(task).toBeChecked({ timeout: 15_000 })
  // The page after it is today's, and keeps what is written there.
  await notebook.getByRole('button', { name: 'Today’s page' }).click()
  const learned = notebook.getByRole('textbox', { name: /^What I learned today/ })
  await expect(learned).toBeFocused({ timeout: 15_000 })
  await page.keyboard.type('Ohm’s law')
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()
  expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('softlab.room.study.v1')!)))).toEqual(['Ohm’s law'])

  // The bookcase comes out of the room and stands still, its name under it with a way back; three books are on it.
  await press(page, 'Bookshelf')
  const bookshelf = page.getByRole('region', { name: 'Bookshelf', exact: true })
  await expect(page.locator('.lab.view-focused')).toBeVisible()
  await expect(dialogs).toHaveCount(0)
  await expect(bookshelf.getByRole('button', { name: /^Open / })).toHaveCount(3)
  // AI20K, on the left, pressed on the shelf itself: found with the pointer, which names it.
  const canvas = page.locator('.scene-viewport canvas:not(.room-behind)')
  await expect(async () => {
    const { x, y, width, height } = (await canvas.boundingBox())!
    await page.mouse.move(x + width * 0.28, y + height * 0.5)
    await expect(bookshelf.getByText('AI20K · AI, day by day', { exact: true })).toBeVisible({ timeout: 1500 })
    await page.mouse.down()
    await page.mouse.up()
  }).toPass()
  // It opens beside the shelf: its contents, and the days, a page at a time.
  const book = page.getByRole('region', { name: 'AI20K', exact: true })
  await expect(book).toBeVisible()
  await expect(book.locator('.book-cover')).toHaveCount(0)
  const contents = book.locator('.book-page:not(.is-copy) .book-contents')
  await expect(contents).toBeVisible()
  // Its lines answer all the way down the page: the last in sight is pressed where it is drawn, then the first.
  const lines = contents.first().getByRole('list').getByRole('button')
  const paper = (await book.locator('.book-page:not(.is-copy)').filter({ has: page.locator('.book-contents') }).first().boundingBox())!
  const low = await lines.evaluateAll((all, end) => all.findLastIndex(el => el.getBoundingClientRect().bottom < end), paper.y + paper.height - 50)
  const line = (await lines.nth(low).boundingBox())!
  expect(line.y).toBeGreaterThan(paper.y + paper.height * 0.6)
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
  await expect(page.locator(':focus')).toHaveAttribute('data-flow-title', String(low + 2))
  await page.getByRole('button', { name: 'Contents' }).click()
  // The lesson just opened is the bookmark, and the contents offer to go on with it.
  await expect(contents.first().getByRole('button', { name: /^Continue with Day/ })).toBeVisible()
  await lines.first().click()
  // The day's title on its first page, where it is in sight.
  await expect(page.locator(':focus')).toHaveAttribute('data-flow-title', '2')
  await expect(book.locator('.book-page:not(.is-copy)').getByRole('link', { name: 'Source' })).toHaveAttribute('target', '_blank')
  await page.getByRole('button', { name: 'Contents' }).click()
  await expect(contents).toBeVisible()
  await page.getByRole('button', { name: 'Put the book back' }).click()
  await expect(book).toHaveCount(0)
  // The keyboard is on its button again; the other book opens the same way, and Escape puts it back, then the bookcase.
  await expect(bookshelf.getByRole('button', { name: 'Open AI20K' })).toBeFocused()
  await bookshelf.getByRole('button', { name: 'Open Python' }).press('Enter')
  const python = page.getByRole('region', { name: 'Python', exact: true })
  await expect(python.locator('.book-page:not(.is-copy) .book-contents').getByText('Lesson 1', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(python).toHaveCount(0)
  await expect(bookshelf).toBeVisible()
  await page.getByRole('button', { name: '3D model credits' }).click()
  const credits = page.locator('.popup-credits').getByRole('listitem')
  await expect(credits).toHaveCount(MODEL_CREDITS.length)
  for (const { author, license, url } of MODEL_CREDITS) {
    if (!author) continue
    const credit = credits.filter({ has: page.locator(`a[href="${url}"]`) })
    await expect(credit).toContainText(`by ${author}`)
    await expect(credit).toContainText(license!)
  }

  // Escape closes the card, and the bookcase is still out. On a phone the open book has the whole screen.
  await page.keyboard.press('Escape')
  await expect(credits.first()).toBeHidden()
  await expect(bookshelf).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await bookshelf.getByRole('button', { name: 'Open AI20K' }).press('Enter')
  await expect.poll(() => page.getByRole('dialog', { name: 'AI20K' }).boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 })
  await expect(book).toBeInViewport()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('.lab.view-room')).toBeVisible()

  // All in one browser tab, and in the canvas the room began with.
  expect(page.context().pages()).toHaveLength(1)
  await expect(page.locator('.scene-viewport canvas')).toHaveAttribute('data-kept', 'yes')

  expect(problems.console).toEqual([])
  expect(problems.failed, 'no model or asset failed to load').toEqual([])
})

test('Vision Studio runs the camera, the hand-tracking worker and the draw loop', async ({ page }) => {
  const problems = await watch(page)
  // Its way in is the button shown where the 3D room cannot be drawn.
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => RenderingContext | null
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.includes('webgl') ? null : getContext.call(this, type, ...rest)
    } as typeof HTMLCanvasElement.prototype.getContext
  })
  await joinLab(page)
  await page.getByRole('button', { name: 'open vision studio' }).first().click()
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
  // Its line comes once the popup is closed.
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

test('the guestbook is signed on its page for the fun of it, and shuts on a rude visitor', async ({ page }) => {
  const asked: string[] = []
  page.on('request', request => { if (request.url().includes('/api/guestbook')) asked.push(request.url()) })
  await joinLab(page)
  await press(page, 'Guestbook')
  const book = page.getByRole('group', { name: 'Guestbook', exact: true })
  await expect(book.getByText(/I am signing first/)).toBeAttached({ timeout: 15_000 })
  const line = book.getByRole('textbox', { name: 'A line for the lab' })
  const sign = async (words: string) => {
    await book.getByRole('textbox', { name: 'Your name' }).fill('Bình')
    await line.fill(words)
    await book.getByRole('button', { name: 'Sign', exact: true }).click()
  }
  await sign('<img src=x onerror=alert(1)> Chào cả phòng')
  await expect(book.getByRole('listitem').filter({ hasText: 'Chào cả phòng' })).toBeAttached()
  await expect(book.locator('img')).toHaveCount(0)
  await expect(line).toHaveValue('')
  // Rude: PIP says so, and the book shuts by itself.
  await sign('You still owe me money, pay up')
  await expect(page.locator('.corner-pip').getByRole('status')).toContainText(/uncivilised/i)
  await expect(book).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('.lab.view-room')).toBeVisible()
  // And it does not stay open for them again.
  await press(page, 'Guestbook')
  await expect(page.locator('.corner-pip').getByRole('status')).toContainText(/uncivilised/i, { timeout: 15_000 })
  await expect(book).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('.lab.view-room')).toBeVisible()
  expect(asked).toEqual([])
})

test('hide and seek with PIP: start from the MacBook app, guess wrong without opening popups, then find PIP', async ({ page }) => {
  const problems = await watch(page)
  await joinLab(page)
  const dialogs = page.getByRole('dialog')

  // Start hide and seek from PIP's app on the MacBook.
  await press(page, 'MacBook & PIP')
  const app = await expectPopup(page, 'MacBook & PIP')
  await app.getByRole('button', { name: 'Hide and seek with PIP' }).click()
  await expect(dialogs).toHaveCount(0)
  await expect(page.locator('.seek-blindfold')).toBeVisible()

  // After the ~4 s countdown the blindfold lifts and the top-centre bar shows 6 guesses left.
  const bar = page.getByRole('region', { name: 'Hide and seek with PIP' })
  await expect(bar).toContainText('6 guesses left')
  await expect(page.locator('.seek-blindfold')).toHaveCount(0, { timeout: 10_000 })

  // Read the hiding spot from the hidden live region's data attribute, then guess a different object first.
  const live = page.locator('.seek-live')
  const spotId = await live.getAttribute('data-seek-spot')
  expect(spotId).toBeTruthy()
  const spotMeta = INTERACTIVE_LIST.find(meta => meta.id === spotId)!
  const wrongMeta = INTERACTIVE_LIST.find(meta => meta.id !== spotId && meta.id !== 'lab-door' && meta.id !== 'hidden_archive' && !NO_POPUP.has(meta.id))!

  await press(page, wrongMeta.name.en)
  await expect(dialogs).toHaveCount(0)
  await expect(bar).toContainText('5 guesses left')
  await expect(live).not.toBeEmpty()

  // Click the hiding spot: PIP pops out and the result panel reports 2 guesses and best score.
  await press(page, spotMeta.name.en)
  const result = page.getByRole('region', { name: 'Hide and seek result' })
  await expect(result).toBeVisible()
  await expect(result).toContainText('You found PIP!')
  await expect(result).toContainText('2 guesses')
  await expect(result).toContainText('Best: 2 guesses')

  // Another level, with rules of its own.
  await result.getByRole('button', { name: 'Hard', exact: true }).click()
  await expect(result).toContainText('5 guesses, 1 minute')
  await result.getByRole('button', { name: 'Play again' }).click()
  await expect(bar).toContainText('Hard')
  await expect(bar).toContainText('5 guesses left')
  await expect(page.locator('.seek-blindfold')).toHaveCount(0, { timeout: 10_000 })
  await bar.getByRole('button', { name: 'Stop' }).click()
  await expect(bar).toHaveCount(0)

  // With the game over, a normal click opens its popup again.
  await press(page, 'Main Display')
  await expectPopup(page, 'Main Display')
  await page.keyboard.press('Escape')
  await expect(dialogs).toHaveCount(0)

  expect(problems.console).toEqual([])
  expect(problems.failed).toEqual([])
})
