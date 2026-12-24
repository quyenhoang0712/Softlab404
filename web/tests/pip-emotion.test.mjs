import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/autonomy/emotionEngine';
      export * from './src/pip/autonomy/internalState';
      export * from './src/pip/autonomy/memory';
      export * from './src/pip/autonomy/dialogue';
      export * from './src/pip/autonomy/decisionEngine';
      export * from './src/pip/animation/expressions';
      export * from './src/pip/animation/pose';
      export * from './src/pip/ml/banditModel';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  PipEmotionEngine,
  PIP_MOOD_IDS,
  moodToDefaultExpression,
  PipInternalStateController,
  DEFAULT_INTERNAL_STATE,
  PipLongTermMemory,
  PipDialogue,
  PipAutonomousDecisionEngine,
  PIP_EXPRESSION_IDS,
  applyExpressionOverlay,
  createNeutralPose,
  PipBanditModel,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('PipEmotionEngine reaches all 4 moods (happy, bored, tired, curious) from user actions', () => {
  assert.deepEqual([...PIP_MOOD_IDS], ['happy', 'bored', 'tired', 'curious'])

  // 1. Curious: camera start / novel workspace
  const internalCurious = new PipInternalStateController()
  const emotionCurious = new PipEmotionEngine(10_000)
  internalCurious.onInteraction('camera_start')
  const mCurious = emotionCurious.recordActivity({ kind: 'camera_start', nowMs: 11_000 }, internalCurious.getState())
  assert.equal(mCurious.mood, 'curious')
  assert.ok(mCurious.reason.vi.length > 0 && mCurious.reason.en.length > 0)

  // 2. Happy: head pat + lesson pass + positive feedback
  const internalHappy = new PipInternalStateController({ curiosity: 0.35, boredom: 0.05 })
  const emotionHappy = new PipEmotionEngine(10_000)
  internalHappy.onInteraction('head_pat')
  internalHappy.onInteraction('lesson_pass')
  const mHappy = emotionHappy.recordActivity({ kind: 'head_pat', nowMs: 20_000 }, internalHappy.getState())
  assert.equal(mHappy.mood, 'happy')
  assert.ok(['happy', 'excited'].includes(moodToDefaultExpression(mHappy.mood, mHappy.intensity)))

  // 3. Bored: prolonged idle while awake with sufficient energy + repetition
  const internalBored = new PipInternalStateController({ energy: 0.85, curiosity: 0.25, playfulness: 0.35, boredom: 0.2 })
  const emotionBored = new PipEmotionEngine(10_000)
  for (let i = 0; i < 6; i++) {
    internalBored.tick(30, { isSleeping: false, isMoving: false, idleSec: 90 })
  }
  assert.ok(internalBored.getState().boredom > 0.7, 'boredom should rise during long idle')
  const mBored = emotionBored.recordActivity({ kind: 'tick', idleSec: 95, nowMs: 50_000 }, internalBored.getState())
  assert.equal(mBored.mood, 'bored')
  assert.equal(moodToDefaultExpression(mBored.mood, mBored.intensity), 'bored')

  // 4. Tired: depleted energy from movement / antics
  const internalTired = new PipInternalStateController({ energy: 0.22, boredom: 0.1, curiosity: 0.3 })
  const emotionTired = new PipEmotionEngine(10_000)
  const mTired = emotionTired.recordActivity({ kind: 'tick', idleSec: 5, nowMs: 30_000 }, internalTired.getState())
  assert.equal(mTired.mood, 'tired')
  assert.equal(moodToDefaultExpression(mTired.mood, mTired.intensity), 'sleepy')
})

test('PipEmotionEngine hysteresis prevents flickering on small fluctuations within hold window', () => {
  const emotion = new PipEmotionEngine(10_000)
  // Force into happy
  const happyInternal = new PipInternalStateController({ playfulness: 0.9, confidence: 0.9, curiosity: 0.4, boredom: 0.05 })
  const s1 = emotion.recordActivity({ kind: 'head_pat', nowMs: 10_000 }, happyInternal.getState())
  assert.equal(s1.mood, 'happy')

  // Slightly nudge curiosity 1s later (< 6s hold window, small margin) -> should stay happy
  const slightlyCurious = new PipInternalStateController({ playfulness: 0.75, confidence: 0.8, curiosity: 0.85, boredom: 0.05 })
  const s2 = emotion.evaluate(slightlyCurious.getState(), { nowMs: 11_000, idleSec: 1 })
  assert.equal(s2.mood, 'happy')
})

test('Legacy persisted PIP snapshots migrate cleanly without losing saved data', () => {
  const mem = new PipLongTermMemory(1000)
  const legacyPayload = {
    memorySchemaVersion: 2,
    internalState: {
      energy: 0.47,
      curiosity: 0.61,
      attention: 0.33,
      familiarity: 0.77,
      playfulness: 0.52,
      confidence: 0.88,
      helpfulness: 0.91,
      socialPreference: 0.64,
      irritability: 0.7,
      patience: 0.4,
      anger: 0,
      // Note: no `boredom` field in legacy snapshot
    },
    anchorVisits: { top_left: 5 },
    room01: {
      totalObservations: 12,
      workspaceVisits: { camera_lab: 4 },
      workspaceDurationMs: { camera_lab: 45000 },
      transitionCounts: {},
      lastWorkspace: 'camera_lab',
      gestureOutcomes: {},
      preferences: { lighting_preset: 'night' },
      recentObservations: [],
    },
  }

  assert.equal(mem.importState(legacyPayload), true)
  const restored = mem.getState()
  assert.equal(restored.internalState.energy, 0.47)
  assert.equal(restored.internalState.familiarity, 0.77)
  assert.equal(restored.internalState.boredom, DEFAULT_INTERNAL_STATE.boredom)
  assert.equal(restored.anchorVisits.top_left, 5)
  assert.equal(restored.room01.totalObservations, 12)
  assert.equal(restored.room01.workspaceVisits.camera_lab, 4)

  const ctrl = new PipInternalStateController()
  ctrl.importState(legacyPayload.internalState)
  assert.equal(ctrl.getState().energy, 0.47)
  assert.equal(ctrl.getState().boredom, DEFAULT_INTERNAL_STATE.boredom)
})

test('Bored expression deforms SVG pose and mood dialogue alternates in VI and EN', () => {
  assert.ok(PIP_EXPRESSION_IDS.includes('bored'))
  const neutral = createNeutralPose()
  const boredPose = applyExpressionOverlay(neutral, 'bored')
  assert.ok(boredPose.leftEyeScaleY < neutral.leftEyeScaleY)
  assert.ok(boredPose.leftEyeSquint > neutral.leftEyeSquint)

  const dlg = new PipDialogue()
  for (const mood of PIP_MOOD_IDS) {
    for (const lang of ['vi', 'en']) {
      const a = dlg.nextForMood(mood, lang)
      const b = dlg.nextForMood(mood, lang)
      assert.ok(a.length > 0 && b.length > 0)
      assert.notEqual(a, b, `${mood}/${lang} should alternate dialogue lines`)
    }
  }
})

test('Autonomous Decision Engine never interrupts user while typing or reading regardless of mood', () => {
  const bandit = new PipBanditModel(10_000)
  const snap = bandit.getSnapshot(10_000, 'memory')
  const internal = new PipInternalStateController({ boredom: 0.95, playfulness: 0.9, curiosity: 0.95 })

  for (const mood of PIP_MOOD_IDS) {
    const engine = new PipAutonomousDecisionEngine()
    const moodState = {
      mood,
      intensity: 0.9,
      scores: { happy: 0.2, bored: 0.2, tired: 0.2, curious: 0.2, [mood]: 0.9 },
      reason: { vi: 'test', en: 'test' },
      sinceMs: 10_000,
    }

    for (const focus of [
      { isUserTyping: true, isUserReading: false },
      { isUserTyping: false, isUserReading: true },
    ]) {
      const rec = engine.decide(
        {
          nowMs: 20_000,
          pointerNearPip: true,
          isUserTyping: focus.isUserTyping,
          isUserReading: focus.isUserReading,
          idleSec: 2,
          recentErrorCount: 0,
          recentSuccessCount: 1,
          roomOnline: true,
          onboardingComplete: true,
          isCompactViewport: false,
          currentAnchor: 'top_right',
          bktOverallMastery: 0.2,
          activeLesson: false,
        },
        internal.getState(),
        snap.armScores,
        moodState,
      )
      assert.equal(rec.chosenGoal, 'avoid_interruption', `mood=${mood} must not interrupt focused user`)
      for (const blocked of ['play', 'explore_terminal', 'teach_commands', 'social_interaction']) {
        assert.equal(rec.candidates.find(c => c.goal === blocked).eligible, false)
      }
    }
  }
})
