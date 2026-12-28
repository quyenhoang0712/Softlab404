import type { Pip3DEmotionId } from '../autonomy/emotionEngine'

/** Emotions in exact SPEC.md order. */
export const FEELING_EMOTIONS: readonly Pip3DEmotionId[] = [
  'happy',
  'sad',
  'sulky',
  'excited',
  'shy',
  'sleepy',
] as const

/** The 41 event kinds in exact SPEC.md order. */
export const FEELING_EVENTS = [
  'click',
  'head_pat',
  'hover',
  'poke_spam',
  'command_ok',
  'command_err',
  'lesson_pass',
  'feedback_pos',
  'feedback_neg',
  'suggestion_accept',
  'suggestion_dismiss',
  'room_enter',
  'room_exit',
  'workspace_open',
  'workspace_close',
  'camera_start',
  'camera_stop',
  'gesture_ok',
  'lighting_night',
  'lighting_day',
  'mischief_knock',
  'mischief_zap',
  'mischief_righted',
  'found_hiding',
  'prop_play',
  'prop_lamp',
  'music_play',
  'ignored',
  'pip_command',
  'hide_seek',
  'rest',
  'wake',
  'say_greeting',
  'say_how_are_you',
  'say_thanks',
  'say_praise',
  'say_insult',
  'say_love',
  'say_goodbye',
  'say_sorry',
  'say_laugh',
] as const

export type FeelingEvent = (typeof FEELING_EVENTS)[number]

export interface FeelingContext {
  /** Seconds since the start of the session (>= 0). */
  t: number
  /** Battery level in [0, 1]. */
  energy: number
  /** Whether PIP is currently resting/asleep. */
  asleep: boolean
  /** Familiarity with the visitor in [0, 1]. */
  familiarity: number
  /** Local clock hour in [0, 24). */
  hour: number
}

export interface Feelings {
  p: Record<Pip3DEmotionId, number>
  valence: number
  arousal: number
  top: Pip3DEmotionId
  second: Pip3DEmotionId
}

export interface FeelingAttribution {
  event: FeelingEvent
  ageSec: number
  share: number
}

/** Numbers-only serialized memory snapshot for persistent storage. */
export interface FeelingsSnapshot {
  version: number
  hiddenSize: number
  lastT: number
  h: number[]
}

export interface QuantizedMatrixJson {
  shape: readonly [number, number] | readonly number[]
  q: string
  scales: string
}

export interface FloatVectorJson {
  shape: readonly [number] | readonly number[]
  f32: string
}

export interface FeelingsModelWeights {
  version: number
  architecture?: string
  trainedOn?: string
  emotions: readonly string[]
  events: readonly string[]
  queryToken?: string
  sizes: {
    input: number
    hidden: number
    emotions: number
    outputs: number
  }
  weights: {
    wIh: QuantizedMatrixJson
    wHh: QuantizedMatrixJson
    bIh: FloatVectorJson
    bHh: FloatVectorJson
    wHead: QuantizedMatrixJson
    bHead: FloatVectorJson
    /** Per memory cell: how fast it fades, per second. */
    fade: FloatVectorJson
  }
  training?: unknown
}

export interface FeelingsInstance {
  /** Apply an observed event, mutating the recurrent memory. Zero heap allocations per step. */
  step(event: FeelingEvent, context: FeelingContext): void
  /** Peek at PIP's feelings at `context` via a single `query` step without changing memory. */
  peek(context: FeelingContext): Feelings
  /**
   * Find which of the last 16 events weighs most on the present top feeling
   * by replaying with each event left out one at a time. An event weighs by how
   * much it raises p(top), or by how much further it pushes valence the way the
   * top feeling points: a kind word to a PIP already happy still counts.
   * Returns null when none weighs at least 0.08. Does not change memory.
   */
  because(context: FeelingContext): FeelingAttribution | null
  /** Export memory as plain numbers for storage. */
  snapshot(): FeelingsSnapshot
  /** Validate and restore a previously saved snapshot. Returns true if applied. */
  restore(snapshot: unknown): boolean
  /** Reset memory and event history back to initial state. */
  reset(): void
}

const MODEL_VERSION = 2
const NUM_EVENTS = FEELING_EVENTS.length // 41
const QUERY_INDEX = NUM_EVENTS // 41
const NUM_VOCAB = NUM_EVENTS + 1 // 42
const INPUT_DIM = NUM_VOCAB + 7 // 49
const NUM_EMOTIONS = FEELING_EMOTIONS.length // 6
const NUM_OUTPUTS = NUM_EMOTIONS + 2 // 8
const TIME_LOG_DIVISOR = 8
/** The longest time the network has seen, in seconds; a visit may last hours. */
const MAX_SECONDS = 1800
const TWO_PI = Math.PI * 2
const HISTORY_CAPACITY = 16
const BECAUSE_THRESHOLD = 0.08
/** Which way each feeling points on the valence scale, in the order of FEELING_EMOTIONS; sleepy points nowhere. */
const VALENCE_SIGN = [1, -1, -1, 1, 1, 0] as const

const EVENT_TO_INDEX: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(FEELING_EVENTS.map((ev, idx) => [ev, idx])),
)

// Pure-JS Base64 decoding lookup table (no runtime or host dependencies).
const B64_LOOKUP = new Int8Array(128).fill(-1)
{
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  for (let i = 0; i < alphabet.length; i++) {
    B64_LOOKUP[alphabet.charCodeAt(i)] = i
  }
}

function decodeBase64(encoded: string): Uint8Array {
  if (typeof encoded !== 'string') {
    throw new Error('Expected base64 string')
  }
  let len = encoded.length
  while (len > 0 && encoded.charCodeAt(len - 1) <= 32) {
    len--
  }
  if (len === 0) {
    return new Uint8Array(0)
  }
  if (len % 4 !== 0) {
    throw new Error(`Invalid base64 length: ${len}`)
  }
  let pad = 0
  if (encoded.charCodeAt(len - 1) === 61) pad++
  if (encoded.charCodeAt(len - 2) === 61) pad++

  const byteLen = (len / 4) * 3 - pad
  const out = new Uint8Array(byteLen)
  let outPos = 0

  for (let i = 0; i < len; i += 4) {
    const c0 = encoded.charCodeAt(i)
    const c1 = encoded.charCodeAt(i + 1)
    const c2 = encoded.charCodeAt(i + 2)
    const c3 = encoded.charCodeAt(i + 3)

    const v0 = c0 < 128 ? B64_LOOKUP[c0] : -1
    const v1 = c1 < 128 ? B64_LOOKUP[c1] : -1
    const v2 = c2 === 61 ? 0 : c2 < 128 ? B64_LOOKUP[c2] : -1
    const v3 = c3 === 61 ? 0 : c3 < 128 ? B64_LOOKUP[c3] : -1

    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
      throw new Error('Invalid character in base64 payload')
    }

    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3
    if (outPos < byteLen) out[outPos++] = (triple >> 16) & 0xff
    if (outPos < byteLen) out[outPos++] = (triple >> 8) & 0xff
    if (outPos < byteLen) out[outPos++] = triple & 0xff
  }
  return out
}

function decodeFloat32LE(encoded: string, expectedLength: number): Float32Array {
  const bytes = decodeBase64(encoded)
  if (bytes.byteLength !== expectedLength * 4) {
    throw new Error(
      `Float32 payload byte length mismatch: expected ${expectedLength * 4}, got ${bytes.byteLength}`,
    )
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out = new Float32Array(expectedLength)
  for (let i = 0; i < expectedLength; i++) {
    out[i] = view.getFloat32(i * 4, true)
  }
  return out
}

function unpackQuantizedMatrix(
  spec: QuantizedMatrixJson,
  expectedRows: number,
  expectedCols: number,
): Float32Array {
  if (!spec || !Array.isArray(spec.shape) || spec.shape.length !== 2) {
    throw new Error('Invalid quantized matrix spec')
  }
  const rows = spec.shape[0]
  const cols = spec.shape[1]
  if (rows !== expectedRows || cols !== expectedCols) {
    throw new Error(
      `Matrix shape mismatch: expected [${expectedRows}, ${expectedCols}], got [${rows}, ${cols}]`,
    )
  }
  const qBytes = decodeBase64(spec.q)
  if (qBytes.byteLength !== rows * cols) {
    throw new Error(
      `Int8 payload byte length mismatch: expected ${rows * cols}, got ${qBytes.byteLength}`,
    )
  }
  const q = new Int8Array(qBytes.buffer, qBytes.byteOffset, qBytes.byteLength)
  const scales = decodeFloat32LE(spec.scales, rows)

  const out = new Float32Array(rows * cols)
  for (let r = 0; r < rows; r++) {
    const scale = scales[r]
    const rowOff = r * cols
    for (let c = 0; c < cols; c++) {
      out[rowOff + c] = q[rowOff + c] * scale
    }
  }
  return out
}

function unpackFloatVector(spec: FloatVectorJson, expectedLength: number): Float32Array {
  if (!spec || !Array.isArray(spec.shape) || spec.shape.length !== 1) {
    throw new Error('Invalid float vector spec')
  }
  if (spec.shape[0] !== expectedLength) {
    throw new Error(
      `Vector shape mismatch: expected [${expectedLength}], got [${spec.shape[0]}]`,
    )
  }
  return decodeFloat32LE(spec.f32, expectedLength)
}

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0
  if (x >= 1) return 1
  return x
}

function clampNonNegative(x: number): number {
  return Number.isFinite(x) && x > 0 ? x : 0
}

function sigmoid(x: number): number {
  if (x >= 60) return 1
  if (x <= -60) return 0
  return 1 / (1 + Math.exp(-x))
}

/** A number that names these exact weights: a memory only means something to the network that made it. */
function fingerprintOf(weights: FeelingsModelWeights): number {
  let hash = 0x811c9dc5
  for (const part of [weights.weights.wIh.q, weights.weights.wHh.q, weights.weights.wHead.q, weights.weights.fade.f32]) {
    for (let i = 0; i < part.length; i++) {
      hash = Math.imul(hash ^ part.charCodeAt(i), 0x01000193)
    }
  }
  return hash >>> 0
}

function validateModelWeights(weights: FeelingsModelWeights): number {
  if (!weights || typeof weights !== 'object') {
    throw new Error('Weights must be an object')
  }
  if (weights.version !== MODEL_VERSION) {
    throw new Error(`Unsupported feelings model version: ${String(weights.version)}`)
  }
  if (
    !Array.isArray(weights.emotions) ||
    weights.emotions.length !== NUM_EMOTIONS ||
    weights.emotions.some((e, i) => e !== FEELING_EMOTIONS[i])
  ) {
    throw new Error('Model emotions vocabulary does not match SPEC.md')
  }
  if (
    !Array.isArray(weights.events) ||
    weights.events.length !== NUM_EVENTS ||
    weights.events.some((e, i) => e !== FEELING_EVENTS[i])
  ) {
    throw new Error('Model events vocabulary does not match SPEC.md')
  }
  const sizes = weights.sizes
  if (
    !sizes ||
    sizes.input !== INPUT_DIM ||
    sizes.emotions !== NUM_EMOTIONS ||
    sizes.outputs !== NUM_OUTPUTS ||
    !Number.isInteger(sizes.hidden) ||
    sizes.hidden <= 0
  ) {
    throw new Error('Invalid feelings model sizes')
  }
  return sizes.hidden
}

export function createFeelings(weights: FeelingsModelWeights): FeelingsInstance {
  const H = validateModelWeights(weights)
  const threeH = 3 * H

  // Unpack all quantised weights once into flat Float32Arrays.
  const wIh = unpackQuantizedMatrix(weights.weights.wIh, threeH, INPUT_DIM)
  const wHh = unpackQuantizedMatrix(weights.weights.wHh, threeH, H)
  const bIh = unpackFloatVector(weights.weights.bIh, threeH)
  const bHh = unpackFloatVector(weights.weights.bHh, threeH)
  const wHead = unpackQuantizedMatrix(weights.weights.wHead, NUM_OUTPUTS, H)
  const bHead = unpackFloatVector(weights.weights.bHead, NUM_OUTPUTS)
  const fade = unpackFloatVector(weights.weights.fade, H)
  const fingerprint = fingerprintOf(weights)

  // Persistent recurrent memory and scratch buffers (allocated once).
  const h = new Float32Array(H)
  const hNext = new Float32Array(H)
  const hFaded = new Float32Array(H)
  const hPeek = new Float32Array(H)
  const hReplay = new Float32Array(H)
  const hReplayNext = new Float32Array(H)
  const giBuf = new Float32Array(threeH)
  const ghBuf = new Float32Array(threeH)
  const outBuf = new Float32Array(NUM_OUTPUTS)
  const probsBuf = new Float32Array(NUM_EMOTIONS)
  const baseProbsBuf = new Float32Array(NUM_EMOTIONS)
  const altProbsBuf = new Float32Array(NUM_EMOTIONS)

  let lastT = 0

  // Pre-allocated 16-slot ring buffer for `because()` with zero per-step allocation.
  const histHBefore = new Float32Array(HISTORY_CAPACITY * H)
  const histEventIdx = new Int32Array(HISTORY_CAPACITY)
  const histT = new Float64Array(HISTORY_CAPACITY)
  const histPrevT = new Float64Array(HISTORY_CAPACITY)
  const histEnergy = new Float32Array(HISTORY_CAPACITY)
  const histAsleep = new Uint8Array(HISTORY_CAPACITY)
  const histFam = new Float32Array(HISTORY_CAPACITY)
  const histHour = new Float32Array(HISTORY_CAPACITY)
  let histHead = 0
  let histCount = 0

  function runGruStep(
    tokenIdx: number,
    dtPrev: number,
    t: number,
    energy: number,
    asleep: boolean,
    familiarity: number,
    hour: number,
    hIn: Float32Array,
    hOut: Float32Array,
  ): void {
    const dt = Math.min(MAX_SECONDS, dtPrev > 0 ? dtPrev : 0)
    for (let i = 0; i < H; i++) {
      hFaded[i] = hIn[i] * Math.exp(-dt * fade[i])
    }
    const fDt = Math.log1p(dt) / TIME_LOG_DIVISOR
    const fT = Math.log1p(Math.min(MAX_SECONDS, t > 0 ? t : 0)) / TIME_LOG_DIVISOR
    const fEnergy = clamp01(energy)
    const fAsleep = asleep ? 1 : 0
    const fFam = clamp01(familiarity)
    const normHour = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 0
    const angle = TWO_PI * (normHour / 24)
    const fSin = Math.sin(angle)
    const fCos = Math.cos(angle)

    // Sparse one-hot lookup + 7 dense scalars for W_ih @ x + b_ih, plus W_hh @ h + b_hh.
    for (let row = 0; row < threeH; row++) {
      const iOff = row * INPUT_DIM
      giBuf[row] =
        bIh[row] +
        wIh[iOff + tokenIdx] +
        wIh[iOff + 42] * fDt +
        wIh[iOff + 43] * fT +
        wIh[iOff + 44] * fEnergy +
        wIh[iOff + 45] * fAsleep +
        wIh[iOff + 46] * fFam +
        wIh[iOff + 47] * fSin +
        wIh[iOff + 48] * fCos

      const hOff = row * H
      let acc = bHh[row]
      for (let k = 0; k < H; k++) {
        acc += wHh[hOff + k] * hFaded[k]
      }
      ghBuf[row] = acc
    }

    const twoH = H + H
    for (let i = 0; i < H; i++) {
      const r = sigmoid(giBuf[i] + ghBuf[i])
      const z = sigmoid(giBuf[H + i] + ghBuf[H + i])
      const n = Math.tanh(giBuf[twoH + i] + r * ghBuf[twoH + i])
      hOut[i] = (1 - z) * n + z * hFaded[i]
    }
  }

  function runPeekInto(
    hBase: Float32Array,
    baseLastT: number,
    context: FeelingContext,
    targetProbs: Float32Array,
  ): void {
    const t = clampNonNegative(context.t)
    const dtPrev = t > baseLastT ? t - baseLastT : 0
    runGruStep(
      QUERY_INDEX,
      dtPrev,
      t,
      context.energy,
      context.asleep,
      context.familiarity,
      context.hour,
      hBase,
      hPeek,
    )

    for (let r = 0; r < NUM_OUTPUTS; r++) {
      const off = r * H
      let acc = bHead[r]
      for (let k = 0; k < H; k++) {
        acc += wHead[off + k] * hPeek[k]
      }
      outBuf[r] = acc
    }

    let maxLogit = outBuf[0]
    for (let i = 1; i < NUM_EMOTIONS; i++) {
      if (outBuf[i] > maxLogit) maxLogit = outBuf[i]
    }
    let expSum = 0
    for (let i = 0; i < NUM_EMOTIONS; i++) {
      const e = Math.exp(outBuf[i] - maxLogit)
      targetProbs[i] = e
      expSum += e
    }
    const invSum = expSum > 0 ? 1 / expSum : 1 / NUM_EMOTIONS
    for (let i = 0; i < NUM_EMOTIONS; i++) {
      targetProbs[i] *= invSum
    }
  }

  function step(event: FeelingEvent, context: FeelingContext): void {
    const evIdx = EVENT_TO_INDEX[event]
    if (evIdx === undefined) {
      throw new Error(`Unknown FeelingEvent: ${String(event)}`)
    }
    const t = clampNonNegative(context.t)
    const energy = clamp01(context.energy)
    const asleep = Boolean(context.asleep)
    const fam = clamp01(context.familiarity)
    const hour = Number.isFinite(context.hour) ? ((context.hour % 24) + 24) % 24 : 0
    const dtPrev = t > lastT ? t - lastT : 0

    // Record pre-step hidden state and event context into pre-allocated ring buffer.
    const slot = histHead
    const baseOff = slot * H
    for (let i = 0; i < H; i++) {
      histHBefore[baseOff + i] = h[i]
    }
    histEventIdx[slot] = evIdx
    histT[slot] = t
    histPrevT[slot] = lastT
    histEnergy[slot] = energy
    histAsleep[slot] = asleep ? 1 : 0
    histFam[slot] = fam
    histHour[slot] = hour

    histHead = (slot + 1) % HISTORY_CAPACITY
    if (histCount < HISTORY_CAPACITY) {
      histCount++
    }

    runGruStep(evIdx, dtPrev, t, energy, asleep, fam, hour, h, hNext)
    for (let i = 0; i < H; i++) {
      h[i] = hNext[i]
    }
    lastT = t
  }

  function peek(context: FeelingContext): Feelings {
    runPeekInto(h, lastT, context, probsBuf)

    let topIdx = 0
    for (let i = 1; i < NUM_EMOTIONS; i++) {
      if (probsBuf[i] > probsBuf[topIdx]) {
        topIdx = i
      }
    }
    let secondIdx = topIdx === 0 ? 1 : 0
    for (let i = 0; i < NUM_EMOTIONS; i++) {
      if (i !== topIdx && probsBuf[i] > probsBuf[secondIdx]) {
        secondIdx = i
      }
    }

    const valence = Math.tanh(outBuf[NUM_EMOTIONS])
    const arousal = sigmoid(outBuf[NUM_EMOTIONS + 1])

    return {
      p: {
        happy: probsBuf[0],
        sad: probsBuf[1],
        sulky: probsBuf[2],
        excited: probsBuf[3],
        shy: probsBuf[4],
        sleepy: probsBuf[5],
      },
      valence,
      arousal,
      top: FEELING_EMOTIONS[topIdx],
      second: FEELING_EMOTIONS[secondIdx],
    }
  }

  function because(context: FeelingContext): FeelingAttribution | null {
    if (histCount === 0) {
      return null
    }

    runPeekInto(h, lastT, context, baseProbsBuf)
    let topIdx = 0
    for (let i = 1; i < NUM_EMOTIONS; i++) {
      if (baseProbsBuf[i] > baseProbsBuf[topIdx]) {
        topIdx = i
      }
    }
    const baseTopProb = baseProbsBuf[topIdx]
    const baseValence = Math.tanh(outBuf[NUM_EMOTIONS])
    const ctxT = clampNonNegative(context.t)

    const startPos = (histHead - histCount + HISTORY_CAPACITY) % HISTORY_CAPACITY
    let bestDelta = -Infinity
    let bestSlot = -1

    for (let k = 0; k < histCount; k++) {
      const dropSlot = (startPos + k) % HISTORY_CAPACITY
      const baseOff = dropSlot * H
      for (let i = 0; i < H; i++) {
        hReplay[i] = histHBefore[baseOff + i]
      }
      let replayPrevT = histPrevT[dropSlot]

      for (let j = k + 1; j < histCount; j++) {
        const slot = (startPos + j) % HISTORY_CAPACITY
        const evT = histT[slot]
        const dtPrev = evT > replayPrevT ? evT - replayPrevT : 0
        runGruStep(
          histEventIdx[slot],
          dtPrev,
          evT,
          histEnergy[slot],
          histAsleep[slot] === 1,
          histFam[slot],
          histHour[slot],
          hReplay,
          hReplayNext,
        )
        for (let i = 0; i < H; i++) {
          hReplay[i] = hReplayNext[i]
        }
        replayPrevT = evT
      }

      runPeekInto(hReplay, replayPrevT, context, altProbsBuf)
      // Valence spans [-1, 1], twice the range of a probability.
      const pull = ((baseValence - Math.tanh(outBuf[NUM_EMOTIONS])) * VALENCE_SIGN[topIdx]) / 2
      const delta = Math.max(baseTopProb - altProbsBuf[topIdx], pull)
      if (delta > bestDelta) {
        bestDelta = delta
        bestSlot = dropSlot
      }
    }

    if (bestSlot < 0 || bestDelta < BECAUSE_THRESHOLD) {
      return null
    }

    return {
      event: FEELING_EVENTS[histEventIdx[bestSlot]],
      ageSec: Math.max(0, ctxT - histT[bestSlot]),
      share: Math.min(1, Math.max(0, bestDelta)),
    }
  }

  function snapshot(): FeelingsSnapshot {
    const hOut = new Array<number>(H)
    for (let i = 0; i < H; i++) {
      hOut[i] = h[i]
    }
    return {
      version: fingerprint,
      hiddenSize: H,
      lastT,
      h: hOut,
    }
  }

  function restore(raw: unknown): boolean {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      return false
    }
    const obj = raw as Record<string, unknown>
    const keys = Object.keys(obj)
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]
      if (k !== 'version' && k !== 'hiddenSize' && k !== 'lastT' && k !== 'h') {
        return false
      }
    }
    if (obj.version !== fingerprint) return false
    if (obj.hiddenSize !== H) return false
    if (typeof obj.lastT !== 'number' || !Number.isFinite(obj.lastT) || obj.lastT < 0) {
      return false
    }
    if (!Array.isArray(obj.h) || obj.h.length !== H) {
      return false
    }
    for (let i = 0; i < H; i++) {
      const v = obj.h[i]
      if (typeof v !== 'number' || !Number.isFinite(v) || v < -1.0001 || v > 1.0001) {
        return false
      }
    }

    for (let i = 0; i < H; i++) {
      h[i] = obj.h[i] as number
    }
    lastT = obj.lastT
    histHead = 0
    histCount = 0
    return true
  }

  function reset(): void {
    h.fill(0)
    lastT = 0
    histHead = 0
    histCount = 0
  }

  return {
    step,
    peek,
    because,
    snapshot,
    restore,
    reset,
  }
}
