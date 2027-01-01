import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

const store = new Map()
globalThis.window = {
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
  setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, removeEventListener() {},
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/app/pipChat';
      export { stageAct } from './src/pip/body/pipStage';
      export { resolvePipPath } from './src/pip/commands/registry';
      export { PIP_MOVE_CATALOG } from './src/pip/commands/handlers/companion';
      export { seedLibraryRuntime } from './src/pip/library/libraryRuntime';
      export { setLoadedBookLibrary } from './src/pip/library/libraryLoader';
      export { PipTutorEngine } from './src/pip/tutor/tutorEngine';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { BUDDY_MOVE_IDS } from './src/pip/body/buddyMoves';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.json': 'json' },
})
const app = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

// The books come in through Vite; here, straight from disk.
const files = {}
for (const book of ['ai20k', 'python', 'cv']) {
  for (const file of fs.readdirSync(`src/shared/content/${book}`).filter(f => f.endsWith('.md'))) {
    files[`/src/shared/content/${book}/${file}`] = fs.readFileSync(`src/shared/content/${book}/${file}`, 'utf8')
  }
}
app.setLoadedBookLibrary(app.seedLibraryRuntime(files))

const shown = { visible: true, asleep: false, muted: false, autoMode: true }

function fakePip() {
  const calls = []
  const note = name => (...args) => { calls.push([name, ...args]) }
  return {
    calls,
    snapshot: { lastFeatureVector: [], lastPrediction: null },
    mood: null, muted: false, reducedMotion: false, currentAnimation: 'idle',
    tutor: new app.PipTutorEngine(),
    recordSmallTalk: () => null,
    setExpression: note('setExpression'), showPip: note('showPip'), setMuted: note('setMuted'),
    playAnimation: note('playAnimation'), proposeSuggestion: note('proposeSuggestion'), moveToAndSpeak: note('moveToAndSpeak'),
    recordTerminalCommand: note('record'), observeTerminalResult: note('observe'),
  }
}

test('every command in PIP’s app is a real one, worded in both languages', () => {
  const all = [...app.PLAY_COMMANDS, ...app.BOOK_COMMANDS, ...Object.values(app.STUDY_COMMANDS), ...app.TALK_COMMANDS, ...app.BRAIN_COMMANDS]
  for (const { run, label } of all) assert.ok(app.resolvePipPath(run.split(' ')) && label.vi && label.en, run)
})

test('each switch shows what PIP is set to, and its commands turn it both ways', () => {
  const on = p => app.APP_SWITCHES.map(s => s.on(p))
  assert.deepEqual(on(shown), [true, true, true, true])
  assert.deepEqual(on({ visible: false, asleep: true, muted: true, autoMode: false }), [false, false, false, false])
  for (const { turnOn, turnOff, label } of app.APP_SWITCHES) {
    for (const run of [turnOn, turnOff]) assert.ok(app.resolvePipPath(run.split(' ')), run)
    assert.ok(label.vi && label.en, turnOn)
  }
})

test('a message is a command only when it is one; talk to PIP by name stays talk', () => {
  assert.deepEqual(app.readMessage('pip play twirl'), ['play', 'twirl'])
  assert.deepEqual(app.readMessage('  Pip ask RAG là gì '), ['ask', 'RAG', 'là', 'gì'])
  assert.deepEqual(app.readMessage('pip ơi khỏe không'), ['ask', 'pip', 'ơi', 'khỏe', 'không'])
  assert.deepEqual(app.readMessage('pip'), ['ask', 'pip'])
  assert.deepEqual(app.readMessage('RAG là gì?'), ['ask', 'RAG', 'là', 'gì?'])
})

test('PIP answers in its box, not through the Terminal’s PIP, and a book it proposes becomes a button', async () => {
  const pip = fakePip()
  const rag = await app.askPip('RAG là gì?', 'vi', () => pip)
  assert.match(rag.command, /^pip read (ai20k|python|cv) \d+$/)
  assert.ok(rag.text.length > 40 && !rag.text.includes(rag.command), rag.text)
  assert.ok(!pip.calls.some(([name]) => ['playAnimation', 'proposeSuggestion', 'moveToAndSpeak'].includes(name)))
  assert.deepEqual(pip.calls.filter(([n]) => n === 'record' || n === 'observe').map(c => c[1]), ['pip ask RAG là gì?', 'pip ask RAG là gì?'])
  for (const lang of ['vi', 'en']) {
    for (const question of app.STARTERS[lang]) {
      const reply = await app.askPip(question, lang, () => fakePip())
      assert.ok(reply.text.trim(), question)
    }
  }
})

test('a move asked for in the app is one PIP does on its stage', async () => {
  for (const { id } of app.PIP_MOVE_CATALOG) assert.equal(app.stageAct(id), id)
  assert.deepEqual(await app.askPip('pip play backflip', 'vi', fakePip), { text: 'Coi nè!', command: null, animation: 'backflip', asks: null })
  assert.match((await app.askPip('pip play nosuch', 'vi', fakePip)).text, /không tìm thấy/)
  assert.equal(app.stageAct('greeting'), 'wave')
  assert.equal(app.stageAct('bounce'), 'hop')
  assert.equal(app.stageAct('idle'), null)
})

test('on the bare stage every move has room, and PIP stays on it', () => {
  for (const id of app.BUDDY_MOVE_IDS) {
    const buddy = app.createDeskBuddy({
      stops: [{ name: 'home', zone: 'desk', at: [0, 0, 0], yaw: 0 }], paths: [], surfaceBelow: () => 0, viewYaw: 0, height: 0.22, openHome: true,
    })
    buddy.setRoutine('stay')
    let t = 10
    for (; t < 11; t += 1 / 60) buddy.update(t)
    assert.equal(buddy.perform(id, t), true, id)
    for (const end = t + 20; t < end; t += 1 / 60) {
      buddy.update(t)
      const { x, z } = buddy.object.position
      assert.ok(Math.hypot(x, z) < 0.12, `${id} wandered off`)
    }
    assert.equal(buddy.move(), null, `${id} never ended`)
  }
})
