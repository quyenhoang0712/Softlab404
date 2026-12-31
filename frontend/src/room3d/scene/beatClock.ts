/** Where the music is: beats counted since it was first heard (whole numbers fall on the beat), and how fast they come. */
export interface Beat { count: number; perSecond: number }

/** The music is sampled into this many bins a second, however unevenly the frames come. */
const RATE = 30
/** Seconds of music the tempo is told from. */
const WINDOW_S = 8
const BINS = RATE * WINDOW_S
/** No tempo is told before this much has been heard. */
const MIN_HEARD_S = 3
/** Beats looked for: 70 to 170 a minute. A song outside is danced to at half or double its tempo, as people do. */
const MIN_LAG = 60 / 170
const MAX_LAG = 60 / 70
const LOOK_EVERY_S = 0.5
/** How alike the music must be one beat later: below, there is no telling (speech, a quiet intro). */
const SURE = 0.3
/** A tempo once found is kept through a break in the drums this long. */
const HOLD_S = 6

/**
 * Finds the beat in how hard the bass hits (0 to 1, as the speakers show it): the tempo from how the hits repeat, the
 * phase from where they fall. The count never jumps: it runs a little faster or slower until it is on the beat.
 */
export function createBeatClock() {
  const bins = new Float32Array(BINS)
  /** The bin of absolute number n is bins[n % BINS]; the newest is `head`. */
  let head = -1
  let firstAt = -1
  let lastAt = -1
  let lastLevel = 0
  let lookedAt = -1
  let sureAt = -Infinity
  let period = 0
  /** The tempo told by the last look: two in a row must agree before it is believed. */
  let guess = 0
  /** A time at which a beat falls. */
  let anchor = 0
  let count = 0

  const forget = () => {
    bins.fill(0)
    head = -1
    firstAt = lastAt = lookedAt = -1
    lastLevel = 0
    sureAt = -Infinity
    period = guess = 0
    count = 0
  }

  const at = (n: number) => (n < 0 || n <= head - BINS ? 0 : bins[n % BINS])

  /** How alike the music is `lag` bins later. */
  const alike = (lag: number, from: number, mean: number) => {
    let sum = 0
    for (let n = from + lag; n <= head; n++) sum += (at(n) - mean) * (at(n - lag) - mean)
    return sum / (head - from - lag + 1)
  }

  const look = (nowSec: number) => {
    const from = Math.max(Math.ceil(firstAt * RATE), head - BINS + 1)
    const heard = head - from + 1
    if (heard < MIN_HEARD_S * RATE) return
    let mean = 0
    for (let n = from; n <= head; n++) mean += at(n)
    mean /= heard
    const power = alike(0, from, mean)
    if (power < 1e-5) return
    const lo = Math.floor(MIN_LAG * RATE) - 1, hi = Math.ceil(MAX_LAG * RATE) + 1
    let best = -1, bestScore = 0
    const r = new Float32Array(hi + 1)
    for (let lag = lo; lag <= hi; lag++) r[lag] = alike(lag, from, mean) / power
    for (let lag = lo + 1; lag < hi; lag++) {
      if (r[lag] < r[lag - 1] || r[lag] < r[lag + 1]) continue
      // Most music is felt near 115 a minute; the tempo in use is left only for a clearly better one.
      const s = lag / RATE
      const usual = Math.exp(-0.5 * (Math.log2(s / 0.52) / 0.9) ** 2)
      const score = r[lag] * usual * (period && Math.abs(s - period) < 0.04 ? 1.2 : 1)
      if (score > bestScore) { bestScore = score; best = lag }
    }
    if (best < 0 || r[best] < SURE) return
    // Over several beats the period is told far finer than one bin.
    let lag = best + peakOffset(r[best - 1], r[best], r[best + 1])
    for (const times of [2, 4, 8]) {
      const near = Math.round(lag * times)
      if (near + 1 > heard * 0.6) break
      let top = near, topR = -Infinity
      for (let n = near - 1; n <= near + 1; n++) {
        const v = alike(n, from, mean)
        if (v > topR) { topR = v; top = n }
      }
      if (topR < SURE * power * 0.7) break
      lag = (top + peakOffset(alike(top - 1, from, mean), topR, alike(top + 1, from, mean))) / times
    }
    const told = lag / RATE
    const agreed = Math.abs(told - guess) < 0.05 * told
    guess = told
    if (!agreed) return
    period = told
    sureAt = nowSec
    // Where in the beat the hits fall, on average over the last seconds.
    let x = 0, y = 0
    const since = Math.max(from, head - 5 * RATE)
    for (let n = since; n <= head; n++) {
      const rise = Math.max(0, at(n) - at(n - 1))
      // A frame shows a hit a little after it sounds; one bin back evens that out best, measured at 15 and 60 frames a second.
      const turn = (2 * Math.PI * (n + 1)) / lag
      x += rise * Math.cos(turn)
      y += rise * Math.sin(turn)
    }
    anchor = (Math.atan2(y, x) / (2 * Math.PI)) * period
  }

  return {
    forget,
    /** Hears the music now, and says where the beat is; null while it cannot be told. */
    hear(level: number, nowSec: number): Beat | null {
      // Looked away for long (a hidden tab), or the clock went back: what was heard joins up no more.
      if (lastAt >= 0 && (nowSec < lastAt || nowSec - lastAt > 1.5)) forget()
      const n = Math.floor(nowSec * RATE)
      if (head < 0) { head = n; firstAt = nowSec; bins[n % BINS] = level }
      else {
        const span = Math.max(1, n - head)
        for (let k = head + 1; k <= n; k++) bins[k % BINS] = lastLevel + ((level - lastLevel) * (k - head)) / span
        if (n === head) bins[n % BINS] = Math.max(bins[n % BINS], level)
        head = n
      }
      const dt = lastAt < 0 ? 0 : nowSec - lastAt
      lastAt = nowSec
      lastLevel = level
      if (lookedAt < 0 || nowSec - lookedAt >= LOOK_EVERY_S) { lookedAt = nowSec; look(nowSec) }
      if (!period || nowSec - sureAt > HOLD_S) return null
      const perSecond = 1 / period
      const due = (nowSec - anchor) / period
      const off = due - count - Math.round(due - count)
      count += dt * perSecond + Math.max(-0.35 * dt * perSecond, Math.min(0.35 * dt * perSecond, off))
      return { count, perSecond }
    },
  }
}

/** Where between three samples a peak lies, from the middle one, by the parabola through them. */
function peakOffset(a: number, b: number, c: number) {
  const bend = a - 2 * b + c
  return bend < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0
}
