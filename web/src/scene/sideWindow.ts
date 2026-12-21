import * as T from 'three'
import { texture, wallFinish } from './artwork'
import { Model, picture } from './geometry'
import type { Daypart } from './lighting'

const centerZ = 1.07
const centerY = 2.13
const width = 2.06
const height = 1.43
const halfPi = Math.PI / 2

interface Sky {
  top: string
  horizon: string
  haze: string
  ridges: [string, string, string]
  trees: string
  disc: [number, number, number, string]
}

const skies: Record<Daypart, Sky> = {
  morning: {
    top: '#abc6d4', horizon: '#ffe1b3', haze: '#fff1da',
    ridges: ['#c2adaa', '#a0a7a1', '#748a7e'], trees: '#596f66',
    disc: [.27, .55, .078, '#fff6cf'],
  },
  day: {
    top: '#79b6d6', horizon: '#d9ece4', haze: '#fbf4dc',
    ridges: ['#98b4b9', '#799b96', '#638973'], trees: '#486f60',
    disc: [.75, .37, .063, '#fff5ce'],
  },
  sunset: {
    top: '#a297b5', horizon: '#ffbb7f', haze: '#ffe1ad',
    ridges: ['#c28781', '#987378', '#725d67'], trees: '#514953',
    disc: [.71, .60, .095, '#ffe8ae'],
  },
  night: {
    top: '#203052', horizon: '#6d7698', haze: '#d6def4',
    ridges: ['#586581', '#45546d', '#35455c'], trees: '#29394a',
    disc: [.73, .38, .084, '#fff0c5'],
  },
}

// Paint the same valley at each hour with gentle drifting clouds, twinkling stars,
// and occasional lightweight rain streaks. Coordinates are in a 600 × 400 view.
export function paintView(ctx: CanvasRenderingContext2D, part: Daypart, timeSec = 0) {
  const sky = skies[part]
  const w = 600, h = 400
  const gradient = ctx.createLinearGradient(0, 0, 0, h * .78)
  gradient.addColorStop(0, sky.top)
  gradient.addColorStop(1, sky.horizon)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)

  const [cx, cy, radius, color] = sky.disc
  const x = cx * w, y = cy * h, r = radius * h
  const halo = ctx.createRadialGradient(x, y, r * .7, x, y, r * 2.8)
  halo.addColorStop(0, color + '78')
  halo.addColorStop(1, color + '00')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, w, h)

  if (part === 'night') {
    for (let i = 1; i <= 52; i++) {
      const sx = ((i * 173 + i * i * 13) % 599)
      // Below the roller blind's hem, above the hills.
      const sy = 98 + (i * 67 % 135)
      if (Math.hypot(sx - x, sy - y) < r * 1.4) continue
      const twinkle = 0.55 + 0.45 * Math.sin(timeSec * (0.9 + (i % 5) * 0.25) + i * 1.7)
      ctx.save()
      ctx.globalAlpha = twinkle
      ctx.fillStyle = i % 4 === 0 ? '#fff4da' : '#c8d0e5'
      ctx.beginPath()
      ctx.arc(sx, sy, i % 4 === 0 ? 2.1 : 1.25, 0, 2 * Math.PI)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  if (part === 'night') {
    // Subtract the overlapping portion only inside the lunar disc.
    ctx.save()
    ctx.clip()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.moveTo(x + .48 * r + r * .94, y - r * .27)
    ctx.arc(x + .48 * r, y - r * .27, r * .94, 0, Math.PI * 2)
    ctx.fill('evenodd')
    ctx.restore()
  } else {
    ctx.fill()
    ctx.save()
    ctx.fillStyle = sky.haze
    const cloud = (left: number, base: number, scale: number) => {
      const wrapped = ((left % 760) + 760) % 760 - 140
      ctx.save()
      ctx.translate(wrapped, base)
      ctx.scale(scale, scale * (part === 'day' ? 1 : .49))
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(11, -3, 16, -13, 32, -10)
      ctx.bezierCurveTo(45, -31, 66, -29, 77, -13)
      ctx.bezierCurveTo(97, -16, 106, -4, 126, -2)
      ctx.quadraticCurveTo(143, 4, 94, 4)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    ctx.globalAlpha = part === 'day' ? .88 : .54
    cloud(33 + timeSec * 4.5, part === 'sunset' ? 130 : 102, 1.18)
    cloud(325 + timeSec * 3.1, 158, .72)
    cloud(520 + timeSec * 2.2, 86, .58)
    ctx.restore()
  }

  const ridge = (fill: string, start: number, curves: number[][]) => {
    ctx.beginPath()
    ctx.moveTo(0, start)
    for (const [a, b, c, d, ex, ey] of curves) ctx.bezierCurveTo(a, b, c, d, ex, ey)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  ridge(sky.ridges[0], 253, [[80, 232, 94, 203, 132, 225], [207, 263, 214, 258, 287, 213],
    [339, 175, 360, 231, 403, 251], [482, 282, 531, 220, 600, 221]])
  ridge(sky.ridges[1], 293, [[64, 253, 123, 243, 194, 267], [285, 302, 321, 299, 407, 256],
    [493, 211, 550, 250, 600, 260]])
  if (part === 'morning') {
    const mist = ctx.createLinearGradient(0, 265, 0, 319)
    mist.addColorStop(0, '#fff0d600')
    mist.addColorStop(.62, '#fff0d6a0')
    mist.addColorStop(1, '#fff0d600')
    ctx.fillStyle = mist
    ctx.fillRect(0, 265, w, 54)
  }
  ridge(sky.ridges[2], 296, [[70, 276, 143, 313, 211, 334], [310, 365, 430, 329, 505, 302],
    [552, 282, 580, 281, 600, 285]])
  ctx.fillStyle = sky.trees
  for (let i = 0; i < 38; i++) {
    const tx = i * 16.5
    const base = 339 + 30 * Math.sin(tx / w * Math.PI) + 8 * Math.sin(i * 1.7)
    const tall = 20 + 16 * Math.cos(i * 2.3) + 24 * Math.abs(tx / w - .5)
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
  ridge(sky.trees, 335, [[92, 326, 176, 373, 296, 363], [437, 354, 502, 326, 600, 335]])

  // Occasional lightweight passing rain shower (~20s every 110s, soft diagonal streaks)
  const cycle = timeSec % 110
  if (cycle > 72 && cycle < 94) {
    const fade = Math.min(1, (cycle - 72) / 3, (94 - cycle) / 3)
    ctx.save()
    ctx.strokeStyle = part === 'night' ? `rgba(214, 222, 244, ${(0.22 * fade).toFixed(3)})` : `rgba(255, 248, 236, ${(0.24 * fade).toFixed(3)})`
    ctx.lineWidth = 1.1
    ctx.beginPath()
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 53 + timeSec * 120) % (w + 40)) - 20
      const ry = ((i * 89 + timeSec * 360) % (h + 40)) - 20
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 5, ry + 16)
    }
    ctx.stroke()
    ctx.restore()
  }
}

function wallProfile(w: number, h: number) {
  const wall = new T.Shape()
  const left = -w / 2, right = w / 2, top = h / 2, bottom = -top, r = .045
  wall.moveTo(left + r, bottom)
  wall.lineTo(left, bottom + r)
  wall.lineTo(left, top - r)
  wall.quadraticCurveTo(left, top, left + r, top)
  wall.lineTo(right - r, top)
  wall.quadraticCurveTo(right, top, right, top - r)
  wall.lineTo(right, bottom + r)
  wall.quadraticCurveTo(right, bottom, right - r, bottom)
  wall.closePath()

  // Local +X maps to room -Z after the quarter turn.
  const u = -centerZ, v = centerY - 1.86
  const opening = new T.Path()
  opening.moveTo(u - width / 2, v - height / 2)
  opening.lineTo(u + width / 2, v - height / 2)
  opening.lineTo(u + width / 2, v + height / 2)
  opening.lineTo(u - width / 2, v + height / 2)
  opening.closePath()
  wall.holes.push(opening)
  return wall
}

export function buildWindowWall(m: Model) {
  const shell = new T.ExtrudeGeometry(wallProfile(4.89, 3.68), {
    depth: .21, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2, curveSegments: 3,
  })
  m.add(shell, '#ebe3d3', [-2.875, 1.86, 0], [0, halfPi, 0])

  // Retain the original painted plaster and cut its UV-mapped face at the opening.
  const plaster = new T.ShapeGeometry(wallProfile(4.75, 3.59))
  const pos = plaster.getAttribute('position'), uv = plaster.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 4.75 + .5, pos.getY(i) / 3.59 + .5)
  const face = new T.Mesh(plaster, new T.MeshStandardMaterial({ map: wallFinish(true), roughness: .94 }))
  face.position.set(-2.643, 1.86, 0)
  face.rotation.y = halfPi
  face.receiveShadow = true
  m.group.add(face)

  const z = centerZ, y = centerY
  const stile = .080
  for (const edge of [-1, 1]) {
    m.box([-2.606, y, z + edge * width / 2], [.15, height, stile], '#d9c3a3', .017)
    m.box([-2.606, y + edge * (height + stile) / 2, z], [.15, stile, width + stile], '#e3d2b7', .017)
  }
  m.box([-2.55, y - height / 2 - .073, z], [.30, .078, width + .25], '#dfc8a7', .023)
  m.box([-2.642, y, z + .08], [.084, height, .042], '#c7ae8c', .012)
  m.box([-2.594, y - height / 2 + .08, z + .08], [.035, .034, .095], '#967b59', .012, [0, 0, 0], 'metal')

  const view = texture(600, 400, () => {})
  const ctx = view.image.getContext('2d')!
  const material = new T.MeshBasicMaterial({ map: view, toneMapped: false })
  picture(m.group, [width + .06, height + .06], [-2.835, y, z], [0, halfPi, 0], material)
  return (part: Daypart) => {
    paintView(ctx, part)
    view.needsUpdate = true
  }
}
