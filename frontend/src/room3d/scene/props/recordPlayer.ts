import * as T from 'three'
import { seeded, texture } from './artwork'
import { boundsIn } from '../hitbox'

// The record on the platter and the arm that plays it.

/** Of the record's radius: its label, and where the needle first lands and where the last song ends. */
const LABEL = 0.335
const LEAD_IN = 0.955
const RUN_OUT = 0.42
/** How far the arm is raised to swing over the record, radians. */
const LIFT = 0.09
const UP = new T.Vector3(0, 1, 0)

/** Along the radius (centre to rim): fine grooves, and the smooth bands between the songs. */
function grooveTexture() {
  const n = 1024
  const data = new Uint8Array(n * 4)
  const random = seeded(33)
  const gaps = [0.4, 0.52, 0.655, 0.79, 0.965]
  for (let i = 0; i < n; i++) {
    const r = i / (n - 1)
    const smooth = r < 0.4 || r > 0.965 || gaps.some(gap => Math.abs(r - gap) < 0.0035)
    // Loud and quiet passages: slow bands under the grain.
    const loud = 0.5 + 0.3 * Math.sin(r * 61) * Math.sin(r * 23 + 1) + 0.2 * random()
    // Green is the roughness; all three, the tint.
    data.set(smooth ? [120, 120, 120, 255] : [170 + 85 * loud, 170 + 85 * loud, 170 + 85 * loud, 255], i * 4)
  }
  const map = new T.DataTexture(data, 1, n)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

export interface VinylLabelInfo {
  title?: string
  artist?: string
}

const PLAIN_LABEL = { top: '#7a5438', ring: '#5b3e28', topText: '#f6ead0' }
const ARTIST_LABELS = [
  { top: '#b8432c', ring: '#8f3322', topText: '#f6ead0' },
  { top: '#2f506e', ring: '#223a52', topText: '#eef3f7' },
  { top: '#3f5f45', ring: '#2c4431', topText: '#f1f0dc' },
  { top: '#6b3f5c', ring: '#4d2c42', topText: '#f7e9ee' },
  { top: '#8a6419', ring: '#654810', topText: '#fbf1d6' },
]

/** The label's colours: always the same ones for the same artist. */
function labelPalette(artist: string | undefined) {
  if (!artist) return PLAIN_LABEL
  let sum = 0
  for (const char of artist.toLowerCase()) sum = (sum * 31 + char.codePointAt(0)!) >>> 0
  return ARTIST_LABELS[sum % ARTIST_LABELS.length]
}

function fitLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let end = text.length
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > maxWidth) {
    end -= 1
  }
  return `${text.slice(0, Math.max(1, end)).trimEnd()}…`
}

function wrapTitleLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      lines.push(current)
      current = words[i]
      if (lines.length === 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ')
        lines.push(fitLine(ctx, rest, maxWidth))
        return lines
      }
    }
  }
  lines.push(fitLine(ctx, current, maxWidth))
  return lines
}

function paintVinylLabel(ctx: CanvasRenderingContext2D, w: number, info: VinylLabelInfo) {
  const c = w / 2
  const palette = labelPalette(info.artist)
  const disc = (r: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(c, c, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.clearRect(0, 0, w, w)
  disc(c, palette.top)
  // The lower half cream, so the turning shows from across the room.
  ctx.fillStyle = '#efe2c6'
  ctx.beginPath()
  ctx.arc(c, c, c * 0.93, 0, Math.PI)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = palette.topText

  if (info.artist) {
    const artistUpper = info.artist.toUpperCase()
    ctx.font = artistUpper.length > 8 ? '700 34px Georgia, serif' : '700 58px Georgia, serif'
    ctx.fillText(fitLine(ctx, artistUpper, 330), c, c - 90)
    ctx.font = '500 20px Georgia, serif'
    ctx.fillText('SOFTLAB · STEREO', c, c - 50)
  } else {
    ctx.font = '700 58px Georgia, serif'
    ctx.fillText('SOFTLAB', c, c - 92)
    ctx.font = '500 22px Georgia, serif'
    ctx.fillText('RECORDS · STEREO', c, c - 54)
  }

  ctx.fillStyle = '#3a2a22'
  ctx.font = '600 25px Georgia, serif'
  ctx.fillText('SIDE A', c - 150, c + 48)
  ctx.fillText('33⅓', c + 150, c + 48)

  if (info.title) {
    ctx.font = 'italic 600 28px Georgia, serif'
    const lines = wrapTitleLines(ctx, info.title, 330)
    if (lines.length === 1) {
      ctx.fillText(lines[0], c, c + 114)
    } else if (lines.length >= 2) {
      ctx.fillText(lines[0], c, c + 100)
      ctx.fillText(lines[1], c, c + 134)
    }
    if (info.artist) {
      ctx.font = '500 20px Georgia, serif'
      ctx.fillStyle = '#634c3d'
      ctx.fillText(fitLine(ctx, info.artist, 280), c, c + 174)
    }
  } else {
    ctx.font = 'italic 600 26px Georgia, serif'
    ctx.fillText('Night Shift', c, c + 112)
    ctx.font = '400 19px Georgia, serif'
    ctx.fillStyle = '#634c3d'
    ctx.fillText('33⅓ RPM · STEREO', c, c + 148)
  }

  disc(30, palette.ring)
  disc(9, '#0c0c0d')
}

function createLabelTexture(initial: VinylLabelInfo = {}) {
  let current: VinylLabelInfo = initial
  let lastKey = ''
  const keyOf = (info: VinylLabelInfo) => `${info.artist ?? ''}|${info.title ?? ''}`
  const map = texture(512, 512, (ctx, w) => {
    lastKey = keyOf(current)
    paintVinylLabel(ctx, w, current)
  })
  const update = (next: VinylLabelInfo) => {
    current = next
    const nextKey = keyOf(next)
    if (nextKey === lastKey) return
    lastKey = nextKey
    const canvas = map.image as HTMLCanvasElement | undefined
    const ctx = canvas?.getContext?.('2d')
    if (!canvas || !ctx) return
    paintVinylLabel(ctx, canvas.width || 512, next)
    map.needsUpdate = true
  }
  return { map, update }
}

export function setVinylLabel(record: T.Object3D, info: VinylLabelInfo): void {
  const updater = record.userData.setLabel as ((next: VinylLabelInfo) => void) | undefined
  updater?.(info)
}

/**
 * A record `radius` across its half and `thick`, lying on y = 0. The grooves run round it, so they spread every
 * light into streaks from the centre that stay put while it turns: that is the material's anisotropy, and why the
 * texture's u goes round and v goes out.
 */
export function vinylRecord(radius: number, thick: number) {
  const group = new T.Group()
  group.name = 'vinyl-record'
  const face = thick * 0.85
  const profile = [[1, 0], [1, thick * 0.6], [0.994, thick], [0.985, thick], [0.972, face], [0.7, face], [LABEL, face], [0.02, face]]
  const disc = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r * radius, y)), 128)
  const at = disc.attributes.position, uv = disc.attributes.uv
  for (let i = 0; i < at.count; i++) uv.setY(i, Math.hypot(at.getX(i), at.getZ(i)) / radius)
  // Round the record at every point: worked out from the uv instead, it would be one per triangle, and show as spokes.
  const round = new Float32Array(at.count * 4)
  for (let i = 0; i < at.count; i++) {
    const r = Math.hypot(at.getX(i), at.getZ(i)) || 1
    round.set([at.getZ(i) / r, 0, -at.getX(i) / r, 1], i * 4)
  }
  disc.setAttribute('tangent', new T.BufferAttribute(round, 4))
  const grooves = grooveTexture()
  const vinyl = new T.Mesh(disc, new T.MeshPhysicalMaterial({
    color: '#0b0b0c', map: grooves, roughnessMap: grooves, roughness: 0.36, metalness: 0, specularIntensity: 0.7, anisotropy: 0.9, anisotropyRotation: Math.PI / 2,
  }))
  const labelTex = createLabelTexture()
  const label = new T.Mesh(new T.CircleGeometry(LABEL * radius, 64), new T.MeshStandardMaterial({ map: labelTex.map, roughness: 0.75 }))
  label.rotation.x = -Math.PI / 2
  label.position.y = thick
  vinyl.receiveShadow = label.receiveShadow = true
  group.add(vinyl, label)
  group.userData.setLabel = labelTex.update
  return group
}

export function disposeRecord(record: T.Object3D) {
  record.removeFromParent()
  record.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    const material = mesh.material as T.MeshStandardMaterial
    material.map?.dispose()
    material.dispose()
  })
}

export interface ToneArm {
  /** `over` 0 on its rest … 1 over the record; `played` 0 first groove … 1 last; `up` 0 down … 1 raised. */
  set: (over: number, played: number, up: number) => void
}

/**
 * The bought turntable's arm, hung on its own pivot (`parts`: its pieces, the pivot's and the needle's among them).
 * All in `deck`'s space: the record lies round `centre`, its top at `centre.y`. The needle follows an arc about the pivot,
 * so where it crosses a groove is the triangle of pivot, centre and needle.
 */
export function toneArm(deck: T.Object3D, parts: readonly T.Object3D[], pivotPart: T.Object3D, needle: T.Object3D, centre: T.Vector3, radius: number): ToneArm {
  const pivot = boundsIn(pivotPart, deck).getCenter(new T.Vector3())
  const tipBox = boundsIn(needle, deck)
  const tip = tipBox.getCenter(new T.Vector3()).setY(tipBox.min.y)
  const arm = new T.Group()
  arm.name = 'tone-arm-pivot'
  arm.position.copy(pivot)
  deck.add(arm)
  arm.updateMatrixWorld(true)
  parts.forEach(part => arm.attach(part))

  const out = tip.clone().sub(pivot).setY(0)
  const reach = out.length()
  const toCentre = centre.clone().sub(pivot).setY(0)
  const apart = toCentre.length()
  const angle = (v: T.Vector3) => Math.atan2(-v.z, v.x)
  const rest = Math.atan2(Math.sin(angle(out) - angle(toCentre)), Math.cos(angle(out) - angle(toCentre)))
  const swingTo = (r: number) => {
    const cos = (reach ** 2 + apart ** 2 - (r * radius) ** 2) / (2 * reach * apart)
    return Math.sign(rest) * Math.acos(T.MathUtils.clamp(cos, -1, 1)) - rest
  }
  const first = swingTo(LEAD_IN), last = swingTo(RUN_OUT)
  // From its height on the rest down (or up) to the record's face.
  const touch = Math.asin(T.MathUtils.clamp((centre.y - tip.y) / reach, -0.3, 0.3))
  const axis = out.clone().normalize().cross(UP)
  const tilt = new T.Quaternion()
  return {
    set: (over, played, up) => {
      arm.quaternion.setFromAxisAngle(UP, over * T.MathUtils.lerp(first, last, played))
        .multiply(tilt.setFromAxisAngle(axis, T.MathUtils.lerp(touch * over, LIFT, up)))
    },
  }
}
