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

const codes = text => toStrokes(text).map(({ code, shift }) => (shift ? `+${code}` : code))

test('letters, digits, spaces and line ends each take one key', () => {
  assert.deepEqual(codes('at 10\nz'), ['KeyA', 'KeyT', 'Space', 'Digit1', 'Digit0', 'Enter', 'KeyZ'])
})

test('capitals and the upper signs take Shift', () => {
  assert.deepEqual(codes('Do it?'), ['+KeyD', 'KeyO', 'Space', 'KeyI', 'KeyT', '+Slash'])
  assert.deepEqual(codes(`,.;:'"!-_`), ['Comma', 'Period', 'Semicolon', '+Semicolon', 'Quote', '+Quote', '+Digit1', 'Minus', '+Minus'])
})

test('what a US keyboard cannot type is refused, not skipped', () => {
  assert.throws(() => toStrokes('phở'), /Unsupported/)
})
