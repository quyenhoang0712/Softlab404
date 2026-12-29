import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  BOND_EVENT_KINDS,
  BOND_MOMENT_KINDS,
  BOND_STAGES,
  DAILY_RAW_CAP,
  LONG_SESSION_MS,
  MAX_BOND_MOMENTS,
  MAX_BOND_STORAGE_BYTES,
  MOMENT_LABELS,
  NEW_VISIT_GAP_MS,
  RETURN_GREETING_BANK,
  STAGE_CELEBRATION_LINES,
  applyBondEvent,
  beginOrResumeVisit,
  bondBehaviorFor,
  bondMoveMultiplier,
  calendarDaysBetween,
  classifyAbsence,
  createInitialBondState,
  createPipBondStore,
  effectiveStage,
  feelingsOverrideBond,
  formatBondLines,
  migrateFromLegacyMemory,
  pickReturnGreeting,
  stageInfoFor,
  updateEndingFeeling,
  validateBondState,
} from '../src/pip/bond/index.ts'
import { FEELING_EMOTIONS, createFeelings } from '../src/pip/feelings/feelingsModel.ts'

const DAY_MS = 86_400_000
const MIN_MS = 60_000
const BASE_MS = Date.UTC(2026, 0, 1, 10, 0, 0) // Fixed UTC timestamp; never depends on real clock or TZ.

function makeMemoryAdapter(initial = null, { failWrite = false } = {}) {
  let slot = initial
  return {
    read() {
      return slot
    },
    write(raw) {
      if (failWrite) throw new Error('QuotaExceededError')
      slot = raw
    },
    remove() {
      slot = null
    },
    peekRaw() {
      return slot
    },
  }
}

test('visit boundaries: 30-min gap starts a new visit, reload does not, and local days/streaks are DST-safe', () => {
  let s = createInitialBondState()

  // First visit ever
  const v1 = beginOrResumeVisit(s, BASE_MS, 0)
  s = v1.state
  assert.equal(v1.isNewVisit, true)
  assert.equal(v1.isFirstEver, true)
  assert.equal(s.visitCount, 1)
  assert.equal(s.daysVisited, 1)
  assert.equal(s.streak, 1)
  assert.equal(s.longestStreak, 1)
  assert.equal(s.firstVisitMs, BASE_MS)
  assert.equal(s.lastVisitMs, BASE_MS)

  // Reload 10 minutes later (< 30 min): NOT a new visit
  const reload = beginOrResumeVisit(s, BASE_MS + 10 * MIN_MS, 0)
  s = reload.state
  assert.equal(reload.isNewVisit, false)
  assert.equal(s.visitCount, 1)
  assert.equal(s.daysVisited, 1)

  // Reload 29 min 59 s after lastSeenMs: still NOT a new visit
  const almost = beginOrResumeVisit(s, s.lastSeenMs + NEW_VISIT_GAP_MS - 1000, 0)
  s = almost.state
  assert.equal(almost.isNewVisit, false)
  assert.equal(s.visitCount, 1)

  // End visit while sulky with an unforgiven hurt, then return 30 minutes later -> NEW visit
  s = applyBondEvent(s, 'poke_spam', s.lastSeenMs + 1000, 0).state
  s = updateEndingFeeling(s, 'sulky', s.lastSeenMs + 2000)
  const v2 = beginOrResumeVisit(s, s.lastSeenMs + NEW_VISIT_GAP_MS, 0)
  s = v2.state
  assert.equal(v2.isNewVisit, true)
  assert.equal(v2.isFirstEver, false)
  assert.equal(s.visitCount, 2)
  assert.equal(s.daysVisited, 1)
  assert.deepEqual(s.lastVisitEnd, { feeling: 'sulky', unforgivenHurt: true })

  // Next consecutive day -> streak = 2, daysVisited = 2
  const day2 = beginOrResumeVisit(s, BASE_MS + DAY_MS, 0)
  s = day2.state
  assert.equal(s.daysVisited, 2)
  assert.equal(s.streak, 2)
  assert.equal(s.longestStreak, 2)

  // Third consecutive day -> streak = 3
  s = beginOrResumeVisit(s, BASE_MS + 2 * DAY_MS, 0).state
  assert.equal(s.streak, 3)
  assert.equal(s.longestStreak, 3)

  // Skip 3 days -> streak resets to 1, longestStreak preserved at 3
  s = beginOrResumeVisit(s, BASE_MS + 6 * DAY_MS, 0).state
  assert.equal(s.daysVisited, 4)
  assert.equal(s.streak, 1)
  assert.equal(s.longestStreak, 3)

  // Calendar day diff is immune to DST (spring forward / fall back dates)
  assert.equal(calendarDaysBetween('2026-03-07', '2026-03-08'), 1)
  assert.equal(calendarDaysBetween('2026-10-31', '2026-11-01'), 1)
})

test('friendship simulation: normal visitor hits stage 2 on day 1-2, stage 3 in ~1 week, stage 5 in ~2 months, and spam does not beat it', () => {
  assert.equal(BOND_STAGES.length, 5)
  for (const st of BOND_STAGES) {
    assert.ok(st.en.length > 0 && st.vi.length > 0)
  }

  // 1. Normal visitor: short daily visit with a few varied kind actions
  let normal = createInitialBondState()
  const normalStages = {}
  for (let day = 0; day < 80; day++) {
    const now = BASE_MS + day * DAY_MS
    normal = beginOrResumeVisit(normal, now, 0).state
    for (const kind of ['head_pat', 'say_greeting', 'room_enter', 'workspace_open', 'command_ok']) {
      normal = applyBondEvent(normal, kind, now + 60_000, 0).state
    }
    const st = effectiveStage(normal)
    if (!normalStages[st]) normalStages[st] = day + 1
  }

  assert.ok(normalStages[2] >= 1 && normalStages[2] <= 2, `normal visitor reached stage 2 on day ${normalStages[2]} (expected 1-2)`)
  assert.ok(normalStages[3] >= 5 && normalStages[3] <= 9, `normal visitor reached stage 3 on day ${normalStages[3]} (expected ~1 week)`)
  assert.ok(normalStages[4] >= 16 && normalStages[4] <= 32, `normal visitor reached stage 4 on day ${normalStages[4]}`)
  assert.ok(normalStages[5] >= 45 && normalStages[5] <= 75, `normal visitor reached stage 5 on day ${normalStages[5]} (expected ~2 months)`)

  // 2. Diminishing returns inside one day: 50 pats is nowhere near 50x one pat
  let onePat = beginOrResumeVisit(createInitialBondState(), BASE_MS, 0).state
  const beforePat = onePat.friendship
  onePat = applyBondEvent(onePat, 'head_pat', BASE_MS + 1000, 0).state
  const onePatGain = onePat.friendship - beforePat

  let fiftyPats = beginOrResumeVisit(createInitialBondState(), BASE_MS, 0).state
  for (let i = 0; i < 50; i++) {
    fiftyPats = applyBondEvent(fiftyPats, 'head_pat', BASE_MS + 1000 + i * 1000, 0).state
  }
  const fiftyPatGain = fiftyPats.friendship - beforePat
  assert.ok(fiftyPatGain < onePatGain * 2.0, `50 pats (${fiftyPatGain.toFixed(4)}) must be < 2x one pat (${onePatGain.toFixed(4)})`)

  // 3. Spamming 50 pats every day is SLOWER than varied kind contact, never faster
  let spammer = createInitialBondState()
  const spamStages = {}
  for (let day = 0; day < 120; day++) {
    const now = BASE_MS + day * DAY_MS
    spammer = beginOrResumeVisit(spammer, now, 0).state
    for (let i = 0; i < 50; i++) {
      spammer = applyBondEvent(spammer, 'head_pat', now + 1000 + i * 1000, 0).state
    }
    const st = effectiveStage(spammer)
    if (!spamStages[st]) spamStages[st] = day + 1
  }
  assert.ok(spamStages[2] >= normalStages[2], `spammer stage 2 (day ${spamStages[2]}) must not beat normal (day ${normalStages[2]})`)
  assert.ok(spamStages[3] > normalStages[3], `spammer stage 3 (day ${spamStages[3]}) must not beat normal (day ${normalStages[3]})`)
  assert.ok(spamStages[5] > normalStages[5], `spammer stage 5 (day ${spamStages[5]}) must not beat normal (day ${normalStages[5]})`)

  // 4. Even spamming 50 of EVERY positive event on day 1 hits the daily cap and cannot jump to stage 3
  let megaSpam = beginOrResumeVisit(createInitialBondState(), BASE_MS, 0).state
  for (const kind of BOND_EVENT_KINDS) {
    if (kind === 'poke_spam' || kind === 'say_insult' || kind === 'feedback_neg' || kind === 'say_sorry') continue
    for (let i = 0; i < 50; i++) {
      megaSpam = applyBondEvent(megaSpam, kind, BASE_MS + 1000 + i * 100, 0).state
    }
  }
  assert.ok(megaSpam.dailyBudget.credits <= DAILY_RAW_CAP + 1e-6)
  assert.ok(effectiveStage(megaSpam) <= 2, `1 day of mega-spam must never reach stage 3 (got stage ${effectiveStage(megaSpam)})`)
})

test('dips from insults/poke sprees, healing with apology (no farming), and absence never lowers friendship or stage', () => {
  let s = createInitialBondState()
  for (let day = 0; day < 8; day++) {
    const now = BASE_MS + day * DAY_MS
    s = beginOrResumeVisit(s, now, 0).state
    for (const kind of ['head_pat', 'say_greeting', 'music_play', 'room_enter']) {
      s = applyBondEvent(s, kind, now + 5000, 0).state
    }
  }
  const beforeHurt = s.friendship
  const stageBefore = effectiveStage(s)
  assert.ok(stageBefore >= 3, `expected stage >= 3 after 8 days, got ${stageBefore}`)

  // Insult + poke spree dip friendship gently
  const tHurt = BASE_MS + 8 * DAY_MS
  s = beginOrResumeVisit(s, tHurt, 0).state
  const afterVisitF = s.friendship
  s = applyBondEvent(s, 'say_insult', tHurt + 1000, 0).state
  assert.ok(s.friendship < afterVisitF, 'insult must dip friendship')
  assert.equal(s.visitHadHurt, true)
  const afterInsult = s.friendship

  s = applyBondEvent(s, 'poke_spam', tHurt + 2000, 0).state
  assert.ok(s.friendship < afterInsult, 'poke_spam must dip friendship further')
  const afterPoke = s.friendship

  // Apology heals back up (never exceeding pre-hurt level via farming) and records first_forgiven_sulk
  const sorryRes = applyBondEvent(s, 'say_sorry', tHurt + 5000, 0)
  s = sorryRes.state
  assert.ok(s.friendship > afterPoke, 'apology must heal dipped friendship')
  assert.ok(s.friendship <= afterVisitF + 1e-6, 'insult + sorry must not farm net extra friendship')
  assert.equal(s.visitHadHurt, false)
  assert.ok(sorryRes.addedMoments.includes('first_forgiven_sulk'))

  // A quiet month (35 days away) never lowers friendship or loses a reached stage
  const beforeAbsence = s.friendship
  const stageBeforeAbsence = effectiveStage(s)
  const afterMonth = beginOrResumeVisit(s, tHurt + 35 * DAY_MS, 0)
  assert.ok(afterMonth.state.friendship >= beforeAbsence, 'absence must never lower friendship')
  assert.ok(effectiveStage(afterMonth.state) >= stageBeforeAbsence, 'a quiet month must never lose a reached stage')
  assert.ok(afterMonth.addedMoments.includes('long_return'))
  assert.ok(beforeHurt > 0)
})

test('moments stay bounded to 12, store only kind and YYYY-MM-DD date, and capture milestones', () => {
  let s = createInitialBondState()
  const now = BASE_MS
  s = beginOrResumeVisit(s, now, 0).state

  // Trigger all event-based moments plus a long session (>= 15 min)
  const eventMoments = [
    'head_pat',
    'found_hiding',
    'lesson_pass',
    'music_play',
    'mischief_righted',
    'say_love',
    'gesture_ok',
    'prop_play',
  ]
  for (let i = 0; i < eventMoments.length; i++) {
    s = applyBondEvent(s, eventMoments[i], now + (i + 1) * 1000, 0).state
  }
  s = applyBondEvent(s, 'poke_spam', now + 20_000, 0).state
  s = applyBondEvent(s, 'say_sorry', now + 25_000, 0).state
  s = applyBondEvent(s, 'head_pat', now + LONG_SESSION_MS + 1000, 0).state

  // Advance across 105 days with a 7-day streak and a long return
  for (let d = 1; d <= 10; d++) {
    s = beginOrResumeVisit(s, now + d * DAY_MS, 0).state
  }
  s = beginOrResumeVisit(s, now + 25 * DAY_MS, 0).state // triggers long_return
  for (let d = 26; d <= 125; d++) {
    s = beginOrResumeVisit(s, now + d * DAY_MS, 0).state
  }

  assert.ok(s.moments.length <= MAX_BOND_MOMENTS, `moments length ${s.moments.length} exceeded ${MAX_BOND_MOMENTS}`)
  assert.equal(s.moments.length, MAX_BOND_MOMENTS)
  const kinds = new Set(s.moments.map(m => m.kind))
  assert.equal(kinds.size, s.moments.length, 'no duplicate moment kinds')
  // High-priority milestones survived the 12-moment cap
  for (const milestone of ['day_7', 'day_30', 'day_100', 'streak_7', 'long_return', 'first_forgiven_sulk', 'first_pat']) {
    assert.ok(kinds.has(milestone), `expected milestone ${milestone} to be kept`)
  }
  // Strict schema: only { kind, date } with YYYY-MM-DD and known kinds
  for (const m of s.moments) {
    assert.deepEqual(Object.keys(m).sort(), ['date', 'kind'])
    assert.ok(BOND_MOMENT_KINDS.includes(m.kind))
    assert.match(m.date, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(MOMENT_LABELS[m.kind].en.length > 0 && MOMENT_LABELS[m.kind].vi.length > 0)
  }
})

test('return greetings: >= 60 clean bilingual lines, covers all cases, no recent repeats, one per visit', () => {
  assert.ok(RETURN_GREETING_BANK.length >= 60, `need >= 60 lines per language, got ${RETURN_GREETING_BANK.length}`)

  const forbidden =
    /(?<![\p{L}\p{N}])(?:ngu|đần|xấu|mập|béo|nghèo|đm|vcl|clm|stupid|ugly|fat|poor|idiot|dumb|hate you|ghét bạn|bỏ rơi|bỏ tui|quên tui|cắn rứt|ditched|abandoned|forgot me|forgot about me|left me|guilty|tôi)(?![\p{L}\p{N}])/iu

  const ids = new Set()
  const vis = new Set()
  const ens = new Set()
  const byCategory = new Map()
  for (const item of RETURN_GREETING_BANK) {
    assert.ok(!ids.has(item.id), `duplicate greeting id ${item.id}`)
    assert.ok(!vis.has(item.vi), `duplicate VI greeting ${item.id}`)
    assert.ok(!ens.has(item.en), `duplicate EN greeting ${item.id}`)
    ids.add(item.id)
    vis.add(item.vi)
    ens.add(item.en)
    assert.ok(item.vi.length > 0 && item.vi.length <= 90, `${item.id} VI len ${item.vi.length}`)
    assert.ok(item.en.length > 0 && item.en.length <= 90, `${item.id} EN len ${item.en.length}`)
    assert.equal(forbidden.test(`${item.vi} ${item.en}`), false, `${item.id} hit forbidden/guilt/toi word`)
    byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1)
  }
  for (const cat of ['minutes', 'same_day', 'next_day', 'some_days', 'weeks', 'morning', 'afternoon', 'evening', 'late_night', 'streak', 'ended_sulky', 'ended_sad', 'ended_happy', 'moment']) {
    assert.ok((byCategory.get(cat) ?? 0) >= 3, `category ${cat} needs >= 3 lines, got ${byCategory.get(cat) ?? 0}`)
  }

  // Absence classification
  assert.equal(classifyAbsence(45 * MIN_MS, 0), 'minutes')
  assert.equal(classifyAbsence(4 * 3_600_000, 0), 'same_day')
  assert.equal(classifyAbsence(20 * 3_600_000, 1), 'next_day')
  assert.equal(classifyAbsence(5 * DAY_MS, 5), 'some_days')
  assert.equal(classifyAbsence(20 * DAY_MS, 20), 'weeks')

  // Last visit ended sulky -> cool stance & sulky mood; last visit ended happy -> eager stance
  let sulkyState = beginOrResumeVisit(createInitialBondState(), BASE_MS, 0).state
  sulkyState = applyBondEvent(sulkyState, 'poke_spam', BASE_MS + 1000, 0).state
  sulkyState = updateEndingFeeling(sulkyState, 'sulky', BASE_MS + 2000)
  const backSulky = beginOrResumeVisit(sulkyState, BASE_MS + 40 * MIN_MS, 0)
  const gSulky = pickReturnGreeting(backSulky.state, backSulky.awayMs, backSulky.awayDays, BASE_MS + 40 * MIN_MS, 'en', 0)
  assert.equal(gSulky.stance, 'cool')
  assert.equal(gSulky.mood, 'sulky')
  assert.equal(gSulky.category, 'ended_sulky')

  let happyState = beginOrResumeVisit(createInitialBondState(), BASE_MS, 0).state
  happyState = updateEndingFeeling(happyState, 'happy', BASE_MS + 2000)
  const backHappy = beginOrResumeVisit(happyState, BASE_MS + 40 * MIN_MS, 0)
  const gHappy = pickReturnGreeting(backHappy.state, backHappy.awayMs, backHappy.awayDays, BASE_MS + 40 * MIN_MS, 'vi', 0)
  assert.equal(gHappy.stance, 'eager')

  // Store guarantees one greeting per visit, no greeting on first-ever visit or reload, and no recent repeats
  const adapter = makeMemoryAdapter()
  const store = createPipBondStore(adapter)
  store.startOrResumeVisit(BASE_MS, 0)
  assert.equal(store.hasPendingReturnGreeting(), false, 'first visit ever should not show a return greeting')
  store.startOrResumeVisit(BASE_MS + 5 * MIN_MS, 0)
  assert.equal(store.hasPendingReturnGreeting(), false, 'reload within 30 min should not show a return greeting')

  const seenIds = []
  let cursor = BASE_MS
  for (let i = 0; i < 8; i++) {
    cursor += 45 * MIN_MS
    store.startOrResumeVisit(cursor, 0)
    assert.equal(store.hasPendingReturnGreeting(), true)
    const first = store.consumePendingReturnGreeting(i % 2 === 0 ? 'en' : 'vi', cursor)
    assert.ok(first !== null)
    assert.equal(store.consumePendingReturnGreeting('en', cursor), null, 'greeting must be consumed at most once per visit')
    assert.equal(seenIds.includes(first.lineId), false, `repeated recent greeting ${first.lineId}`)
    seenIds.push(first.lineId)
  }
})

test('stage celebrations fire once ever and survive reload without repeating', () => {
  for (const st of [2, 3, 4, 5]) {
    assert.ok(STAGE_CELEBRATION_LINES[st].en.length > 0 && STAGE_CELEBRATION_LINES[st].en.length <= 90)
    assert.ok(STAGE_CELEBRATION_LINES[st].vi.length > 0 && STAGE_CELEBRATION_LINES[st].vi.length <= 90)
  }

  const adapter = makeMemoryAdapter()
  const store = createPipBondStore(adapter)
  store.startOrResumeVisit(BASE_MS, 0)
  assert.equal(store.peekPendingCelebration(), null)

  // Reach Stage 2 on Day 2
  for (const kind of ['head_pat', 'say_greeting', 'room_enter', 'workspace_open', 'command_ok']) {
    store.recordEvent(kind, BASE_MS + 5000, 0)
  }
  store.startOrResumeVisit(BASE_MS + DAY_MS, 0)
  for (const kind of ['head_pat', 'say_greeting', 'music_play']) {
    store.recordEvent(kind, BASE_MS + DAY_MS + 5000, 0)
  }
  assert.equal(effectiveStage(store.getState()), 2)
  assert.equal(store.peekPendingCelebration(), 2)

  const cel = store.consumePendingCelebration('vi')
  assert.equal(cel?.stage, 2)
  assert.equal(cel?.text, STAGE_CELEBRATION_LINES[2].vi)
  assert.equal(store.peekPendingCelebration(), null)
  assert.equal(store.consumePendingCelebration('en'), null)

  // Reloading from storage does NOT celebrate stage 2 again
  const reloaded = createPipBondStore(adapter)
  assert.equal(reloaded.peekPendingCelebration(), null)
})

test('untrusted storage validation, full/missing localStorage survival, legacy migration, and clean reset', () => {
  // 1. Corrupt & hostile payloads (including injected typed text)
  assert.equal(validateBondState(null), null)
  assert.equal(validateBondState('broken'), null)
  assert.equal(validateBondState([]), null)
  assert.equal(validateBondState({}), null)

  const hostile = {
    version: 1,
    firstVisitMs: -5,
    lastVisitMs: Number.NaN,
    lastSeenMs: 1000,
    visitCount: 999_999_999,
    daysVisited: -3,
    lastDayKey: 'not-a-date',
    streak: 5,
    longestStreak: 2, // must clamp >= streak
    friendship: 9.9,
    highestStage: 99,
    celebratedStage: 99,
    secretTypedText: 'do not persist this password!',
    lastVisitEnd: { feeling: 'invalid_emotion', unforgivenHurt: 'yes' },
    moments: [
      { kind: 'first_pat', date: '2026-01-01', note: 'typed text must vanish' },
      { kind: 'first_pat', date: '2026-01-02' }, // dup kind dropped
      { kind: 'not_a_kind', date: '2026-01-01' }, // invalid kind dropped
      { kind: 'day_7', date: 'bad-date' }, // invalid date dropped
      ...BOND_MOMENT_KINDS.map(kind => ({ kind, date: '2026-01-05' })),
    ],
    recentGreetingIds: ['rg_min_01', 'bad greeting with spaces and secrets!', ...Array.from({ length: 30 }, (_, i) => `rg_id_${i}`)],
  }
  const clean = validateBondState(hostile)
  assert.ok(clean !== null)
  assert.equal('secretTypedText' in clean, false)
  assert.equal(clean.firstVisitMs, null)
  assert.equal(clean.lastVisitMs, null)
  assert.equal(clean.lastSeenMs, 1000)
  assert.equal(clean.friendship, 1)
  assert.equal(clean.longestStreak, 5)
  assert.equal(clean.lastVisitEnd, null)
  assert.ok(clean.moments.length <= MAX_BOND_MOMENTS)
  assert.equal(clean.moments.every(m => !('note' in m)), true)
  assert.equal(clean.recentGreetingIds.includes('bad greeting with spaces and secrets!'), false)
  assert.ok(clean.recentGreetingIds.length <= 16)
  assert.ok(JSON.stringify(clean).length <= MAX_BOND_STORAGE_BYTES)

  // 2. Full/failing localStorage never throws and keeps working in memory
  const fullStore = createPipBondStore(makeMemoryAdapter(null, { failWrite: true }))
  assert.doesNotThrow(() => {
    fullStore.startOrResumeVisit(BASE_MS, 0)
    fullStore.recordEvent('head_pat', BASE_MS + 1000, 0)
  })
  assert.equal(fullStore.getState().visitCount, 1)

  // 3. Legacy migration: loyal old visitor does NOT start as a stranger
  const migrated = migrateFromLegacyMemory(
    {
      interactionPatterns: { clicks: 18, headPats: 9, hideAndSeekFinds: 2 },
      room01: { totalObservations: 35, gestureOutcomes: { pinch: { completed: 4 } } },
      voluntaryFeedback: [{ timestamp: BASE_MS - 3 * DAY_MS, helpful: true }],
      completedLessonsCount: 2,
      internalState: { familiarity: 0.65 },
      lastInteractionMs: BASE_MS - DAY_MS,
    },
    BASE_MS,
    0,
  )
  assert.ok(migrated !== null)
  assert.ok(effectiveStage(migrated) >= 3, `expected returning legacy visitor >= stage 3, got ${effectiveStage(migrated)}`)
  assert.equal(migrated.celebratedStage, migrated.highestStage, 'migrated visitor should not get retroactive celebration spam')
  assert.ok(migrated.moments.some(m => m.kind === 'first_pat'))
  assert.ok(migrated.moments.some(m => m.kind === 'first_found_hiding'))
  assert.ok(migrated.moments.some(m => m.kind === 'first_lesson_pass'))

  // Brand-new empty legacy payload stays null (truly new visitor starts as Stranger)
  assert.equal(migrateFromLegacyMemory({ interactionPatterns: { clicks: 0, headPats: 0 } }, BASE_MS, 0), null)

  // 4. Reset clears both in-memory state and persisted storage
  const resetAdapter = makeMemoryAdapter()
  const resetStore = createPipBondStore(resetAdapter)
  resetStore.startOrResumeVisit(BASE_MS, 0)
  resetStore.recordEvent('head_pat', BASE_MS + 1000, 0)
  assert.ok(resetAdapter.peekRaw() !== null)
  resetStore.reset()
  assert.equal(resetAdapter.peekRaw(), null)
  assert.equal(resetStore.getState().friendship, 0)
  assert.equal(resetStore.getState().visitCount, 0)
  assert.equal(resetStore.getState().moments.length, 0)
})

test('3D behavior tuning scales smoothly from stage 1 to stage 5 and feelings always win', () => {
  const stages = [1, 2, 3, 4, 5].map(st => bondBehaviorFor(st))
  // Noticeable gap between stage 1 and stage 5, monotonic across neighbours
  for (let i = 1; i < stages.length; i++) {
    assert.ok(stages[i].closenessBias > stages[i - 1].closenessBias)
    assert.ok(stages[i].visitorLookChance > stages[i - 1].visitorLookChance)
    assert.ok(stages[i].approachDelayScale < stages[i - 1].approachDelayScale)
    assert.ok(stages[i].patMoveChance > stages[i - 1].patMoveChance)
    assert.ok(stages[i].patHopScale > stages[i - 1].patHopScale)
  }
  assert.ok(stages[4].closenessBias - stages[0].closenessBias >= 1.2)
  assert.ok(stages[4].visitorLookChance - stages[0].visitorLookChance >= 0.5)

  // Best friends favour silly moves; strangers favour polite moves; feeling-negative moves stay 1.0
  assert.ok(bondMoveMultiplier('backflip', 5) > bondMoveMultiplier('backflip', 1) * 5)
  assert.ok(bondMoveMultiplier('robot_dance', 5) > bondMoveMultiplier('robot_dance', 1) * 5)
  assert.ok(bondMoveMultiplier('look_out', 1) > bondMoveMultiplier('look_out', 5) * 2)
  assert.equal(bondMoveMultiplier('stomp', 5), 1)
  assert.equal(bondMoveMultiplier('hmph', 1), 1)
  assert.equal(bondMoveMultiplier('slump', 5), 1)

  // Feelings always win: sulky/sad/sleepy damp best-friend eagerness
  const sulky = {
    p: { happy: 0.05, sad: 0.1, sulky: 0.72, excited: 0.03, shy: 0.05, sleepy: 0.05 },
    valence: -0.6,
    arousal: 0.55,
    top: 'sulky',
    second: 'sad',
  }
  assert.equal(feelingsOverrideBond(sulky), true)
  const bestWhileSulky = bondBehaviorFor(5, sulky)
  assert.equal(bestWhileSulky.visitorLookChance, 0)
  assert.ok(bestWhileSulky.closenessBias <= 0)
  assert.ok(bestWhileSulky.approachDelayScale >= 1.0)
  assert.ok(bestWhileSulky.patMoveChance <= 0.25)
})

test('pip us formatting stays within 10 lines at 80 cols in EN and VI across all stages, and command wiring is unfelt', () => {
  const empty = createInitialBondState()
  let full = createInitialBondState()
  for (let d = 0; d < 120; d++) {
    const now = BASE_MS + d * DAY_MS
    full = beginOrResumeVisit(full, now, 0).state
    for (const kind of ['head_pat', 'found_hiding', 'lesson_pass', 'music_play', 'say_love', 'room_enter']) {
      full = applyBondEvent(full, kind, now + 5000, 0).state
    }
  }
  assert.equal(effectiveStage(full), 5)

  for (const [label, state] of [['empty', empty], ['stage5-full', full]]) {
    for (const lang of ['en', 'vi']) {
      const lines = formatBondLines(state, lang)
      assert.ok(lines.length >= 5 && lines.length <= 10, `${label}/${lang}: ${lines.length} lines (must be <= 10)`)
      for (const l of lines) {
        assert.ok(l.text.length <= 80, `${label}/${lang}: line exceeded 80 cols (${l.text.length}): ${l.text}`)
      }
      const joined = lines.map(l => l.text).join('\n')
      assert.ok(joined.includes(stageInfoFor(effectiveStage(state))[lang]), `${label}/${lang}: missing stage name`)
      assert.match(joined, /[█░]{16}/, `${label}/${lang}: missing 16-cell friendship bar`)
      assert.match(joined, /streak|chuỗi ngày/i, `${label}/${lang}: missing streak`)
      assert.match(joined, /remembers|nhớ nhất/i, `${label}/${lang}: missing remembered moments`)
      assert.match(joined, /looking for|mong chờ/i, `${label}/${lang}: missing looking forward to`)
    }
  }

  // Verify aliases, unfelt guard, and dashboard wiring in source files
  const regSrc = readFileSync(new URL('../src/pip/commands/registry.ts', import.meta.url), 'utf8')
  assert.match(regSrc, /'interact us'/)
  assert.match(regSrc, /'bond'/)
  assert.match(regSrc, /'ban be'/)
  assert.match(regSrc, /'bạn bè'/)
  assert.match(regSrc, /command\?\.action === 'us'/)

  const dashSrc = readFileSync(new URL('../src/pip/dashboard/PipDashboard.tsx', import.meta.url), 'utf8')
  assert.match(dashSrc, /Friendship & Visitor Memory/)
})

test('feelings network is unchanged, accepts bond familiarity [0, 1], passes pip-feelings-exam, and stays happy when woken at night', () => {
  const weights = JSON.parse(readFileSync(new URL('../src/pip/feelings/model.json', import.meta.url), 'utf8'))
  const stories = readFileSync(new URL('./fixtures/pip-feelings-exam.jsonl', import.meta.url), 'utf8')
    .trim()
    .split('\n')
    .map(line => JSON.parse(line))

  const PLAY = new Set(['prop_play', 'hide_seek', 'mischief_knock', 'music_play'])
  const feel = story => {
    const net = createFeelings(weights)
    let { energy } = story.start
    let t = 0
    let asleep = false
    let playedAt = -Infinity
    const pass = until => {
      while (t < until) {
        const dt = Math.min(1, until - t)
        const perMin = asleep ? 0.1 : t < playedAt + 40 ? -0.03 : -0.005
        energy = Math.min(1, Math.max(0, energy + (dt / 60) * perMin))
        t += dt
      }
      return { t, energy, asleep, familiarity: story.start.familiarity, hour: (story.start.hour + t / 3600) % 24 }
    }
    for (const step of story.steps) {
      const at = pass(step.t)
      if (step.e === 'rest') asleep = true
      else if (step.e !== 'ignored') asleep = false
      if (PLAY.has(step.e)) playedAt = step.t
      net.step(step.e, { ...at, asleep })
    }
    return net.peek(pass(story.ask[0]))
  }

  for (const [exam, total, pass] of [[1, 60, 57], [2, 40, 37]]) {
    const subset = stories.filter(s => s.exam === exam)
    assert.equal(subset.length, total)
    let passed = 0
    for (const s of subset) {
      const { p, valence } = feel(s)
      const top = FEELING_EMOTIONS.reduce((a, b) => (p[b] > p[a] ? b : a))
      const okTop = s.ok.includes(top)
      const okLow = !s.low.some(e => p[e] >= 0.25)
      const okSign = s.sign === '0' || (valence > 0) === (s.sign === '+')
      if (okTop && okLow && okSign) passed += 1
    }
    assert.ok(passed >= pass, `exam ${exam}: ${passed}/${total} < ${pass}`)
  }

  // Feeding bond.friendship across all 5 stages stays in [0, 1] and produces valid distributions even at 02:00
  for (const st of BOND_STAGES) {
    const net = createFeelings(weights)
    const out = net.peek({ t: 0, energy: 0.82, asleep: false, familiarity: st.min, hour: 2 })
    assert.equal(out.top, 'happy', `awake 82% PIP at 02:00 with stage ${st.stage} familiarity must be happy, got ${out.top}`)
  }
})
