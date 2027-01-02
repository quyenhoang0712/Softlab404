import * as T from 'three'
import type { Lang } from '../../../shared/i18n'
import { ROBOT_PARTS, ROBOT_SLOT_NAMES, ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { ROBOT_DRAWERS } from '../../lab/robot/workshop'
import type { V3 } from '../geometry'
import { iron, type Interior } from '../interior'
import { ROBOT_DRAWER_AT } from '../workstationLayout'
import { texture } from './artwork'

/**
 * Four drawers of the CV desk hold what the visitor's robot is made of: a brass-framed label on the front says what is
 * in each, and three parts lie in a bed of dark foam, turned up to whoever looks down into it.
 */

/** How far they slide out: all of the foam shows. */
export const ROBOT_DRAWER_TRAVEL = 0.33
const TRAY = { depth: 0.3, wall: 0.012 } as const
/** One part's place across the drawer, and how far behind the front it lies. */
const CELL = 0.111
const BED = 0.19

export const robotDrawerLayer = (slot: RobotSlot) => `robotDrawer-${slot}`

/** Which slot's drawer is pedestal `k`'s row `i`, if it is one. */
export function robotSlotAt(k: number, i: number): RobotSlot | null {
  return ROBOT_SLOTS.find(slot => ROBOT_DRAWER_AT[slot].pedestal === k && ROBOT_DRAWER_AT[slot].row === i) ?? null
}

/** The front, its handle, and behind them the tray with its foam; in the pedestal's frame (`base`), all tagged. */
export function robotDrawer(part: (...args: Parameters<Interior['part']>) => void, slot: RobotSlot, base: T.Matrix4, w: number, d: number, y: number, wood: string) {
  const id = ROBOT_DRAWERS[slot]
  const front = d / 2
  part('board', 'wood', wood, [0, y, front], [w - 0.035, 0.185, 0.03], undefined, base, id)
  part('board', 'metal', iron, [0, y + 0.063, front + 0.017], [w * 0.41, 0.013, 0.02], undefined, base, id)
  part('board', 'metal', '#ae9164', [0, y - 0.012, front + 0.0155], [0.216, 0.078, 0.004], undefined, base, id)
  const floor = y - 0.075, inner = w - 0.07, back = front - 0.015 - TRAY.depth, middle = front - 0.015 - TRAY.depth / 2
  part('board', 'wood', '#c9b08c', [0, floor, middle], [inner, 0.008, TRAY.depth], undefined, base, id)
  for (const s of [-1, 1]) part('board', 'wood', '#b89b76', [s * (inner / 2 - TRAY.wall / 2), floor + 0.05, middle], [TRAY.wall, 0.1, TRAY.depth], undefined, base, id)
  part('board', 'wood', '#b89b76', [0, floor + 0.05, back + TRAY.wall / 2], [inner, 0.1, TRAY.wall], undefined, base, id)
  // The foam, with a darker hollow for each part.
  part('board', 'matte', '#34373c', [0, floor + 0.014, middle], [inner - 2 * TRAY.wall, 0.022, TRAY.depth - TRAY.wall], undefined, base, id)
  for (const i of [-1, 0, 1]) part('board', 'matte', '#1d1f22', [i * CELL, floor + 0.0255, front - BED], [CELL - 0.012, 0.002, 0.18], undefined, base, id)
}

export interface RobotDrawer {
  slot: RobotSlot
  /** Slides along world +x. */
  group: T.Group
  /** Where each of its parts lies, in the group: the middle of its hollow, +z toward the one who looks in. */
  beds: readonly T.Matrix4[]
}

/** The drawers as built, once the room's pieces are in their groups; `frame` is the desk's. */
export function robotDrawerRig(scene: Interior, frame: T.Matrix4, pedestal: (k: number) => { base: T.Matrix4; d: number; rowY: (i: number) => number }): { drawers: Record<RobotSlot, RobotDrawer>; setLang: (lang: Lang, painted: () => void) => void } {
  let lang: Lang = 'en'
  let fontIn = false
  const labels: { map: T.CanvasTexture; paint: () => void }[] = []
  const drawers = Object.fromEntries(ROBOT_SLOTS.map(slot => {
    const { pedestal: k, row } = ROBOT_DRAWER_AT[slot]
    const { base, d, rowY } = pedestal(k)
    const group = scene.group(robotDrawerLayer(slot))
    group.userData.movable = true
    const at = frame.clone().multiply(base)
    const y = rowY(row), front = d / 2
    const paint = (ctx: CanvasRenderingContext2D) => paintLabel(ctx, ROBOT_SLOT_NAMES[slot][lang], ROBOT_PARTS[slot].map(choice => choice.colour))
    const map = texture(LABEL.w, LABEL.h, paint)
    map.anisotropy = 8
    labels.push({ map, paint: () => paint((map.image as HTMLCanvasElement).getContext('2d')!) })
    const plate = new T.Mesh(new T.PlaneGeometry(0.204, 0.066), new T.MeshStandardMaterial({ map, roughness: 0.8 }))
    plate.name = `robot-drawer-label-${slot}`
    plate.applyMatrix4(at.clone().multiply(new T.Matrix4().setPosition(0, y - 0.012, front + 0.0182)))
    plate.receiveShadow = true
    plate.raycast = () => {}
    group.add(plate)
    const beds = [-1, 0, 1].map(i => at.clone().multiply(new T.Matrix4().setPosition(...([i * CELL, y - 0.047, front - BED] as V3))))
    return [slot, { slot, group, beds }]
  })) as unknown as Record<RobotSlot, RobotDrawer>
  return {
    drawers,
    /** Writes the labels in `lang`, and calls `painted` whenever that changed them: now, or once their font is in. */
    setLang(next, painted) {
      const repaint = () => {
        for (const { map, paint } of labels) {
          paint()
          map.needsUpdate = true
        }
        painted()
      }
      if (next !== lang) {
        lang = next
        repaint()
      }
      if (fontIn) return
      const words = ROBOT_SLOTS.map(slot => Object.values(ROBOT_SLOT_NAMES[slot]).join('')).join('').toLocaleUpperCase()
      document.fonts.load(LABEL_FONT, words).then(faces => {
        if (fontIn || !faces.length) return
        fontIn = true
        repaint()
      }, () => {}) // Without it, the computer's own font stays.
    },
  }
}

const LABEL = { w: 408, h: 132 } as const
const LABEL_FONT = '700 70px "Playpen Sans Variable", "Itim", system-ui, sans-serif'

/** A card in a brass frame: the word, large enough to read across the room, and the three colours inside. */
function paintLabel(ctx: CanvasRenderingContext2D, word: string, colours: readonly string[]) {
  const { w, h } = LABEL
  ctx.fillStyle = '#f4ead4'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#2f261d'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = LABEL_FONT
  ctx.fillText(word.toLocaleUpperCase(), w / 2, 52, w - 24)
  colours.forEach((colour, i) => {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.arc(w / 2 + (i - 1) * 40, 109, 12, 0, Math.PI * 2)
    ctx.fill()
  })
}
