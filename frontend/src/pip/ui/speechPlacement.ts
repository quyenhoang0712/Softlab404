import { rectOverlapsZone, type RectBox } from '../spatial/terminalEnvironment'

type SpeechBubbleSide = 'above' | 'right' | 'left' | 'below'

export interface SpeechBubblePlacementInput {
  /** PIP's centre, in stage (Terminal) coordinates. */
  pipX: number
  pipY: number
  bubbleWidth: number
  bubbleHeight: number
  /** Terminal stage size and its offset inside the viewport. */
  stageWidth: number
  stageLeft: number
  stageTop: number
  viewportWidth: number
  viewportHeight: number
  spriteSize?: number
  noGoZones?: readonly RectBox[]
}

export interface SpeechBubblePlacement {
  /** Top-left corner of the bubble, in stage coordinates. */
  x: number
  y: number
  side: SpeechBubbleSide
}

const VIEWPORT_MARGIN = 8
const GAP = 6

/**
 * Places PIP's speech bubble right next to PIP: above it, then beside it (outer side first),
 * then below, and last above the controls that are over its head. A spot that leaves the viewport
 * is never used. The first spot that covers nothing wins; otherwise one that keeps the input, buttons,
 * links and title bar clear (it may cover Terminal text for a moment); otherwise the first that fits.
 */
export function placeSpeechBubble(input: SpeechBubblePlacementInput): SpeechBubblePlacement {
  const { pipX, pipY, bubbleWidth: w, bubbleHeight: h, stageWidth, noGoZones = [] } = input
  const half = (input.spriteSize ?? 56) / 2
  const minX = VIEWPORT_MARGIN - input.stageLeft
  const maxX = input.viewportWidth - VIEWPORT_MARGIN - input.stageLeft
  const minY = VIEWPORT_MARGIN - input.stageTop
  const maxY = input.viewportHeight - VIEWPORT_MARGIN - input.stageTop
  const clamp = (v: number, lo: number, hi: number) => (hi < lo ? lo : Math.max(lo, Math.min(hi, v)))

  const above: SpeechBubblePlacement = { side: 'above', x: clamp(pipX - w / 2, minX, maxX - w), y: pipY - half - GAP - h }
  const below: SpeechBubblePlacement = { side: 'below', x: clamp(pipX - w / 2, minX, maxX - w), y: pipY + half + GAP }
  const sideY = clamp(pipY - h / 2, minY, maxY - h)
  const right: SpeechBubblePlacement = { side: 'right', x: pipX + half + GAP, y: sideY }
  const left: SpeechBubblePlacement = { side: 'left', x: pipX - half - GAP - w, y: sideY }
  const outerFirst = pipX >= stageWidth / 2 ? [right, left] : [left, right]

  const box = (c: SpeechBubblePlacement) => ({ x: c.x, y: c.y, width: w, height: h })
  const fits = (c: SpeechBubblePlacement) => c.x >= minX && c.x + w <= maxX && c.y >= minY && c.y + h <= maxY
  const covers = (c: SpeechBubblePlacement, zones: readonly RectBox[]) => zones.some(z => rectOverlapsZone(box(c), z))
  const controls = noGoZones.filter(z => z.label !== 'terminal_reading_area')

  // PIP at the foot of the Terminal: the bubble goes up past the buttons and the privacy link, one after the other.
  const raised = { ...above }
  for (const zone of [...controls].sort((a, b) => b.y - a.y)) {
    if (covers(raised, [zone])) raised.y = zone.y - GAP - h
  }
  const candidates = [above, ...outerFirst, below, raised]

  const onScreen = candidates.filter(fits)
  return (
    onScreen.find(c => !covers(c, noGoZones)) ??
    onScreen.find(c => !covers(c, controls)) ??
    onScreen[0] ??
    { ...above, y: clamp(above.y, minY, maxY - h) }
  )
}
