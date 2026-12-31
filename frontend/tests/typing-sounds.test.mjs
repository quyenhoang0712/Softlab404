import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `
      export { SWITCHES, setSwitch, playKey } from './src/typing/index'
      export { SWITCH_FILES } from './src/typing/switches'
      export { resetSoundsForTest } from './src/typing/sounds'
    `,
    resolveDir: process.cwd(),
    sourcefile: 'typing-sounds-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
})

function installFakeAudio(t, fetchImpl) {
  const createdContexts = []
  const played = []
  const fetched = []
  let resumeCalls = 0

  class FakeAudioContext {
    constructor() {
      this.state = 'running'
      this.destination = { kind: 'destination' }
      this.gains = []
      this.decoded = []
      createdContexts.push(this)
    }
    createGain() {
      const node = {
        gain: { value: 1 },
        connectedTo: null,
        connect(dest) { this.connectedTo = dest },
      }
      this.gains.push(node)
      return node
    }
    async decodeAudioData(buf) {
      const label = new TextDecoder().decode(buf)
      const decoded = { label }
      this.decoded.push(decoded)
      return decoded
    }
    createBufferSource() {
      const src = {
        buffer: null,
        connectedTo: null,
        connect(dest) { this.connectedTo = dest },
        start(when) { played.push({ label: this.buffer?.label, when, connectedTo: this.connectedTo }) },
      }
      return src
    }
    async resume() {
      resumeCalls += 1
      this.state = 'running'
    }
  }

  const prevAudio = globalThis.AudioContext
  const prevFetch = globalThis.fetch
  globalThis.AudioContext = FakeAudioContext
  globalThis.fetch = async (url) => {
    fetched.push(url)
    if (fetchImpl) return fetchImpl(url)
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'audio/mpeg' },
      arrayBuffer: async () => new TextEncoder().encode(url).buffer,
    }
  }

  t.after(() => {
    if (prevAudio === undefined) delete globalThis.AudioContext
    else globalThis.AudioContext = prevAudio
    if (prevFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = prevFetch
  })

  return {
    createdContexts,
    played,
    fetched,
    get resumeCalls() { return resumeCalls },
  }
}

test('importing the engine has no side effects: no AudioContext, no fetch', async (t) => {
  const env = installFakeAudio(t)
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}#import-check`
  )
  assert.equal(env.createdContexts.length, 0)
  assert.equal(env.fetched.length, 0)
  assert.equal(mod.SWITCHES.length, 13)
})

const mod = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)
const { SWITCHES, SWITCH_FILES, setSwitch, playKey, resetSoundsForTest } = mod

test('SWITCHES lists all 13 switches with real names, feels, and #rrggbb colours', () => {
  const expectedNames = {
    alpaca: 'Alpaca',
    blackink: 'Gateron Black Ink',
    bluealps: 'Alps SKCM Blue',
    boxnavy: 'Kailh Box Navy',
    buckling: 'Buckling Spring',
    cream: 'NovelKeys Cream',
    holypanda: 'Holy Panda',
    mxblack: 'Cherry MX Black',
    mxblue: 'Cherry MX Blue',
    mxbrown: 'Cherry MX Brown',
    redink: 'Gateron Red Ink',
    topre: 'Topre',
    turquoise: 'Turquoise Tealios',
  }
  assert.equal(SWITCHES.length, 13)
  for (const sw of SWITCHES) {
    assert.equal(sw.name, expectedNames[sw.id])
    assert.ok(['linear', 'tactile', 'clicky'].includes(sw.feel), sw.id)
    assert.match(sw.stem, /^#[0-9a-f]{6}$/i, `${sw.id} stem`)
    assert.match(sw.top, /^#[0-9a-f]{6}$/i, `${sw.id} top`)
    assert.match(sw.bottom, /^#[0-9a-f]{6}$/i, `${sw.id} bottom`)
  }
})

test('playKey is silent before setSwitch and unknown switch rejects cleanly', async (t) => {
  resetSoundsForTest()
  const env = installFakeAudio(t)

  assert.doesNotThrow(() => playKey('KeyA', 'press'))
  assert.doesNotThrow(() => playKey('Space', 'release'))
  assert.equal(env.played.length, 0)
  assert.equal(env.createdContexts.length, 0)

  await assert.rejects(() => setSwitch('does-not-exist'), /Unknown switch/)
  assert.equal(env.fetched.length, 0)
  assert.equal(env.createdContexts.length, 0)
})

test('setSwitch fetches only the chosen switch, caches it, and maps rows and special keys', async (t) => {
  resetSoundsForTest()
  const env = installFakeAudio(t)

  await setSwitch('alpaca')
  assert.equal(env.createdContexts.length, 1)
  assert.equal(env.createdContexts[0].gains.length, 1)
  assert.ok(env.createdContexts[0].gains[0].gain.value > 0 && env.createdContexts[0].gains[0].gain.value < 1)
  assert.equal(env.fetched.length, 12)
  assert.ok(env.fetched.every((u) => u.startsWith('/sounds/switches/alpaca/')))

  // Second selection uses the in-memory cache without fetching again.
  await setSwitch('alpaca')
  assert.equal(env.fetched.length, 12)

  // Suspended context is resumed on playKey.
  env.createdContexts[0].state = 'suspended'
  playKey('Digit1', 'press')
  assert.equal(env.resumeCalls, 1)

  playKey('KeyQ', 'press')
  playKey('KeyF', 'press')
  playKey('KeyZ', 'press')
  playKey('AltLeft', 'press')
  playKey('UnusualKey', 'press')
  playKey('KeyF', 'release')
  playKey('Backspace', 'press')
  playKey('Backspace', 'release')
  playKey('Enter', 'press')
  playKey('Enter', 'release')
  playKey('Space', 'press')
  playKey('Space', 'release')

  assert.deepEqual(
    env.played.map((p) => p.label),
    [
      '/sounds/switches/alpaca/press/GENERIC_R0.mp3',
      '/sounds/switches/alpaca/press/GENERIC_R1.mp3',
      '/sounds/switches/alpaca/press/GENERIC_R2.mp3',
      '/sounds/switches/alpaca/press/GENERIC_R3.mp3',
      '/sounds/switches/alpaca/press/GENERIC_R4.mp3',
      '/sounds/switches/alpaca/press/GENERIC_R4.mp3',
      '/sounds/switches/alpaca/release/GENERIC.mp3',
      '/sounds/switches/alpaca/press/BACKSPACE.mp3',
      '/sounds/switches/alpaca/release/BACKSPACE.mp3',
      '/sounds/switches/alpaca/press/ENTER.mp3',
      '/sounds/switches/alpaca/release/ENTER.mp3',
      '/sounds/switches/alpaca/press/SPACE.mp3',
      '/sounds/switches/alpaca/release/SPACE.mp3',
    ],
  )
})

test('mxblue fetches only generic files and falls back for Backspace, Enter, and Space', async (t) => {
  resetSoundsForTest()
  const env = installFakeAudio(t)

  await setSwitch('mxblue')
  assert.equal(env.fetched.length, 6)
  assert.ok(env.fetched.every((u) => u.startsWith('/sounds/switches/mxblue/')))
  assert.ok(!env.fetched.some((u) => u.includes('SPACE') || u.includes('ENTER') || u.includes('BACKSPACE')))

  playKey('Backspace', 'press')
  playKey('Backspace', 'release')
  playKey('Enter', 'press')
  playKey('Enter', 'release')
  playKey('Space', 'press')
  playKey('Space', 'release')

  assert.deepEqual(
    env.played.map((p) => p.label),
    [
      '/sounds/switches/mxblue/press/GENERIC_R2.mp3',
      '/sounds/switches/mxblue/release/GENERIC.mp3',
      '/sounds/switches/mxblue/press/GENERIC_R2.mp3',
      '/sounds/switches/mxblue/release/GENERIC.mp3',
      '/sounds/switches/mxblue/press/GENERIC_R4.mp3',
      '/sounds/switches/mxblue/release/GENERIC.mp3',
    ],
  )
})

test('a later setSwitch call wins even when an earlier fetch resolves afterwards', async (t) => {
  resetSoundsForTest()
  const slowResolvers = []
  const env = installFakeAudio(t, (url) => {
    const resp = {
      ok: true,
      status: 200,
      headers: { get: () => 'audio/mpeg' },
      arrayBuffer: async () => new TextEncoder().encode(url).buffer,
    }
    if (url.includes('/alpaca/')) {
      return new Promise((resolve) => slowResolvers.push(() => resolve(resp)))
    }
    return Promise.resolve(resp)
  })

  const first = setSwitch('alpaca')
  const second = setSwitch('cream')
  await second

  // Now finish the earlier slower switch.
  for (const done of slowResolvers) done()
  await first

  playKey('KeyA', 'press')
  assert.equal(env.played[0].label, '/sounds/switches/cream/press/GENERIC_R2.mp3')
})

test('a failed fetch rejects and can be retried later', async (t) => {
  resetSoundsForTest()
  let shouldFail = true
  const env = installFakeAudio(t, (url) => {
    if (shouldFail) {
      return Promise.resolve({ ok: false, status: 503, headers: { get: () => 'text/plain' } })
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => 'audio/mpeg' },
      arrayBuffer: async () => new TextEncoder().encode(url).buffer,
    })
  })

  await assert.rejects(() => setSwitch('topre'), /503/)
  playKey('KeyA', 'press')
  assert.equal(env.played.length, 0)

  shouldFail = false
  await setSwitch('topre')
  playKey('KeyA', 'press')
  assert.equal(env.played[0].label, '/sounds/switches/topre/press/GENERIC_R2.mp3')
})

function looksLikeMp3(buf) {
  if (buf.length < 4) return false
  // ID3v2 header ("ID3") or MPEG frame sync (11 set bits: 0xFF 0xE0..0xFF).
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true
  return false
}

function listFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(full))
    else out.push(full)
  }
  return out
}

test('every listed switch sound file exists in public/sounds/switches, is an mp3, and nothing unlisted is shipped', () => {
  const switchesDir = resolve(process.cwd(), 'public/sounds/switches')
  assert.ok(existsSync(switchesDir), 'missing public/sounds/switches directory')

  const expected = new Set(['LICENSE.md'])
  assert.ok(existsSync(resolve(switchesDir, 'LICENSE.md')), 'missing switches LICENSE.md')

  for (const sw of SWITCHES) {
    const slots = SWITCH_FILES[sw.id]
    assert.ok(slots && slots.length > 0, `no manifest for ${sw.id}`)
    for (const slot of slots) {
      const rel = `${sw.id}/${slot}.mp3`
      expected.add(rel)
      const file = resolve(switchesDir, rel)
      assert.ok(existsSync(file), `missing ${rel}`)
      assert.ok(statSync(file).size > 0, `empty ${rel}`)
      const head = readFileSync(file).subarray(0, 16)
      assert.ok(looksLikeMp3(head), `${rel} does not have an MP3 header`)
    }
  }

  const actual = listFiles(switchesDir).map((f) => relative(switchesDir, f).replaceAll('\\', '/'))
  const unlisted = actual.filter((rel) => !expected.has(rel))
  assert.deepEqual(unlisted, [], `unexpected unlisted files: ${unlisted.join(', ')}`)
})
