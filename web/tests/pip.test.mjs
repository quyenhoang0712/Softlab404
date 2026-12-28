import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { TOP_LEVEL_COMMANDS } from '../../shared/commandNames.mjs'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/types';
      export * from './src/pip/animation/spring';
      export * from './src/pip/animation/pose';
      export * from './src/pip/animation/animations';
      export * from './src/pip/animation/stateMachine';
      export * from './src/pip/ml/linearAlgebra';
      export * from './src/pip/ml/features';
      export * from './src/pip/ml/storage';
      export * from './src/pip/ml/reward';
      export * from './src/pip/ml/banditModel';
      export * from './src/pip/tutor/tutorEngine';
      export * from './src/pip/commands/pipCommands';
      export * from './src/terminal/commands';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  PIP_ANIMATION_IDS,
  PIP_ANIMATIONS,
  PIP_ANIMATION_COUNT,
  NUMERIC_POSE_KEYS,
  stepSpring,
  PipAnimationStateMachine,
  createIdentityMatrix,
  invertMatrix,
  sanitizeCommandVerb,
  SAFE_COMMAND_VERBS,
  extractContextVector,
  createMemoryStorage,
  computeBoundedReward,
  PipBanditModel,
  PipTutorEngine,
  executePipCommand,
  autocompletePipCommand,
  runTerminalCommand,
  autocompleteCommand,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('PIP defines at least 30 natural animations (41 total) with finite multi-part poses', () => {
  assert.ok(PIP_ANIMATION_COUNT >= 30, `expected >= 30 animations, got ${PIP_ANIMATION_COUNT}`)
  assert.equal(PIP_ANIMATION_IDS.length, 41)

  for (const id of PIP_ANIMATION_IDS) {
    const spec = PIP_ANIMATIONS[id]
    assert.ok(spec, `missing animation spec for ${id}`)
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = spec.evaluate({ t: p * spec.durationSec, p, gazeX: 0.4, gazeY: -0.3 })
      for (const key of NUMERIC_POSE_KEYS) {
        assert.equal(typeof pose[key], 'number', `${id}.${key} must be a number`)
        assert.ok(Number.isFinite(pose[key]), `${id}.${key} must be finite`)
      }
    }
  }
})

test('spring physics converges smoothly and animation state machine handles transitions and reduced motion', () => {
  let state = { value: 0, velocity: 0 }
  for (let i = 0; i < 120; i++) {
    state = stepSpring(state, 10, 1 / 60)
  }
  assert.ok(Math.abs(state.value - 10) < 0.05, `spring should converge to 10, got ${state.value}`)

  const machine = new PipAnimationStateMachine('jump', false)
  // Step through jump (0.72s) -> landing (0.42s) -> idle
  for (let i = 0; i < 50; i++) machine.step(0.016)
  assert.equal(machine.getCurrentAnimation(), 'landing')
  for (let i = 0; i < 40; i++) machine.step(0.016)
  assert.equal(machine.getCurrentAnimation(), 'idle')

  // Reduced motion freezes spatial movement while preserving ML overlay status
  const reduced = new PipAnimationStateMachine('training', true)
  const pose = reduced.step(0.016)
  assert.equal(pose.bodyY, 0)
  assert.equal(pose.bodyRotate, 0)
  assert.equal(pose.mlOverlay, 'training')

  // Pause stops elapsed progression
  reduced.setPaused(true)
  const before = reduced.getTotalTimeSec()
  reduced.step(0.032)
  assert.equal(reduced.getTotalTimeSec(), before)
})

test('every verb PIP learns from is a Terminal command in shared/commandNames.mjs', () => {
  // The whitelist is a fixed subset so the bandit's features stay stable; it must not name a command that no longer exists.
  const missing = SAFE_COMMAND_VERBS.filter(verb => !TOP_LEVEL_COMMANDS.includes(verb))
  assert.deepEqual(missing, [])
})

test('privacy sanitizer blocks sensitive inputs and feature vector is normalized to [0, 1]^8', () => {
  assert.equal(sanitizeCommandVerb('joinroom 01'), 'joinroom')
  assert.equal(sanitizeCommandVerb('join lab'), 'joinroom')
  assert.equal(sanitizeCommandVerb('join room'), 'joinroom')
  assert.equal(sanitizeCommandVerb('join'), 'other')
  assert.equal(sanitizeCommandVerb('pip predict'), 'pip')
  assert.equal(sanitizeCommandVerb('my_secret_password_123'), 'other')
  assert.equal(sanitizeCommandVerb('/admin secret-token'), 'other')
  assert.equal(sanitizeCommandVerb('Bearer eyJhbGciOiJIUzI1NiJ9'), 'other')

  const now = Date.now()
  const vec = extractContextVector({
    nowMs: now,
    sessionStartMs: now - 300_000,
    lastInteractionMs: now - 15_000,
    recentInteractionTimestamps: [now - 5000, now - 2000, now - 1000],
    categoryCounts: { exploration: 3, navigation: 2, pip: 1, system: 0 },
    suggestionsShown: 4,
    suggestionsAccepted: 3,
  })
  assert.equal(vec.length, 8)
  for (const v of vec) {
    assert.ok(v >= 0 && v <= 1, `feature value out of [0,1]: ${v}`)
  }
})

test('Disjoint LinUCB ML engine learns online from real feedback, predicts commands, and persists cleanly', async () => {
  // Verify exact matrix inversion on an SPD matrix
  const mat = createIdentityMatrix(4, 2)
  mat[0][1] = 0.5
  mat[1][0] = 0.5
  const inv = invertMatrix(mat)
  const prod00 = mat[0].reduce((sum, v, i) => sum + v * inv[i][0], 0)
  const prod01 = mat[0].reduce((sum, v, i) => sum + v * inv[i][1], 0)
  assert.ok(Math.abs(prod00 - 1) < 1e-6)
  assert.ok(Math.abs(prod01) < 1e-6)

  const baseNow = 1_760_000_000_000
  const model = new PipBanditModel(baseNow)

  // Before any feedback, sampleCount = 0 and consolidation does NOT fabricate samples
  const cons0 = model.consolidate(baseNow + 1000)
  assert.equal(cons0.sampleCount, 0)

  // Observe real command transitions for Markov predictor
  model.recordCommand('rooms', baseNow + 2000)
  model.recordCommand('joinroom 01', baseNow + 3000)
  model.recordCommand('rooms', baseNow + 4000)
  model.recordCommand('joinroom 01', baseNow + 5000)
  model.recordCommand('rooms', baseNow + 6000)
  const cmdPred = model.predictCommand()
  // Learned verbs map to the front-Terminal command PIP may propose.
  assert.equal(cmdPred.command, 'join lab')
  assert.equal(cmdPred.reason, 'markov')

  // Train LinUCB with positive rewards on 'playful_cheer' and negative on 'rest_nap'
  for (let i = 0; i < 6; i++) {
    model.recordFeedback(1.0, 'explicit_positive', 'playful_cheer', baseNow + 7000 + i * 500)
    model.recordFeedback(-1.0, 'explicit_negative', 'rest_nap', baseNow + 7200 + i * 500)
  }

  const pred = model.predict(baseNow + 12_000)
  const cheer = pred.armScores.find(a => a.arm === 'playful_cheer')
  const nap = pred.armScores.find(a => a.arm === 'rest_nap')
  assert.ok(cheer.expectedReward > 0.3, `expected positive learned reward for playful_cheer, got ${cheer.expectedReward}`)
  assert.ok(nap.expectedReward < -0.3, `expected negative learned reward for rest_nap, got ${nap.expectedReward}`)
  assert.ok(cheer.expectedReward > nap.expectedReward)

  // Suggestion acceptance/dismissal feeds real reward
  model.recordSuggestionShown()
  model.recordSuggestionOutcome(true, baseNow + 13_000)
  const snap = model.getSnapshot(baseNow + 13_500, 'memory')
  assert.equal(snap.sampleCount, 13)
  assert.equal(snap.suggestionsAccepted, 1)
  assert.ok(snap.parameterL2Norm > 0)

  // Persistence round-trip
  const storage = createMemoryStorage()
  await storage.save(model.exportState())
  const restored = new PipBanditModel(baseNow + 20_000)
  const loaded = await storage.load()
  assert.equal(restored.importState(loaded), true)
  const restoredSnap = restored.getSnapshot(baseNow + 20_000, 'memory')
  assert.equal(restoredSnap.sampleCount, 13)
  assert.equal(restoredSnap.parameterL2Norm, snap.parameterL2Norm)

  // Reset clears parameters cleanly
  restored.reset(baseNow + 25_000)
  assert.equal(restored.getSnapshot(baseNow + 25_000, 'memory').sampleCount, 0)
  assert.equal(restored.getSnapshot(baseNow + 25_000, 'memory').parameterL2Norm, 0)

  // Reward function bounds and anti-intrusion shaping when user is busy typing
  assert.equal(computeBoundedReward('explicit_positive'), 1.0)
  assert.equal(computeBoundedReward('explicit_negative'), -1.0)
  assert.equal(computeBoundedReward('suggestion_dismissed', [0.2]), -0.65)
  assert.equal(computeBoundedReward('suggestion_dismissed', [0.8]), -0.8)
  assert.equal(computeBoundedReward('suggestion_ignored', [0.8]), -0.45)
})

test('PIP terminal commands, bilingual help, and autocomplete work cleanly', () => {
  // Front Terminal: 'pip' and 'pip help' print the short PIP card; deeper groups still run when typed.
  for (const lang of ['en', 'vi']) {
    for (const input of ['pip', 'pip help', 'help pip']) {
      const card = runTerminalCommand(input, lang)
      assert.equal(card.kind, 'output', input)
      const text = card.lines.map(l => l.text).join('\n')
      assert.ok(text.includes('pip help') && text.includes('join lab'), `${lang} ${input}`)
      assert.ok(!/pip (ask|tutor|interact|ml|settings|dev)\b/.test(text), `${lang} ${input} hides deep groups`)
    }
  }
  assert.deepEqual(runTerminalCommand('pip auto on'), { kind: 'pip', args: ['auto', 'on'] })
  assert.deepEqual(runTerminalCommand('pip help all'), { kind: 'pip', args: ['help', 'all'] })
  assert.equal(autocompleteCommand('pip st'), 'pip st')
  assert.equal(autocompleteCommand('pip auto o'), 'pip auto o')
  assert.equal(autocompletePipCommand('pip feedback g'), 'pip feedback good')
  assert.equal(autocompletePipCommand('pip play cel'), 'pip play celebration')

  // Help in EN and VI includes PIP commands
  const helpEn = runTerminalCommand('help', 'en')
  assert.ok(helpEn.lines.some(l => l.text.includes('pip')))
  const helpVi = runTerminalCommand('help', 'vi')
  assert.ok(helpVi.lines.some(l => l.text.includes('pip')))

  // Exercise all 17 commands via mock PipContext
  const model = new PipBanditModel(Date.now())
  let visible = true
  let autoMode = true
  let dashboardOpen = false
  let currentAnimation = 'idle'
  const mockPip = {
    get visible() { return visible },
    get autoMode() { return autoMode },
    paused: false,
    reducedMotion: false,
    get dashboardOpen() { return dashboardOpen },
    theme: 'night',
    get currentAnimation() { return currentAnimation },
    get snapshot() { return model.getSnapshot(Date.now(), 'memory') },
    activeSuggestion: null,
    statusNote: null,
    machine: new PipAnimationStateMachine('idle', false),
    tutor: new PipTutorEngine(),
    spatialDebugOverlay: false,
    followMode: false,
    speechBubble: null,
    playAnimation: id => { currentAnimation = id },
    setExpression: () => {},
    goHome: () => {},
    exploreTerminal: () => 'top_center',
    toggleFollowMode: () => true,
    setSpatialDebugOverlay: () => {},
    proposeSuggestion: () => {},
    recordSmallTalk: () => null,
    observeTerminalResult: () => [],
    showPip: () => { visible = true },
    hidePip: () => { visible = false },
    sleepPip: () => { currentAnimation = 'sleep' },
    wakePip: () => { currentAnimation = 'wake_up' },
    setAutoMode: v => { autoMode = v },
    setPaused: () => {},
    setDashboardOpen: v => { dashboardOpen = v },
    setTheme: () => {},
    runPredict: () => model.predict(Date.now()),
    runLearn: () => model.consolidate(Date.now()),
    giveFeedback: pos => model.recordFeedback(pos ? 1 : -1, pos ? 'explicit_positive' : 'explicit_negative'),
    handlePetClick: () => {},
    acceptSuggestion: () => {},
    dismissSuggestion: () => {},
    recordTerminalCommand: () => {},
    resetModel: async () => { model.reset(Date.now()) },
    registerCommandRunner: () => {},
  }

  assert.ok(executePipCommand([], 'en', mockPip).length > 0)
  for (const lang of ['en', 'vi']) {
    const rows = args => executePipCommand(args.split(' '), lang, mockPip).map(l => l.text)
    const overview = rows('help')
    assert.equal(overview.filter(s => s.startsWith('  pip ')).length, 5)
    assert.ok(!overview.join(' ').includes('debug'))
    assert.ok(rows('help all').join(' ').includes('dev spatial debug'))
    assert.ok(rows('interact').join(' ').includes('pip interact play dance'))
    assert.match(rows('dev sttaus').join(' '), /pip dev status/)
    assert.equal(rows('dev sttaus').length, 1)
    assert.equal(autocompletePipCommand('pip interact play cel'), 'pip interact play celebration')
    assert.equal(autocompletePipCommand('pip ml fe'), 'pip ml feedback')
    assert.ok(mockPip.tutor.ask('pip settings?', lang).lines.some(l => l.text.includes('settings auto')))
  }
  assert.ok(executePipCommand(['status'], 'en', mockPip).some(l => l.text.includes('visible')))
  assert.ok(executePipCommand(['learn'], 'en', mockPip).some(l => l.text.includes('LinUCB')))
  assert.ok(executePipCommand(['predict'], 'en', mockPip).some(l => l.text.includes('chosen arm')))
  assert.ok(executePipCommand(['feedback', 'good'], 'en', mockPip).some(l => l.text.includes('+1.0')))
  assert.ok(executePipCommand(['feedback', 'bad'], 'vi', mockPip).some(l => l.text.includes('-1.0')))
  assert.ok(executePipCommand(['model'], 'en', mockPip).some(l => l.text.includes('linucb-v1.0')))
  assert.ok(executePipCommand(['stats'], 'en', mockPip).some(l => l.text.includes('samples')))
  assert.ok(executePipCommand(['play', 'dance'], 'en', mockPip).some(l => l.text.includes('dance')))
  assert.equal(currentAnimation, 'dance')
  executePipCommand(['sleep'], 'en', mockPip)
  assert.equal(currentAnimation, 'sleep')
  executePipCommand(['wake'], 'en', mockPip)
  assert.equal(currentAnimation, 'wake_up')
  executePipCommand(['hide'], 'en', mockPip)
  assert.equal(visible, false)
  executePipCommand(['show'], 'en', mockPip)
  assert.equal(visible, true)
  executePipCommand(['auto', 'off'], 'en', mockPip)
  assert.equal(autoMode, false)
  executePipCommand(['auto', 'on'], 'en', mockPip)
  assert.equal(autoMode, true)
  executePipCommand(['debug'], 'en', mockPip)
  assert.equal(dashboardOpen, true)
  let resets = 0
  mockPip.resetModel = async () => { resets++; model.reset(Date.now()) }
  const oldWindow = globalThis.window
  try {
    globalThis.window = { confirm: () => false }
    executePipCommand(['reset'], 'en', mockPip)
    assert.equal(resets, 0)
    globalThis.window.confirm = () => true
    executePipCommand(['dev','reset'], 'vi', mockPip)
    assert.equal(resets, 1)
  } finally {
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  }
  assert.equal(model.getSnapshot(Date.now(), 'memory').sampleCount, 0)
})
