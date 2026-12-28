import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/feelings/feelingsModel';
      export * from './src/pip/feelings/voice';
      export * from './src/pip/autonomy/voiceBank';
      export * from './src/pip/autonomy/dialogue';
      export * from './src/pip/autonomy/emotionEngine';
      export * from './src/pip/autonomy/internalState';
      export * from './src/pip/autonomy/idleBudget';
      export * from './src/pip/tutor/intentClassifier';
      export * from './src/pip/tutor/tutorEngine';
      export { REPLIES } from './src/pip/tutor/replies';
      export * from './src/pip/commands/pipCommands';
      export * from './src/pip/ml/banditModel';
      export * from './src/pip/animation/stateMachine';
      export {
        SPONTANEOUS_SPEECH_COOLDOWN_MS,
        AUTONOMY_IDLE_BUDGET_MS,
      } from './src/pip/provider/usePipAutonomy';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  splitting: false,
})

const mod = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const {
  FEELING_EMOTIONS,
  createFeelings,
  PIP_VOICE_TONES,
  MIXED_MARGIN,
  DIRECT_ANSWER_TONE_TAIL,
  toneFor,
  faceForTone,
  faceWhileSaying,
  apologyStageFor,
  VOICE_LINE_BANK,
  PipDialogue,
  RECENT_HISTORY_LIMIT,
  PipEmotionEngine,
  PipInternalStateController,
  PipIdleBudget,
  IDLE_LINES_MAX,
  loadIntentModel,
  PipTutorEngine,
  REPLIES,
  smallTalkToActivityKind,
  executePipCommand,
  PipBanditModel,
  PipAnimationStateMachine,
  SPONTANEOUS_SPEECH_COOLDOWN_MS,
  AUTONOMY_IDLE_BUDGET_MS,
} = mod

const modelWeights = JSON.parse(readFileSync(new URL('../src/pip/feelings/model.json', import.meta.url), 'utf8'))

function makeFeelings(probs, { valence = 0, arousal = 0.5 } = {}) {
  const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, ...probs }
  const ranked = [...FEELING_EMOTIONS].sort((a, b) => p[b] - p[a])
  return { p, valence, arousal, top: ranked[0], second: ranked[1] }
}

test('every tone pool has enough bilingual lines within 90 chars, clean voice, and zero duplicates', () => {
  const required = {
    spontaneous: 8,
    pat: 4,
    apology: 4,
    praise: 4,
    greeting: 4,
  }
  const forbiddenMean =
    /(?<![\p{L}\p{N}])(?:ngu|đần|xấu|mập|béo|nghèo|đm|vcl|clm|stupid|ugly|fat|poor|idiot|dumb|hate you|ghét bạn)(?![\p{L}\p{N}])/iu
  const guiltTrip =
    /(?<![\p{L}\p{N}])(?:bỏ rơi|bỏ tui|quên tui|cắn rứt|ditched|abandoned|forgot me|forgot about me|left me|guilty)(?![\p{L}\p{N}])/iu

  const seenIds = new Set()
  const seenVi = new Set()
  const seenEn = new Set()

  assert.deepEqual([...PIP_VOICE_TONES], ['warm', 'playful', 'hyped', 'bashful', 'hurt', 'huffy', 'drowsy', 'mixed'])

  for (const tone of PIP_VOICE_TONES) {
    const pools = VOICE_LINE_BANK[tone]
    assert.ok(pools, `missing pools for tone ${tone}`)
    for (const [category, minCount] of Object.entries(required)) {
      const pool = pools[category]
      assert.ok(Array.isArray(pool) && pool.length >= minCount, `${tone}.${category} has ${pool?.length ?? 0} < ${minCount}`)

      for (const item of pool) {
        assert.ok(!seenIds.has(item.id), `duplicate id ${item.id}`)
        assert.ok(!seenVi.has(item.vi), `duplicate VI line in ${item.id}: ${item.vi}`)
        assert.ok(!seenEn.has(item.en), `duplicate EN line in ${item.id}: ${item.en}`)
        seenIds.add(item.id)
        seenVi.add(item.vi)
        seenEn.add(item.en)

        assert.ok(item.vi.length > 0 && item.vi.length <= 90, `${item.id} VI length ${item.vi.length} > 90: ${item.vi}`)
        assert.ok(item.en.length > 0 && item.en.length <= 90, `${item.id} EN length ${item.en.length} > 90: ${item.en}`)
        assert.equal(/(?<![\p{L}\p{N}])tôi(?![\p{L}\p{N}])/iu.test(item.vi), false, `${item.id} must use "tui", not "tôi": ${item.vi}`)
        assert.equal(forbiddenMean.test(`${item.vi} ${item.en}`), false, `${item.id} hit mean term`)
        assert.equal(guiltTrip.test(`${item.vi} ${item.en}`), false, `${item.id} guilt-trips about leaving`)
      }
    }
  }

  // Every mixed line names both a negative/conflicted side and a positive/softening side.
  const negVi = /dỗi|quạu|buồn|hờn|xụ|tủi|cau có|chạnh lòng|xịu/i
  const posVi = /vui|ấm|cười|dịu|chơi|dễ chịu|xoa|tha|nguôi|huề|khoái|mềm lòng|mừng|thích|ngại|chịu thua|điểm cộng|cười|nắng/i
  const negEn = /huffy|grumpy|down|pout|miffed|blue|sad|tender|sulk|hurt|gloom/i
  const posEn = /glad|wag|warm|smil|soften|happy|grin|hang out|cozy|pat|won me over|halfway|forgiv|good|fine|even|praise|great|melted|shy|back|points|delighted|funny|sun|nice|half as heavy/i

  for (const [category, pool] of Object.entries(VOICE_LINE_BANK.mixed)) {
    for (const item of pool) {
      assert.match(item.vi, negVi, `mixed.${category} ${item.id} VI should name the negative side: ${item.vi}`)
      assert.match(item.vi, posVi, `mixed.${category} ${item.id} VI should name the positive side: ${item.vi}`)
      assert.match(item.en, negEn, `mixed.${category} ${item.id} EN should name the negative side: ${item.en}`)
      assert.match(item.en, posEn, `mixed.${category} ${item.id} EN should name the positive side: ${item.en}`)
    }
  }
})

test('no voice line makes unfounded claims about music, camera, visits, or unrelated events', () => {
  const unfounded =
    /(?<![\p{L}\p{N}])(?:nhạc|bài hát|đĩa than|loa|music|song|playlist|vinyl|beat|camera|webcam|cử chỉ|gesture|porsche|guitar|cà phê|coffee|kệ sách|bookshelf|vision studio|turntable|đồng hồ|oscilloscope|pin yếu|hết pin|dock sạc|battery|charger|khuya rồi|late night)(?![\p{L}\p{N}])/iu

  for (const tone of PIP_VOICE_TONES) {
    for (const [category, pool] of Object.entries(VOICE_LINE_BANK[tone])) {
      for (const item of pool) {
        const text = `${item.vi} ${item.en}`
        assert.equal(unfounded.test(text), false, `${tone}.${category} (${item.id}) made unfounded claim: ${text}`)
        if (category === 'spontaneous') {
          assert.equal(/(?<![\p{L}\p{N}])(?:xoa đầu|head pat|xin lỗi|sorry|apolog\p{L}*|khen|compliment|praise)(?![\p{L}\p{N}])/iu.test(text), false,
            `spontaneous ${item.id} claimed an interaction that did not happen: ${text}`)
        }
      }
    }
  }
})

test('toneFor maps typical blends cleanly and detects mixed strictly within 0.12 across opposite valence', () => {
  assert.equal(MIXED_MARGIN, 0.12)

  // Clear dominant feelings
  const warm = toneFor(makeFeelings({ happy: 0.72, sleepy: 0.12, shy: 0.08, excited: 0.04, sad: 0.02, sulky: 0.02 }, { valence: 0.5, arousal: 0.4 }))
  assert.equal(warm.tone, 'warm')
  assert.ok(warm.strength >= 0.7 && warm.strength <= 1)

  const playful = toneFor(makeFeelings({ happy: 0.68, excited: 0.18, shy: 0.06, sleepy: 0.04, sad: 0.02, sulky: 0.02 }, { valence: 0.6, arousal: 0.62 }))
  assert.equal(playful.tone, 'playful')

  const hyped = toneFor(makeFeelings({ excited: 0.65, happy: 0.25, shy: 0.04, sleepy: 0.02, sad: 0.02, sulky: 0.02 }, { valence: 0.75, arousal: 0.8 }))
  assert.equal(hyped.tone, 'hyped')

  const bashful = toneFor(makeFeelings({ shy: 0.62, happy: 0.24, excited: 0.06, sleepy: 0.04, sad: 0.02, sulky: 0.02 }, { valence: 0.35, arousal: 0.55 }))
  assert.equal(bashful.tone, 'bashful')

  const hurt = toneFor(makeFeelings({ sad: 0.64, sulky: 0.16, sleepy: 0.08, happy: 0.06, shy: 0.04, excited: 0.02 }, { valence: -0.5, arousal: 0.25 }))
  assert.equal(hurt.tone, 'hurt')

  const huffy = toneFor(makeFeelings({ sulky: 0.74, sad: 0.12, happy: 0.05, shy: 0.03, sleepy: 0.04, excited: 0.02 }, { valence: -0.6, arousal: 0.65 }))
  assert.equal(huffy.tone, 'huffy')

  const drowsy = toneFor(makeFeelings({ sleepy: 0.7, happy: 0.18, sad: 0.04, sulky: 0.02, shy: 0.03, excited: 0.03 }, { valence: 0.1, arousal: 0.15 }))
  assert.equal(drowsy.tone, 'drowsy')

  // Mixed: within 0.12 AND opposite valence
  assert.equal(
    toneFor(makeFeelings({ sulky: 0.42, happy: 0.34, sad: 0.08, shy: 0.08, sleepy: 0.05, excited: 0.03 }, { valence: -0.05, arousal: 0.5 })).tone,
    'mixed',
  )
  assert.equal(
    toneFor(makeFeelings({ happy: 0.40, sulky: 0.28, sad: 0.10, shy: 0.10, sleepy: 0.07, excited: 0.05 }, { valence: 0.1, arousal: 0.5 })).tone,
    'mixed',
  )
  assert.equal(
    toneFor(makeFeelings({ sad: 0.38, happy: 0.31, sulky: 0.12, shy: 0.09, sleepy: 0.06, excited: 0.04 }, { valence: -0.05, arousal: 0.35 })).tone,
    'mixed',
  )
  assert.equal(
    toneFor(makeFeelings({ shy: 0.36, sulky: 0.30, happy: 0.14, sad: 0.08, sleepy: 0.07, excited: 0.05 }, { valence: 0, arousal: 0.5 })).tone,
    'mixed',
  )

  // NOT mixed: wider than 0.12
  assert.equal(
    toneFor(makeFeelings({ sulky: 0.46, happy: 0.32, sad: 0.08, shy: 0.06, sleepy: 0.05, excited: 0.03 })).tone,
    'huffy',
  )

  // NOT mixed: same valence direction
  assert.equal(
    toneFor(makeFeelings({ happy: 0.44, excited: 0.40, shy: 0.06, sleepy: 0.04, sad: 0.03, sulky: 0.03 }, { arousal: 0.6 })).tone,
    'playful',
  )
  assert.equal(
    toneFor(makeFeelings({ sulky: 0.44, sad: 0.38, happy: 0.06, shy: 0.04, sleepy: 0.05, excited: 0.03 })).tone,
    'huffy',
  )

  // NOT mixed: sleepy points neither way on valence
  assert.equal(
    toneFor(makeFeelings({ happy: 0.45, sleepy: 0.40, shy: 0.05, excited: 0.04, sad: 0.03, sulky: 0.03 }, { arousal: 0.35 })).tone,
    'warm',
  )
  assert.equal(
    toneFor(makeFeelings({ sleepy: 0.44, sulky: 0.38, sad: 0.06, happy: 0.05, shy: 0.04, excited: 0.03 })).tone,
    'drowsy',
  )
})

test('a sulking PIP never says a warm, playful, or hyped line by itself and its 3D face matches', () => {
  const t0 = 1_700_000_000_000
  const engine = new PipEmotionEngine(t0, { hourOf: () => 14 })
  const internal = new PipInternalStateController({ energy: 0.82, familiarity: 0.3 }).getState()
  engine.recordActivity({ kind: 'room_enter', nowMs: t0 }, internal)
  const sulkyState = engine.recordActivity({ kind: 'poke_spam', nowMs: t0 + 10_000 }, internal)
  const feelings = sulkyState.feelings

  assert.equal(toneFor(feelings).tone, 'huffy')

  const upbeatLines = new Set(
    ['warm', 'playful', 'hyped'].flatMap(t =>
      Object.values(VOICE_LINE_BANK[t]).flatMap(pool => pool.flatMap(item => [item.vi, item.en])),
    ),
  )
  const huffySpontaneous = new Set(VOICE_LINE_BANK.huffy.spontaneous.flatMap(i => [i.vi, i.en]))
  const huffyGreetings = new Set(VOICE_LINE_BANK.huffy.greeting.flatMap(i => [i.vi, i.en]))

  const dlg = new PipDialogue()
  for (let i = 0; i < 20; i++) {
    const lang = i % 2 === 0 ? 'vi' : 'en'
    const seq = dlg.speakSpontaneous(feelings, lang, { nowMs: t0 + 12_000 + i * 1000 })
    assert.equal(seq.tone, 'huffy')
    assert.equal(seq.mood, 'sulky')
    assert.ok(huffySpontaneous.has(seq.lines[0]), `unexpected spontaneous line while sulking: ${seq.lines[0]}`)
    assert.equal(upbeatLines.has(seq.lines[0]), false)
  }

  const enterSeq = dlg.speakSituation('room_enter', 'vi', { nowMs: t0 + 35_000, feelings })
  assert.equal(enterSeq.tone, 'huffy')
  assert.equal(enterSeq.mood, 'sulky')
  assert.ok(huffyGreetings.has(enterSeq.lines[0]), `sulking PIP greeted cheerfully on room_enter: ${enterSeq.lines[0]}`)

  const backSeq = dlg.speakGreeting(feelings, 'vi', { nowMs: t0 + 40_000 })
  assert.equal(backSeq.tone, 'huffy')
  assert.equal(backSeq.mood, 'sulky')
  assert.ok(huffyGreetings.has(backSeq.lines[0]), `sulking PIP greeted cheerfully on return: ${backSeq.lines[0]}`)
})

test('an apology series softens step by step following the network state, not a counter', async () => {
  await loadIntentModel()

  const stageRank = { still_huffy: 0, half_forgiven: 1, fine: 2 }

  // 1. Real network series after poke_spam (10s and 30s gaps) and after say_insult
  for (const [trigger, gapSec] of [['poke_spam', 10], ['poke_spam', 30], ['say_insult', 20]]) {
    const net = createFeelings(modelWeights)
    const ctx = t => ({ t, energy: 0.8, asleep: false, familiarity: 0.3, hour: 14 })
    net.step('room_enter', ctx(0))
    net.step(trigger, ctx(10))

    const stages = []
    const dlg = new PipDialogue()
    for (let i = 1; i <= 5; i++) {
      const t = 10 + i * gapSec
      net.step('say_sorry', ctx(t))
      const f = net.peek(ctx(t + 1))
      const stage = apologyStageFor(f)
      stages.push(stage)
      const seq = dlg.speakVoice('apology', f, 'vi', { nowMs: t * 1000 })
      assert.ok(seq.lines[0].length > 0 && seq.lines[0].length <= 90)
      if (stage === 'fine') assert.equal(seq.mood, 'happy')
      else assert.equal(seq.mood, faceForTone(seq.tone, f))
    }

    assert.equal(stages[0], 'still_huffy', `${trigger}@${gapSec}s should start still_huffy: ${stages.join(' -> ')}`)
    assert.ok(stages.includes('half_forgiven'), `${trigger}@${gapSec}s should pass through half_forgiven: ${stages.join(' -> ')}`)
    assert.equal(stages.at(-1), 'fine', `${trigger}@${gapSec}s should end fine: ${stages.join(' -> ')}`)
    for (let i = 1; i < stages.length; i++) {
      assert.ok(stageRank[stages[i]] >= stageRank[stages[i - 1]], `${trigger}@${gapSec}s regressed: ${stages.join(' -> ')}`)
    }

    // Re-triggering poke_spam after softening brings PIP right back to still_huffy (proves no counter).
    const tPoke = 10 + 6 * gapSec
    net.step('poke_spam', ctx(tPoke))
    net.step('say_sorry', ctx(tPoke + 5))
    assert.equal(apologyStageFor(net.peek(ctx(tPoke + 6))), 'still_huffy')
  }

  // 2. End-to-end through 'pip ask sorry' with a live PipEmotionEngine
  const t0 = 1_700_000_000_000
  let now = t0
  const engine = new PipEmotionEngine(t0, { hourOf: () => 14 })
  const internal = new PipInternalStateController({ energy: 0.8, familiarity: 0.3 }).getState()
  const tutor = new PipTutorEngine()
  const model = new PipBanditModel(t0)
  engine.recordActivity({ kind: 'room_enter', nowMs: now }, internal)
  now += 10_000
  engine.recordActivity({ kind: 'poke_spam', nowMs: now }, internal)

  const spokenReplies = []
  const mockPip = {
    visible: true,
    asleep: false,
    muted: false,
    autoMode: true,
    paused: false,
    reducedMotion: false,
    dashboardOpen: false,
    spatialDebugOverlay: false,
    followMode: false,
    theme: 'night',
    currentAnimation: 'idle',
    currentExpression: 'neutral',
    get mood() { return engine.getState() },
    get snapshot() { return model.getSnapshot(now, 'memory') },
    machine: new PipAnimationStateMachine('idle', false),
    tutor,
    playAnimation: () => {},
    setExpression: () => {},
    recordSmallTalk: (topic, raw) => {
      const kind = smallTalkToActivityKind(topic)
      return engine.recordActivity({ kind, detail: raw, nowMs: now }, internal)
    },
    proposeSuggestion: () => {},
    moveToAndSpeak: (_anchor, text) => { spokenReplies.push(text) },
  }

  const stillHuffyLines = new Set(VOICE_LINE_BANK.huffy.apology.filter(l => l.stage === 'still_huffy').map(l => l.en))
  const fineLines = new Set([
    ...VOICE_LINE_BANK.huffy.apology.filter(l => l.stage === 'fine').map(l => l.en),
    ...VOICE_LINE_BANK.mixed.apology.filter(l => l.stage === 'fine').map(l => l.en),
    ...VOICE_LINE_BANK.warm.apology.map(l => l.en),
  ])

  for (let i = 0; i < 4; i++) {
    now += 25_000
    executePipCommand(['ask', 'sorry'], 'en', mockPip)
  }

  assert.equal(spokenReplies.length, 4)
  assert.ok(stillHuffyLines.has(spokenReplies[0]), `first sorry should be still_huffy, got: ${spokenReplies[0]}`)
  assert.ok(fineLines.has(spokenReplies.at(-1)), `fourth sorry should be fine, got: ${spokenReplies.at(-1)}`)
})

test('no spontaneous line repeats within the last 12 utterances', () => {
  assert.ok(RECENT_HISTORY_LIMIT >= 12)

  for (const tone of PIP_VOICE_TONES) {
    const dlg = new PipDialogue()
    const blend = {
      warm: makeFeelings({ happy: 0.75, sleepy: 0.1, shy: 0.05, excited: 0.04, sad: 0.03, sulky: 0.03 }, { arousal: 0.35 }),
      playful: makeFeelings({ happy: 0.75, excited: 0.1, shy: 0.05, sleepy: 0.04, sad: 0.03, sulky: 0.03 }, { arousal: 0.65 }),
      hyped: makeFeelings({ excited: 0.75, happy: 0.1, shy: 0.05, sleepy: 0.04, sad: 0.03, sulky: 0.03 }, { arousal: 0.8 }),
      bashful: makeFeelings({ shy: 0.75, happy: 0.1, excited: 0.05, sleepy: 0.04, sad: 0.03, sulky: 0.03 }),
      hurt: makeFeelings({ sad: 0.75, sulky: 0.1, sleepy: 0.05, happy: 0.04, shy: 0.03, excited: 0.03 }),
      huffy: makeFeelings({ sulky: 0.75, sad: 0.1, sleepy: 0.05, happy: 0.04, shy: 0.03, excited: 0.03 }),
      drowsy: makeFeelings({ sleepy: 0.75, happy: 0.1, sad: 0.05, sulky: 0.04, shy: 0.03, excited: 0.03 }),
      mixed: makeFeelings({ sulky: 0.40, happy: 0.34, sad: 0.08, shy: 0.08, sleepy: 0.05, excited: 0.05 }),
    }[tone]

    const seen = []
    for (let i = 0; i < 12; i++) {
      const seq = dlg.speakSpontaneous(blend, i % 2 === 0 ? 'vi' : 'en', { nowMs: 1000 + i * 1000 })
      assert.equal(seq.tone, tone)
      assert.equal(seq.mood, faceForTone(tone, blend), `face label must agree with tone ${tone}`)
      assert.equal(seen.includes(seq.lineId), false, `${tone} repeated ${seq.lineId} within last 12`)
      seen.push(seq.lineId)
    }
  }
})

test('direct answers and error hints still win regardless of feeling tone', async () => {
  await loadIntentModel()
  const tutor = new PipTutorEngine()
  const sulky = makeFeelings({ sulky: 0.82, sad: 0.08, happy: 0.03, shy: 0.03, sleepy: 0.02, excited: 0.02 }, { valence: -0.65, arousal: 0.6 })
  const drowsy = makeFeelings({ sleepy: 0.8, happy: 0.1, sad: 0.04, sulky: 0.02, shy: 0.02, excited: 0.02 }, { valence: 0.05, arousal: 0.15 })

  for (const feelings of [sulky, drowsy]) {
    const nav = tutor.ask('how do i enter room 01', 'en', 0.2, 0.1, feelings)
    assert.equal(nav.suggestedCommand, 'join lab')
    assert.ok(nav.lines[0].text.includes("'join lab'"))

    const exp = tutor.ask('clear là gì', 'vi', 0.2, 0.1, feelings)
    assert.equal(exp.suggestedCommand, 'clear')
    assert.ok(exp.lines.some(l => l.text.includes('clear:')))
  }

  const typo = tutor.observeTerminalExecution('hepl', true, 'en')
  assert.equal(typo.correction?.suggestedCommand, 'help')
  assert.ok(typo.feedbackLines[0].text.includes("'help'"))
})

test('spacing between spontaneous lines and idle budget remain unchanged', () => {
  assert.equal(SPONTANEOUS_SPEECH_COOLDOWN_MS, 45_000)
  assert.equal(AUTONOMY_IDLE_BUDGET_MS, 30_000)
  assert.equal(IDLE_LINES_MAX, 2)

  // Verify VisionRoom's spontaneous spacing constants are unchanged on disk without loading Three/React.
  const roomSrc = readFileSync(new URL('../src/rooms/node_01/vision/VisionRoom.tsx', import.meta.url), 'utf8')
  assert.match(roomSrc, /IDLE_AFTER_MS\s*=\s*55_000/)
  assert.match(roomSrc, /ROOM_MOOD_SPEECH_GAP_MS\s*=\s*18_000/)
  assert.match(roomSrc, /ROOM_IDLE_SPEECH_GAP_MS\s*=\s*36_000/)

  const budget = new PipIdleBudget(55_000)
  assert.equal(budget.left(0, 54_999), Infinity)
  assert.equal(budget.left(0, 55_000), 2)
  assert.equal(budget.take(1, 0, 55_000), 1)
  assert.equal(budget.take(1, 0, 91_000), 1)
  assert.equal(budget.left(0, 130_000), 0)
  // User activity resets the idle budget.
  assert.equal(budget.left(131_000, 132_000), Infinity)
})

test('a first hello never says "back", and a torn PIP names only what it feels', () => {
  const says = (occasion, feelings) => {
    const seen = new Set()
    const dialogue = new PipDialogue()
    for (let i = 0; i < 40; i++) seen.add(dialogue.speakVoice(occasion, feelings, i % 2 ? 'en' : 'vi').lines[0])
    return [...seen]
  }
  const back = /quay lại|trở lại|ghé lại|gặp lại|bạn về|về rồi|\bback\b|\bagain\b/i
  // An upbeat PIP answers a hello with the topic's own replies.
  for (const top of ['shy', 'sad', 'sulky', 'sleepy']) {
    const lines = says('hello', makeFeelings({ [top]: 0.9, happy: 0.1 }))
    assert.ok(lines.length >= 4, `${top}: too few hellos (${lines.length / 2})`)
    for (const line of lines) assert.doesNotMatch(line, back, `${top} greets a newcomer as a returning visitor`)
  }
  const sulk = /dỗi|quạu|hờn|hậm hực|huffy|pout|sulk|grump|miff/i
  const sadness = /buồn|xịu|tủi|chạnh|\bsad|blue|gloom|\bdown\b/i
  for (const occasion of ['spontaneous', 'pat', 'apology', 'praise', 'greeting', 'hello']) {
    const sadMix = says(occasion, makeFeelings({ sad: 0.42, happy: 0.4, sulky: 0.08 }))
    const sulkMix = says(occasion, makeFeelings({ sulky: 0.42, happy: 0.4, sad: 0.08 }))
    assert.ok(sadMix.length >= 2 && sulkMix.length >= 2, `${occasion}: a mixed pool is empty`)
    for (const line of sulkMix) assert.doesNotMatch(line, sadness, `${occasion}: sulky PIP calls itself sad`)
    for (const line of sadMix) assert.doesNotMatch(line, /dỗi|quạu|huffy|grump/i, `${occasion}: sad PIP calls itself sulky`)
    assert.ok(sulkMix.some(line => sulk.test(line)))
  }
})

test('the tail about a feeling follows a real answer, not a miss, and not every answer', () => {
  const tutor = new PipTutorEngine()
  const huffy = makeFeelings({ sulky: 0.85, sad: 0.15 }, { valence: -0.6 })
  const answers = Array.from({ length: 4 }, () => tutor.ask('làm sao vào phòng 01', 'vi', 0.2, 0.1, huffy).spoken ?? '')
  const tails = answers.filter(text => text.includes(DIRECT_ANSWER_TONE_TAIL.huffy.vi.trim()))
  assert.ok(answers.every(Boolean))
  assert.ok(tails.length <= 1, `the tail came ${tails.length} times in a row`)
})

test('a sulking PIP names objects with its sulky face, and real reactions keep theirs', () => {
  const huffy = makeFeelings({ sulky: 0.8, sad: 0.2 }, { valence: -0.6 })
  const glad = makeFeelings({ happy: 0.8, excited: 0.2 }, { valence: 0.6 })
  assert.equal(faceWhileSaying('curious', huffy), 'sulky')
  assert.equal(faceWhileSaying('happy', huffy), 'sulky')
  assert.equal(faceWhileSaying('shy', huffy), 'shy')
  assert.equal(faceWhileSaying('curious', glad), 'curious')
  assert.equal(faceWhileSaying('curious', undefined), 'curious')
})

test('Finding 2: pip ask feels small talk first, picks once, uses topic reply when upbeat, and aligns face/expr/anim with forgiven apology', async () => {
  await loadIntentModel()

  // 1) Pre-event sulky -> post-event upbeat: must use topic reply (not stale sulky greeting) and pick once.
  const sulkyFeelings = makeFeelings({ sulky: 0.85, sad: 0.08, happy: 0.03, shy: 0.02, sleepy: 0.01, excited: 0.01 }, { valence: -0.6, arousal: 0.5 })
  const upbeatFeelings = makeFeelings({ happy: 0.78, excited: 0.1, shy: 0.05, sleepy: 0.03, sad: 0.02, sulky: 0.02 }, { valence: 0.65, arousal: 0.55 })

  const tutor1 = new PipTutorEngine()
  const bandit1 = new PipBanditModel()
  const machine1 = new PipAnimationStateMachine()
  const expressions1 = []
  const anims1 = []
  const spoken1 = []

  const mockPip1 = {
    visible: true, asleep: false, muted: false, autoMode: true, paused: false,
    mood: { mood: 'bored', intensity: 0.85, scores: { happy: 0.1, bored: 0.85, tired: 0.02, curious: 0.03 }, reason: { vi: '', en: '' }, sinceMs: 0, emotion3d: { emotion: 'sulky', reason: { vi: '', en: '' }, sinceMs: 0 }, feelings: sulkyFeelings },
    internalState: new PipInternalStateController().getState(),
    snapshot: bandit1.getSnapshot(),
    machine: machine1,
    tutor: tutor1,
    playAnimation: a => anims1.push(a),
    setExpression: e => expressions1.push(e),
    proposeSuggestion: () => {},
    moveToAndSpeak: (_anchor, text) => spoken1.push(text),
    recordSmallTalk: () => {
      mockPip1.mood = { ...mockPip1.mood, mood: 'happy', emotion3d: { emotion: 'happy', reason: { vi: '', en: '' }, sinceMs: 1 }, feelings: upbeatFeelings }
      return mockPip1.mood
    },
  }

  const out1 = executePipCommand(['ask', 'hi', 'pip'], 'en', mockPip1)
  const topicGreetings = new Set(REPLIES['say:greeting'].map(r => r.en))
  assert.ok(topicGreetings.has(out1[0].text), `expected upbeat topic reply, got stale/voiced line: ${out1[0].text}`)
  assert.equal(spoken1[0], out1[0].text)
  assert.equal(expressions1.at(-1), 'happy')
  assert.equal(anims1.at(-1), 'greeting')

  // 2) Single pick: asking sorry while sulky must voice only once (not twice)
  const tutor2 = new PipTutorEngine()
  let voiceCalls = 0
  const origVoice = tutor2.voiceSmallTalk.bind(tutor2)
  tutor2.voiceSmallTalk = (...a) => {
    voiceCalls += 1
    return origVoice(...a)
  }
  const forgivenSulky = makeFeelings(
    { sulky: 0.42, happy: 0.20, sad: 0.14, shy: 0.08, sleepy: 0.08, excited: 0.08 },
    { valence: 0.12, arousal: 0.45 },
  )
  assert.equal(forgivenSulky.top, 'sulky')
  assert.equal(apologyStageFor(forgivenSulky), 'fine')

  const expressions2 = []
  const anims2 = []
  const mockPip2 = {
    ...mockPip1,
    mood: { ...mockPip1.mood, feelings: sulkyFeelings },
    tutor: tutor2,
    playAnimation: a => anims2.push(a),
    setExpression: e => expressions2.push(e),
    moveToAndSpeak: () => {},
    recordSmallTalk: () => {
      mockPip2.mood = { ...mockPip2.mood, mood: 'bored', emotion3d: { emotion: 'sulky', reason: { vi: '', en: '' }, sinceMs: 2 }, feelings: forgivenSulky }
      return mockPip2.mood
    },
  }

  executePipCommand(['ask', 'sorry'], 'en', mockPip2)
  assert.equal(voiceCalls, 1, `pip ask small talk must voice once, called ${voiceCalls} times`)
  assert.equal(expressions2.at(-1), 'happy', 'forgiven apology must set happy expression, not annoyed')
  assert.equal(anims2.at(-1), 'head_tilt', 'forgiven apology must keep head_tilt animation, not angry')

  // 3) ask() without feelings keeps answering
  const plain = new PipTutorEngine().ask('hi pip', 'en')
  assert.ok(topicGreetings.has(plain.spoken), `ask() without feelings must keep answering, got: ${plain.spoken}`)
})
