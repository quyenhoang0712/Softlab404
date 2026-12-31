import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `export { toStrokes } from './src/typing/strokes'`,
    resolveDir: process.cwd(),
    sourcefile: 'typing-strokes-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
})
const { toStrokes } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

const codes = (strokes) => strokes.map((s) => (s.shift ? `+${s.code}` : s.code))
const indices = (strokes) => strokes.map((s) => s.index)

test('core Vietnamese examples in Telex and VNI', () => {
  assert.deepEqual(codes(toStrokes('tiếng', 'telex')), [
    'KeyT', 'KeyI', 'KeyE', 'KeyE', 'KeyN', 'KeyG', 'KeyS',
  ])
  assert.deepEqual(indices(toStrokes('tiếng', 'telex')), [0, 1, 2, 2, 3, 4, 2])

  assert.deepEqual(codes(toStrokes('tiếng', 'vni')), [
    'KeyT', 'KeyI', 'KeyE', 'Digit6', 'KeyN', 'KeyG', 'Digit1',
  ])

  assert.deepEqual(codes(toStrokes('đường', 'telex')), [
    'KeyD', 'KeyD', 'KeyU', 'KeyO', 'KeyW', 'KeyN', 'KeyG', 'KeyF',
  ])
  assert.deepEqual(indices(toStrokes('đường', 'telex')), [0, 0, 1, 2, 2, 3, 4, 2])
  assert.deepEqual(toStrokes('đường', 'telex')[4].also, [1])

  assert.deepEqual(codes(toStrokes('đường', 'vni')), [
    'KeyD', 'Digit9', 'KeyU', 'KeyO', 'Digit7', 'KeyN', 'KeyG', 'Digit2',
  ])
  assert.deepEqual(toStrokes('đường', 'vni')[4].also, [1])

  assert.deepEqual(codes(toStrokes('người', 'telex')), [
    'KeyN', 'KeyG', 'KeyU', 'KeyO', 'KeyW', 'KeyI', 'KeyF',
  ])
  assert.deepEqual(codes(toStrokes('người', 'vni')), [
    'KeyN', 'KeyG', 'KeyU', 'KeyO', 'Digit7', 'KeyI', 'Digit2',
  ])

  assert.deepEqual(codes(toStrokes('Việt', 'telex')), [
    '+KeyV', 'KeyI', 'KeyE', 'KeyE', 'KeyT', 'KeyJ',
  ])
  assert.deepEqual(codes(toStrokes('Việt', 'vni')), [
    '+KeyV', 'KeyI', 'KeyE', 'Digit6', 'KeyT', 'Digit5',
  ])
})

test('every Vietnamese letter mark and every tone in Telex and VNI', () => {
  const letters = [
    ['ă', ['KeyA', 'KeyW'], ['KeyA', 'Digit8']],
    ['â', ['KeyA', 'KeyA'], ['KeyA', 'Digit6']],
    ['ê', ['KeyE', 'KeyE'], ['KeyE', 'Digit6']],
    ['ô', ['KeyO', 'KeyO'], ['KeyO', 'Digit6']],
    ['ơ', ['KeyO', 'KeyW'], ['KeyO', 'Digit7']],
    ['ư', ['KeyU', 'KeyW'], ['KeyU', 'Digit7']],
    ['đ', ['KeyD', 'KeyD'], ['KeyD', 'Digit9']],
  ]
  for (const [ch, telexExpected, vniExpected] of letters) {
    assert.deepEqual(codes(toStrokes(ch, 'telex')), telexExpected, `telex ${ch}`)
    assert.deepEqual(codes(toStrokes(ch, 'vni')), vniExpected, `vni ${ch}`)
  }

  const tones = [
    ['á', ['KeyA', 'KeyS'], ['KeyA', 'Digit1']],
    ['à', ['KeyA', 'KeyF'], ['KeyA', 'Digit2']],
    ['ả', ['KeyA', 'KeyR'], ['KeyA', 'Digit3']],
    ['ã', ['KeyA', 'KeyX'], ['KeyA', 'Digit4']],
    ['ạ', ['KeyA', 'KeyJ'], ['KeyA', 'Digit5']],
    ['ắ', ['KeyA', 'KeyW', 'KeyS'], ['KeyA', 'Digit8', 'Digit1']],
    ['ề', ['KeyE', 'KeyE', 'KeyF'], ['KeyE', 'Digit6', 'Digit2']],
    ['ổ', ['KeyO', 'KeyO', 'KeyR'], ['KeyO', 'Digit6', 'Digit3']],
    ['ỡ', ['KeyO', 'KeyW', 'KeyX'], ['KeyO', 'Digit7', 'Digit4']],
    ['ự', ['KeyU', 'KeyW', 'KeyJ'], ['KeyU', 'Digit7', 'Digit5']],
  ]
  for (const [ch, telexExpected, vniExpected] of tones) {
    assert.deepEqual(codes(toStrokes(ch, 'telex')), telexExpected, `telex ${ch}`)
    assert.deepEqual(codes(toStrokes(ch, 'vni')), vniExpected, `vni ${ch}`)
  }
})

test('capitals shift only the base letter, never the letter mark or tone', () => {
  assert.deepEqual(codes(toStrokes('Đ', 'telex')), ['+KeyD', 'KeyD'])
  assert.deepEqual(codes(toStrokes('Đ', 'vni')), ['+KeyD', 'Digit9'])
  assert.deepEqual(codes(toStrokes('Ấ', 'telex')), ['+KeyA', 'KeyA', 'KeyS'])
  assert.deepEqual(codes(toStrokes('Ở', 'vni')), ['+KeyO', 'Digit7', 'Digit3'])
  assert.deepEqual(codes(toStrokes('Ước', 'telex')), [
    '+KeyU', 'KeyO', 'KeyW', 'KeyC', 'KeyS',
  ])
  assert.deepEqual(codes(toStrokes('ĐƯỜNG', 'telex')), [
    '+KeyD', 'KeyD', '+KeyU', '+KeyO', 'KeyW', '+KeyN', '+KeyG', 'KeyF',
  ])
})

test('punctuation, digits, and line breaks end a syllable before emitting their own key', () => {
  assert.deepEqual(codes(toStrokes('tiếng, Việt?\n"10!"', 'telex')), [
    'KeyT', 'KeyI', 'KeyE', 'KeyE', 'KeyN', 'KeyG', 'KeyS',
    'Comma', 'Space',
    '+KeyV', 'KeyI', 'KeyE', 'KeyE', 'KeyT', 'KeyJ',
    '+Slash', 'Enter',
    '+Quote', 'Digit1', 'Digit0', '+Digit1', '+Quote',
  ])
  assert.deepEqual(codes(toStrokes("a:b;c-d'e", 'en')), [
    'KeyA', '+Semicolon', 'KeyB', 'Semicolon', 'KeyC', 'Minus', 'KeyD', 'Quote', 'KeyE',
  ])
})

test('NFD input is normalised to NFC before stroke generation', () => {
  const nfc = 'tiếng đường Việt'
  const nfd = nfc.normalize('NFD')
  assert.notEqual(nfc, nfd)
  assert.deepEqual(toStrokes(nfd, 'telex'), toStrokes(nfc, 'telex'))
  assert.deepEqual(toStrokes(nfd, 'vni'), toStrokes(nfc, 'vni'))
})

test('ươ pair in the middle without tone and with tone', () => {
  const plain = toStrokes('tươi', 'telex')
  assert.deepEqual(codes(plain), ['KeyT', 'KeyU', 'KeyO', 'KeyW', 'KeyI'])
  assert.deepEqual(indices(plain), [0, 1, 2, 2, 3])
  assert.deepEqual(plain[3].also, [1])

  const toned = toStrokes('nước', 'telex')
  assert.deepEqual(codes(toned), ['KeyN', 'KeyU', 'KeyO', 'KeyW', 'KeyC', 'KeyS'])
  assert.deepEqual(indices(toned), [0, 1, 2, 2, 3, 2])
  assert.deepEqual(toned[3].also, [1])

  const tonedVni = toStrokes('rượu', 'vni')
  assert.deepEqual(codes(tonedVni), ['KeyR', 'KeyU', 'KeyO', 'Digit7', 'KeyU', 'Digit5'])
  assert.deepEqual(indices(tonedVni), [0, 1, 2, 2, 3, 2])
  assert.deepEqual(tonedVni[3].also, [1])
})

test('y, uy, and oa syllables place the tone index on the marked vowel', () => {
  assert.deepEqual(codes(toStrokes('ý kỹ', 'telex')), [
    'KeyY', 'KeyS', 'Space', 'KeyK', 'KeyY', 'KeyX',
  ])

  const thuyOld = toStrokes('thủy', 'telex')
  assert.deepEqual(codes(thuyOld), ['KeyT', 'KeyH', 'KeyU', 'KeyY', 'KeyR'])
  assert.equal(thuyOld[4].index, 2)

  const thuyNew = toStrokes('thuý', 'telex')
  assert.deepEqual(codes(thuyNew), ['KeyT', 'KeyH', 'KeyU', 'KeyY', 'KeyS'])
  assert.equal(thuyNew[4].index, 3)

  const hoaOld = toStrokes('hòa', 'vni')
  assert.deepEqual(codes(hoaOld), ['KeyH', 'KeyO', 'KeyA', 'Digit2'])
  assert.equal(hoaOld[3].index, 1)

  const hoaNew = toStrokes('hoà', 'vni')
  assert.deepEqual(codes(hoaNew), ['KeyH', 'KeyO', 'KeyA', 'Digit2'])
  assert.equal(hoaNew[3].index, 2)

  const tuyet = toStrokes('tuyệt', 'telex')
  assert.deepEqual(codes(tuyet), ['KeyT', 'KeyU', 'KeyY', 'KeyE', 'KeyE', 'KeyT', 'KeyJ'])
  assert.equal(tuyet[6].index, 3)
})

test('method en strips Vietnamese diacritics, and English text is literal under every method', () => {
  assert.deepEqual(codes(toStrokes('đường tiếng Việt', 'en')), [
    'KeyD', 'KeyU', 'KeyO', 'KeyN', 'KeyG', 'Space',
    'KeyT', 'KeyI', 'KeyE', 'KeyN', 'KeyG', 'Space',
    '+KeyV', 'KeyI', 'KeyE', 'KeyT',
  ])

  const eng = 'Hello, world? 42!'
  assert.deepEqual(toStrokes(eng, 'telex'), toStrokes(eng, 'en'))
  assert.deepEqual(toStrokes(eng, 'vni'), toStrokes(eng, 'en'))
})
