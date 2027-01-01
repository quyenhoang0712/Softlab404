import * as T from 'three'
import type { Lang } from '../../../shared/i18n'
import { texture } from './artwork'
import * as words from './glassBoardData'
import { H, MAGNETS, paintGlassBoard, W } from './glassBoardArt'
import { FONT, inMillimetres, type Ctx } from './marker'
import { picture } from '../geometry'
import { Interior, halfPi } from '../interior'
import { glassBoardCenterY, glassBoardSize, glassBoardX } from '../architecture'
import { addHitbox } from '../hitbox'

/** Pixels to a millimetre: on the wall, and in front of the visitor (4060 across, just inside what every graphics card takes). */
const ON_THE_WALL = 1.25
const UP_CLOSE = 2.8

export interface GlassBoard {
  /** Writes the board in `lang`, and calls `painted` whenever that changed it: now, or once its font is in. */
  setLang(lang: Lang, painted: () => void): void
  /** Taken out of the room it is drawn sharp, for reading; back on the wall that drawing is let go of. */
  setHeld(held: boolean, painted: () => void): void
}

/**
 * A white glass board in an aluminium frame on the door wall, between the back bookcase and the door, with its tray of
 * markers. What is drawn on it: glassBoardArt; what it says: glassBoardData.
 */
export function glassBoard(scene: Interior): GlassBoard {
  // All of it in one group: it comes out of the room as one thing (heldObject).
  const group = scene.group('whiteboard')
  group.userData.interactiveId = 'whiteboard'
  let lang: Lang = 'en'
  let fontIn = false
  const draw = (scale: number) => (ctx: Ctx) => inMillimetres(ctx, scale, () => paintGlassBoard(ctx, lang))
  const drawing = (scale: number) => {
    const map = texture(Math.round(W * scale), Math.round(H * scale), draw(scale))
    map.anisotropy = 8
    return map
  }
  const wall = drawing(ON_THE_WALL)
  let close: T.CanvasTexture | null = null
  const glass = new T.MeshStandardMaterial({ map: wall, roughness: 0.2, metalness: 0.02 })
  const repaint = () => {
    for (const [map, scale] of [[wall, ON_THE_WALL], [close, UP_CLOSE]] as const) {
      if (!map) continue
      draw(scale)((map.image as HTMLCanvasElement).getContext('2d')!)
      map.needsUpdate = true
    }
  }
  scene.layer('whiteboard', () => board(scene, group, glass))
  return {
    setLang(next, painted) {
      if (next !== lang) {
        lang = next
        repaint()
        painted()
      }
      if (fontIn) return
      // Some letters are in a file of their own (Vietnamese): ask for all that the board uses.
      document.fonts.load(`40px ${FONT}`, `0123456789/${JSON.stringify(words)}`).then(faces => {
        if (fontIn || !faces.length) return
        fontIn = true
        repaint()
        painted()
      }, () => {}) // Without it, the computer's own font stays.
    },
    setHeld(held, painted) {
      if (held === Boolean(close)) return
      if (held) glass.map = close = drawing(UP_CLOSE)
      else {
        glass.map = wall
        close?.dispose()
        close = null
      }
      painted()
    },
  }
}

/** Bluish, so that it still reads as aluminium in the room's warm light. */
const ALUMINIUM = '#b4c3d3'
const SHADED = '#8795a4'

function board(scene: Interior, group: T.Group, glass: T.Material) {
  const wallFace = -2.82
  const { width: w, height: h } = glassBoardSize
  const cx = glassBoardX,
    cy = glassBoardCenterY
  const back = wallFace + 0.012
  const front = wallFace + 0.03

  scene.part('block', 'matte', '#cfded6', [cx, cy, (back + front) / 2], [w, h, front - back])
  const face = picture(group, [w, h], [cx, cy, front + 0.0008], [0, 0, 0], glass)
  face.raycast = () => {}

  // The frame: a rail along each side, a bright edge where the light runs along it, a darker lip against the glass, and
  // a cap on each corner.
  const rail = 0.018, deep = 0.034
  const z = wallFace + deep / 2
  for (const side of [-1, 1]) {
    scene.part('block', 'metal', ALUMINIUM, [cx + side * (w / 2 - rail / 2 + 0.004), cy, z], [rail, h + 0.008, deep])
    scene.part('block', 'metal', SHADED, [cx + side * (w / 2 - rail + 0.002), cy, front + 0.0016], [0.004, h - 2 * rail, 0.0032])
    scene.part('block', 'metal', ALUMINIUM, [cx, cy + side * (h / 2 - rail / 2 + 0.004), z], [w + 0.008, rail, deep])
    scene.part('block', 'metal', SHADED, [cx, cy + side * (h / 2 - rail + 0.002), front + 0.0016], [w - 2 * rail, 0.004, 0.0032])
    scene.part('block', 'matte', '#eef4fa', [cx + side * (w / 2 - 0.0015), cy, wallFace + deep], [0.0026, h - 0.04, 0.0008])
    scene.part('block', 'matte', '#eef4fa', [cx, cy + side * (h / 2 - 0.0015), wallFace + deep], [w - 0.04, 0.0026, 0.0008])
    for (const end of [-1, 1]) {
      const corner = [cx + side * (w / 2 - 0.011), cy + end * (h / 2 - 0.011)] as const
      scene.part('board', 'matte', '#565b5f', [...corner, z + 0.001], [0.034, 0.034, deep + 0.004])
      scene.part('cylinder', 'metal', SHADED, [...corner, z + deep / 2 + 0.0035], [0.009, 0.002, 0.009], [halfPi, 0, 0])
    }
  }

  // The magnets on the notes.
  for (const { x, y, color } of MAGNETS) {
    const at = [cx - w / 2 + x / 1000, cy + h / 2 - y / 1000] as const
    scene.part('cylinder', 'matte', color, [...at, front + 0.0045], [0.021, 0.008, 0.021], [halfPi, 0, 0])
    scene.part('cylinder', 'metal', color, [...at, front + 0.009], [0.016, 0.0015, 0.016], [halfPi, 0, 0])
  }

  // The tray under it, and what lies in it.
  const shelf = { y: cy - h / 2 - 0.012, wide: 0.96, deep: 0.074 }
  const middle = wallFace + shelf.deep / 2
  scene.part('block', 'metal', ALUMINIUM, [cx, shelf.y, middle], [shelf.wide, 0.006, shelf.deep])
  scene.part('block', 'metal', ALUMINIUM, [cx, shelf.y + 0.001, wallFace + shelf.deep], [shelf.wide, 0.01, 0.005])
  for (const side of [-1, 1]) {
    scene.part('block', 'matte', '#565b5f', [cx + side * shelf.wide / 2, shelf.y + 0.003, middle + 0.001], [0.007, 0.018, shelf.deep + 0.005])
  }
  const top = shelf.y + 0.003
  const pens = [
    { x: -0.36, z: 0.046, yaw: 0.05, color: '#23262b' },
    { x: -0.2, z: 0.05, yaw: -0.04, color: '#1f56ad' },
    { x: -0.045, z: 0.045, yaw: 0.07, color: '#cf3a2e' },
    { x: 0.115, z: 0.05, yaw: -0.06, color: '#1d8a48' },
  ]
  for (const { x, z: out, yaw, color } of pens) {
    const lie = new T.Matrix4().makeRotationY(yaw).setPosition(cx + x, top + 0.0095, wallFace + out)
    const along: [number, number, number] = [0, 0, halfPi]
    scene.part('cylinder', 'matte', '#f1f1ec', [0, 0, 0], [0.018, 0.08, 0.018], along, lie)
    scene.part('cylinder', 'matte', color, [0.012, 0, 0], [0.0184, 0.024, 0.0184], along, lie)
    scene.part('cylinder', 'matte', color, [0.06, 0, 0], [0.0192, 0.042, 0.0192], along, lie)
    scene.part('cylinder', 'matte', color, [-0.042, 0, 0], [0.0165, 0.006, 0.0165], along, lie)
    scene.part('block', 'matte', color, [0.057, 0.0098, 0], [0.032, 0.0025, 0.004], [0, 0, 0], lie)
  }
  // The cloth, folded over itself and hanging a little over the lip, stained with what it wiped.
  const cloth = new T.Matrix4().makeRotationY(-0.06).setPosition(cx + 0.33, top, wallFace + 0.04)
  scene.part('board', 'fabric', '#4f93cc', [0, 0.005, 0], [0.16, 0.009, 0.06], [0, 0, 0], cloth)
  scene.part('board', 'fabric', '#6fb0e2', [0.008, 0.0135, -0.001], [0.136, 0.008, 0.056], [0, 0.07, 0.02], cloth)
  scene.part('board', 'fabric', '#5ca0d6', [-0.012, 0.021, 0.001], [0.1, 0.007, 0.052], [0, -0.1, -0.03], cloth)
  scene.part('board', 'fabric', '#4f93cc', [-0.024, -0.007, 0.0405], [0.082, 0.034, 0.0035], [0.06, 0, 0.05], cloth)
  scene.part('board', 'fabric', '#3d6f9c', [-0.03, -0.01, 0.0428], [0.03, 0.012, 0.001], [0.06, 0, 0.3], cloth)

  // A thin box takes the pointer, the tray with it.
  addHitbox(group, new T.Box3(
    new T.Vector3(cx - w / 2, shelf.y - 0.004, wallFace),
    new T.Vector3(cx + w / 2, cy + h / 2, front + 0.012),
  ), { id: 'whiteboard', pad: 0.008 })
}
