import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = new URL('../', import.meta.url)
const { outputFiles } = await build({
  stdin: { contents: `export * from './src/pip/feelings/feelingsModel'`, resolveDir: fileURLToPath(root) },
  bundle: true, write: false, format: 'esm', platform: 'node',
})
const { createFeelings, FEELING_EMOTIONS } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const weights = JSON.parse(await readFile(new URL('src/pip/feelings/model.json', root), 'utf8'))
const stories = (await readFile(new URL('fixtures/pip-feelings-exam.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(line => JSON.parse(line))

const PLAY = new Set(['prop_play', 'hide_seek', 'mischief_knock', 'music_play'])

/** How PIP feels at the moment asked, its battery falling as in the room. */
function feel(story) {
  const net = createFeelings(weights)
  let { energy } = story.start
  let t = 0, asleep = false, playedAt = -Infinity
  const pass = until => {
    while (t < until) {
      const dt = Math.min(1, until - t)
      const perMin = asleep ? 0.1 : t < playedAt + 40 ? -0.03 : -0.005
      energy = Math.min(1, Math.max(0, energy + (dt / 60) * perMin))
      t += dt
    }
    return { t, energy, asleep, familiarity: story.start.familiarity, hour: (story.start.hour + t / 3600) % 24 }
  }
  for (const step of story.steps) {
    const at = pass(step.t)
    if (step.e === 'rest') asleep = true
    else if (step.e !== 'ignored') asleep = false
    if (PLAY.has(step.e)) playedAt = step.t
    net.step(step.e, { ...at, asleep })
  }
  return net.peek(pass(story.ask[0]))
}

function wrongAbout(story) {
  const { p, valence } = feel(story)
  const top = FEELING_EMOTIONS.reduce((a, b) => (p[b] > p[a] ? b : a))
  if (!story.ok.includes(top)) return `${top} on top, not ${story.ok.join(' or ')}`
  const tooMuch = story.low.find(e => p[e] >= 0.25)
  if (tooMuch) return `too ${tooMuch}`
  if (story.sign !== '0' && valence > 0 !== (story.sign === '+')) return `pleasantness ${valence.toFixed(2)}`
  return null
}

// The scores in ml/pip_emotion/MODEL_CARD.md are 59 and 39: a new network may trade a story or two, no more.
for (const [exam, total, pass] of [[1, 60, 57], [2, 40, 37]]) {
  test(`PIP feels right in at least ${pass} of the ${total} stories of exam ${exam}`, () => {
    const all = stories.filter(story => story.exam === exam)
    assert.equal(all.length, total)
    const wrong = all.flatMap(story => {
      const why = wrongAbout(story)
      return why ? [`${story.id}: ${why}`] : []
    })
    assert.ok(total - wrong.length >= pass, wrong.join('\n'))
  })
}
