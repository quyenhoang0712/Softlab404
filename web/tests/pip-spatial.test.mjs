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
      export * from './src/pip/tutor/knowledgeTracing';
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
  PIP_INTRO_STEPS,
  classifyVisitor,
  getReturningGreeting,
  PipKnowledgeTracer,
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

test('PIP Intro defines all 5 bilingual choreographed steps and classifies first/returning/experienced visitors', () => {
  assert.equal(PIP_INTRO_STEPS.length, 5)
  assert.equal(PIP_INTRO_STEPS[0].text.vi, 'Hừm… có khách à?')
  assert.equal(PIP_INTRO_STEPS[4].hasChoices, true)

  const bkt = new PipKnowledgeTracer()
  assert.equal(
    classifyVisitor({ visits: 1, introSeen: false, onboardingDisabled: false, lastVisitMs: 0 }, bkt.getSnapshot()),
    'first_visit',
  )
  assert.equal(
    classifyVisitor({ visits: 2, introSeen: true, onboardingDisabled: false, lastVisitMs: 0 }, bkt.getSnapshot()),
    'returning',
  )

  // Master 3 skills independently -> experienced visitor
  for (const skill of ['basics', 'navigation', 'rooms']) {
    for (let i = 0; i < 4; i++) bkt.observe(skill, true, false)
  }
  assert.equal(
    classifyVisitor({ visits: 5, introSeen: true, onboardingDisabled: false, lastVisitMs: 0 }, bkt.getSnapshot()),
    'experienced',
  )
})

test("PIP's intro and returning greeting point the way in with 'join lab'", () => {
  for (const lang of ['vi', 'en']) {
    assert.match(PIP_INTRO_STEPS[3].text[lang], /'join lab'/)
    const greeting = getReturningGreeting(lang, 'returning')
    assert.match(greeting, /'join lab'/)
    assert.doesNotMatch(greeting, /Cuối cùng cũng quay lại|Tôi có đợi đâu|Back at last|wasn’t waiting/)
    for (const step of PIP_INTRO_STEPS) assert.doesNotMatch(step.text[lang], /join room|joinroom/)
  }
})
