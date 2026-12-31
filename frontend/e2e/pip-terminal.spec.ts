import { expect, test, type Page } from '@playwright/test'
import { openTerminal, reloadTerminal, run, watch } from './helpers'

// PIP in the front Terminal. No test here waits for the 3D room, so this file can run beside smoke.spec.ts.

/** The lessons passed, as PIP keeps them (see src/pip/ml/storage.ts). */
const savedLessons = (page: Page) => page.evaluate(() => new Promise<string[]>((resolve, reject) => {
  const open = indexedDB.open('softlab_pip_ml_db', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const get = open.result.transaction('model_state').objectStore('model_state').get('active_linucb_v1')
    get.onerror = () => reject(get.error)
    get.onsuccess = () => {
      open.result.close()
      resolve(get.result?.tutorState?.completedLessonIds ?? [])
    }
  }
}))

test('mute, hide, sleep and auto off are still set after a reload', async ({ page }) => {
  const problems = await watch(page)
  await openTerminal(page)
  await run(page, 'pip settings mute')
  await run(page, 'pip settings auto off')
  await run(page, 'pip interact sleep')
  await reloadTerminal(page)
  await run(page, 'pip dev status')
  await expect(page.getByText(/visible +yes · asleep · muted/)).toBeVisible()
  await expect(page.getByText(/animation +sleep/)).toBeVisible()
  await expect(page.getByText(/auto mode +off/)).toBeVisible()

  await run(page, 'pip settings hide')
  await reloadTerminal(page)
  // Out of sight, but for the button that calls it back.
  await expect(page.locator('.pip-hidden-peek')).toBeVisible()
  await expect(page.locator('.pip-creature')).toHaveCount(0)
  await page.locator('.pip-hidden-peek').click()
  await expect(page.locator('.pip-creature')).toBeVisible()
  await run(page, 'pip dev status')
  await expect(page.getByText(/visible +yes · muted/)).toBeVisible()
  expect(problems.console).toEqual([])
})

test("PIP's question model is fetched when PIP is touched, a pip command is typed, or a sentence is entered, not for commands or slips", async ({ page }) => {
  let fetched = 0
  page.on('request', r => { if (/intent-?model/i.test(r.url())) fetched += 1 })
  let books = 0
  page.on('request', r => { if (/books-library/.test(r.url())) books += 1 })
  await watch(page)
  await openTerminal(page)
  await run(page, 'hlep')
  await run(page, 'jion lab')
  await run(page, 'about')
  // Longer than the browser ever waited for an idle moment before fetching it.
  await page.waitForTimeout(6000)
  expect(fetched).toBe(0)
  // Nor the books, which are larger than the page itself.
  expect(books).toBe(0)
  await page.getByLabel('Terminal command input').fill('pip a')
  await expect.poll(() => fetched).toBe(1)

  await reloadTerminal(page)
  await expect(page.locator('.pip-creature')).toBeVisible()
  await page.waitForTimeout(3000)
  expect(fetched).toBe(1)
  await page.locator('.pip-creature').dispatchEvent('pointerdown')
  await expect.poll(() => fetched).toBe(2)

  await reloadTerminal(page)
  await run(page, 'hlep')
  await page.waitForTimeout(1000)
  expect(fetched).toBe(2)
  await run(page, 'how do i enter room 01')
  await expect.poll(() => fetched).toBe(3)
  await expect(page.getByText(/PIP:.*join lab/)).toBeVisible()
})

test("typing 'join lab' passes lesson 4, and it is still passed after a reload", async ({ page }) => {
  await watch(page)
  await openTerminal(page)
  await run(page, 'pip tutor lesson 4')
  await expect(page.getByText(/Lesson 4\/9/)).toBeVisible()
  await run(page, 'join lab')
  await expect(page.getByText(/\[ OK \] Lesson 4 complete!/)).toBeVisible()
  await expect(page.getByText(/progress: 1\/9 lessons/)).toBeVisible()
  // PIP saves in the background, and the room being built holds that up for a few seconds without a GPU.
  await expect.poll(() => savedLessons(page), { timeout: 30_000 }).toEqual(['rooms'])
  await reloadTerminal(page)
  await run(page, 'pip tutor lesson')
  await expect(page.getByText(/\[✓\] 4\. Room Access/)).toBeVisible()
})

test('PIP answers questions and small talk in its own words, and says them in its bubble', async ({ page }) => {
  const problems = await watch(page)
  await openTerminal(page)
  // Typing 'pip' fetches the question model; ask once it is there.
  const model = page.waitForResponse(/pip-intent-model/)
  await page.getByLabel('Terminal command input').fill('pip ')
  await (await model).finished()
  await run(page, 'pip ask mute this please turn off the sound')
  await expect(page.getByText(/'sound off'.*'sound on'|'sound on' or 'sound off'/).first()).toBeVisible()
  await expect(page.locator('.pip-speech-text')).toContainText('sound off')
  await run(page, 'pip ask thank you pip')
  await expect(page.locator('.pip-speech-text')).toContainText(/Anytime!|No problem!|Hehe, glad/)
  await expect(page.getByText(/\[PIP Tutor/)).toHaveCount(0)
  expect(problems.console).toEqual([])
})
