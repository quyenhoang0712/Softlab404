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
      export { PIP_MOVE_CATALOG } from './src/pip/commands/handlers/companion';
      export * from './src/pip/labMischief';
      export { BUDDY_MOVES } from './src/scene/buddyMoves';
      export { PipAutonomousDecisionEngine, RECENT_2D_MOVES_LIMIT } from './src/pip/autonomy/decisionEngine';
      export { PipInternalStateController } from './src/pip/autonomy/internalState';
      export { FEELING_EMOTIONS } from './src/pip/feelings/feelingsModel';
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
  createNeutralPose,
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
  PIP_MOVE_CATALOG,
  BUDDY_MOVE_IDS,
  BUDDY_MOVES,
  attachRoom,
  PipAutonomousDecisionEngine,
  RECENT_2D_MOVES_LIMIT,
  PipInternalStateController,
  FEELING_EMOTIONS,
  runTerminalCommand,
  autocompleteCommand,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('PIP defines at least 30 natural animations (59 total, including 18 shared 3D movements) with finite multi-part poses', () => {
  assert.ok(PIP_ANIMATION_COUNT >= 30, `expected >= 30 animations, got ${PIP_ANIMATION_COUNT}`)
  assert.equal(PIP_ANIMATION_IDS.length, 59)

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

test('every 3D movement id is in PIP_ANIMATION_IDS and PIP_ANIMATIONS, starts and ends neutral, differs from every other, and honours reduced motion', () => {
  assert.equal(BUDDY_MOVE_IDS.length, 18)
  assert.equal(PIP_MOVE_CATALOG.length, 18)
  assert.deepEqual(PIP_MOVE_CATALOG.map(m => m.id), [...BUDDY_MOVE_IDS])

  const neutral = createNeutralPose()
  const sampleTrack = id => {
    const spec = PIP_ANIMATIONS[id]
    const vec = []
    for (let i = 1; i <= 24; i++) {
      const p = i / 25
      const pose = spec.evaluate({ t: p * spec.durationSec, p, gazeX: 0, gazeY: 0 })
      vec.push(
        pose.bodyX,
        pose.bodyY,
        pose.bodyRotate * 0.2,
        (pose.bodyScaleX - 1) * 40,
        (pose.bodyScaleY - 1) * 40,
        pose.leftEarRotate * 0.25,
        pose.leftEarY,
        pose.rightEarRotate * 0.25,
        pose.rightEarY,
        pose.leftEyeX,
        pose.leftEyeY,
        (pose.leftEyeScaleX - 1) * 20,
        (pose.leftEyeScaleY - 1) * 20,
        pose.leftEyeRotate * 0.3,
        pose.leftEyeSquint * 15,
        pose.rightEyeX,
        pose.rightEyeY,
        (pose.rightEyeScaleX - 1) * 20,
        (pose.rightEyeScaleY - 1) * 20,
        pose.rightEyeRotate * 0.3,
        pose.rightEyeSquint * 15,
        pose.leftFootX,
        pose.leftFootY,
        pose.leftFootRotate * 0.3,
        pose.rightFootX,
        pose.rightFootY,
        pose.rightFootRotate * 0.3,
      )
    }
    return vec
  }

  const allTracks = new Map()
  for (const id of PIP_ANIMATION_IDS) {
    allTracks.set(id, sampleTrack(id))
  }

  for (const id of BUDDY_MOVE_IDS) {
    assert.ok(PIP_ANIMATION_IDS.includes(id), `${id} missing from PIP_ANIMATION_IDS`)
    const spec = PIP_ANIMATIONS[id]
    assert.ok(spec, `${id} missing from PIP_ANIMATIONS`)
    assert.equal(spec.loop, false, `${id} must be finite`)
    assert.deepEqual(spec.evaluate({ t: 0, p: 0, gazeX: 0, gazeY: 0 }), neutral, `${id} must start neutral`)
    assert.deepEqual(spec.evaluate({ t: spec.durationSec, p: 1, gazeX: 0, gazeY: 0 }), neutral, `${id} must end neutral`)

    const vec = allTracks.get(id)
    const energy = Math.sqrt(vec.reduce((s, v) => s + v * v, 0))
    assert.ok(energy > 20, `${id} barely moves (energy=${energy.toFixed(2)})`)

    // Reduced motion keeps 2D spatial pose completely neutral.
    const reduced = new PipAnimationStateMachine(id, true)
    assert.deepEqual(reduced.step(0.016), neutral, `${id} reduced motion should stay neutral`)
  }

  // Every one of the 18 movements must differ clearly from every other animation in PIP_ANIMATION_IDS.
  for (const moveId of BUDDY_MOVE_IDS) {
    const a = allTracks.get(moveId)
    for (const otherId of PIP_ANIMATION_IDS) {
      if (otherId === moveId) continue
      const b = allTracks.get(otherId)
      let distSq = 0
      for (let k = 0; k < a.length; k++) distSq += (a[k] - b[k]) ** 2
      const dist = Math.sqrt(distSq)
      assert.ok(dist > 18, `2D animations '${moveId}' and '${otherId}' are too similar (dist=${dist.toFixed(2)})`)
    }
  }
})

test('full-turn 2D animations (backflip and twirl) complete a 360° spin and transition to idle without unwinding', () => {
  for (const [id, expectedDir] of [['backflip', -1], ['twirl', 1]]) {
    for (const dt of [1 / 60, 0.05]) {
      const machine = new PipAnimationStateMachine(id, false)
      let extremeRotate = 0
      let transitioned = false
      let maxPostTransitionAngle = 0
      let maxPostStepDelta = 0
      let prevPostAngle = null

      const totalSteps = Math.ceil((PIP_ANIMATIONS[id].durationSec + 2.0) / dt)
      for (let i = 0; i < totalSteps; i++) {
        const pose = machine.step(dt)
        if (!transitioned) {
          if (expectedDir < 0) extremeRotate = Math.min(extremeRotate, pose.bodyRotate)
          else extremeRotate = Math.max(extremeRotate, pose.bodyRotate)
          if (machine.getCurrentAnimation() === 'idle') {
            transitioned = true
            prevPostAngle = pose.bodyRotate
          }
        } else {
          maxPostTransitionAngle = Math.max(maxPostTransitionAngle, Math.abs(pose.bodyRotate))
          maxPostStepDelta = Math.max(maxPostStepDelta, Math.abs(pose.bodyRotate - prevPostAngle))
          prevPostAngle = pose.bodyRotate
        }
      }

      assert.equal(transitioned, true, `${id} (dt=${dt}) never transitioned to idle`)
      if (expectedDir < 0) {
        assert.ok(extremeRotate < -320, `${id} (dt=${dt}) did not complete backward turn (${extremeRotate.toFixed(1)}°)`)
      } else {
        assert.ok(extremeRotate > 320, `${id} (dt=${dt}) did not complete forward turn (${extremeRotate.toFixed(1)}°)`)
      }
      assert.ok(
        maxPostTransitionAngle < 25,
        `${id} (dt=${dt}) unwound after finishing (max post-transition angle=${maxPostTransitionAngle.toFixed(1)}°)`,
      )
      assert.ok(
        maxPostStepDelta < 20,
        `${id} (dt=${dt}) snapped after finishing (max post-transition step=${maxPostStepDelta.toFixed(1)}°)`,
      )
    }
  }

  // Interrupting backflip past halfway takes the short arc home instead of unwinding > 180°.
  const interrupted = new PipAnimationStateMachine('backflip', false)
  for (let i = 0; i < 65; i++) interrupted.step(1 / 60)
  assert.ok(interrupted.getSnapshot().pose.bodyRotate < -180, 'backflip should be past -180° before interrupt')
  interrupted.play('idle', true)
  for (let i = 0; i < 120; i++) {
    const pose = interrupted.step(1 / 60)
    assert.ok(Math.abs(pose.bodyRotate) <= 185, `interrupted backflip unwound to ${pose.bodyRotate.toFixed(1)}°`)
  }
})

test('pip play handles 18 movements in 2D and 3D, aliases with/without diacritics, hyphen/space, 80-col list, completion, and bilingual answers', () => {
  const model = new PipBanditModel(Date.now())
  let visible = false
  let asleep = true
  let reducedMotion = false
  let currentAnimation = 'sleep'
  const played = []
  let showCalls = 0
  const mockPip = {
    get visible() { return visible },
    get asleep() { return asleep },
    get autoMode() { return true },
    paused: false,
    get reducedMotion() { return reducedMotion },
    dashboardOpen: false,
    theme: 'night',
    get currentAnimation() { return currentAnimation },
    get snapshot() { return model.getSnapshot(Date.now(), 'memory') },
    playAnimation: id => { currentAnimation = id; played.push(id) },
    showPip: () => { showCalls += 1; visible = true; asleep = false },
  }

  const stripDiacritics = s => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

  // 1. Out of 01 / lab: plays 2D and says 3D PIP is not there, in both EN and VI.
  const outEn = executePipCommand(['play', 'backflip'], 'en', mockPip)
  assert.equal(currentAnimation, 'backflip')
  assert.equal(showCalls, 1, 'sleeping/hidden PIP is woken & shown by pip play as before')
  assert.equal(asleep, false)
  assert.match(outEn[0].text, /backflip/)
  assert.match(outEn[0].text, /01 \/ lab|3D/i)

  const outVi = executePipCommand(['interact', 'play', 'clap'], 'vi', mockPip)
  assert.equal(currentAnimation, 'clap')
  assert.match(outVi[0].text, /clap/)
  assert.match(outVi[0].text, /01 \/ lab|3D/i)

  // 2. Non-3D animations stay as they are and never ask 3D PIP.
  const movedInRoom = []
  const detach = attachRoom({
    knock: () => {},
    right: () => {},
    antic: () => {},
    wake: () => {},
    move: id => movedInRoom.push(id),
  })
  try {
    const danceEn = executePipCommand(['play', 'dance'], 'en', mockPip)
    assert.equal(danceEn[0].text, '[ OK ] playing PIP animation: dance')
    const danceVi = executePipCommand(['play', 'dance'], 'vi', mockPip)
    assert.equal(danceVi[0].text, '[ OK ] đang phát hoạt ảnh PIP: dance')
    assert.deepEqual(movedInRoom, [], 'non-3D animation must not request 3D move')

    // 3. In 01 / lab: plays 2D AND asks 3D PIP; answers say so in both languages.
    const inEn = executePipCommand(['play', 'twirl'], 'en', mockPip)
    assert.equal(currentAnimation, 'twirl')
    assert.deepEqual(movedInRoom, ['twirl'])
    assert.match(inEn[0].text, /twirl/)
    assert.match(inEn[0].text, /01 \/ lab/)

    const inVi = executePipCommand(['interact', 'play', 'wiggle'], 'vi', mockPip)
    assert.equal(currentAnimation, 'wiggle')
    assert.deepEqual(movedInRoom, ['twirl', 'wiggle'])
    assert.match(inVi[0].text, /wiggle/)
    assert.match(inVi[0].text, /01 \/ lab/)

    // 4. Hyphen and space separators work for underscored ids under both 'pip play' and 'pip interact play'.
    for (const id of BUDDY_MOVE_IDS.filter(m => m.includes('_'))) {
      movedInRoom.length = 0
      executePipCommand(['play', id.replace(/_/g, '-')], 'en', mockPip)
      assert.equal(currentAnimation, id)
      assert.deepEqual(movedInRoom, [id])

      movedInRoom.length = 0
      executePipCommand(['interact', 'play', ...id.split('_')], 'vi', mockPip)
      assert.equal(currentAnimation, id)
      assert.deepEqual(movedInRoom, [id])
    }

    // 5. Vietnamese names from the list work BOTH with and without diacritics (including "lon nguoc" and "vo tay").
    for (const entry of PIP_MOVE_CATALOG) {
      movedInRoom.length = 0
      executePipCommand(['play', ...entry.vi.split(' ')], 'vi', mockPip)
      assert.equal(currentAnimation, entry.id, `VI name with diacritics '${entry.vi}' failed`)
      assert.deepEqual(movedInRoom, [entry.id])

      movedInRoom.length = 0
      const plain = stripDiacritics(entry.vi)
      executePipCommand(['interact', 'play', ...plain.split(' ')], 'en', mockPip)
      assert.equal(currentAnimation, entry.id, `VI name without diacritics '${plain}' failed`)
      assert.deepEqual(movedInRoom, [entry.id])
    }

    // Explicit examples from specification
    movedInRoom.length = 0
    executePipCommand(['play', 'lon', 'nguoc'], 'vi', mockPip)
    assert.equal(currentAnimation, 'backflip')
    assert.deepEqual(movedInRoom, ['backflip'])

    movedInRoom.length = 0
    executePipCommand(['play', 'vo', 'tay'], 'vi', mockPip)
    assert.equal(currentAnimation, 'clap')
    assert.deepEqual(movedInRoom, ['clap'])

    // 6. Reduced motion: 3D PIP is told to keep still, and the answer says so in both languages.
    movedInRoom.length = 0
    reducedMotion = true
    const stillEn = executePipCommand(['play', 'backflip'], 'en', mockPip)
    assert.deepEqual(movedInRoom, [], 'reduced motion must not queue 3D move')
    assert.match(stillEn[0].text, /reduced motion/i)
    assert.match(stillEn[0].text, /still/i)

    const stillVi = executePipCommand(['play', 'backflip'], 'vi', mockPip)
    assert.match(stillVi[0].text, /giảm chuyển động/i)
    assert.match(stillVi[0].text, /đứng yên/i)
    reducedMotion = false

    // Also verify window.matchMedia reduced-motion path through labMischief.requestMove
    const oldWindow = globalThis.window
    try {
      globalThis.window = { matchMedia: q => ({ matches: q.includes('reduce') }) }
      const stillMedia = executePipCommand(['play', 'sneeze'], 'en', mockPip)
      assert.deepEqual(movedInRoom, [])
      assert.match(stillMedia[0].text, /reduced motion/i)
    } finally {
      if (oldWindow === undefined) delete globalThis.window
      else globalThis.window = oldWindow
    }
  } finally {
    detach()
  }

  // 7. 'pip play list' in both languages: movements first with 2–4 word descriptions, then other animations, <= 80 cols.
  for (const lang of ['en', 'vi']) {
    const listLines = executePipCommand(['play', 'list'], lang, mockPip).map(l => l.text)
    for (const line of listLines) {
      assert.ok(line.length <= 80, `${lang} play list line exceeds 80 cols (${line.length}): ${line}`)
    }
    const fullText = listLines.join('\n')
    const otherHeaderIdx = listLines.findIndex(l => /other animations|hoạt ảnh khác/i.test(l))
    assert.ok(otherHeaderIdx > 1, `${lang}: missing other animations group after movements`)
    const movementsSection = listLines.slice(0, otherHeaderIdx).join('\n')
    const othersSection = listLines.slice(otherHeaderIdx + 1).join('\n')

    for (const entry of PIP_MOVE_CATALOG) {
      const desc = entry[lang]
      const words = desc.trim().split(/\s+/)
      assert.ok(words.length >= 2 && words.length <= 4, `${lang} ${entry.id}: expected 2-4 words, got '${desc}'`)
      assert.ok(movementsSection.includes(entry.id), `${lang}: movement ${entry.id} missing before other animations`)
      assert.ok(movementsSection.includes(desc), `${lang}: description '${desc}' missing for ${entry.id}`)
    }
    for (const id of PIP_ANIMATION_IDS.filter(a => !BUDDY_MOVE_IDS.includes(a))) {
      assert.ok(othersSection.includes(id), `${lang}: other animation ${id} missing from second group`)
    }
    assert.ok(fullText.length > 0)
  }

  // 8. Completion offers every movement id (for both 'pip play' and 'pip interact play').
  const uniquePrefixes = {
    twirl: 'tw',
    wiggle: 'wi',
    clap: 'cla',
    hum: 'hu',
    backflip: 'bac',
    jumping_jacks: 'jumpi',
    robot_dance: 'rob',
    victory: 'vic',
    peekaboo: 'peeka',
    toe_circle: 'toe',
    stomp: 'sto',
    hmph: 'hm',
    kick_pebble: 'kic',
    slump: 'slu',
    big_stretch: 'big',
    look_out: 'loo',
    scratch_head: 'scr',
    sneeze: 'sne',
  }
  for (const id of BUDDY_MOVE_IDS) {
    assert.equal(autocompletePipCommand(`pip play ${uniquePrefixes[id]}`), `pip play ${id}`)
    assert.equal(autocompletePipCommand(`pip interact play ${uniquePrefixes[id]}`), `pip interact play ${id}`)
    assert.equal(autocompletePipCommand(`pip play ${id}`), `pip play ${id}`)
  }
  assert.equal(autocompletePipCommand('pip play robot d'), 'pip play robot_dance')
  assert.equal(autocompletePipCommand('pip play kick-p'), 'pip play kick_pebble')
})

test('2D autonomous decision engine picks feeling-suited movements calmly without repeating the last 4', () => {
  const moveSet = new Set(BUDDY_MOVE_IDS)
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (const emotion of FEELING_EMOTIONS) {
    const engine = new PipAutonomousDecisionEngine({ rand })
    const bandit = new PipBanditModel(1_000)
    const internal = new PipInternalStateController({
      energy: 0.85,
      playfulness: 0.25,
      curiosity: 0.2,
      socialPreference: 0.2,
      attention: 0.9,
      helpfulness: 0.2,
    })
    const snap = bandit.getSnapshot(1_000, 'memory')
    const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, [emotion]: 0.95 }
    const moodId = emotion === 'sleepy' ? 'tired' : emotion === 'sad' || emotion === 'sulky' ? 'bored' : 'happy'
    const moodState = {
      mood: moodId,
      intensity: 0.9,
      scores: { happy: 0.1, curious: 0.1, bored: 0.1, tired: 0.1, [moodId]: 0.9 },
      reason: { vi: 'test', en: 'test' },
      sinceMs: 1_000,
      emotion3d: { emotion, reason: { vi: 'test', en: 'test' }, sinceMs: 1_000 },
      feelings: { p, valence: 0, arousal: 0.5, top: emotion, second: 'happy' },
    }

    const chosenMoves = []
    let idleObservations = 0
    for (let i = 0; i < 40; i++) {
      const rec = engine.decide(
        {
          nowMs: 10_000 + i * 15_000,
          pointerNearPip: false,
          isUserTyping: false,
          isUserReading: false,
          idleSec: 12,
          recentErrorCount: 0,
          recentSuccessCount: 1,
          roomOnline: false,
          isCompactViewport: false,
          currentAnchor: 'top_right',
          bktOverallMastery: 0.9,
          activeLesson: false,
        },
        internal.getState(),
        snap.armScores,
        moodState,
      )
      if (rec.chosenGoal === 'observe_user') idleObservations += 1
      if (moveSet.has(rec.plan.animation)) {
        const recent4 = chosenMoves.slice(-RECENT_2D_MOVES_LIMIT)
        assert.equal(
          recent4.includes(rec.plan.animation),
          false,
          `${emotion}: autonomous 2D movement ${rec.plan.animation} repeated within last ${RECENT_2D_MOVES_LIMIT} (${recent4.join(', ')})`,
        )
        const weight = BUDDY_MOVES[rec.plan.animation].feelings[emotion] ?? 0
        assert.ok(weight > 0, `${emotion}: autonomous 2D picked unsuited movement ${rec.plan.animation}`)
        chosenMoves.push(rec.plan.animation)
      }
    }

    assert.ok(idleObservations > 10, `${emotion}: expected idle observation cycles`)
    assert.ok(chosenMoves.length >= 6, `${emotion}: expected feeling-matched 2D movements over 40 cycles, got ${chosenMoves.length}`)
    assert.ok(chosenMoves.length <= 20, `${emotion}: autonomous movements fired too often (${chosenMoves.length}/40)`)
    assert.ok(new Set(chosenMoves).size >= 4, `${emotion}: expected variety in 2D movements, got ${[...new Set(chosenMoves)].join(', ')}`)
  }
})
