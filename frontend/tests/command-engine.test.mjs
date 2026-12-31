import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: { contents: `
    export * from './src/shared/config/commandNames'
    export * from './src/shared/config/publicControls'
    export * from './src/web/terminal/commands'
    export * from './src/web/terminal/parser'
    export * from './src/web/terminal/resolver'
    export * from './src/web/terminal/keyboard'
    export * from './src/web/terminal/useCommandHistory'
    export * from './src/pip/tutor/knowledgeBase'
  `, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm',
})
const { commandRegistry, parseCommand, resolveCommand, runTerminalCommand, suggestCommands, readHistory, nextOption, getCommandKnowledge, refreshPublicControls, getServiceHealth } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('parser preserves quoted arguments, case, literal flags and unterminated quote errors', () => {
  assert.deepEqual(parseCommand('  PIP  ask "Hello World" --HELP -- --test'), {
    tokens: ['PIP', 'ask', 'Hello World', '--test'], flags: ['--help'], unclosedQuote: false,
  })
  assert.equal(runTerminalCommand('pip ask "unfinished').lines[0].tone, 'error')
  assert.equal(runTerminalCommand('room JOIN --help').kind, 'output')
  assert.equal(runTerminalCommand('api ping --external').lines[0].tone, 'error')
  assert.equal(runTerminalCommand('curl https://example.com').lines[0].tone, 'error')
})

test('every registered route and alias resolves uniquely, ignoring command case', () => {
  const seen = new Set()
  for (const entry of commandRegistry) for (const path of [entry.path, ...entry.aliases]) {
    assert.ok(!seen.has(path), path)
    seen.add(path)
    assert.equal(resolveCommand([...path.toUpperCase().split(' '), 'argument']).entry, entry)
  }
  assert.equal(runTerminalCommand(' ROOM  JOIN  01 ').roomId, 'node_01')
  assert.equal(runTerminalCommand('room join 02').lines[0].tone, 'amber')
  assert.equal(runTerminalCommand('room exit', 'en', true).kind, 'back')
  assert.equal(runTerminalCommand('cls').kind, 'clear')
  // header + the 8 front commands + footer.
  assert.equal(runTerminalCommand('help').lines.length, 10)
  assert.match(runTerminalCommand('help network', 'vi').lines[0].text, /api status/)
  assert.equal(getCommandKnowledge('room info 01').command, 'room info')
})

test('completion caps matches, ranks transpositions, and confines room and PIP prefixes', () => {
  assert.deepEqual(suggestCommands('s'), ['status', 'sound', 'sound on', 'sound off', 'secret']) // front commands only
  assert.equal(suggestCommands('hlep')[0], 'help')
  // Hidden commands still run but are never offered: 'join lab' is the one taught way in.
  assert.deepEqual(suggestCommands('pip ml '), [])
  assert.deepEqual(suggestCommands('pip '), ['pip help'])
  assert.ok(!suggestCommands('room j').includes('room join'))
  assert.deepEqual(suggestCommands('joi'), ['join lab'])
  assert.equal(suggestCommands('jion lab')[0], 'join lab')
  assert.deepEqual(suggestCommands(''), [])
})

test('arrow keys wrap and handle an empty list', () => {
  assert.equal(nextOption(-1, 4, -1), 3)
  assert.equal(nextOption(3, 4, 1), 0)
  assert.equal(nextOption(0, 4, -1), 3)
  assert.equal(nextOption(-1, 0, 1), -1)
})

test('history tolerates unavailable storage, malformed data and keeps the newest 40', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage)
  let value = '{'
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => value } })
  assert.deepEqual(readHistory(), [])
  value = JSON.stringify([...Array.from({length: 45}, (_, i) => 'command ' + i), null])
  assert.equal(readHistory().length, 40)
  assert.equal(readHistory()[0], 'command 5')
  delete globalThis.localStorage
  assert.deepEqual(readHistory(), [])
})

test('API health requires a verified response and offline commands stay usable', async t => {
  let body = { controls: 'invalid', revision: 9 }
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(body))
  assert.equal(runTerminalCommand('version').kind, 'output')
  assert.equal(fetch.mock.callCount(), 0)
  await refreshPublicControls(true)
  assert.equal(getServiceHealth().api, 'degraded')
  body = { controls: {}, revision: 1 }
  await refreshPublicControls(true)
  assert.equal(getServiceHealth().api, 'online')
  fetch.mock.mockImplementation(async () => { throw new TypeError('offline') })
  await refreshPublicControls(true)
  assert.equal(getServiceHealth().api, 'offline')
  assert.equal(runTerminalCommand('room join 01').roomId, 'node_01')
  assert.equal(runTerminalCommand('pip help').kind, 'output')
  assert.equal(runTerminalCommand('pip status').kind, 'pip')
  assert.equal(fetch.mock.callCount(), 3)
})
