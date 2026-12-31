import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/shared/transition';`, resolveDir: process.cwd() },
  bundle: true,
  write: false,
  format: 'esm',
})
const { isChunkLoadError, retryNeedsReload, RECONSTRUCTION_TIMELINE_MS } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

test('a failed chunk download is told apart from other room errors, in every browser wording', () => {
  for (const message of [
    'Failed to fetch dynamically imported module: https://softlab404.vercel.app/assets/VisionRoom-x.js',
    'error loading dynamically imported module: https://softlab404.vercel.app/assets/RoomScene-x.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/VisionRoom-x.css',
  ]) assert.equal(isChunkLoadError(message), true, message)
  for (const message of ['WebGL context lost', 'Room failed to load', '', null, undefined]) assert.equal(isChunkLoadError(message), false, String(message))
})

test('Retry imports afresh first; only when the fresh attempt fails too does the next Retry reload', () => {
  const chunk = 'Failed to fetch dynamically imported module: /assets/VisionRoom-x.js'
  assert.equal(retryNeedsReload(0, chunk), false)
  assert.equal(retryNeedsReload(1, chunk), true)
  assert.equal(retryNeedsReload(3, 'WebGL context lost'), false, 'a reload cannot help a WebGL error')
})

test('the code download and the first frame each get their own wait', () => {
  assert.ok(RECONSTRUCTION_TIMELINE_MS.chunkTimeout > RECONSTRUCTION_TIMELINE_MS.sceneTimeout)
  assert.ok(RECONSTRUCTION_TIMELINE_MS.sceneTimeout >= 10000)
})

