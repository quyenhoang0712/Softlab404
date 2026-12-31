import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createBeatClock } from '../src/room3d/scene/beatClock.ts'
import { createBeat } from '../src/room3d/lab/music/musicBeat.ts'

function random(seed) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
}

/** Plays a song's bass through the speakers' own beat follower into the clock, at uneven frames; `beatAt(t)` counts its beats. */
function play({ bpm, fps, seconds = 20, seed = 1, noise = 0.05, off = 0.13, eighths = 0, breakAt = Infinity, breakS = 0 }) {
  const rand = random(seed)
  const clock = createBeatClock()
  const follow = createBeat()
  const heard = []
  const kick = t => {
    const since = (((t - off) * bpm) / 60) % 1
    const s = ((since + 1) % 1) * (60 / bpm)
    const half = (((t - off) * bpm) / 30) % 2
    const e = half >= 1 ? eighths * Math.exp(-((half - 1) * (30 / bpm)) / 0.08) : 0
    return t > breakAt && t < breakAt + breakS ? 0.03 : Math.exp(-s / 0.1) + e
  }
  let t = 100
  while (t < 100 + seconds) {
    const dt = (1 / fps) * (0.8 + 0.4 * rand())
    t += dt
    heard.push({ t, beat: clock.hear(follow(kick(t) * 0.3 + noise * rand(), dt), t), due: ((t - off) * bpm) / 60 })
  }
  return heard
}
const offBeat = ({ beat, due }) => { const d = beat.count - due; return Math.abs(d - Math.round(d)) }

for (const fps of [15, 60]) {
  for (const bpm of [76, 92, 104, 120, 128, 140, 160]) {
    test(`the beat of a song at ${bpm} a minute is found and kept at ${fps} frames a second`, () => {
      const settled = play({ bpm, fps, seed: bpm }).filter(h => h.t > 110)
      assert.ok(settled.every(h => h.beat), 'the tempo is known')
      const last = settled.at(-1).beat
      // A fast song may be felt at half its tempo: PIP then dances to every other beat.
      const felt = bpm > 150 && last.perSecond * 60 < bpm * 0.7 ? 2 : 1
      assert.ok(Math.abs(last.perSecond * 60 * felt - bpm) < bpm * 0.02, `told ${(last.perSecond * 60).toFixed(1)}`)
      const mean = settled.reduce((sum, h) => sum + offBeat({ beat: { count: h.beat.count * felt }, due: h.due }) / felt, 0) / settled.length
      assert.ok(mean < 0.13, `off the beat by ${mean.toFixed(3)}`)
    })
  }
}

test('softer hits between the beats do not double the tempo', () => {
  const last = play({ bpm: 100, fps: 30, eighths: 0.4 }).at(-1).beat
  assert.ok(Math.abs(last.perSecond * 60 - 100) < 3)
})

test('the count only goes on, without a jump, and through a short break in the drums', () => {
  const heard = play({ bpm: 120, fps: 30, breakAt: 112, breakS: 3 }).filter(h => h.t > 106)
  assert.ok(heard.every(h => h.beat))
  for (let i = 1; i < heard.length; i++) {
    const step = heard[i].beat.count - heard[i - 1].beat.count
    assert.ok(step > 0 && step < 0.2, `step ${step}`)
  }
})

test('silence and noise have no beat; a long pause is forgotten', () => {
  const clock = createBeatClock()
  const rand = random(5)
  let told = 0
  for (let t = 0; t < 30; t += 1 / 15) if (clock.hear(0, t)) told++
  assert.equal(told, 0, 'silence')
  let n = 0
  for (let t = 100; t < 160; t += 1 / 15) { n++; if (clock.hear(rand() * 0.6, t)) told++ }
  assert.ok(told < n * 0.1, `noise taken for a beat ${told} of ${n} times`)
  for (let t = 200; t < 210; t += 1 / 30) clock.hear(Math.exp(-(t % 0.5) / 0.1), t)
  assert.ok(clock.hear(0, 210))
  assert.equal(clock.hear(0, 220), null)
})

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { createDeskBuddy, map, layout } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

/** PIP at the speakers; how high it is over its spot while it dances, and where the music's beat was. */
function dance(bpm) {
  const pip = createDeskBuddy({
    stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow, isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed: 23,
  })
  let since = -1
  assert.equal(pip.interactProp('speakers', 0, { onStart: (_, at) => { since = at ?? t } }), true)
  const steps = []
  let t = 0
  for (; t < 90 && pip.propActivity() === 'speakers'; t += 1 / 60) {
    const count = (t * bpm) / 60 + 0.3
    pip.setBeat(bpm ? { count, perSecond: bpm / 60 } : null)
    pip.update(t)
    if (since >= 0 && t > since + 1.5) steps.push({ y: pip.object.position.y, beat: count % 1, t })
  }
  return steps
}

test('PIP comes down on the beat of the song that plays, and dances to its own without one', () => {
  for (const bpm of [84, 128]) {
    const steps = dance(bpm)
    const floor = Math.min(...steps.map(s => s.y))
    const lows = steps.filter((s, i) => i && i < steps.length - 1 && s.y <= steps[i - 1].y && s.y < steps[i + 1].y && s.y < floor + 0.004)
    assert.ok(lows.length >= 2, `${lows.length} landings`)
    for (const low of lows) assert.ok(Math.min(low.beat, 1 - low.beat) < 0.12, `${bpm}: landed at ${low.beat.toFixed(2)} of a beat`)
  }
  const own = dance(0).map(s => s.y)
  assert.ok(Math.max(...own) - Math.min(...own) > 0.01)
})
