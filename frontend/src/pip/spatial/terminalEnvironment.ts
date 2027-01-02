/**
 * Phase 2: Terminal Spatial Environment.
 * Measures real DOM geometry of `.terminal-window` and its interactive landmarks
 * via ResizeObserver & relative coordinates (zero hardcoded viewport positions).
 */

export type SpatialAnchorId =
  | 'top_left'
  | 'top_center'
  | 'top_right'
  | 'title_peek'
  | 'left_mid'
  | 'right_mid'
  | 'bottom_left'
  | 'bottom_right'
  | 'footer_left'
  | 'footer_right'
  | 'help_btn'
  | 'join_btn'
  | 'input_edge'
  | 'error_spot'
  | 'behind_edge'

type SurfaceKind = 'top' | 'bottom' | 'left_wall' | 'right_wall' | 'peek_top' | 'behind' | 'corner'

interface SpatialAnchor {
  id: SpatialAnchorId
  x: number
  y: number
  surface: SurfaceKind
  label: string
  /** Whether PIP can safely rest here without obscuring content */
  safeRest: boolean
}

export interface RectBox {
  x: number
  y: number
  width: number
  height: number
  label: string
}

export interface TerminalSpatialMap {
  width: number
  height: number
  isCompact: boolean
  anchors: Record<SpatialAnchorId, SpatialAnchor>
  noGoZones: RectBox[]
  neighbors: Record<SpatialAnchorId, readonly SpatialAnchorId[]>
}

/**
 * Connected navigation graph over Terminal spatial regions.
 * Enables BFS shortest-path planning across edges, corners, footer, and interactive buttons.
 */
export const SPATIAL_GRAPH: Record<SpatialAnchorId, readonly SpatialAnchorId[]> = {
  top_left: ['top_center', 'title_peek', 'left_mid'],
  top_center: ['top_left', 'top_right', 'title_peek'],
  top_right: ['top_center', 'right_mid', 'behind_edge'],
  title_peek: ['top_left', 'top_center', 'top_right'],
  left_mid: ['top_left', 'bottom_left', 'footer_left', 'error_spot'],
  right_mid: ['top_right', 'bottom_right', 'footer_right', 'input_edge', 'behind_edge'],
  bottom_left: ['left_mid', 'footer_left', 'help_btn', 'bottom_right'],
  bottom_right: ['right_mid', 'footer_right', 'join_btn', 'bottom_left'],
  footer_left: ['bottom_left', 'left_mid', 'help_btn', 'footer_right'],
  footer_right: ['bottom_right', 'right_mid', 'join_btn', 'footer_left', 'input_edge'],
  help_btn: ['footer_left', 'bottom_left', 'join_btn'],
  join_btn: ['footer_right', 'bottom_right', 'help_btn', 'input_edge'],
  input_edge: ['right_mid', 'footer_right', 'join_btn', 'error_spot'],
  error_spot: ['left_mid', 'input_edge', 'footer_left'],
  behind_edge: ['top_right', 'right_mid'],
}

/**
 * Collision half-extent of PIP's body (the 56px sprite has transparent margins).
 * Shared by anchor checks and swept edge checks so both agree on what "safe" means.
 */
export const PIP_COLLISION_HALF = 20

/**
 * Width of the Terminal frame band (border + padding) PIP may overlap while perching.
 * No-go zones are clipped to the content box inset by this band, so PIP can sit on the
 * frame edge without ever covering text, input or controls.
 */
const PIP_FRAME_BAND = 16

/** Ordered fallback anchors on the outer ring, used when a requested anchor is unsafe. */
export const SAFE_FALLBACK_ANCHORS: readonly SpatialAnchorId[] = [
  'top_right',
  'top_center',
  'top_left',
  'behind_edge',
  'right_mid',
  'left_mid',
  'bottom_right',
  'bottom_left',
]

function relRect(el: Element | null, hostRect: DOMRect, label: string): RectBox | null {
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return null
  return {
    x: r.left - hostRect.left,
    y: r.top - hostRect.top,
    width: r.width,
    height: r.height,
    label,
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/**
 * Builds a live Terminal-relative spatial map from actual DOM geometry.
 * Automatically adapts to desktop, tablet, and compact mobile viewports.
 */
export function measureTerminalEnvironment(hostEl: HTMLElement): TerminalSpatialMap {
  const hostRect = hostEl.getBoundingClientRect()
  const w = Math.max(260, hostRect.width)
  const h = Math.max(240, hostRect.height)
  const isCompact = w < 520

  const chromeRect = relRect(hostEl.querySelector('.terminal-chrome, .ws-head'), hostRect, 'title_bar')
  const footerRect = relRect(hostEl.querySelector('.terminal-footer, .ws-dev-form'), hostRect, 'footer')
  const inputRect = relRect(hostEl.querySelector('#terminal-cmd, .ws-dev-input'), hostRect, 'command_input')
  const bodyRect = relRect(hostEl.querySelector('.terminal-body, .ws-dev-log'), hostRect, 'content_body')
  const joinRect = relRect(hostEl.querySelector('.enter-node-btn'), hostRect, 'join_btn')

  // Locate the 'help' quick command chip by text content
  let helpRect: RectBox | null = null
  const chips = hostEl.querySelectorAll('.quick-commands .chip-btn, .ws-chip-row .ws-chip')
  for (const chip of chips) {
    if (chip.textContent?.trim().toLowerCase() === 'help') {
      helpRect = relRect(chip, hostRect, 'help_btn')
      break
    }
  }

  // Locate the latest error line inside terminal-body (if visible)
  const errorLines = hostEl.querySelectorAll('.terminal-body .tone-error, .terminal-body .tone-amber, .ws-dev-log .is-error')
  const lastErrEl = errorLines.length > 0 ? errorLines[errorLines.length - 1] : null
  const errRect = relRect(lastErrEl, hostRect, 'error_line')

  const footClearance = Math.ceil((isCompact ? 46 : 56) * 0.34) + 2
  const topY = -footClearance // perched right on top edge of the Terminal frame
  const chromeBottomY = chromeRect ? chromeRect.y + chromeRect.height - 6 : 36
  const footerTopY = footerRect ? footerRect.y - 20 : h - 78
  // Below the bottom frame edge, clear of the content box (non-compact) so PIP sits on the frame.
  const bottomY = isCompact ? h - 18 : h - PIP_FRAME_BAND + PIP_COLLISION_HALF + 4
  // Outer ring x positions for the side walls (non-compact).
  const leftWallX = isCompact ? 18 : -10
  const rightWallX = isCompact ? w - 24 : w + 10

  const padX = isCompact ? 34 : 46

  const anchors: Record<SpatialAnchorId, SpatialAnchor> = {
    top_left: { id: 'top_left', x: padX + 12, y: topY, surface: 'top', label: 'Top Left Roof', safeRest: true },
    top_center: { id: 'top_center', x: w * 0.5, y: topY, surface: 'top', label: 'Top Roof Center', safeRest: true },
    top_right: { id: 'top_right', x: w - padX - 18, y: topY, surface: 'top', label: 'Top Right Roof', safeRest: true },
    title_peek: {
      id: 'title_peek',
      x: clamp(w * 0.52, padX + 40, w - padX - 40),
      y: isCompact ? chromeBottomY : topY,
      surface: 'peek_top',
      label: 'Title Bar Peek',
      safeRest: false,
    },
    left_mid: {
      id: 'left_mid',
      x: leftWallX,
      y: clamp(h * 0.44, 72, h - 90),
      surface: 'left_wall',
      label: 'Left Edge',
      safeRest: true,
    },
    right_mid: {
      id: 'right_mid',
      x: rightWallX,
      y: clamp(h * 0.42, 72, h - 90),
      surface: 'right_wall',
      label: 'Right Edge',
      safeRest: true,
    },
    bottom_left: { id: 'bottom_left', x: padX, y: bottomY, surface: 'corner', label: 'Bottom Left Corner', safeRest: true },
    bottom_right: { id: 'bottom_right', x: w - padX, y: bottomY, surface: 'corner', label: 'Bottom Right Corner', safeRest: true },
    footer_left: { id: 'footer_left', x: padX + 16, y: isCompact ? footerTopY : bottomY, surface: 'bottom', label: 'Footer Left', safeRest: true },
    footer_right: { id: 'footer_right', x: w - padX - 16, y: isCompact ? footerTopY : bottomY, surface: 'bottom', label: 'Footer Right', safeRest: true },
    help_btn: {
      id: 'help_btn',
      x: helpRect ? clamp(helpRect.x + helpRect.width * 0.5, 34, w - 34) : padX + 24,
      // Non-compact: stand on the bottom frame right below the help chip and point up at it.
      y: !isCompact ? bottomY : helpRect ? helpRect.y - footClearance : footerTopY,
      surface: 'bottom',
      label: 'Help Button',
      safeRest: false,
    },
    join_btn: {
      id: 'join_btn',
      x: joinRect ? clamp(joinRect.x + joinRect.width * 0.5, 44, w - 44) : w - padX - 40,
      y: !isCompact ? bottomY : joinRect ? joinRect.y - footClearance : footerTopY,
      surface: 'bottom',
      label: 'Join Room 01 Button',
      safeRest: false,
    },
    input_edge: {
      id: 'input_edge',
      // Sit at the far right margin of the prompt row so it NEVER covers typed text or steals focus
      // Non-compact: cling to the right wall level with the prompt row, never over typed text.
      x: !isCompact ? rightWallX : inputRect ? clamp(inputRect.x + inputRect.width - 18, w * 0.65, w - 36) : w - 44,
      y: inputRect ? clamp(inputRect.y - footClearance, 68, h - 95) : footerTopY - 34,
      surface: isCompact ? 'bottom' : 'right_wall',
      label: 'Command Input Edge',
      safeRest: true,
    },
    error_spot: {
      id: 'error_spot',
      x: isCompact ? w - 30 : rightWallX,
      y:
        errRect && bodyRect
          ? clamp(errRect.y + errRect.height * 0.5, bodyRect.y + 24, bodyRect.y + bodyRect.height - 24)
          : h * 0.55,
      surface: 'right_wall',
      label: 'Error Line Margin',
      safeRest: false,
    },
    behind_edge: {
      id: 'behind_edge',
      x: isCompact ? w - 18 : w + 16,
      y: clamp(chromeBottomY + 26, 56, 120),
      surface: 'behind',
      label: 'Behind Frame',
      safeRest: true,
    },
  }

  const noGoZones: RectBox[] = []
  if (chromeRect) {
    noGoZones.push({
      x: chromeRect.x,
      y: chromeRect.y,
      width: chromeRect.width,
      height: chromeRect.height,
      label: 'title_bar',
    })
  }
  const chipsContainer = relRect(hostEl.querySelector('.quick-commands, .ws-chip-row'), hostRect, 'quick_controls')
  if (chipsContainer) {
    noGoZones.push({
      x: chipsContainer.x - 4,
      y: chipsContainer.y - 4,
      width: chipsContainer.width + 8,
      height: chipsContainer.height + 8,
      label: 'quick_controls',
    })
  }
  // The button into the lab, and the bar under it: it holds the link to the privacy page.
  for (const bar of [joinRect, relRect(hostEl.querySelector('.terminal-session-bar'), hostRect, 'session_bar')]) {
    if (bar) noGoZones.push(bar)
  }
  if (inputRect) {
    noGoZones.push({
      x: inputRect.x - 6,
      y: inputRect.y - 6,
      width: inputRect.width + 12,
      height: inputRect.height + 12,
      label: 'command_input_text',
    })
  }
  if (bodyRect) {
    noGoZones.push({
      x: bodyRect.x,
      y: bodyRect.y,
      width: bodyRect.width,
      height: bodyRect.height,
      label: 'terminal_reading_area',
    })
  }

  // Non-compact: clip every zone to the content box inset by the frame band, so PIP may
  // perch on the frame border/padding while still never covering text, input or controls.
  if (!isCompact) {
    const minX = PIP_FRAME_BAND
    const minY = PIP_FRAME_BAND
    const maxX = w - PIP_FRAME_BAND
    const maxY = h - PIP_FRAME_BAND
    for (let i = noGoZones.length - 1; i >= 0; i--) {
      const z = noGoZones[i]
      const x0 = Math.max(z.x, minX)
      const y0 = Math.max(z.y, minY)
      const x1 = Math.min(z.x + z.width, maxX)
      const y1 = Math.min(z.y + z.height, maxY)
      if (x1 <= x0 || y1 <= y0) noGoZones.splice(i, 1)
      else noGoZones[i] = { x: x0, y: y0, width: x1 - x0, height: y1 - y0, label: z.label }
    }
  }

  // Keep interior anchors out of occupied text/input regions so PIP never covers text.
  const bodyEl = hostEl.querySelector<HTMLElement>('.terminal-body, .ws-dev-log')
  const bodyOccupied = Boolean(bodyEl && bodyEl.scrollHeight > bodyEl.clientHeight * 0.65)
  if (bodyOccupied) {
    anchors.title_peek.y = topY
    anchors.title_peek.surface = 'top'
    anchors.input_edge.x = w + (isCompact ? -18 : 10)
    anchors.input_edge.surface = 'right_wall'
    anchors.error_spot.x = w + (isCompact ? -18 : 10)
  }

  return {
    width: w,
    height: h,
    isCompact,
    anchors,
    noGoZones,
    neighbors: SPATIAL_GRAPH,
  }
}

export function rectOverlapsZone(
  a: { x: number; y: number; width: number; height: number },
  b: RectBox,
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

export function isPointSafeFromNoGo(
  x: number,
  y: number,
  noGoZones: readonly RectBox[],
  halfW = PIP_COLLISION_HALF,
  halfH = PIP_COLLISION_HALF,
): boolean {
  const box = { x: x - halfW, y: y - halfH, width: halfW * 2, height: halfH * 2 }
  return !noGoZones.some(z => rectOverlapsZone(box, z))
}

/**
 * Shortest-path BFS over the Terminal spatial anchor graph.
 */
export function findSpatialPath(
  from: SpatialAnchorId,
  to: SpatialAnchorId,
  graph: Record<SpatialAnchorId, readonly SpatialAnchorId[]> = SPATIAL_GRAPH,
): SpatialAnchorId[] {
  if (from === to) return [from]
  const queue: SpatialAnchorId[][] = [[from]]
  const visited = new Set<SpatialAnchorId>([from])

  while (queue.length > 0) {
    const path = queue.shift()!
    const current = path[path.length - 1]
    for (const next of graph[current] ?? []) {
      if (next === to) return [...path, next]
      if (!visited.has(next)) {
        visited.add(next)
        queue.push([...path, next])
      }
    }
  }
  return [from, to]
}
