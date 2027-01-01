import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/room/seekGame';
      export * from './src/pip/room/seek';
      export { PLAY_COMMANDS, askPip } from './src/pip/app/pipChat';
      export { executePipCommand } from './src/pip/commands/pipCommands';
      export { resolvePipPath, atTerminal } from './src/pip/commands/registry';
      export { PipTutorEngine } from './src/pip/tutor/tutorEngine';
      export { loadIntentModel } from './src/pip/tutor/intentClassifier';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { INTERACTIVE_LIST, INTERACTIVE_REGISTRY } from './src/room3d/lab/interactions';
      export { SEEK_HIDEOUTS } from './src/room3d/lab/seekHideouts';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
      export { PipEmotionEngine } from './src/pip/autonomy/emotionEngine';
      export { PipInternalStateController } from './src/pip/autonomy/internalState';
      export { FEELING_EVENTS } from './src/pip/feelings/feelingsModel';
      export { playPipSeekSound } from './src/pip/ui/pipVoice';
      export { updatePipPresence } from './src/pip/presence';
      export { musicEngine } from './src/room3d/lab/music/musicEngine';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  loader: { '.json': 'json' },
  splitting: false,
})

const mod = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
const {
  SEEK_STORAGE_KEY,
  SEEK_COUNTDOWN_MS,
  SEEK_DURATION_MS,
  SEEK_GIVEAWAY_MS,
  SEEK_MAX_WRONG,
  SEEK_SPOT_IDS,
  SEEK_LINES,
  SEEK_TREND_LINES,
  SEEK_TELL_LINES,
  SEEK_TEMP_LABELS,
  lineText,
  distance3d,
  temperatureFor,
  trendFor,
  countdownStep,
  pickSeekSpot,
  createSeekLinePicker,
  loadSeekStats,
  saveSeekStats,
  createSeekGame,
  attachSeekRoom,
  requestSeekGame,
  reportSeekEvent,
  watchSeekEvent,
  PLAY_COMMANDS,
  askPip,
  executePipCommand,
  resolvePipPath,
  atTerminal,
  PipTutorEngine,
  loadIntentModel,
  createDeskBuddy,
  INTERACTIVE_LIST,
  INTERACTIVE_REGISTRY,
  SEEK_HIDEOUTS,
  map,
  layout,
  PipEmotionEngine,
  PipInternalStateController,
  FEELING_EVENTS,
  playPipSeekSound,
  updatePipPresence,
  musicEngine,
} = mod

const anchorOf = id => INTERACTIVE_REGISTRY[id]?.anchor ?? null

function memoryStorage() {
  const bag = new Map()
  return {
    bag,
    getItem: k => bag.get(k) ?? null,
    setItem: (k, v) => { bag.set(k, v) },
  }
}

function seqRand(values) {
  let i = 0
  return () => values[i++ % values.length]
}

test('PIP hides by 9 clickable things, each with a place of its own, spread out, and a stop to come out at', () => {
  assert.ok(SEEK_SPOT_IDS.length >= 9, `expected >= 9 spots, got ${SEEK_SPOT_IDS.length}`)
  const listIds = new Set(INTERACTIVE_LIST.map(m => m.id))
  for (const id of SEEK_SPOT_IDS) {
    assert.ok(listIds.has(id), `${id} is not in INTERACTIVE_LIST`)
    assert.notEqual(id, 'hidden_archive')
    const [x, y, z] = SEEK_HIDEOUTS[id]
    assert.ok(x > -3.725 && x < 1.075 && z > -2.82 && z < 1.98 && y >= 0, `${id} is outside the room`)
    const stopIdx = map.nearestBuddyStop(INTERACTIVE_REGISTRY[id].anchor)
    assert.ok(stopIdx > 0 && stopIdx < map.buddyStops.length, `${id} got invalid stop ${stopIdx}`)
    // Never behind the bench or the robot arm, where nobody would see it come out.
    assert.doesNotMatch(map.buddyStops[stopIdx].name, /^(glass-board|bench-south|bench-end|aisle-(south|desk|bench|east))$/, id)
  }
  // Spots stay far enough apart across the 3D room.
  for (let i = 0; i < SEEK_SPOT_IDS.length; i++) {
    for (let j = i + 1; j < SEEK_SPOT_IDS.length; j++) {
      const a = SEEK_HIDEOUTS[SEEK_SPOT_IDS[i]]
      const b = SEEK_HIDEOUTS[SEEK_SPOT_IDS[j]]
      const d = distance3d(a, b)
      assert.ok(d >= 0.6, `${SEEK_SPOT_IDS[i]} and ${SEEK_SPOT_IDS[j]} are too close (${d.toFixed(2)} m)`)
    }
  }
  // Never picks the same spot twice running.
  let prev = null
  for (let i = 0; i < 30; i++) {
    const picked = pickSeekSpot(SEEK_SPOT_IDS, prev, () => 0)
    assert.notEqual(picked, prev)
    prev = picked
  }
})

test('countdown, temperature bands, trend hints, 8 s giveaway, found score, 6 wrong guesses and 90 s timeout', () => {
  assert.equal(SEEK_COUNTDOWN_MS, 4_000)
  assert.equal(SEEK_DURATION_MS, 90_000)
  assert.equal(SEEK_GIVEAWAY_MS, 8_000)
  assert.equal(SEEK_MAX_WRONG, 6)

  assert.equal(countdownStep(0), 'intro')
  assert.equal(countdownStep(999), 'intro')
  assert.equal(countdownStep(1_000), 3)
  assert.equal(countdownStep(2_000), 2)
  assert.equal(countdownStep(3_000), 1)
  assert.equal(countdownStep(4_000), null)

  assert.equal(temperatureFor(0.5), 'hot')
  assert.equal(temperatureFor(1.4), 'warm')
  assert.equal(temperatureFor(2.4), 'cold')
  assert.equal(temperatureFor(3.6), 'freezing')

  assert.equal(trendFor(2.0, null), null)
  assert.equal(trendFor(1.2, 2.0), 'warmer')
  assert.equal(trendFor(2.8, 2.0), 'colder')
  assert.equal(trendFor(2.02, 2.0), 'same')

  // Round 1: countdown -> giveaway -> wrong guesses (freezing -> hot warmer -> cold colder) -> found.
  const store = memoryStorage()
  const game = createSeekGame({ anchorOf, rand: seqRand([0]), storage: store })
  const snap = game.start(1_000)
  const firstSpot = snap.spot
  assert.equal(firstSpot, 'electric-guitar')
  assert.equal(snap.phase, 'countdown')
  assert.equal(snap.countdown, 'intro')
  // Guesses during countdown are ignored.
  assert.equal(game.guess('electric-guitar', 1_500).result.kind, 'ignored')

  assert.deepEqual(game.tick(2_000).events, [{ kind: 'countdown', step: 3 }])
  assert.deepEqual(game.tick(3_000).events, [{ kind: 'countdown', step: 2 }])
  assert.deepEqual(game.tick(4_000).events, [{ kind: 'countdown', step: 1 }])
  const readyTick = game.tick(5_000)
  assert.equal(readyTick.snapshot.phase, 'seeking')
  assert.equal(readyTick.events[0].kind, 'seeking')

  // 8 s without a guess: PIP gives itself away.
  assert.equal(game.tick(12_999).events.length, 0)
  const give = game.tick(13_000)
  assert.equal(give.events.length, 1)
  assert.equal(give.events[0].kind, 'giveaway')
  assert.equal(give.events[0].spot, 'electric-guitar')
  assert.equal(give.snapshot.giveawaySeq, 1)

  // Far guess: freezing, no trend on first guess.
  const g1 = game.guess('lab-door', 18_000)
  assert.equal(g1.result.kind, 'wrong')
  assert.equal(g1.result.temp, 'freezing')
  assert.equal(g1.result.trend, null)
  assert.equal(g1.result.guessesLeft, 5)
  // Guess resets the 8 s giveaway timer.
  assert.equal(game.tick(25_500).events.length, 0)

  // Much closer guess: hot + warmer ("nóng hơn rồi").
  const g2 = game.guess('porsche-911', 20_000)
  assert.equal(g2.result.kind, 'wrong')
  assert.equal(g2.result.temp, 'hot')
  assert.equal(g2.result.trend, 'warmer')
  assert.match(g2.result.line[0].toLowerCase(), /nóng hơn rồi/)
  assert.match(g2.result.line[1].toLowerCase(), /warmer/)

  // Further away again: cold + colder ("lạnh hơn rồi").
  const g3 = game.guess('multimeter', 21_000)
  assert.equal(g3.result.kind, 'wrong')
  assert.equal(g3.result.temp, 'cold')
  assert.equal(g3.result.trend, 'colder')
  assert.match(g3.result.line[0].toLowerCase(), /lạnh hơn rồi/)
  assert.match(g3.result.line[1].toLowerCase(), /colder/)

  // Found on the 4th guess -> saved best = 4.
  const found = game.guess('electric-guitar', 22_000)
  assert.equal(found.result.kind, 'found')
  assert.equal(found.result.guesses, 4)
  assert.equal(found.result.fast, false)
  assert.equal(found.result.isNewBest, true)
  assert.equal(loadSeekStats(store).bestGuesses, 4)
  assert.equal(loadSeekStats(store).wins, 1)

  // Round 2: never the same place twice running; found on 1st guess -> fast = true, new best = 1.
  const r2 = game.start(30_000)
  assert.notEqual(r2.spot, firstSpot)
  game.tick(34_000)
  const fastFound = game.guess(r2.spot, 35_000)
  assert.equal(fastFound.result.kind, 'found')
  assert.equal(fastFound.result.guesses, 1)
  assert.equal(fastFound.result.fast, true)
  assert.equal(fastFound.result.isNewBest, true)
  assert.equal(loadSeekStats(store).bestGuesses, 1)

  // Round 3: 6 wrong guesses -> PIP wins.
  const r3 = game.start(50_000)
  game.tick(54_000)
  const wrongId = SEEK_SPOT_IDS.find(id => id !== r3.spot)
  for (let i = 0; i < 5; i++) {
    assert.equal(game.guess(wrongId, 55_000 + i * 500).result.kind, 'wrong')
  }
  const sixth = game.guess(wrongId, 58_000)
  assert.equal(sixth.result.kind, 'lost')
  assert.equal(sixth.result.reason, 'guesses')
  assert.equal(sixth.snapshot.phase, 'lost')
  assert.equal(loadSeekStats(store).losses, 1)

  // Round 4: 90 s timeout -> PIP wins.
  const r4 = game.start(100_000)
  game.tick(104_000)
  assert.equal(game.tick(193_999).snapshot.phase, 'seeking')
  const timedOut = game.tick(194_000)
  assert.equal(timedOut.snapshot.phase, 'lost')
  assert.equal(timedOut.events[0].kind, 'lost')
  assert.equal(timedOut.events[0].reason, 'timeout')
  assert.equal(timedOut.events[0].spot, r4.spot)
  assert.equal(loadSeekStats(store).losses, 2)

  // Stopping early returns cleanly to idle.
  game.start(200_000)
  const stopped = game.stop(true)
  assert.equal(stopped.wasActive, true)
  assert.equal(stopped.snapshot.phase, 'idle')
  assert.ok(stopped.line)
})

test('nobody finds it: from the third giveaway on PIP says what it hides by, in a line that fits', () => {
  const nameOf = id => [INTERACTIVE_REGISTRY[id].name.vi, INTERACTIVE_REGISTRY[id].name.en]
  const game = createSeekGame({ anchorOf, nameOf, rand: seqRand([0]), storage: memoryStorage() })
  const { spot } = game.start(0)
  game.tick(4_000)
  const said = [1, 2, 3, 4].map(n => game.tick(4_000 + n * SEEK_GIVEAWAY_MS).events[0].line)
  assert.deepEqual(said.map(line => line[0].includes(nameOf(spot)[0])), [false, false, true, true])
  assert.deepEqual(said.map(line => line[1].includes(nameOf(spot)[1])), [false, false, true, true])
  assert.ok(SEEK_TELL_LINES.length >= 4)
  for (const id of SEEK_SPOT_IDS) for (const line of SEEK_TELL_LINES) for (const i of [0, 1]) {
    const text = line[i].replace('{x}', nameOf(id)[i])
    assert.ok(text.length <= 80, `${text.length}: ${text}`)
  }
})

test('storage key softlab.pip.seek.v1 tolerates missing, throwing and corrupt storage', () => {
  assert.equal(SEEK_STORAGE_KEY, 'softlab.pip.seek.v1')
  assert.deepEqual(loadSeekStats(null), { bestGuesses: null, wins: 0, losses: 0 })
  assert.equal(saveSeekStats({ bestGuesses: 2, wins: 1, losses: 0 }, null), false)

  const throwing = {
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('QuotaExceededError') },
  }
  assert.deepEqual(loadSeekStats(throwing), { bestGuesses: null, wins: 0, losses: 0 })
  assert.equal(saveSeekStats({ bestGuesses: 2, wins: 1, losses: 0 }, throwing), false)

  const badSamples = ['{broken', '[]', '"text"', '{"bestGuesses":0,"wins":-1}', '{"bestGuesses":99,"wins":1.5}', '{"bestGuesses":"2"}']
  for (const raw of badSamples) {
    const res = loadSeekStats({ getItem: () => raw, setItem: () => {} })
    assert.equal(res.bestGuesses, null, raw)
    assert.equal(res.wins, 0, raw)
    assert.equal(res.losses, 0, raw)
  }

  const good = memoryStorage()
  assert.equal(saveSeekStats({ bestGuesses: 3, wins: 2, losses: 1 }, good), true)
  assert.deepEqual(loadSeekStats(good), { bestGuesses: 3, wins: 2, losses: 1 })
})

test('every PIP line is [vi, en], <= 80 chars, >= 4 variants, no emoji, uses tui, and never repeats twice running', () => {
  const emoji = /\p{Extended_Pictographic}/u
  const rude = /(?<![\p{L}\p{N}])(?:ngu|đần|stupid|idiot|dumb|hate you|ghét bạn)(?![\p{L}\p{N}])/iu

  for (const [kind, pool] of Object.entries(SEEK_LINES)) {
    assert.ok(pool.length >= 4, `${kind} has fewer than 4 variants`)
    const viSeen = new Set()
    const enSeen = new Set()
    for (const [vi, en] of pool) {
      assert.ok(vi.length > 0 && vi.length <= 80, `${kind} vi (${vi.length}): ${vi}`)
      assert.ok(en.length > 0 && en.length <= 80, `${kind} en (${en.length}): ${en}`)
      assert.notEqual(vi, en, `${kind}: vi === en`)
      assert.equal(emoji.test(vi) || emoji.test(en), false, `${kind} contains emoji`)
      assert.equal(rude.test(`${vi} ${en}`), false, `${kind} hit rude term`)
      assert.equal(/(?<![\p{L}\p{N}])tôi(?![\p{L}\p{N}])/iu.test(vi), false, `${kind} must use tui: ${vi}`)
      assert.ok(!viSeen.has(vi), `duplicate vi in ${kind}: ${vi}`)
      assert.ok(!enSeen.has(en), `duplicate en in ${kind}: ${en}`)
      viSeen.add(vi)
      enSeen.add(en)
    }
  }

  for (const [trend, pool] of Object.entries(SEEK_TREND_LINES)) {
    assert.ok(pool.length >= 4, `trend ${trend} has fewer than 4 variants`)
    for (const [vi, en] of pool) {
      assert.ok(vi.length > 0 && vi.length <= 80)
      assert.ok(en.length > 0 && en.length <= 80)
      assert.equal(emoji.test(vi) || emoji.test(en), false)
    }
  }

  // Every temp + trend combination stays <= 80 chars in both languages.
  for (const temp of ['freezing', 'cold', 'warm', 'hot']) {
    assert.ok(SEEK_TEMP_LABELS[temp].vi && SEEK_TEMP_LABELS[temp].en)
    for (const [bVi, bEn] of SEEK_LINES[temp]) {
      for (const trend of ['warmer', 'colder']) {
        for (const [tVi, tEn] of SEEK_TREND_LINES[trend]) {
          assert.ok(`${bVi} ${tVi}`.length <= 80, `combined vi > 80: ${bVi} ${tVi}`)
          assert.ok(`${bEn} ${tEn}`.length <= 80, `combined en > 80: ${bEn} ${tEn}`)
        }
      }
    }
  }

  // Never picks the same line twice in a row.
  const picker = createSeekLinePicker(() => 0)
  for (const kind of Object.keys(SEEK_LINES)) {
    let prev = null
    for (let i = 0; i < 12; i++) {
      const next = picker.pick(kind)
      assert.notEqual(lineText(next, 'vi'), prev ? lineText(prev, 'vi') : null, `${kind} repeated`)
      prev = next
    }
  }
})

test('command routing, natural language requests, and pip hide / "trốn đi" preservation', async () => {
  assert.ok(PLAY_COMMANDS.some(one => one.run === 'seek'))
  assert.equal(atTerminal('pip seek'), 'join lab')
  assert.equal(atTerminal('pip hide'), 'pip hide')

  for (const words of [['seek'], ['tron', 'tim'], ['trốn', 'tìm'], ['hide', 'and', 'seek']]) {
    assert.equal(resolvePipPath(words)?.command.action, 'seek', words.join(' '))
  }
  assert.equal(resolvePipPath(['hide'])?.command.action, 'hide')

  await loadIntentModel()
  let hideCalls = 0
  const fakePip = {
    snapshot: { lastFeatureVector: [], lastPrediction: null },
    mood: null,
    muted: false,
    reducedMotion: false,
    currentAnimation: 'idle',
    tutor: new PipTutorEngine(),
    recordSmallTalk: () => null,
    setExpression: () => {},
    showPip: () => {},
    hidePip: () => { hideCalls++ },
    setMuted: () => {},
    playAnimation: () => {},
    proposeSuggestion: () => {},
    moveToAndSpeak: () => {},
    recordTerminalCommand: () => {},
    observeTerminalResult: () => {},
  }

  // At the Terminal: pip seek points to join lab and never starts the game.
  for (const lang of ['vi', 'en']) {
    const out = executePipCommand(['seek'], lang, fakePip, 'terminal')
    assert.equal(out.length, 1)
    assert.match(out[0].text, /join lab/i)
  }

  // Tutor in Terminal understands asking in words and offers pip seek (which atTerminal maps to join lab).
  const tutorAns = new PipTutorEngine().ask('chơi trốn tìm đi', 'vi')
  assert.equal(tutorAns.suggestedCommand, 'pip seek')
  assert.equal(atTerminal(tutorAns.suggestedCommand), 'join lab')

  // Inside the lab: pip seek and natural language requests call startSeek().
  let starts = 0
  const detach = attachSeekRoom({ startSeek: () => { starts++; return true } })
  try {
    assert.equal(requestSeekGame(), true)
    assert.equal(executePipCommand(['seek'], 'vi', fakePip, 'lab')[0].tone, 'sage')
    await askPip('chơi trốn tìm đi', 'vi', () => fakePip)
    await askPip("let's play hide and seek", 'en', () => fakePip)
    assert.equal(starts, 4)

    // pip hide still hides PIP and never starts hide-and-seek.
    await askPip('pip hide', 'vi', () => fakePip)
    assert.equal(hideCalls, 1)
    assert.equal(starts, 4)
  } finally {
    detach()
  }

  // Room unavailable returns muted message gracefully.
  const detachOff = attachSeekRoom({ startSeek: () => false })
  try {
    assert.equal(executePipCommand(['seek'], 'en', fakePip, 'lab')[0].tone, 'muted')
  } finally {
    detachOff()
  }
})

test('hiding, PIP is never out of sight: it keeps still at its place, pops its head up, and comes out at the end', () => {
  const buddy = createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed: 19,
  })
  buddy.update(0)
  const place = SEEK_HIDEOUTS['robot-arm']
  const where = () => buddy.object.position.toArray().map(n => +n.toFixed(3))
  buddy.setSeekHidden(true, place)
  assert.equal(buddy.isSeekHidden(), true)
  assert.equal(buddy.object.visible, true)
  assert.deepEqual(where(), [...place])
  // The pointer on it, or a while gone by, and it has not moved.
  buddy.react('hover', 1)
  buddy.attend(1)
  for (let t = 1; t < 20; t += 0.25) assert.equal(buddy.update(t), false)
  assert.deepEqual(where(), [...place])

  // It gives itself away: up, and down to where it was.
  buddy.peekOut(20)
  let highest = 0
  for (let t = 20; t < 22; t += 0.05) {
    buddy.update(t)
    highest = Math.max(highest, buddy.object.position.y - place[1])
  }
  assert.ok(highest > 0.05 && highest < 0.1, `popped up ${highest.toFixed(3)} m`)
  assert.deepEqual(where(), [...place])

  const stop = map.nearestBuddyStop(INTERACTIVE_REGISTRY.whiteboard.anchor)
  assert.equal(buddy.popOutAt(stop, 23), true)
  assert.equal(buddy.isSeekHidden(), false)
  assert.equal(buddy.standingAt(), stop)
  assert.equal(buddy.update(23.1), true, 'PIP should be hopping after popping out')

  // Called off: back at a stop it can walk from.
  buddy.setSeekHidden(true, place)
  buddy.setSeekHidden(false)
  assert.equal(buddy.object.visible, true)
  const back = buddy.standingAt()
  assert.notEqual(back, null)
  assert.deepEqual(where(), map.buddyStops[back].at.map(n => +n.toFixed(3)))
})

test('seek events channel, feelings recording, silent-when-muted sound, and normal click preservation when idle', () => {
  // Feelings model keeps its 41 fixed events; found_hiding & prop_play/hide_seek work through PipEmotionEngine.
  assert.equal(FEELING_EVENTS.length, 41)
  const t0 = 1_700_000_000_000
  const emotion = new PipEmotionEngine(t0, { hourOf: () => 14 })
  const internal = new PipInternalStateController({ energy: 0.85, familiarity: 0.4 })
  emotion.recordActivity({ kind: 'room_enter', nowMs: t0 }, internal.getState())
  const started = emotion.recordActivity({ kind: 'hide_seek', nowMs: t0 + 2_000 }, internal.onInteraction('click'))
  assert.ok(started.feelings)
  const foundFast = emotion.recordActivity({ kind: 'found_hiding', detail: 'bookshelf', nowMs: t0 + 8_000 }, internal.onInteraction('head_pat'))
  assert.ok(foundFast.feelings.p.shy > 0.1 || foundFast.feelings.p.happy > 0.2)
  const won = emotion.recordActivity({ kind: 'prop_play', detail: 'seek_win_guesses', nowMs: t0 + 18_000 }, internal.onInteraction('gesture_ok'))
  assert.ok(won.feelings.p.happy + won.feelings.p.excited > 0.5)

  // Event bridge delivers events cleanly and cleans up on unsubscribe.
  const seen = []
  const unsub = watchSeekEvent(ev => seen.push(ev.kind))
  reportSeekEvent({ kind: 'started' })
  reportSeekEvent({ kind: 'found', spot: 'bookshelf', guesses: 2, fast: true })
  unsub()
  reportSeekEvent({ kind: 'stopped' })
  assert.deepEqual(seen, ['started', 'found'])

  // Seek sound is silent when room sound or PIP is muted.
  musicEngine.setMuted(true)
  assert.equal(playPipSeekSound('giggle'), false)
  musicEngine.setMuted(false)
  updatePipPresence({ muted: true })
  assert.equal(playPipSeekSound('hot'), false)
  updatePipPresence({ muted: false })

  // Normal clicks still open popups when no game is on (only intercepted during countdown/seeking).
  const visionRoomSrc = readFileSync(new URL('../src/room3d/lab/VisionRoom.tsx', import.meta.url), 'utf8')
  assert.match(visionRoomSrc, /if \(currentSeek === 'countdown'\) return/)
  assert.match(visionRoomSrc, /if \(currentSeek === 'seeking'\) \{[\s\S]*?return\s*\}/)
  assert.match(visionRoomSrc, /showObject\(id\)/)
})
