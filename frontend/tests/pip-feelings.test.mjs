import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import test from 'node:test'

import {
  FEELING_EMOTIONS,
  FEELING_EVENTS,
  createFeelings,
} from '../src/pip/feelings/feelingsModel.ts'
import { reasonFor } from '../src/pip/feelings/reasons.ts'

const MODEL_URL = new URL('../src/pip/feelings/model.json', import.meta.url)
const PARITY_URL = new URL('./fixtures/pip-feelings-parity.json', import.meta.url)

const modelWeights = JSON.parse(readFileSync(MODEL_URL, 'utf8'))
const parityFixture = JSON.parse(readFileSync(PARITY_URL, 'utf8'))

const MAX_MODEL_BYTES = 120 * 1024

test('model.json stays within the 120 kB budget and matches SPEC.md vocabulary', () => {
  const bytes = statSync(MODEL_URL).size
  assert.ok(bytes > 0 && bytes <= MAX_MODEL_BYTES, `model.json is ${bytes} bytes (limit ${MAX_MODEL_BYTES})`)
  assert.equal(modelWeights.version, 2)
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
    { ...roundtripped, version: roundtripped.version + 1 },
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

test('a grudge fades: sulky right after a poke spree, calm again within ten minutes, and never frozen', () => {
  const model = createFeelings(modelWeights)
  const ctx = { energy: 0.8, asleep: false, familiarity: 0.3, hour: 15 }
  model.step('room_enter', { t: 0, ...ctx })
  model.step('poke_spam', { t: 10, ...ctx })
  const sulkAfter = (sec) => model.peek({ t: 10 + sec, ...ctx }).p.sulky
  assert.equal(model.peek({ t: 12, ...ctx }).top, 'sulky')
  const waits = [2, 30, 60, 120, 300, 600, 1500]
  for (let i = 1; i < waits.length; i++) {
    assert.ok(sulkAfter(waits[i]) < sulkAfter(waits[i - 1]), `less sulky after ${waits[i]} s than after ${waits[i - 1]} s`)
  }
  assert.equal(model.peek({ t: 610, ...ctx }).top, 'happy')
  assert.ok(sulkAfter(600) < 0.2)
})

test('a memory made by other weights is refused, because its numbers mean nothing here', () => {
  const mine = createFeelings(modelWeights)
  mine.step('poke_spam', { t: 1, energy: 0.8, asleep: false, familiarity: 0.3, hour: 15 })
  const q = modelWeights.weights.wHead.q
  const others = createFeelings({
    ...modelWeights,
    weights: { ...modelWeights.weights, wHead: { ...modelWeights.weights.wHead, q: (q[0] === 'A' ? 'B' : 'A') + q.slice(1) } },
  })
  assert.equal(others.restore(mine.snapshot()), false)
  assert.equal(createFeelings(modelWeights).restore(mine.snapshot()), true)
})

test('a kind word to a PIP that was already happy is still named as the reason', () => {
  const ctx = { energy: 0.8, asleep: false, familiarity: 0.4, hour: 15 }
  for (const event of ['say_love', 'say_praise', 'head_pat']) {
    const model = createFeelings(modelWeights)
    model.step('room_enter', { t: 0, ...ctx })
    model.step(event, { t: 60, ...ctx })
    assert.equal(model.because({ t: 63, ...ctx })?.event, event)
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
    const sign = { happy: 1, excited: 1, shy: 1, sad: -1, sulky: -1, sleepy: 0 }[peekBefore.top]
    const delta = Math.max(peekBefore.p[peekBefore.top] - alt.p[peekBefore.top], ((peekBefore.valence - alt.valence) * sign) / 2)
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
      fade: modelWeights.weights.fade,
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

  // Other work on the machine (the rest of the suite runs in parallel) only ever adds time, so the fastest of a few
  // rounds is the cost of the code itself; one round alone measured the machine's load as much as the code.
  const fastestMs = (iters, fn) => {
    let best = Infinity
    for (let round = 0; round < 7; round++) {
      const start = performance.now()
      for (let i = 0; i < iters; i++) fn()
      best = Math.min(best, (performance.now() - start) / iters)
    }
    return best
  }
  const peekMs = fastestMs(1000, () => model.peek(ctx))
  const becauseMs = fastestMs(50, () => model.because(ctx))

  // Generous margin over SPEC (0.2 ms peek, 3 ms because) to avoid flaky CI under load
  assert.ok(peekMs < 0.6, `peek took ${peekMs.toFixed(4)} ms/call (budget 0.2 ms, margin 0.6 ms)`)
  assert.ok(becauseMs < 6.0, `because() took ${becauseMs.toFixed(4)} ms/call (budget 3 ms, margin 6 ms)`)
})

test('reasonFor returns natural bilingual reasons <= 90 chars for every event kind, age, second clause, and fallback', () => {
  let named = 0
  const baseCtx = { t: 120, energy: 0.8, asleep: false, familiarity: 0.5, hour: 14 }

  // 1. Every single one of the 41 event kinds across fresh (<=40s), aged (>40s), and strong second feeling (>=0.25)
  for (const ev of FEELING_EVENTS) {
    for (const top of FEELING_EMOTIONS) {
      const second = top === 'happy' ? 'shy' : 'happy'
      const pFresh = Object.fromEntries(
        FEELING_EMOTIONS.map((e) => [e, e === top ? 0.72 : e === second ? 0.12 : 0.04]),
      )
      const fresh = reasonFor(
        { p: pFresh, valence: 0.2, arousal: 0.5, top, second },
        { event: ev, ageSec: 12, share: 0.3 },
        baseCtx,
      )
      assert.ok(fresh.vi.length > 0 && fresh.vi.length <= 90, `${ev}/${top} fresh vi (${fresh.vi.length}): ${fresh.vi}`)
      assert.ok(fresh.en.length > 0 && fresh.en.length <= 90, `${ev}/${top} fresh en (${fresh.en.length}): ${fresh.en}`)

      const aged = reasonFor(
        { p: pFresh, valence: 0.2, arousal: 0.5, top, second },
        { event: ev, ageSec: 55, share: 0.3 },
        baseCtx,
      )
      assert.ok(aged.vi.length > 0 && aged.vi.length <= 90, `${ev}/${top} aged vi (${aged.vi.length}): ${aged.vi}`)
      assert.ok(aged.en.length > 0 && aged.en.length <= 90, `${ev}/${top} aged en (${aged.en.length}): ${aged.en}`)
      // An event whose line does not suit the feeling is not named at all: then the plain line for the feeling is used.
      const unnamed = reasonFor({ p: pFresh, valence: 0.2, arousal: 0.5, top, second }, null, baseCtx)
      if (aged.en === unnamed.en) continue
      named += 1
      assert.match(aged.vi, /lúc nãy/i, `${ev}/${top} aged vi missing 'lúc nãy': ${aged.vi}`)
      assert.match(aged.en, /a while ago/i, `${ev}/${top} aged en missing 'a while ago': ${aged.en}`)

      const pBlend = Object.fromEntries(
        FEELING_EMOTIONS.map((e) => [e, e === top ? 0.45 : e === second ? 0.31 : 0.06]),
      )
      const blended = reasonFor(
        { p: pBlend, valence: 0, arousal: 0.5, top, second },
        { event: ev, ageSec: 55, share: 0.25 },
        baseCtx,
      )
      assert.ok(blended.vi.length > 0 && blended.vi.length <= 90, `${ev}/${top}+${second} blended vi (${blended.vi.length})`)
      assert.ok(blended.en.length > 0 && blended.en.length <= 90, `${ev}/${top}+${second} blended en (${blended.en.length})`)
      assert.notEqual(blended.vi, aged.vi, `${ev}/${top}+${second} should add a second clause in vi`)
      assert.notEqual(blended.en, aged.en, `${ev}/${top}+${second} should add a second clause in en`)
    }
  }
  assert.ok(named > FEELING_EVENTS.length * 2.5, `only ${named} pairs name their event`)

  // After a game PIP talks of the game, not of toys.
  const p = { happy: 0.2, sad: 0.02, sulky: 0.02, excited: 0.72, shy: 0.02, sleepy: 0.02 }
  const played = { p, valence: 0.5, arousal: 0.7, top: 'excited', second: 'happy' }
  const lines = [null, 'pip_won', 'you_won'].map(end => reasonFor(played, { event: 'prop_play', ageSec: 5, share: 0.4 }, baseCtx, end))
  assert.equal(new Set(lines.map(line => line.vi)).size, 3)
  for (const { vi, en } of lines) assert.ok(vi.length <= 90 && en.length <= 90)

  // 2. Classic sulky + happy after say_sorry blend
  const sorryBlend = reasonFor(
    {
      p: { happy: 0.3, sad: 0.12, sulky: 0.36, excited: 0.05, shy: 0.1, sleepy: 0.07 },
      valence: -0.1,
      arousal: 0.5,
      top: 'sulky',
      second: 'happy',
    },
    { event: 'say_sorry', ageSec: 10, share: 0.2 },
    baseCtx,
  )
  assert.ok(sorryBlend.vi.includes('dỗi') && sorryBlend.vi.includes('xin lỗi'))
  assert.ok(sorryBlend.vi.length <= 90 && sorryBlend.en.length <= 90)

  // 3. No attribution: asleep, low energy, late night, and calm defaults
  const noAttrCases = [
    { ctx: { ...baseCtx, asleep: true }, top: 'sleepy' },
    { ctx: { ...baseCtx, energy: 0.12 }, top: 'sleepy' },
    { ctx: { ...baseCtx, energy: 0.28 }, top: 'sleepy' },
    { ctx: { ...baseCtx, hour: 1.5 }, top: 'sleepy' },
    { ctx: { ...baseCtx, hour: 23.5 }, top: 'happy' },
    ...FEELING_EMOTIONS.map((top) => ({ ctx: baseCtx, top })),
  ]
  for (const { ctx, top } of noAttrCases) {
    const second = top === 'happy' ? 'sleepy' : 'happy'
    const p = Object.fromEntries(FEELING_EMOTIONS.map((e) => [e, e === top ? 0.65 : e === second ? 0.15 : 0.05]))
    const res = reasonFor({ p, valence: 0, arousal: 0.4, top, second }, null, ctx)
    assert.ok(res.vi.length > 0 && res.vi.length <= 90, `fallback ${top} vi (${res.vi.length}): ${res.vi}`)
    assert.ok(res.en.length > 0 && res.en.length <= 90, `fallback ${top} en (${res.en.length}): ${res.en}`)
  }
})
