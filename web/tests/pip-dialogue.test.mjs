import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/autonomy/dialogue';
      export * from './src/pip/autonomy/emotionEngine';
      export { createDeskBuddy } from './src/scene/deskBuddy';
      export * as buddyMap from './src/scene/buddyMap';
      export * as layout from './src/scene/workstationLayout';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  PipDialogue,
  MOOD_DIALOGUE_BANK,
  SITUATION_DIALOGUE_BANK,
  POKE_STAGE_DIALOGUE,
  TEASE_DIALOGUE_BANK,
  computeBubbleDurationMs,
  isLateNightHour,
  workspaceToSituation,
  PIP_MOOD_IDS,
  createDeskBuddy,
  buddyMap,
  layout,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('Dialogue bank has >= 30 concise, clean, bilingual lines per emotion with tui/ban voice', () => {
  const forbidden = /\b(ngu|đần|xấu|mập|béo|nghèo|đm|vcl|clm|stupid|ugly|fat|poor|idiot|dumb)\b/i
  for (const mood of PIP_MOOD_IDS) {
    const pool = MOOD_DIALOGUE_BANK[mood]
    assert.ok(pool.length >= 30, `${mood} must have >= 30 lines, got ${pool.length}`)
    const seenIds = new Set()
    const seenVi = new Set()
    for (const item of pool) {
      assert.ok(!seenIds.has(item.id), `duplicate id ${item.id}`)
      assert.ok(!seenVi.has(item.vi), `duplicate VI line ${item.id}`)
      seenIds.add(item.id)
      seenVi.add(item.vi)
      assert.ok(item.vi.length > 0 && item.vi.length <= 65, `${item.id} VI too long (${item.vi.length})`)
      assert.ok(item.en.length > 0 && item.en.length <= 65, `${item.id} EN too long (${item.en.length})`)
      assert.equal(/\btôi\b/i.test(item.vi), false, `${item.id} should use "tui", not "tôi"`)
      assert.equal(forbidden.test(item.vi + ' ' + item.en), false, `${item.id} hit forbidden term`)
    }
  }
})

test('Anti-repetition prevents repeating any of the last 14 spoken mood lines', () => {
  const dlg = new PipDialogue()
  const ids = []
  for (let i = 0; i < 14; i++) {
    const seq = dlg.speakMood('happy', 'vi', { nowMs: 10_000 + i * 1000, isLateNight: false })
    assert.ok(!ids.includes(seq.lineId), `repeated ${seq.lineId} within 14 lines`)
    ids.push(seq.lineId)
  }
})

test('Gentle care guardrail activates on consecutive errors or late night', () => {
  const dlg = new PipDialogue()
  // Late night hour check
  assert.equal(isLateNightHour(new Date(2026, 0, 1, 23, 30).getTime()), true)
  assert.equal(isLateNightHour(new Date(2026, 0, 1, 2, 15).getTime()), true)
  assert.equal(isLateNightHour(new Date(2026, 0, 1, 14, 0).getTime()), false)

  // Consecutive errors switch cmd_error to caring cmd_error_care
  const errSeq = dlg.speakSituation('cmd_error', 'vi', { recentErrors: 2, isLateNight: false })
  assert.equal(errSeq.style, 'care')
  assert.ok(errSeq.lineId.startsWith('sit_errc_'))

  // Late night mood avoids harsh tease/sulky styles
  for (let i = 0; i < 6; i++) {
    const seq = dlg.speakMood('bored', 'vi', { isLateNight: true })
    assert.ok(seq.style !== 'tease' && seq.style !== 'sulky', `late night picked ${seq.style}`)
  }
})

test('Preference learning adjusts style weights and chained banter remembers recent events', () => {
  const dlg = new PipDialogue()
  const seq = dlg.speakMood('happy', 'vi', { isLateNight: false })
  const before = dlg.getStyleWeights()[seq.style]
  dlg.recordPreferenceFeedback(true)
  assert.ok(dlg.getStyleWeights()[seq.style] > before)
  dlg.recordPreferenceFeedback(false)
  dlg.recordPreferenceFeedback(false)
  assert.ok(dlg.getStyleWeights()[seq.style] < before)

  // Memory-backed chained banter produces 2-3 lines
  dlg.rememberEvent({ vi: 'bật nhạc', en: 'putting on music' }, 50_000)
  const chained = dlg.speakSituation('room_enter', 'vi', { nowMs: 55_000, allowChain: true, chainRoll: 0.1 })
  assert.ok(chained.lines.length >= 2, 'expected chained 2+ lines')

  // Situational coverage & duration scaling
  assert.equal(workspaceToSituation('cv_library'), 'workspace_cv_library')
  assert.ok(Object.keys(SITUATION_DIALOGUE_BANK).length >= 18)
  assert.ok(computeBubbleDurationMs('Hi') < computeBubbleDurationMs('Đây là một câu dài hơn nhiều để kiểm tra thời gian hiển thị!'))
})

test('Escalating poke stages 1..4 produce distinct dialogue and 3D PIP pout turns away from camera', () => {
  const dlg = new PipDialogue()
  for (const stage of [1, 2, 3, 4]) {
    assert.ok(POKE_STAGE_DIALOGUE[stage].length >= 5)
    const seq = dlg.speakPoke(stage, 'vi')
    assert.ok(seq.lines[0].length > 0)
  }

  const buddy = createDeskBuddy({
    stops: buddyMap.buddyStops,
    paths: buddyMap.buddyPaths,
    surfaceBelow: buddyMap.surfaceBelow,
    viewYaw: buddyMap.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed: 7,
  })
  // Move out of dock first so PIP can freely turn
  buddy.visit(2, 0)
  for (let t = 0; t <= 8; t += 0.05) buddy.update(t)

  const cameraYaw = 0.4
  buddy.react('pout', 8.05, cameraYaw)
  for (let t = 8.1; t <= 10.0; t += 0.05) buddy.update(t)
  const expectedAway = cameraYaw + Math.PI
  const diff = Math.abs(Math.atan2(Math.sin(buddy.object.rotation.y - expectedAway), Math.cos(buddy.object.rotation.y - expectedAway)))
  assert.ok(diff < 0.25, `pouting PIP should face away from camera (diff=${diff.toFixed(3)})`)
})

test('Context-aware teasing bank has >= 30 clean bilingual VI & EN lines and never repeats consecutively', () => {
  const forbidden = /\b(ngu|đần|xấu|mập|béo|nghèo|đm|vcl|clm|stupid|ugly|fat|poor|idiot|dumb)\b/i
  const kinds = ['lights_off', 'random_clicking', 'long_idle', 'rapid_toggling']
  const seenIds = new Set()
  const seenVi = new Set()
  const seenEn = new Set()
  let total = 0

  for (const kind of kinds) {
    const pool = TEASE_DIALOGUE_BANK[kind]
    assert.ok(Array.isArray(pool) && pool.length >= 6, `${kind} needs >= 6 lines, got ${pool?.length}`)
    for (const item of pool) {
      total++
      assert.ok(!seenIds.has(item.id), `duplicate tease id ${item.id}`)
      assert.ok(!seenVi.has(item.vi), `duplicate VI tease ${item.id}`)
      assert.ok(!seenEn.has(item.en), `duplicate EN tease ${item.id}`)
      seenIds.add(item.id)
      seenVi.add(item.vi)
      seenEn.add(item.en)
      assert.ok(item.vi.length > 0 && item.vi.length <= 68, `${item.id} VI too long (${item.vi.length})`)
      assert.ok(item.en.length > 0 && item.en.length <= 68, `${item.id} EN too long (${item.en.length})`)
      assert.equal(/\btôi\b/i.test(item.vi), false, `${item.id} should use "tui", not "tôi"`)
      assert.equal(forbidden.test(item.vi + ' ' + item.en), false, `${item.id} hit forbidden term`)
    }
  }

  assert.ok(total >= 30, `tease bank must have >= 30 VI & EN lines, got ${total}`)
  assert.ok(seenVi.size >= 30 && seenEn.size >= 30)

  // Never repeats consecutively across 40 calls in each category
  const dlg = new PipDialogue()
  for (const kind of kinds) {
    let prevId = null
    for (let i = 0; i < 40; i++) {
      const seq = dlg.speakTease(kind, i % 2 === 0 ? 'vi' : 'en', { nowMs: 20_000 + i * 1000, isLateNight: false })
      assert.notEqual(seq.lineId, prevId, `${kind} repeated ${seq.lineId} consecutively at step ${i}`)
      assert.ok(seq.lines[0].length > 0)
      prevId = seq.lineId
    }
  }
})
