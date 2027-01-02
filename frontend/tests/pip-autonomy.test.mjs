import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/autonomy/internalState';
      export * from './src/pip/autonomy/memory';
      export * from './src/pip/autonomy/dialogue';
      export * from './src/pip/autonomy/decisionEngine';
      export * from './src/pip/animation/expressions';
      export * from './src/pip/animation/pose';
      export * from './src/pip/ml/banditModel';
      export { TOOL_REGISTRY } from '../shared/tools.mjs';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  PipInternalStateController,
  PipDialogue,
  PipLongTermMemory,
  PIP_MEMORY_SCHEMA_VERSION,
  PipAutonomousDecisionEngine,
  AUTONOMOUS_GOALS,
  classifyUserCognitiveState,
  PIP_EXPRESSION_IDS,
  applyExpressionOverlay,
  createNeutralPose,
  PipBanditModel,
  TOOL_REGISTRY,
  buildRoom01ContextualLine,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('Internal personality state stays bounded in [0, 1] across time ticks and interactions', () => {
  const ctrl = new PipInternalStateController()
  const before = ctrl.getState()
  ctrl.onInteraction('head_pat')
  const afterPat = ctrl.getState()
  assert.ok(afterPat.familiarity > before.familiarity)
  assert.ok(afterPat.playfulness > before.playfulness)

  ctrl.onInteraction('poke_spam')
  const afterSpam = ctrl.getState()
  assert.ok(afterSpam.playfulness < afterPat.playfulness)

  for (let i = 0; i < 20; i++) {
    ctrl.tick(30, { isSleeping: false, isMoving: true, idleSec: 0 })
    ctrl.tickEnergy(30, { isCharging: false, isMoving: true })
  }
  const tired = ctrl.getState()
  assert.ok(tired.energy >= 0 && tired.energy < before.energy)

  for (let i = 0; i < 20; i++) {
    ctrl.tick(30, { isSleeping: true, isMoving: false, idleSec: 60 })
    ctrl.tickEnergy(30, { isCharging: true, isMoving: false })
  }
  assert.ok(ctrl.getState().energy > tired.energy)
})

test('Long-Term Memory enforces bounds and migrates partial legacy payloads without data loss', () => {
  const mem = new PipLongTermMemory(1000)
  mem.recordAnchorVisit('top_right')
  mem.recordAnchorVisit('top_right')
  mem.recordAnchorVisit('help_btn')
  mem.recordPattern('headPats', 2000)
  for (let i = 0; i < 40; i++) {
    mem.recordTeaching({ timestamp: 2000 + i, topic: `t${i}`, style: 'show_example', outcome: 'helpful' })
  }

  const state = mem.getState()
  assert.equal(state.memorySchemaVersion, PIP_MEMORY_SCHEMA_VERSION)
  assert.equal(state.teachingHistory.length, 30)
  assert.equal(state.preferredGuidanceStyle, 'show_example')
  assert.equal(mem.getTopAnchors(1)[0].anchor, 'top_right')

  // Migration from partial legacy object succeeds cleanly
  const restored = new PipLongTermMemory(3000)
  assert.equal(restored.importState({ anchorVisits: { join_btn: 4 } }), true)
  assert.equal(restored.getState().anchorVisits.join_btn, 4)
  assert.equal(restored.getState().memorySchemaVersion, PIP_MEMORY_SCHEMA_VERSION)
})

test('Autonomous Decision Engine evaluates all 10 goals, enforces typing guard, and logs decision reasons', () => {
  assert.equal(AUTONOMOUS_GOALS.length, 10)
  const engine = new PipAutonomousDecisionEngine()
  const bandit = new PipBanditModel(10_000)
  const internal = new PipInternalStateController()
  const snap = bandit.getSnapshot(10_000, 'memory')

  // When user is actively typing -> avoid_interruption wins and play/explore are blocked
  const typingDecision = engine.decide(
    {
      nowMs: 10_000,
      pointerNearPip: false,
      isUserTyping: true,
      isUserReading: false,
      idleSec: 1,
      recentErrorCount: 0,
      recentSuccessCount: 2,
      roomOnline: false,
      isCompactViewport: false,
      currentAnchor: 'top_right',
      bktOverallMastery: 0.4,
    },
    internal.getState(),
    snap.armScores,
  )
  assert.equal(typingDecision.chosenGoal, 'avoid_interruption')
  assert.equal(typingDecision.candidates.find(c => c.goal === 'play').eligible, false)
  assert.ok(typingDecision.reason.length > 10)

  // When user hits an error and is not typing -> assist_user wins
  const errDecision = engine.decide(
    {
      nowMs: 30_000,
      pointerNearPip: false,
      isUserTyping: false,
      isUserReading: false,
      idleSec: 5,
      recentErrorCount: 2,
      recentSuccessCount: 0,
      roomOnline: false,
      isCompactViewport: false,
      currentAnchor: 'top_right',
      bktOverallMastery: 0.3,
    },
    internal.getState(),
    snap.armScores,
  )
  assert.equal(errDecision.chosenGoal, 'assist_user')
  assert.equal(errDecision.userState, 'needs_help')
  engine.attachActualReward(0.85)
  assert.equal(engine.getLastDecision().actualReward, 0.85)
  assert.equal(engine.getDecisionHistory().length, 2)

  // Verify User Cognitive State separation (focused vs struggling vs needs_help vs available)
  assert.equal(classifyUserCognitiveState({ ...errDecision.perception, isUserTyping: true }), 'focused')
  assert.equal(classifyUserCognitiveState({ ...errDecision.perception, recentErrorCount: 1, idleSec: 2 }), 'struggling')
  assert.equal(classifyUserCognitiveState({ ...errDecision.perception, recentErrorCount: 0, isUserReading: false }), 'available')
})

test('All pixel robot emotional expressions deform SVG pose cleanly without emojis', () => {
  for (const id of ['neutral','happy','curious','annoyed','angry','rage','confused','surprised','proud','smug','thinking','focused','sleepy','sleeping','embarrassed','excited']) assert.ok(PIP_EXPRESSION_IDS.includes(id))
  const neutral = createNeutralPose()
  for (const expr of PIP_EXPRESSION_IDS) {
    const deformed = applyExpressionOverlay(neutral, expr)
    assert.ok(Number.isFinite(deformed.leftEyeScaleY))
    assert.ok(Number.isFinite(deformed.bodyScaleX))
    if (expr !== 'neutral') {
      const changed =
        deformed.leftEyeScaleY !== neutral.leftEyeScaleY ||
        deformed.leftEyeSquint !== neutral.leftEyeSquint ||
        deformed.leftEarRotate !== neutral.leftEarRotate
      assert.equal(changed, true, `expression ${expr} should modify pose`)
    }
  }
})

test('Old personality snapshots retain saved values and anger cools naturally', () => {
  const ctrl = new PipInternalStateController()
  ctrl.importState({ confidence: 0.23 })
  assert.equal(ctrl.getState().confidence, 0.23)
  assert.equal(ctrl.getState().patience, 0.4)
  assert.ok(ctrl.onInteraction('poke_spam').anger > 0)
  assert.equal(ctrl.tick(60, { isSleeping: false, isMoving: false, idleSec: 60 }).anger, 0)
})

test('Pixel dialogue alternates within language and keeps contexts independent', () => {
  for (const lang of ['vi', 'en']) {
    const lines = new PipDialogue()
    const first = lines.next('repeat', lang)
    lines.next('clear', lang)
    assert.notEqual(lines.next('repeat', lang), first)
    assert.equal(lines.next('repeat', lang), first)
  }
})

test('PIP names Room 01 tools as TOOL_REGISTRY titles them, and the Mac Studio, whose tool is gone, as itself', () => {
  for (const tool of TOOL_REGISTRY.filter(t => t.id !== 'dev_terminal')) {
    const title = tool.id === 'vehicle_vision' ? { vi: 'Mac Studio', en: 'the Mac Studio' } : tool.title
    for (const lang of ['vi', 'en']) {
      const line = buildRoom01ContextualLine({
        totalObservations: 3,
        workspaceVisits: { [tool.id]: 3 },
        gestureOutcomes: {},
        transitionCounts: {},
        preferences: {},
        lastWorkspace: tool.id,
      }, lang)
      assert.ok(line.includes(title[lang]), `${lang}: ${line}`)
    }
  }
})

/** A visitor at the Terminal for `turns` of PIP's own actions, who reacts as `react(arm)` says; returns how often each arm was taken in the second half. */
function live(react, { turns = 200, idleSec = 3, model = new PipBanditModel(1_760_000_000_000) } = {}) {
  const engine = new PipAutonomousDecisionEngine({ rand: () => 0.5 })
  const internal = new PipInternalStateController({ energy: 0.7 }).getState()
  const taken = {}
  let now = 1_760_000_000_000
  let anchor = 'top_right'
  const decisions = []
  for (let turn = 0; turn < turns; turn++) {
    now += 15_000
    model.noteVisitor(now - idleSec * 1000)
    const decision = engine.decide({
      nowMs: now, pointerNearPip: false, isUserTyping: false, isUserReading: false, idleSec, recentErrorCount: 0, recentSuccessCount: 1,
      roomOnline: true, isCompactViewport: false, currentAnchor: anchor, bktOverallMastery: 0.4,
    }, internal, model.scoreArms(model.computeContextVector(now)))
    decisions.push(decision)
    anchor = decision.plan.targetAnchor
    const arm = decision.plan.linkedBanditArm
    model.recordAction(arm, now)
    const reward = react(arm)
    if (reward) model.recordFeedback(reward, 'interaction_click', undefined, now + 4000)
    if (turn >= turns / 2) taken[arm] = (taken[arm] ?? 0) + 1
  }
  return { share: arm => (taken[arm] ?? 0) / (turns / 2), decisions, model }
}

test('LinUCB chooses what PIP does: it does more of what the visitor likes and leaves what they dislike', () => {
  const unmoved = live(() => 0)
  const likesPlay = live(arm => (arm === 'playful_cheer' ? 0.55 : 0))
  const likesWalks = live(arm => (arm === 'scan_focus' ? 0.55 : 0))
  const hatesPlay = live(arm => (arm === 'playful_cheer' ? -0.45 : 0))
  assert.ok(unmoved.decisions.every(d => d.chosenBy === 'linucb'))
  for (const arm of ['quiet_observe', 'playful_cheer', 'scan_focus', 'curious_react']) assert.ok(unmoved.share(arm) > 0.08, `${arm} gets its turn`)
  assert.ok(likesPlay.share('playful_cheer') > unmoved.share('playful_cheer') + 0.2, `${likesPlay.share('playful_cheer')}`)
  assert.ok(likesWalks.share('scan_focus') > unmoved.share('scan_focus') + 0.2, `${likesWalks.share('scan_focus')}`)
  assert.ok(hatesPlay.share('playful_cheer') < 0.05, `${hatesPlay.share('playful_cheer')}`)
})

test('the rules keep the last word: typing and mistakes come first, and an empty chair teaches nothing', () => {
  const { model } = live(arm => (arm === 'playful_cheer' ? 1 : 0))
  const internal = new PipInternalStateController({ energy: 0.7 }).getState()
  const base = {
    nowMs: 1_770_000_000_000, pointerNearPip: false, isUserTyping: false, isUserReading: false, idleSec: 3, recentErrorCount: 0, recentSuccessCount: 1,
    roomOnline: true, isCompactViewport: false, currentAnchor: 'top_right', bktOverallMastery: 0.4,
  }
  const decide = over => new PipAutonomousDecisionEngine().decide({ ...base, ...over }, internal, model.scoreArms(model.computeContextVector(base.nowMs)))
  assert.equal(decide({}).chosenGoal, 'play')
  for (const [over, goal] of [[{ isUserTyping: true }, 'avoid_interruption'], [{ recentErrorCount: 2, idleSec: 7 }, 'assist_user']]) {
    assert.equal(decide(over).chosenGoal, goal)
    assert.equal(decide(over).chosenBy, 'rules')
  }
  assert.equal(decide({ idleSec: 300 }).chosenBy, 'rules')
  const away = live(() => 0, { idleSec: 600, turns: 20 })
  assert.ok(away.model.getSnapshot(1_760_000_400_000, 'memory').armScores.every(a => a.pulls === 0))
})

test('a reaction counts for the action before it, in the moment PIP chose it, and for no action when there was none', () => {
  const at = 1_760_000_000_000
  const model = new PipBanditModel(at)
  const pulls = () => Object.fromEntries(model.getSnapshot(at + 10_000, 'memory').armScores.filter(a => a.pulls > 0).map(a => [a.arm, a.meanReward]))
  assert.equal(model.recordFeedback(0.55, 'interaction_click', undefined, at).arm, null)
  assert.deepEqual(pulls(), {})
  model.recordAction('scan_focus', at + 1000)
  assert.equal(model.recordFeedback(0.5, 'interaction_click', undefined, at + 3000).arm, 'scan_focus')
  model.recordAction('playful_cheer', at + 20_000)
  assert.equal(model.recordFeedback(-0.4, 'hidden_penalty', undefined, at + 22_000).arm, 'playful_cheer')
  assert.deepEqual(pulls(), { scan_focus: 0.5, playful_cheer: -0.4 })
  // A minute and more later it is about something else.
  assert.equal(model.recordFeedback(0.5, 'interaction_click', undefined, at + 100_000).arm, null)
})
