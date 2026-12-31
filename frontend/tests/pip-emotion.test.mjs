import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/autonomy/emotionEngine';
      export * from './src/pip/moodBridge';
      export * from './src/pip/presence';
      export * from './src/pip/autonomy/internalState';
      export * from './src/pip/autonomy/memory';
      export * from './src/pip/autonomy/dialogue';
      export * from './src/pip/autonomy/decisionEngine';
      export * from './src/pip/animation/expressions';
      export * from './src/pip/animation/pose';
      export * from './src/pip/ml/banditModel';
      export { PipCharacterSvg, resolvePip2DFace } from './src/pip/svg/PipCharacterSvg';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { PIP_EMOTION_SOUNDS, playPipEmotionSound } from './src/pip/ui/pipVoice';
      export * as buddyMap from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  plugins: [
    {
      name: 'react-file-urls',
      setup(b) {
        for (const id of ['react', 'react/jsx-runtime']) {
          b.onResolve({ filter: new RegExp(`^${id}$`) }, () => ({ path: import.meta.resolve(id), external: true }))
        }
      },
    },
  ],
  write: false,
  format: 'esm',
})

const {
  PipEmotionEngine,
  PIP_MOOD_IDS,
  PIP_3D_EMOTION_IDS,
  moodToDefaultExpression,
  getPipMood,
  publishPipMood,
  watchPipMood,
  resetPipMoodBridge,
  updatePipPresence,
  PipInternalStateController,
  DEFAULT_INTERNAL_STATE,
  PipLongTermMemory,
  createInitialLongTermMemory,
  PipDialogue,
  PipAutonomousDecisionEngine,
  PIP_EXPRESSION_IDS,
  applyExpressionOverlay,
  createNeutralPose,
  PipBanditModel,
  PipCharacterSvg,
  resolvePip2DFace,
  createDeskBuddy,
  PIP_EMOTION_SOUNDS,
  playPipEmotionSound,
  buddyMap,
  layout,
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

  // 3. Bored: prolonged unattention while awake with sufficient energy (autonomy sends 'ignored')
  const internalBored = new PipInternalStateController({ energy: 0.85, curiosity: 0.25, playfulness: 0.35, boredom: 0.2 })
  const emotionBored = new PipEmotionEngine(10_000)
  for (let i = 0; i < 6; i++) {
    internalBored.tick(30, { isSleeping: false, isMoving: false, idleSec: 90 })
  }
  assert.ok(internalBored.getState().boredom > 0.7, 'boredom should rise during long idle')
  const mBored = emotionBored.recordActivity({ kind: 'ignored', idleSec: 125, nowMs: 50_000 }, internalBored.getState())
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

test('Bored expression deforms SVG pose and spontaneous dialogue alternates in VI and EN', () => {
  assert.ok(PIP_EXPRESSION_IDS.includes('bored'))
  const neutral = createNeutralPose()
  const boredPose = applyExpressionOverlay(neutral, 'bored')
  assert.ok(boredPose.leftEyeScaleY < neutral.leftEyeScaleY)
  assert.ok(boredPose.leftEyeSquint > neutral.leftEyeSquint)

  const dlg = new PipDialogue()
  for (const em of PIP_3D_EMOTION_IDS) {
    const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, [em]: 1 }
    const second = PIP_3D_EMOTION_IDS.find(id => id !== em)
    const feelings = { p, valence: 0, arousal: 0.5, top: em, second }
    for (const lang of ['vi', 'en']) {
      const a = dlg.speakSpontaneous(feelings, lang).lines[0]
      const b = dlg.speakSpontaneous(feelings, lang).lines[0]
      assert.ok(a.length > 0 && b.length > 0)
      assert.notEqual(a, b, `${em}/${lang} should alternate dialogue lines`)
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

test('moodBridge publishes shared mood updates, deduplicates unchanged states, and unsubscribes cleanly', () => {
  resetPipMoodBridge()
  assert.equal(getPipMood().mood, 'curious')

  const seen = []
  const unsub = watchPipMood((state, prev) => seen.push([prev, state.mood]))
  const happy = {
    mood: 'happy',
    intensity: 0.85,
    scores: { happy: 0.85, bored: 0.1, tired: 0.1, curious: 0.4 },
    reason: { vi: 'Vui', en: 'Happy' },
    sinceMs: 12345,
  }
  publishPipMood(happy)
  publishPipMood(happy) // duplicate -> ignored
  assert.equal(getPipMood().mood, 'happy')
  assert.deepEqual(seen, [['curious', 'happy']])

  unsub()
  publishPipMood({ ...happy, mood: 'tired', sinceMs: 22345 })
  assert.equal(seen.length, 1)
  resetPipMoodBridge()
})

test('3D DeskBuddy expresses all 4 emotions with distinct face, posture, and walk speed', () => {
  const makeBuddy = () => createDeskBuddy({
    stops: buddyMap.buddyStops,
    paths: buddyMap.buddyPaths,
    surfaceBelow: buddyMap.surfaceBelow,
    viewYaw: buddyMap.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed: 42,
  })

  // Measure pose differences out of the dock for each mood (sample max eyeScaleY over 0.5s to avoid blink frames)
  const snapshotPose = mood => {
    const b = makeBuddy()
    b.setEmotion(mood)
    assert.equal(b.emotion(), mood)
    b.visit(2, 0)
    for (let t = 0; t <= 12; t += 0.05) b.update(t)
    const torso = b.object.getObjectByName('pip-torso')
    const eyeL = b.object.getObjectByName('pip-eye-l')
    const mouth = b.object.getObjectByName('pip-mouth')
    let maxEyeY = 0
    for (let t = 12.05; t <= 12.6; t += 0.05) {
      b.update(t)
      maxEyeY = Math.max(maxEyeY, eyeL.scale.y)
    }
    return {
      pitch: torso.rotation.x,
      roll: torso.rotation.z,
      eyeScaleY: maxEyeY,
      mouthScaleX: mouth.scale.x,
    }
  }

  const poses = Object.fromEntries(PIP_MOOD_IDS.map(m => [m, snapshotPose(m)]))
  assert.ok(poses.tired.pitch > poses.curious.pitch, 'tired should slouch forward more than curious')
  assert.ok(poses.tired.eyeScaleY < poses.curious.eyeScaleY, 'tired eyes should be sleepier than curious')
  assert.ok(poses.bored.mouthScaleX > poses.curious.mouthScaleX, 'bored mouth should be wider/flatter')
  assert.ok(poses.happy.mouthScaleX > poses.curious.mouthScaleX, 'happy mouth should be wider')

  // Measure walking speed on the same straight walk segment (happy > curious > bored > tired)
  const measureDistance = mood => {
    const b = makeBuddy()
    b.setEmotion(mood)
    b.visit(1, 0)
    // Wait until PIP is out of dock and walking toward stop 2
    for (let t = 0; t <= 3; t += 0.05) b.update(t)
    b.visit(3, 3.05)
    const start = b.object.position.clone()
    let travelled = 0
    let prev = start.clone()
    for (let t = 3.1; t <= 4.1; t += 0.05) {
      b.update(t)
      travelled += b.object.position.distanceTo(prev)
      prev = b.object.position.clone()
    }
    return travelled
  }

  const dHappy = measureDistance('happy')
  const dCurious = measureDistance('curious')
  const dBored = measureDistance('bored')
  const dTired = measureDistance('tired')
  assert.ok(dHappy > dCurious, `happy (${dHappy.toFixed(3)}) should walk faster than curious (${dCurious.toFixed(3)})`)
  assert.ok(dCurious > dBored, `curious (${dCurious.toFixed(3)}) should walk faster than bored (${dBored.toFixed(3)})`)
  assert.ok(dBored > dTired, `bored (${dBored.toFixed(3)}) should walk faster than tired (${dTired.toFixed(3)})`)
})

test('Every legacy PIP interaction maps logically to the 4-mood emotion system and uses saved history non-destructively', () => {
  const check = (interaction, activityKind, expectedMood) => {
    const ctrl = new PipInternalStateController()
    const em = new PipEmotionEngine(10_000)
    const state = interaction ? ctrl.onInteraction(interaction) : ctrl.getState()
    const mood = em.recordActivity({ kind: activityKind, nowMs: 20_000 }, state)
    assert.equal(mood.mood, expectedMood, `${activityKind} should lead to ${expectedMood}, got ${mood.mood}`)
  }

  check('head_pat', 'head_pat', 'happy')
  check('poke_spam', 'poke_spam', 'bored')
  check(null, 'rest', 'tired')
  check('mischief_knock', 'mischief_knock', 'curious')
  check('mischief_righted', 'mischief_righted', 'happy')
  check('nap_rest', 'rest', 'tired')
  {
    // A scope zap drains energy; when battery is already low it yields tired/sleepy,
    // rather than hardcoding sleepy at full battery as the old rule did.
    const zapCtrl = new PipInternalStateController({ energy: 0.22 })
    const zapEm = new PipEmotionEngine(10_000)
    const zapState = zapCtrl.onInteraction('mischief_zap')
    assert.ok(zapState.energy < 0.22)
    const zapMood = zapEm.recordActivity({ kind: 'mischief_zap', nowMs: 20_000 }, zapState)
    assert.ok(PIP_MOOD_IDS.includes(zapMood.mood))
    assert.ok(PIP_3D_EMOTION_IDS.includes(zapMood.emotion3d.emotion))
  }
  check('pip_command', 'pip_command', 'curious')
  check('lesson_pass', 'lesson_pass', 'happy')
  check('feedback_pos', 'feedback_pos', 'happy')
  check('feedback_neg', 'feedback_neg', 'bored')

  // Drowsy for a moment after waking, then fresh
  const wakeCtrl = new PipInternalStateController()
  const wakeEm = new PipEmotionEngine(10_000)
  assert.equal(wakeEm.recordActivity({ kind: 'rest', nowMs: 15_000 }, wakeCtrl.getState()).mood, 'tired')
  wakeEm.recordActivity({ kind: 'wake', nowMs: 25_000 }, wakeCtrl.onInteraction('return_wake'))
  const awake = wakeEm.recordActivity({ kind: 'tick', nowMs: 100_000 }, wakeCtrl.getState())
  assert.ok(['happy', 'curious'].includes(awake.mood), `should be fresh a minute after waking, got ${awake.mood}`)

  // Saved history influences baseline mood and dialogue weights without mutating memory
  const saved = createInitialLongTermMemory(10_000)
  saved.interactionPatterns.headPats = 8
  saved.voluntaryFeedback.push({ timestamp: 12_000, helpful: true, contextTag: 'help' })
  saved.room01.lastWorkspace = 'cv_library'
  saved.internalState.curiosity = 0.45

  const emHist = new PipEmotionEngine(20_000)
  const moodFromHist = emHist.applyHistoryContext(saved, 20_000)
  assert.equal(moodFromHist.mood, 'happy')
  assert.equal(saved.interactionPatterns.headPats, 8)

  const dlg = new PipDialogue()
  dlg.hydrateFromMemory(saved, 20_000)
  assert.ok(dlg.getStyleWeights().brag > 1)
})

test('All 6 3D emotions (happy, sad, sulky, excited, shy, sleepy) have distinct triggers, eyes, posture, walk speed, and sound cues', () => {
  assert.deepEqual([...PIP_3D_EMOTION_IDS], ['happy', 'sad', 'sulky', 'excited', 'shy', 'sleepy'])

  // 1. Causal triggers -> each of the 6 emotions with a clear VI/EN reason
  const triggerCheck = (activity, expected, internalPatch = {}) => {
    const ctrl = new PipInternalStateController(internalPatch)
    const em = new PipEmotionEngine(10_000)
    const state = em.recordActivity({ ...activity, nowMs: 20_000 }, ctrl.getState())
    assert.equal(state.emotion3d?.emotion, expected, `${activity.kind} -> expected ${expected}, got ${state.emotion3d?.emotion}`)
    assert.ok(state.emotion3d.reason.vi.length > 0 && state.emotion3d.reason.en.length > 0)
  }
  triggerCheck({ kind: 'head_pat' }, 'happy')
  triggerCheck({ kind: 'ignored' }, 'sad')
  triggerCheck({ kind: 'poke_spam' }, 'sulky')
  triggerCheck({ kind: 'music_play' }, 'excited')
  triggerCheck({ kind: 'found_hiding' }, 'shy')
  triggerCheck({ kind: 'rest' }, 'sleepy', { energy: 0.2 })

  // 2. Distinct 3D eyes, blush, posture, and walk speed for all 6 emotions
  const makeBuddy = () => createDeskBuddy({
    stops: buddyMap.buddyStops,
    paths: buddyMap.buddyPaths,
    surfaceBelow: buddyMap.surfaceBelow,
    viewYaw: buddyMap.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed: 13,
  })

  const signatures = new Set()
  const speeds = {}
  let shyBlushed = false
  let happyBlushed = false

  for (const em of PIP_3D_EMOTION_IDS) {
    const b = makeBuddy()
    b.setEmotion(em)
    assert.equal(b.emotion3d(), em)
    b.visit(2, 0)
    for (let t = 0; t <= 12; t += 0.05) b.update(t)
    const torso = b.object.getObjectByName('pip-torso')
    const eyeL = b.object.getObjectByName('pip-eye-l')
    const blushL = b.object.getObjectByName('pip-blush-l')
    let maxEyeY = 0
    for (let t = 12.05; t <= 12.6; t += 0.05) {
      b.update(t)
      maxEyeY = Math.max(maxEyeY, eyeL.scale.y)
    }
    if (em === 'shy') shyBlushed = blushL.visible
    if (em === 'happy') happyBlushed = blushL.visible
    signatures.add(`${eyeL.scale.x.toFixed(2)}:${maxEyeY.toFixed(2)}:${torso.rotation.x.toFixed(2)}:${torso.rotation.z.toFixed(2)}`)

    // Walk speed on the exact same straight leg
    const walker = makeBuddy()
    walker.setEmotion(em)
    walker.visit(1, 0)
    for (let t = 0; t <= 3; t += 0.05) walker.update(t)
    walker.visit(3, 3.05)
    let dist = 0
    let prev = walker.object.position.clone()
    for (let t = 3.1; t <= 4.1; t += 0.05) {
      walker.update(t)
      dist += walker.object.position.distanceTo(prev)
      prev = walker.object.position.clone()
    }
    speeds[em] = dist
  }

  assert.equal(signatures.size, 6, 'all 6 emotions must have distinct eye/posture signatures')
  assert.equal(shyBlushed, true, 'shy emotion should show cheek blush')
  assert.equal(happyBlushed, false, 'non-shy emotion should hide cheek blush')
  assert.ok(speeds.excited > speeds.happy, 'excited should walk faster than happy')
  assert.ok(speeds.happy > speeds.sulky, 'happy should walk faster than sulky')
  assert.ok(speeds.sulky > speeds.shy, 'sulky should walk faster than shy')
  assert.ok(speeds.shy > speeds.sad, 'shy should walk faster than sad')
  assert.ok(speeds.sad > speeds.sleepy, 'sad should walk faster than sleepy')

  // 3. Distinct sound profiles for all 6 emotions + mute/hide enforcement
  const soundKeys = new Set(
    PIP_3D_EMOTION_IDS.map(em => {
      const s = PIP_EMOTION_SOUNDS[em]
      assert.ok(s.notes.length >= 2 && s.stepSec > 0 && s.gain > 0)
      return `${s.wave}:${s.notes.join(',')}:${s.stepSec}`
    }),
  )
  assert.equal(soundKeys.size, 6, 'all 6 emotions must have distinct sound profiles')
  updatePipPresence({ muted: true })
  assert.equal(playPipEmotionSound('happy', 999_999), false, 'muted PIP must never play sound')
  updatePipPresence({ muted: false, visible: false })
  assert.equal(playPipEmotionSound('excited', 999_999), false, 'hidden PIP must never play sound')
  updatePipPresence({ muted: false, visible: true, asleep: false })
})

test('2D PipCharacterSvg shows all 6 feelings with distinct lids, cheeks, smile and blush, lets transient expressions win, and honours reduced motion', async () => {
  const pose = createNeutralPose()
  const makePure = em => {
    const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, [em]: 1 }
    const second = PIP_3D_EMOTION_IDS.find(id => id !== em)
    return { p, valence: 0, arousal: 0.5, top: em, second }
  }

  const faceSigs = new Set()
  const renderedFaces = new Set()

  for (const em of PIP_3D_EMOTION_IDS) {
    const feelings = makePure(em)
    const face = resolvePip2DFace({ expression: 'neutral', mood: 'curious', feelings, emotion3d: em })
    assert.equal(face.transient, false)
    assert.equal(face.feeling, em)
    faceSigs.add(
      `${face.lid.toFixed(2)}:${face.browDeg.toFixed(1)}:${face.cheek.toFixed(2)}:${face.smile.toFixed(2)}:${face.smirk.toFixed(2)}:${face.blush.toFixed(2)}`,
    )

    const svg = renderToStaticMarkup(
      createElement(PipCharacterSvg, {
        expression: 'neutral',
        mood: 'curious',
        feelings,
        emotion3d: em,
        pose,
        timeSec: 0,
        theme: 'night',
        reducedMotion: false,
      }),
    )
    assert.ok(svg.includes(`data-feeling="${em}"`), `${em}: missing data-feeling attribute`)
    assert.ok(svg.includes('pip-part-lid-l') && svg.includes('pip-part-mouth-l') && svg.includes('pip-part-blush'))
    assert.equal(svg.includes('is-reduced-motion'), false)
    // Strip React useId clipPath IDs before checking that every feeling renders distinct face markup.
    const normalized = svg.replace(/clip-path="url\(#[^"]+\)"/g, '').replace(/id="[^"]+"/g, '')
    renderedFaces.add(normalized)
  }

  assert.equal(faceSigs.size, 6, '2D PIP must have 6 distinct feeling face parameter sets')
  assert.equal(renderedFaces.size, 6, '2D PIP must render 6 distinct SVG faces')

  // Spot-check the shared language: sulky inner-low, sad outer-low, happy cheek, shy smirk + blush, sleepy heavy lid
  const sulky = resolvePip2DFace({ feelings: makePure('sulky') })
  const sad = resolvePip2DFace({ feelings: makePure('sad') })
  const happy = resolvePip2DFace({ feelings: makePure('happy') })
  const excited = resolvePip2DFace({ feelings: makePure('excited') })
  const shy = resolvePip2DFace({ feelings: makePure('shy') })
  const sleepy = resolvePip2DFace({ feelings: makePure('sleepy') })
  assert.ok(sulky.lid > 0.35 && sulky.browDeg > 10 && sulky.smile < -0.5)
  assert.ok(sad.lid > 0.2 && sad.browDeg < -10 && sad.smile < -0.5)
  assert.ok(happy.lid === 0 && happy.cheek > 0.5 && happy.smile > 0.5)
  assert.ok(excited.lid === 0 && excited.cheek === 0 && excited.smile > 0.7 && excited.mouthScaleY > happy.mouthScaleY)
  assert.ok(shy.blush === 1 && shy.smirk > 0.3 && shy.browDeg < 0)
  assert.ok(sleepy.lid > 0.6 && sleepy.browDeg === 0 && sleepy.smile === 0)

  // Transient expressions (angry, surprised, annoyed, smug, sleeping, …) win over feelings while they last.
  for (const expr of ['angry', 'rage', 'surprised', 'annoyed', 'embarrassed', 'confused', 'focused', 'smug', 'sleeping']) {
    const f = resolvePip2DFace({ expression: expr, mood: 'happy', feelings: makePure('happy'), emotion3d: 'happy' })
    assert.equal(f.transient, true, `${expr} must win over feelings`)
    assert.equal(f.feeling, null)
    const svg = renderToStaticMarkup(
      createElement(PipCharacterSvg, {
        expression: expr,
        mood: 'happy',
        feelings: makePure('happy'),
        pose,
        timeSec: 0,
        theme: 'night',
        reducedMotion: false,
      }),
    )
    assert.equal(svg.includes('data-feeling='), false, `${expr}: data-feeling should be absent during transient override`)
    assert.equal(svg.includes('pip-part-lid-l'), false, `${expr}: feeling lids must not override transient expression`)
  }

  // Reduced motion disables face CSS transitions both via class and media query.
  const reducedSvg = renderToStaticMarkup(
    createElement(PipCharacterSvg, {
      expression: 'neutral',
      feelings: makePure('shy'),
      pose,
      timeSec: 0,
      theme: 'night',
      reducedMotion: true,
    }),
  )
  assert.ok(reducedSvg.includes('is-reduced-motion'), 'reducedMotion must mark SVG so face transitions stay off')
  const css = await readFile(new URL('../src/pip/pip.css', import.meta.url), 'utf8')
  assert.match(css, /\.pip-svg:not\(\.is-reduced-motion\)\s+\.pip-face-eased/)
  assert.match(css, /prefers-reduced-motion:\s*no-preference/)
})

test('Finding 8 (2D body/props): sulky or sad PIP never hops or sparkles when non-transient expression lingers; transient expressions still win', () => {
  const pose = createNeutralPose()
  const makePure = em => {
    const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, [em]: 1 }
    const second = PIP_3D_EMOTION_IDS.find(id => id !== em)
    return { p, valence: -0.4, arousal: 0.4, top: em, second }
  }
  const SPARKLES_PATH = 'M78 14h2v6h-2z'
  const QUESTION_PATH = 'M76 12h7v2h2v4'
  const BORED_DOTS_PATH = 'M73 19h3v3h-3z'

  for (const feeling of ['sulky', 'sad']) {
    for (const staleExpr of ['proud', 'happy', 'playful', 'curious']) {
      const svg = renderToStaticMarkup(
        createElement(PipCharacterSvg, {
          expression: staleExpr,
          mood: 'bored',
          feelings: makePure(feeling),
          emotion3d: feeling,
          pose,
          timeSec: 0.3,
          theme: 'night',
          reducedMotion: false,
        }),
      )
      assert.equal(svg.includes(SPARKLES_PATH), false, `${feeling} + ${staleExpr} must never render happy sparkles`)
      assert.equal(svg.includes(QUESTION_PATH), false, `${feeling} + ${staleExpr} must not render curious ?`)
      assert.ok(svg.includes(BORED_DOTS_PATH), `${feeling} + ${staleExpr} must show bored dots matching face`)
      assert.ok(svg.includes('translate(0.00 0.00) translate(50 52) rotate(-3.00)'), `${feeling} + ${staleExpr} must not hop and must keep -3 deg tilt`)
    }
  }

  // Transient expressions still win while they last
  const smugSvg = renderToStaticMarkup(
    createElement(PipCharacterSvg, {
      expression: 'smug',
      mood: 'bored',
      feelings: makePure('sulky'),
      emotion3d: 'sulky',
      pose,
      timeSec: 0.3,
      theme: 'night',
      reducedMotion: false,
    }),
  )
  assert.equal(smugSvg.includes(BORED_DOTS_PATH), false, 'transient smug must suppress mood dots')
  assert.equal(smugSvg.includes('data-feeling='), false, 'transient smug must win over feelings')
})

test('Finding 11 (2D a11y): decorative PipCharacterSvg is aria-hidden without role=img, and PipCompanion button exposes localized identity + feeling without aria-live', async () => {
  const pose = createNeutralPose()
  const hiddenSvg = renderToStaticMarkup(
    createElement(PipCharacterSvg, {
      expression: 'neutral',
      mood: 'happy',
      pose,
      timeSec: 0,
      theme: 'night',
      reducedMotion: false,
      decorative: true,
    }),
  )
  assert.ok(hiddenSvg.includes('aria-hidden="true"'), 'decorative inner svg must be hidden from screen readers')
  assert.equal(hiddenSvg.includes('role="img"'), false, 'decorative inner svg must not carry redundant role="img"')
  assert.equal(hiddenSvg.includes('PIP Machine Learning Companion'), false, 'decorative inner svg must not expose hardcoded English label')

  const compSrc = await readFile(new URL('../src/pip/PipCompanion.tsx', import.meta.url), 'utf8')
  const btnMatch = compSrc.match(/<button[\s\S]*?className=\{`pip-creature[\s\S]*?<PipCharacterSvg[\s\S]*?\/>/)
  assert.ok(btnMatch, 'expected pip-creature button wrapping PipCharacterSvg')
  assert.doesNotMatch(btnMatch[0], /aria-live/, 'pip-creature button must not use aria-live (avoid repeated announcements)')
  assert.match(btnMatch[0], /mood\.reason/, 'pip-creature button aria-label must include PIP feeling in visitor language')
  assert.match(btnMatch[0], /decorative/, 'PipCompanion must mark inner PipCharacterSvg as decorative')
})
