import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/spatial/terminalEnvironment';
      export * from './src/pip/spatial/movementEngine';
      export * from './src/pip/spatial/livingBehavior';
      export * from './src/pip/intro/pipIntro';
      export * from './src/pip/ui/speechPlacement';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  SPATIAL_GRAPH,
  findSpatialPath,
  PipSpatialMovementEngine,
  PipLivingBehaviorPlanner,
  PIP_INTRO_GREETING,
  PIP_INTRO_CHOICES,
  PIP_TOUR_STEPS,
  PIP_TOUR_NUDGE,
  PIP_TOUR_CHEER,
  placeSpeechBubble,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

function makeMockSpatialMap(width = 760, height = 460) {
  const anchors = {
    top_left: { id: 'top_left', x: 58, y: -22, surface: 'top', label: 'Top Left', safeRest: true },
    top_center: { id: 'top_center', x: width * 0.5, y: -22, surface: 'top', label: 'Top Center', safeRest: true },
    top_right: { id: 'top_right', x: width - 64, y: -22, surface: 'top', label: 'Top Right', safeRest: true },
    title_peek: { id: 'title_peek', x: width * 0.52, y: 34, surface: 'peek_top', label: 'Title Peek', safeRest: false },
    left_mid: { id: 'left_mid', x: -10, y: 200, surface: 'left_wall', label: 'Left Edge', safeRest: true },
    right_mid: { id: 'right_mid', x: width + 10, y: 195, surface: 'right_wall', label: 'Right Edge', safeRest: true },
    bottom_left: { id: 'bottom_left', x: 46, y: height - 18, surface: 'corner', label: 'Bottom Left', safeRest: true },
    bottom_right: { id: 'bottom_right', x: width - 46, y: height - 18, surface: 'corner', label: 'Bottom Right', safeRest: true },
    footer_left: { id: 'footer_left', x: 62, y: height - 78, surface: 'bottom', label: 'Footer Left', safeRest: true },
    footer_right: { id: 'footer_right', x: width - 62, y: height - 78, surface: 'bottom', label: 'Footer Right', safeRest: true },
    help_btn: { id: 'help_btn', x: 70, y: height - 80, surface: 'bottom', label: 'Help Btn', safeRest: false },
    join_btn: { id: 'join_btn', x: width - 90, y: height - 80, surface: 'bottom', label: 'Join Btn', safeRest: false },
    input_edge: { id: 'input_edge', x: width - 44, y: height - 120, surface: 'bottom', label: 'Input Edge', safeRest: true },
    error_spot: { id: 'error_spot', x: width - 38, y: 240, surface: 'right_wall', label: 'Error Spot', safeRest: false },
    behind_edge: { id: 'behind_edge', x: width + 16, y: 80, surface: 'behind', label: 'Behind Edge', safeRest: true },
  }
  return {
    width,
    height,
    isCompact: width < 520,
    anchors,
    noGoZones: [],
    neighbors: SPATIAL_GRAPH,
  }
}

test('BFS spatial pathfinding connects every Terminal anchor cleanly', () => {
  const path1 = findSpatialPath('top_right', 'help_btn')
  assert.equal(path1[0], 'top_right')
  assert.equal(path1[path1.length - 1], 'help_btn')
  assert.ok(path1.length >= 2)

  const path2 = findSpatialPath('bottom_left', 'behind_edge')
  assert.equal(path2[0], 'bottom_left')
  assert.equal(path2[path2.length - 1], 'behind_edge')
})

test('Spatial Movement Engine traverses paths with physics, fires onArrive, and supports mouse dodge', () => {
  const map = makeMockSpatialMap()
  const engine = new PipSpatialMovementEngine()
  engine.syncMap(map)
  assert.equal(engine.getCurrentAnchor(), 'top_right')

  let arrived = false
  const nav = engine.navigateTo('join_btn', map, {
    urgent: true,
    reducedMotion: false,
    onArrive: () => { arrived = true },
  })
  assert.ok(nav.path.length >= 2)
  assert.equal(engine.isMoving(), true)

  // Step simulation until arrival
  for (let i = 0; i < 360 && !arrived; i++) {
    engine.step(0.016, map, false)
  }
  assert.equal(arrived, true)
  assert.equal(engine.getCurrentAnchor(), 'join_btn')
  assert.equal(engine.isMoving(), false)

  // Reduced-motion arrives immediately without multi-hop travel
  let reducedArrived = false
  engine.navigateTo('top_left', map, {
    reducedMotion: true,
    onArrive: () => { reducedArrived = true },
  })
  assert.equal(reducedArrived, true)
  assert.equal(engine.getCurrentAnchor(), 'top_left')

  // Pointer dodge moves away when cursor rushes close to resting PIP
  const snap = engine.getSnapshot()
  const dodge = engine.tryDodgePointer(snap.x + 8, snap.y + 4, map, false)
  assert.equal(dodge.dodged, true)
})

test('Living Behavior Planner enforces typing-quiet guard, corner rest on idle, and compact mobile bounds', () => {
  const planner = new PipLivingBehaviorPlanner()

  // While typing, PIP stays put at currentAnchor with a quiet animation
  const whileTyping = planner.planFromBanditArm({
    arm: 'playful_cheer',
    isCompact: false,
    isUserTyping: true,
    idleSec: 1,
    currentAnchor: 'top_right',
  })
  assert.equal(whileTyping.anchor, 'top_right')
  assert.equal(whileTyping.reason, 'typing_quiet_guard')

  // Long idle sends PIP to sleep in a corner
  const longIdle = planner.planFromBanditArm({
    arm: 'quiet_observe',
    isCompact: false,
    isUserTyping: false,
    idleSec: 60,
    currentAnchor: 'top_center',
  })
  assert.ok(longIdle.anchor === 'bottom_left' || longIdle.anchor === 'bottom_right')
  assert.equal(longIdle.animation, 'sleep')

  // Compact mobile stays on safe top/bottom anchors
  const compact = planner.planFromBanditArm({
    arm: 'scan_focus',
    isCompact: true,
    isUserTyping: false,
    idleSec: 5,
    currentAnchor: 'top_right',
  })
  assert.ok(['top_left', 'top_center', 'top_right', 'bottom_left', 'bottom_right'].includes(compact.anchor))
})

test("PIP's greeting, choices and tour are bilingual", () => {
  const lines = [PIP_INTRO_GREETING, PIP_TOUR_NUDGE, PIP_TOUR_CHEER, ...PIP_INTRO_CHOICES.map(c => c.label),
    ...PIP_TOUR_STEPS.flatMap(s => [s.text, ...(s.touchText ? [s.touchText] : [])])]
  for (const line of lines) assert.ok(line.vi && line.en && line.vi !== line.en)
  const ids = PIP_INTRO_CHOICES.map(c => c.id)
  assert.equal(new Set(ids).size, ids.length)

  const [help, keys, join] = PIP_TOUR_STEPS
  assert.ok(help.passes('help', 'ok') && !help.passes('about', 'ok') && !help.passes('help', 'error'))
  assert.equal(keys.passes, undefined)
  assert.ok(join.passes('enter 01', 'entered-room') && !join.passes('join lab', 'ok'))
})

test('PIP gets anywhere within the time it is given, and keeps its usual pace otherwise', () => {
  const map = makeMockSpatialMap()
  const travel = withinSec => {
    const engine = new PipSpatialMovementEngine()
    engine.syncMap(map)
    engine.navigateTo('top_center', map, { reducedMotion: true })
    let arrived = false
    engine.navigateTo('join_btn', map, { urgent: true, withinSec, onArrive: () => { arrived = true } })
    let sec = 0
    while (!arrived && sec < 20) { engine.step(1 / 60, map, false); sec += 1 / 60 }
    return { sec, at: engine.getSnapshot(), engine }
  }
  const hurried = travel(0.6)
  // A hop ends on a frame, so each may run one over.
  assert.ok(hurried.sec <= 0.7, `took ${hurried.sec}s`)
  assert.ok(Math.hypot(hurried.at.x - map.anchors.join_btn.x, hurried.at.y - map.anchors.join_btn.y) < 1)
  assert.ok(travel(undefined).sec > 1)
})

test("PIP's tour points the way in with 'join lab'", () => {
  for (const lang of ['vi', 'en']) {
    assert.match(PIP_TOUR_STEPS.at(-1).text[lang], /join lab/)
    for (const step of PIP_TOUR_STEPS) assert.doesNotMatch(step.text[lang], /join room|joinroom/)
  }
})

test('Speech bubble stays next to PIP on the right edge instead of jumping to the roof', () => {
  // Terminal 760x460 at (300, 120) in a 1440x900 viewport; its reading area fills the middle.
  const base = {
    bubbleWidth: 252,
    bubbleHeight: 90,
    stageWidth: 760,
    stageLeft: 300,
    stageTop: 120,
    viewportWidth: 1440,
    viewportHeight: 900,
    spriteSize: 56,
    noGoZones: [
      { x: 14, y: 48, width: 732, height: 330, label: 'terminal_reading_area' },
      { x: 14, y: 390, width: 732, height: 50, label: 'command_input_text' },
    ],
  }
  const pip = { pipX: 770, pipY: 195 } // right_mid
  const placed = placeSpeechBubble({ ...base, ...pip })
  assert.equal(placed.side, 'right')
  assert.ok(placed.x >= pip.pipX && placed.x - pip.pipX <= 40, `x=${placed.x}`)
  assert.ok(placed.y <= pip.pipY && placed.y + 90 >= pip.pipY, `y=${placed.y}`)

  // No room to the right (Terminal reaches the viewport edge): stays beside/above PIP, still on screen.
  const tight = placeSpeechBubble({ ...base, ...pip, stageLeft: 670, viewportWidth: 1440 })
  assert.ok(tight.x + 300 + 370 >= 8 && tight.x + 252 + 670 <= 1440 - 8)
  assert.ok(Math.abs(tight.y + 45 - pip.pipY) < 160, `y=${tight.y}`)
  for (const z of base.noGoZones.filter(z => z.label !== 'terminal_reading_area')) {
    assert.ok(!(tight.x < z.x + z.width && tight.x + 252 > z.x && tight.y < z.y + z.height && tight.y + 90 > z.y))
  }

  // On the roof there is headroom: the bubble sits directly above PIP.
  const roof = placeSpeechBubble({ ...base, stageTop: 220, pipX: 700, pipY: -22 })
  assert.equal(roof.side, 'above')
  assert.ok(roof.y + 90 <= -22 && roof.y + 90 >= -22 - 40)
})

test('at the foot of the Terminal the bubble leaves the privacy link, the buttons and the prompt free', () => {
  const zones = [
    { x: 16, y: 48, width: 728, height: 300, label: 'terminal_reading_area' },
    { x: 20, y: 300, width: 600, height: 30, label: 'command_input_text' },
    { x: 16, y: 360, width: 260, height: 36, label: 'quick_controls' },
    { x: 620, y: 360, width: 120, height: 36, label: 'join_btn' },
    { x: 16, y: 412, width: 728, height: 20, label: 'session_bar' },
  ]
  for (const viewportHeight of [560, 620, 900]) {
    for (const stageLeft of [20, 340]) {
      for (const pipX of [46, 62, 380, 700, 714]) {
        const size = { w: 252, h: 96 }
        const at = placeSpeechBubble({
          pipX, pipY: 452, bubbleWidth: size.w, bubbleHeight: size.h, stageWidth: 760, stageLeft, stageTop: 60,
          viewportWidth: 760 + stageLeft * 2, viewportHeight, spriteSize: 56, noGoZones: zones,
        })
        for (const z of zones.slice(1)) {
          assert.ok(!(at.x < z.x + z.width && at.x + size.w > z.x && at.y < z.y + z.height && at.y + size.h > z.y), `${z.label} covered from x=${pipX}, ${viewportHeight}px high, side ${at.side}`)
        }
      }
    }
  }
})
