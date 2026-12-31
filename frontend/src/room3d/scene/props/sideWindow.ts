import type { Daypart } from '../lighting'
import { seeded } from './artwork'

// The valley outside the side window, at each hour. Coordinates are in a 600 × 400 view; the open
// blind covers the view down to about y 95, and the ridges start near y 175.
const W = 600
const H = 400

/** One drifting band of cloud: how many sprites, where, how big, how fast (view units/s) and how clear. */
interface CloudBand {
  y: number
  count: number
  width: number
  height: number
  /** Horizontal stretch of each puff: high for thin streaks, low for rounded cumulus. */
  stretch: number
  speed: number
  alpha: number
}

interface Sky {
  /** Top of the visible sky to the horizon, 3–4 stops. */
  stops: [number, string][]
  /** The haze that sits on the far ridges and along the horizon. */
  haze: string
  ridges: [string, string, string]
  trees: string
  light: Light
  clouds: {
    body: string
    /** Where the sun or moon catches them, and the side away from it (with how dark it goes). */
    rim: string
    shade: string
    shadeAlpha: number
    /** Unit direction, in the view, the light comes from. */
    toward: [number, number]
    bands: CloudBand[]
  }
  rain: { color: string; width: number; alpha: number }
}

type Light =
  | { kind: 'sun'; x: number; y: number; r: number; core: string; glow: string; glowReach: number; afterglow?: { color: string; rx: number; ry: number; alpha: number } }
  | { kind: 'moon'; x: number; y: number; r: number; core: string }

const skies: Record<Daypart, Sky> = {
  morning: {
    stops: [[0, '#6d9ed1'], [0.48, '#b8cce0'], [0.84, '#f3d2b3'], [1, '#f7dcc0']],
    haze: '#f6dcc4',
    ridges: ['#c2adaa', '#a0a7a1', '#748a7e'], trees: '#596f66',
    light: { kind: 'sun', x: 162, y: 212, r: 15, core: '#fff7e4', glow: '#ffd9a6', glowReach: 8, afterglow: { color: '#ffe0b8', rx: 200, ry: 60, alpha: 0.35 } },
    clouds: {
      body: '#fbefe6', rim: '#ffd6a0', shade: '#b4bfd6', shadeAlpha: 0.35, toward: [-0.85, 0.5],
      bands: [
        { y: 212, count: 3, width: 230, height: 22, stretch: 3.4, speed: 1.1, alpha: 0.5 },
        { y: 168, count: 3, width: 190, height: 26, stretch: 2.6, speed: 2.2, alpha: 0.62 },
        { y: 122, count: 2, width: 170, height: 28, stretch: 2.2, speed: 3.4, alpha: 0.7 },
      ],
    },
    rain: { color: '255, 248, 236', width: 1.1, alpha: 0.24 },
  },
  day: {
    stops: [[0, '#4b88c9'], [0.5, '#7eb2e0'], [0.88, '#cfe3f2'], [1, '#dcebf5']],
    haze: '#e2edf5',
    ridges: ['#98b4b9', '#799b96', '#638973'], trees: '#486f60',
    light: { kind: 'sun', x: 452, y: 140, r: 12, core: '#fffdf2', glow: '#fff6dc', glowReach: 8 },
    clouds: {
      body: '#ffffff', rim: '#ffffff', shade: '#c3d3e6', shadeAlpha: 0.4, toward: [0.55, -0.83],
      bands: [
        { y: 214, count: 4, width: 150, height: 24, stretch: 2.4, speed: 1.4, alpha: 0.55 },
        { y: 170, count: 3, width: 170, height: 40, stretch: 1.55, speed: 2.6, alpha: 0.78 },
        { y: 124, count: 2, width: 200, height: 50, stretch: 1.35, speed: 3.8, alpha: 0.9 },
      ],
    },
    rain: { color: '255, 248, 236', width: 1.1, alpha: 0.24 },
  },
  sunset: {
    stops: [[0, '#2e355c'], [0.4, '#8a4f66'], [0.74, '#d97c4a'], [1, '#f2b973']],
    haze: '#eeaa76',
    ridges: ['#c28781', '#987378', '#725d67'], trees: '#514953',
    light: {
      kind: 'sun', x: 426, y: 238, r: 21, core: '#ffe7b0', glow: '#ffc27a', glowReach: 5,
      afterglow: { color: '#ffb36b', rx: 260, ry: 82, alpha: 0.5 },
    },
    clouds: {
      body: '#a5708a', rim: '#ffb48a', shade: '#7a5878', shadeAlpha: 0.22, toward: [0.25, 0.97],
      bands: [
        { y: 216, count: 3, width: 240, height: 16, stretch: 4, speed: 0.9, alpha: 0.75 },
        { y: 176, count: 3, width: 210, height: 22, stretch: 3, speed: 1.8, alpha: 0.72 },
        { y: 130, count: 2, width: 190, height: 26, stretch: 2.6, speed: 2.8, alpha: 0.68 },
      ],
    },
    rain: { color: '255, 236, 214', width: 1.1, alpha: 0.24 },
  },
  night: {
    stops: [[0, '#0d1526'], [0.55, '#1c2d4a'], [1, '#334866']],
    haze: '#45507a',
    ridges: ['#586581', '#45546d', '#35455c'], trees: '#29394a',
    light: { kind: 'moon', x: 438, y: 150, r: 17, core: '#fbf1d4' },
    clouds: {
      body: '#4c5d80', rim: '#b9c8e6', shade: '#2c3a56', shadeAlpha: 0.2, toward: [0.6, -0.8],
      bands: [
        { y: 206, count: 2, width: 230, height: 16, stretch: 3.6, speed: 0.8, alpha: 0.34 },
        { y: 162, count: 2, width: 200, height: 20, stretch: 3, speed: 1.6, alpha: 0.3 },
      ],
    },
    // Thinner and fainter than by day: a few silver threads in the dark.
    rain: { color: '196, 210, 238', width: 0.7, alpha: 0.14 },
  },
}

/** Ridge outlines (far, middle, near) and the treeline: the same valley at every hour. */
type Curves = number[][]
const RIDGES: [number, Curves][] = [
  [253, [[80, 232, 94, 203, 132, 225], [207, 263, 214, 258, 287, 213], [339, 175, 360, 231, 403, 251], [482, 282, 531, 220, 600, 221]]],
  [293, [[64, 253, 123, 243, 194, 267], [285, 302, 321, 299, 407, 256], [493, 211, 550, 250, 600, 260]]],
  [296, [[70, 276, 143, 313, 211, 334], [310, 365, 430, 329, 505, 302], [552, 282, 580, 281, 600, 285]]],
]
const TREELINE: [number, Curves] = [335, [[92, 326, 176, 373, 296, 363], [437, 354, 502, 326, 600, 335]]]

/** `#rrggbb` with an alpha 0–1, for canvas gradients. */
function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toFixed(3)})`
}

function layer(scale: number, w = W, h = H) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * scale)
  canvas.height = Math.ceil(h * scale)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  return { canvas, ctx }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, inner: number, outer: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, inner, x, y, outer)
  for (const [at, color] of stops) g.addColorStop(at, color)
  ctx.fillStyle = g
  ctx.fillRect(x - outer, y - outer, outer * 2, outer * 2)
}

/** A sharp crescent, lit on the right, with the dark of the disc taken out. */
function crescent(scale: number, r: number, core: string) {
  const size = r * 2 + 4
  const { canvas, ctx } = layer(scale, size, size)
  const c = size / 2
  const lit = ctx.createLinearGradient(c - r, c - r, c + r, c + r)
  lit.addColorStop(0, rgba(core, 0.92))
  lit.addColorStop(1, core)
  ctx.fillStyle = lit
  ctx.beginPath()
  ctx.arc(c, c, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.arc(c - r * 0.42, c - r * 0.2, r * 0.9, 0, Math.PI * 2)
  ctx.fill()
  return canvas
}

/** The sky behind everything: the gradient, the sun or moon with its halo, the faint stars, the horizon haze. */
function paintSky(sky: Sky, scale: number) {
  const { canvas, ctx } = layer(scale)
  const gradient = ctx.createLinearGradient(0, 40, 0, 262)
  for (const [at, color] of sky.stops) gradient.addColorStop(at, color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, W, H)

  const light = sky.light
  if (light.kind === 'sun') {
    if (light.afterglow) {
      // A low, wide afterglow along the ridges.
      const { color, rx, ry, alpha } = light.afterglow
      ctx.save()
      ctx.translate(light.x, light.y)
      ctx.scale(rx / ry, 1)
      glow(ctx, 0, 0, 0, ry, [[0, rgba(color, alpha)], [0.45, rgba(color, alpha * 0.45)], [1, rgba(color, 0)]])
      ctx.restore()
    }
    const reach = light.r * light.glowReach
    glow(ctx, light.x, light.y, light.r * 0.6, reach, [
      [0, rgba(light.glow, 0.7)], [0.18, rgba(light.glow, 0.32)], [0.5, rgba(light.glow, 0.1)], [1, rgba(light.glow, 0)],
    ])
    glow(ctx, light.x, light.y, 0, light.r * 1.25, [[0, light.core], [0.78, light.core], [1, rgba(light.core, 0)]])
  } else {
    // Two soft halos, pale cream at the moon to faint blue, gone into the sky: no flat white ring.
    // They are painted apart and the disc cut out of them, so the dark of the moon is sky with a
    // trace of earthshine, and the crescent's edge stays sharp.
    const reach = light.r * 6
    const halo = layer(scale, reach * 2, reach * 2)
    glow(halo.ctx, reach, reach, light.r, light.r * 2.6, [[0, 'rgba(255, 242, 212, 0.22)'], [1, 'rgba(255, 242, 212, 0)']])
    glow(halo.ctx, reach, reach, light.r, reach, [[0, 'rgba(150, 178, 228, 0.16)'], [0.5, 'rgba(120, 150, 210, 0.06)'], [1, 'rgba(120, 150, 210, 0)']])
    halo.ctx.globalCompositeOperation = 'destination-out'
    halo.ctx.beginPath()
    halo.ctx.arc(reach, reach, light.r, 0, Math.PI * 2)
    halo.ctx.fill()
    halo.ctx.globalCompositeOperation = 'source-over'
    halo.ctx.fillStyle = 'rgba(150, 168, 205, 0.07)'
    halo.ctx.fill()
    ctx.drawImage(halo.canvas, light.x - reach, light.y - reach, reach * 2, reach * 2)
    const moon = crescent(scale, light.r, light.core)
    const size = light.r * 2 + 4
    ctx.drawImage(moon, light.x - size / 2, light.y - size / 2, size, size)
    // The many faint stars: fixed; the brighter ones twinkle in paintView.
    const random = seeded(71)
    for (let i = 0; i < 110; i++) {
      const sx = random() * W, sy = 92 + random() * 150
      if (Math.hypot(sx - light.x, sy - light.y) < light.r * 3) continue
      const fade = 1 - Math.max(0, (sy - 170) / 80)
      ctx.fillStyle = `rgba(206, 216, 238, ${((0.22 + random() * 0.26) * fade).toFixed(3)})`
      ctx.beginPath()
      ctx.arc(sx, sy, 0.45 + random() * 0.25, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Atmospheric depth: the air thickens toward the horizon.
  const haze = ctx.createLinearGradient(0, 168, 0, 262)
  haze.addColorStop(0, rgba(sky.haze, 0))
  haze.addColorStop(1, rgba(sky.haze, 0.5))
  ctx.fillStyle = haze
  ctx.fillRect(0, 168, W, H - 168)
  return canvas
}

/** One cloud: soft puffs along a band, lit on the side toward the light and shaded on the other. */
function cloudSprite(sky: Sky, band: CloudBand, seed: number, scale: number) {
  const pad = band.height
  const { canvas, ctx } = layer(scale, band.width + pad * 2, band.height * 2 + pad)
  const random = seeded(seed)
  const { body, rim, shade, shadeAlpha, toward } = sky.clouds
  const puffs: [number, number, number][] = []
  const n = Math.round(band.width / (band.height * 0.55))
  for (let i = 0; i < n; i++) {
    const u = (i + random() * 0.6) / n
    // Fuller in the middle, tapering to wisps at either end.
    const taper = Math.sin(Math.PI * Math.min(1, Math.max(0, u)))
    const r = band.height * (0.28 + 0.42 * taper) * (0.75 + random() * 0.5)
    puffs.push([pad + u * band.width, band.height + pad * 0.5 - taper * band.height * 0.25 + (random() - 0.5) * band.height * 0.35, r])
  }
  const puff = (x: number, y: number, r: number, color: string, alpha: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(band.stretch, 1)
    glow(ctx, 0, 0, 0, r, [[0, rgba(color, alpha)], [0.55, rgba(color, alpha * 0.6)], [1, rgba(color, 0)]])
    ctx.restore()
  }
  for (const [x, y, r] of puffs) puff(x, y, r, body, 0.9)
  // Light and shade stay on the cloud: drawn only where it already is.
  ctx.globalCompositeOperation = 'source-atop'
  for (const [x, y, r] of puffs) puff(x - toward[0] * r * 0.55 * band.stretch, y - toward[1] * r * 0.55, r, shade, shadeAlpha)
  // The rim: small puffs pushed toward the light, so only the edge that faces it brightens.
  for (const [x, y, r] of puffs) puff(x + toward[0] * r * 0.7 * band.stretch, y + toward[1] * r * 0.7, r * 0.62, rim, 0.8)
  return { canvas, w: band.width + pad * 2, h: band.height * 2 + pad, pad }
}

/** Everything from the far ridge forward, with haze between the ranges. */
function paintLand(sky: Sky, scale: number) {
  const { canvas, ctx } = layer(scale)
  const ridge = (fill: string, [start, curves]: [number, Curves]) => {
    ctx.beginPath()
    ctx.moveTo(0, start)
    for (const [a, b, c, d, ex, ey] of curves) ctx.bezierCurveTo(a, b, c, d, ex, ey)
    ctx.lineTo(W, H)
    ctx.lineTo(0, H)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  const mist = (top: number, bottom: number, alpha: number, color = sky.haze) => {
    const g = ctx.createLinearGradient(0, top, 0, bottom)
    g.addColorStop(0, rgba(color, 0))
    g.addColorStop(0.6, rgba(color, alpha))
    g.addColorStop(1, rgba(color, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, top, W, bottom - top)
  }
  // Haze lies on the ranges drawn so far (source-atop), never on the sky above them.
  const onLand = (paint: () => void) => {
    ctx.globalCompositeOperation = 'source-atop'
    paint()
    ctx.globalCompositeOperation = 'source-over'
  }
  ridge(sky.ridges[0], RIDGES[0])
  // The far range sits deepest in the air: washed over, with mist pooled at its foot.
  onLand(() => {
    ctx.fillStyle = rgba(sky.haze, 0.22)
    ctx.fillRect(0, 160, W, 140)
    mist(222, 290, 0.55)
  })
  ridge(sky.ridges[1], RIDGES[1])
  onLand(() => mist(250, 318, 0.32))
  if (sky === skies.morning) mist(265, 319, 0.62, '#fff0d6')
  ridge(sky.ridges[2], RIDGES[2])
  ctx.fillStyle = sky.trees
  for (let i = 0; i < 38; i++) {
    const tx = i * 16.5
    const base = 339 + 30 * Math.sin(tx / W * Math.PI) + 8 * Math.sin(i * 1.7)
    const tall = 20 + 16 * Math.cos(i * 2.3) + 24 * Math.abs(tx / W - .5)
    ctx.beginPath()
    ctx.moveTo(tx, base - tall)
    ctx.lineTo(tx + tall * .22, base - tall * .32)
    ctx.lineTo(tx + tall * .14, base - tall * .36)
    ctx.lineTo(tx + tall * .31, base)
    ctx.lineTo(tx - tall * .31, base)
    ctx.lineTo(tx - tall * .14, base - tall * .36)
    ctx.lineTo(tx - tall * .22, base - tall * .32)
    ctx.fill()
  }
  ridge(sky.trees, TREELINE)
  return canvas
}

interface Layers {
  part: Daypart
  scale: number
  sky: HTMLCanvasElement
  land: HTMLCanvasElement
  clouds: { sprite: ReturnType<typeof cloudSprite>; band: CloudBand; offset: number }[]
}

// Only the hour on show is kept: a change of daypart paints its layers once (a few ms).
let cached: Layers | null = null

function layersFor(part: Daypart, scale: number): Layers {
  if (cached && cached.part === part && cached.scale === scale) return cached
  const sky = skies[part]
  const clouds: Layers['clouds'] = []
  sky.clouds.bands.forEach((band, b) => {
    for (let i = 0; i < band.count; i++) {
      clouds.push({ sprite: cloudSprite(sky, band, 101 + b * 37 + i * 11, scale), band, offset: (i + b * 0.37) / band.count })
    }
  })
  cached = { part, scale, sky: paintSky(sky, scale), land: paintLand(sky, scale), clouds }
  return cached
}

/**
 * Paints the view at an hour: the sky and its light, two or three bands of cloud drifting across,
 * the brighter stars twinkling at night, the hills and pines, and now and then a light shower. The
 * still parts are painted once per hour of day; each call only composes them, so it stays cheap at
 * the ~2 Hz the room repaints the window.
 */
export function paintView(ctx: CanvasRenderingContext2D, part: Daypart, timeSec = 0) {
  const sky = skies[part]
  // The caller paints at a scale (1.5×); the layers are made at it, so they map 1:1 onto the texture.
  const a = ctx.getTransform?.().a
  const scale = typeof a === 'number' && a > 0 ? a : 1
  const layers = layersFor(part, scale)
  ctx.drawImage(layers.sky, 0, 0, W, H)

  if (part === 'night' && sky.light.kind === 'moon') {
    // A few bright stars and more mid ones, twinkling; the faint ones are in the sky layer.
    const { x, y, r } = sky.light
    const random = seeded(29)
    for (let i = 0; i < 34; i++) {
      const sx = random() * W, sy = 94 + random() * 128
      const bright = i < 7
      if (Math.hypot(sx - x, sy - y) < r * 3.2) continue
      const twinkle = 0.6 + 0.4 * Math.sin(timeSec * (0.8 + (i % 5) * 0.27) + i * 1.7)
      const size = bright ? 1.25 : 0.8
      if (bright) glow(ctx, sx, sy, 0, size * 4, [[0, `rgba(255, 244, 222, ${(0.32 * twinkle).toFixed(3)})`], [1, 'rgba(255, 244, 222, 0)']])
      ctx.fillStyle = bright ? `rgba(255, 246, 228, ${(0.95 * twinkle).toFixed(3)})` : `rgba(214, 222, 242, ${(0.62 * twinkle).toFixed(3)})`
      ctx.beginPath()
      ctx.arc(sx, sy, size, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  for (const { sprite, band, offset } of layers.clouds) {
    const span = W + sprite.w
    const left = (((offset * span + timeSec * band.speed) % span) + span) % span - sprite.w
    ctx.globalAlpha = band.alpha
    ctx.drawImage(sprite.canvas, left, band.y - sprite.h / 2, sprite.w, sprite.h)
  }
  ctx.globalAlpha = 1

  ctx.drawImage(layers.land, 0, 0, W, H)

  // Occasional lightweight passing rain shower (~20s every 110s, soft diagonal streaks)
  const cycle = timeSec % 110
  if (cycle > 72 && cycle < 94) {
    const fade = Math.min(1, (cycle - 72) / 3, (94 - cycle) / 3)
    ctx.save()
    ctx.strokeStyle = `rgba(${sky.rain.color}, ${(sky.rain.alpha * fade).toFixed(3)})`
    ctx.lineWidth = sky.rain.width
    ctx.beginPath()
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 53 + timeSec * 120) % (W + 40)) - 20
      const ry = ((i * 89 + timeSec * 360) % (H + 40)) - 20
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 5, ry + 16)
    }
    ctx.stroke()
    ctx.restore()
  }
}
