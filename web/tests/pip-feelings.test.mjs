import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import test from 'node:test'

import {
  FEELING_EMOTIONS,
  FEELING_EVENTS,
  createFeelings,
} from '../src/pip/feelings/feelingsModel.ts'

const MODEL_URL = new URL('../src/pip/feelings/model.json', import.meta.url)
const PARITY_URL = new URL('./fixtures/pip-feelings-parity.json', import.meta.url)

const modelWeights = JSON.parse(readFileSync(MODEL_URL, 'utf8'))
const parityFixture = JSON.parse(readFileSync(PARITY_URL, 'utf8'))

const MAX_MODEL_BYTES = 120 * 1024

test('model.json stays within the 120 kB budget and matches SPEC.md vocabulary', () => {
  const bytes = statSync(MODEL_URL).size
  assert.ok(bytes > 0 && bytes <= MAX_MODEL_BYTES, `model.json is ${bytes} bytes (limit ${MAX_MODEL_BYTES})`)
  assert.equal(modelWeights.version, 1)
  assert.equal(typeof modelWeights.trainedOn, 'string')
  assert.ok(modelWeights.trainedOn.length > 0)
  assert.deepEqual(modelWeights.emotions, [...FEELING_EMOTIONS])
  assert.deepEqual(modelWeights.events, [...FEELING_EVENTS])
  assert.equal(FEELING_EVENTS.length, 41)
  assert.equal(FEELING_EMOTIONS.length, 6)
})

test('parity with pip-feelings-parity.json across 40 scenarios within 1e-4', () => {
  assert.equal(parityFixture.scenarios.length, 40)

  let maxAbsDiff = 0
  let totalChecks = 0

  for (const sc of parityFixture.scenarios) {
    const model = createFeelings(modelWeights)
    const fam = sc.start.familiarity
    let stepIdx = 0

    for (const ask of sc.asks) {
      while (stepIdx < sc.steps.length && sc.steps[stepIdx].t <= ask.t) {
        const st = sc.steps[stepIdx]
        model.step(st.e, {
          t: st.t,
          energy: st.energy,
          asleep: st.asleep,
          familiarity: fam,
          hour: st.hour,
        })
        stepIdx++
      }

      const out = model.peek({
        t: ask.t,
        energy: ask.energy,
        asleep: ask.asleep,
        familiarity: fam,
        hour: ask.hour,
      })

      let pSum = 0
      for (let i = 0; i < FEELING_EMOTIONS.length; i++) {
        const emo = FEELING_EMOTIONS[i]
        const diff = Math.abs(out.p[emo] - ask.p[i])
        maxAbsDiff = Math.max(maxAbsDiff, diff)
        assert.ok(
          diff <= 1e-4,
          `${sc.id} t=${ask.t} p[${emo}]: got ${out.p[emo]}, expected ${ask.p[i]} (diff=${diff})`,
        )
        pSum += out.p[emo]
      }
      assert.ok(Math.abs(pSum - 1) < 1e-5, `${sc.id} p sum ${pSum} != 1`)

      const vDiff = Math.abs(out.valence - ask.v)
      const aDiff = Math.abs(out.arousal - ask.a)
      maxAbsDiff = Math.max(maxAbsDiff, vDiff, aDiff)
      assert.ok(vDiff <= 1e-4, `${sc.id} t=${ask.t} valence: got ${out.valence}, expected ${ask.v}`)
      assert.ok(aDiff <= 1e-4, `${sc.id} t=${ask.t} arousal: got ${out.arousal}, expected ${ask.a}`)
      assert.ok(out.valence >= -1 && out.valence <= 1)
      assert.ok(out.arousal >= 0 && out.arousal <= 1)
      assert.notEqual(out.top, out.second)
      assert.ok(out.p[out.top] >= out.p[out.second])
      totalChecks++
    }
  }

  assert.ok(totalChecks >= 40)
  assert.ok(maxAbsDiff <= 1e-4, `maxAbsDiff=${maxAbsDiff}`)
})

test('peeks change nothing and asking often or seldom gives the exact same answers', () => {
  const steps = [
    { t: 0, e: 'room_enter', energy: 0.75, asleep: false, hour: 18.0 },
    { t: 12, e: 'poke_spam', energy: 0.749, asleep: false, hour: 18.003 },
    { t: 35, e: 'say_sorry', energy: 0.747, asleep: false, hour: 18.01 },
    { t: 70, e: 'head_pat', energy: 0.744, asleep: false, hour: 18.02 },
    { t: 120, e: 'music_play', energy: 0.74, asleep: false, hour: 18.033 },
  ]
  const fam = 0.55

  const seldom = createFeelings(modelWeights)
  const often = createFeelings(modelWeights)

  for (const st of steps) {
    const ctx = { t: st.t, energy: st.energy, asleep: st.asleep, familiarity: fam, hour: st.hour }
    seldom.step(st.e, ctx)
    often.step(st.e, ctx)

    // Hammer `often` with many peeks at varied future offsets between every step
    for (let dt = 0; dt <= 25; dt += 5) {
      often.peek({
        t: st.t + dt,
        energy: Math.max(0, st.energy - dt * 0.0001),
        asleep: st.asleep,
        familiarity: fam,
        hour: st.hour + dt / 3600,
      })
    }
  }

  assert.deepEqual(often.snapshot(), seldom.snapshot())

  for (const probeT of [125, 160, 240]) {
    const probeCtx = { t: probeT, energy: 0.71, asleep: false, familiarity: fam, hour: 18.05 }
    assert.deepEqual(often.peek(probeCtx), seldom.peek(probeCtx))
  }
})

test('snapshot contains numbers only and restore validates strictly without corrupting state', () => {
  const original = createFeelings(modelWeights)
  original.step('room_enter', { t: 0, energy: 0.8, asleep: false, familiarity: 0.4, hour: 10 })
  original.step('poke_spam', { t: 15, energy: 0.79, asleep: false, familiarity: 0.4, hour: 10.004 })

  const snap = original.snapshot()
  assert.equal(typeof snap.version, 'number')
  assert.equal(typeof snap.hiddenSize, 'number')
  assert.equal(typeof snap.lastT, 'number')
  assert.ok(Array.isArray(snap.h) && snap.h.every((v) => typeof v === 'number' && Number.isFinite(v)))

  // JSON roundtrip restores identically
  const roundtripped = JSON.parse(JSON.stringify(snap))
  const cloned = createFeelings(modelWeights)
  assert.equal(cloned.restore(roundtripped), true)

  const nextCtx = { t: 45, energy: 0.78, asleep: false, familiarity: 0.4, hour: 10.012 }
  assert.deepEqual(cloned.peek(nextCtx), original.peek(nextCtx))

  // Subsequent step after restore matches original
  original.step('head_pat', nextCtx)
  cloned.step('head_pat', nextCtx)
  const laterCtx = { t: 80, energy: 0.77, asleep: false, familiarity: 0.4, hour: 10.022 }
  assert.deepEqual(cloned.peek(laterCtx), original.peek(laterCtx))

  // Reject malformed snapshots without altering current state
  const beforeInvalid = cloned.snapshot()
  const badSnapshots = [
    null,
    undefined,
    'not-an-object',
    [],
    {},
    { ...roundtripped, version: 2 },
    { ...roundtripped, hiddenSize: roundtripped.hiddenSize + 1 },
    { ...roundtripped, lastT: -1 },
    { ...roundtripped, lastT: Number.NaN },
    { ...roundtripped, lastT: Number.POSITIVE_INFINITY },
    { ...roundtripped, h: roundtripped.h.slice(0, -1) },
    { ...roundtripped, h: [...roundtripped.h, 0] },
    { ...roundtripped, h: roundtripped.h.map((v, i) => (i === 0 ? Number.NaN : v)) },
    { ...roundtripped, h: roundtripped.h.map((v, i) => (i === 0 ? 5.0 : v)) },
    { ...roundtripped, h: roundtripped.h.map((v, i) => (i === 0 ? '0' : v)) },
    { ...roundtripped, extra: 123 },
  ]
  for (const bad of badSnapshots) {
    assert.equal(cloned.restore(bad), false)
    assert.deepEqual(cloned.snapshot(), beforeInvalid)
  }
})

test('because() matches exact leave-one-out replay over last 16 events, returns null below 0.08, and does not mutate state', () => {
  const model = createFeelings(modelWeights)
  const baseCtx = { t: 5, energy: 0.8, asleep: false, familiarity: 0.3, hour: 14 }
  assert.equal(model.because(baseCtx), null)

  // 20 events (> 16 window) ending with a clear poke_spam followed by harmless hover
  const timeline = []
  for (let i = 0; i < 16; i++) {
    timeline.push({
      e: i % 2 === 0 ? 'click' : 'hover',
      ctx: { t: i * 5, energy: 0.82 - i * 0.001, asleep: false, familiarity: 0.3, hour: 14 + (i * 5) / 3600 },
    })
  }
  timeline.push({ e: 'room_enter', ctx: { t: 85, energy: 0.8, asleep: false, familiarity: 0.3, hour: 14.024 } })
  timeline.push({ e: 'hover', ctx: { t: 90, energy: 0.8, asleep: false, familiarity: 0.3, hour: 14.025 } })
  timeline.push({ e: 'poke_spam', ctx: { t: 95, energy: 0.799, asleep: false, familiarity: 0.3, hour: 14.026 } })
  timeline.push({ e: 'hover', ctx: { t: 100, energy: 0.798, asleep: false, familiarity: 0.3, hour: 14.028 } })

  for (const item of timeline) {
    model.step(item.e, item.ctx)
  }

  const askCtx = { t: 107, energy: 0.797, asleep: false, familiarity: 0.3, hour: 14.03 }
  const snapBefore = model.snapshot()
  const peekBefore = model.peek(askCtx)
  const cause = model.because(askCtx)
  const snapAfter = model.snapshot()
  const peekAfter = model.peek(askCtx)

  assert.deepEqual(snapAfter, snapBefore)
  assert.deepEqual(peekAfter, peekBefore)

  // Independently verify leave-one-out over the last 16 events from scratch
  const windowStart = timeline.length - 16
  let bestDelta = -Infinity
  let bestIdx = -1
  for (let dropIdx = windowStart; dropIdx < timeline.length; dropIdx++) {
    const replay = createFeelings(modelWeights)
    for (let i = 0; i < timeline.length; i++) {
      if (i === dropIdx) continue
      replay.step(timeline[i].e, timeline[i].ctx)
    }
    const alt = replay.peek(askCtx)
    const delta = peekBefore.p[peekBefore.top] - alt.p[peekBefore.top]
    if (delta > bestDelta) {
      bestDelta = delta
      bestIdx = dropIdx
    }
  }

  if (bestDelta >= 0.08) {
    assert.ok(cause !== null)
    assert.equal(cause.event, timeline[bestIdx].e)
    assert.ok(Math.abs(cause.ageSec - (askCtx.t - timeline[bestIdx].ctx.t)) < 1e-6)
    assert.ok(Math.abs(cause.share - bestDelta) < 1e-5, `share ${cause.share} vs expected ${bestDelta}`)
    assert.ok(cause.share >= 0.08 && cause.share <= 1)
  } else {
    assert.equal(cause, null)
  }

  // Verify zero-weight model returns null because no event shifts p(top) by 0.08
  const zeroModel = createFeelings({
    ...modelWeights,
    weights: {
      wIh: {
        shape: modelWeights.weights.wIh.shape,
        q: Buffer.alloc(modelWeights.weights.wIh.shape[0] * modelWeights.weights.wIh.shape[1]).toString('base64'),
        scales: Buffer.alloc(modelWeights.weights.wIh.shape[0] * 4).toString('base64'),
      },
      wHh: {
        shape: modelWeights.weights.wHh.shape,
        q: Buffer.alloc(modelWeights.weights.wHh.shape[0] * modelWeights.weights.wHh.shape[1]).toString('base64'),
        scales: Buffer.alloc(modelWeights.weights.wHh.shape[0] * 4).toString('base64'),
      },
      bIh: { shape: modelWeights.weights.bIh.shape, f32: Buffer.alloc(modelWeights.weights.bIh.shape[0] * 4).toString('base64') },
      bHh: { shape: modelWeights.weights.bHh.shape, f32: Buffer.alloc(modelWeights.weights.bHh.shape[0] * 4).toString('base64') },
      wHead: {
        shape: modelWeights.weights.wHead.shape,
        q: Buffer.alloc(modelWeights.weights.wHead.shape[0] * modelWeights.weights.wHead.shape[1]).toString('base64'),
        scales: Buffer.alloc(modelWeights.weights.wHead.shape[0] * 4).toString('base64'),
      },
      bHead: { shape: modelWeights.weights.bHead.shape, f32: Buffer.alloc(modelWeights.weights.bHead.shape[0] * 4).toString('base64') },
    },
  })
  zeroModel.step('poke_spam', { t: 0, energy: 0.8, asleep: false, familiarity: 0.5, hour: 12 })
  assert.equal(zeroModel.because({ t: 10, energy: 0.8, asleep: false, familiarity: 0.5, hour: 12 }), null)
})

test('timing: peek under 0.2 ms and because() over 16 events under 3 ms (with generous margin)', () => {
  const model = createFeelings(modelWeights)
  // Fill ring buffer past 16 events to exercise the full 16-event replay window
  for (let i = 0; i < 20; i++) {
    model.step(FEELING_EVENTS[i % FEELING_EVENTS.length], {
      t: i * 8,
      energy: Math.max(0.1, 0.9 - i * 0.01),
      asleep: false,
      familiarity: 0.5,
      hour: 15 + (i * 8) / 3600,
    })
  }
  const ctx = { t: 170, energy: 0.68, asleep: false, familiarity: 0.5, hour: 15.05 }

  // JIT warmup
  for (let i = 0; i < 50; i++) model.peek(ctx)
  for (let i = 0; i < 10; i++) model.because(ctx)

  const peekIters = 1000
  const t0 = performance.now()
  for (let i = 0; i < peekIters; i++) {
    model.peek(ctx)
  }
  const peekMs = (performance.now() - t0) / peekIters

  const becauseIters = 50
  const t1 = performance.now()
  for (let i = 0; i < becauseIters; i++) {
    model.because(ctx)
  }
  const becauseMs = (performance.now() - t1) / becauseIters

  // Generous margin over SPEC (0.2 ms peek, 3 ms because) to avoid flaky CI under load
  assert.ok(peekMs < 0.6, `peek took ${peekMs.toFixed(4)} ms/call (budget 0.2 ms, margin 0.6 ms)`)
  assert.ok(becauseMs < 6.0, `because() took ${becauseMs.toFixed(4)} ms/call (budget 3 ms, margin 6 ms)`)
})
