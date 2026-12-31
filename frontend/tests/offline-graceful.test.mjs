import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/config/serviceHealth';
      export { workspaceAvailable } from './src/shared/config/publicControls';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  computeBackoffDelayMs,
  detectRuntimeMode,
  classifyFetchFailure,
  workspaceAvailable,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('exponential backoff scales smoothly from 5s to 60s cap and prevents retry storms', () => {
  assert.equal(computeBackoffDelayMs(0), 30_000)
  assert.equal(computeBackoffDelayMs(1), 5_000)
  assert.equal(computeBackoffDelayMs(2), 10_000)
  assert.equal(computeBackoffDelayMs(3), 20_000)
  assert.equal(computeBackoffDelayMs(4), 40_000)
  assert.equal(computeBackoffDelayMs(5), 60_000)
  assert.equal(computeBackoffDelayMs(20), 60_000)
})

test('runtime mode detection distinguishes Lite, Full Local, and Production modes accurately', () => {
  assert.equal(detectRuntimeMode({ VITE_SOFTLAB_MODE: 'lite' }), 'lite')
  assert.equal(detectRuntimeMode({ VITE_SOFTLAB_MODE: 'full_local' }), 'full_local')
  assert.equal(detectRuntimeMode({ PROD: true }), 'production')
  assert.equal(detectRuntimeMode({ PROD: false }), 'full_local')
})

test('fetch failure classifier separates timeout from connection refused', () => {
  const timeoutErr = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
  assert.equal(classifyFetchFailure(timeoutErr), 'timeout')
  assert.equal(classifyFetchFailure(new TypeError('Failed to fetch')), 'connection_refused')
})

test('Room 01 remains accessible in Lite Mode and when API is offline; only locks on explicit backend disable', () => {
  assert.equal(workspaceAvailable({ state: 'lite', controls: {}, revision: -1, health: {} }), true)
  assert.equal(workspaceAvailable({ state: 'error', controls: {}, revision: -1, health: {} }), true)
  assert.equal(workspaceAvailable({ state: 'loading', controls: {}, revision: -1, health: {} }), true)
  assert.equal(workspaceAvailable({ state: 'ready', controls: { node_01: true, maintenance: false }, revision: 1, health: {} }), true)
  assert.equal(workspaceAvailable({ state: 'ready', controls: { node_01: false, maintenance: false }, revision: 1, health: {} }), false)
  assert.equal(workspaceAvailable({ state: 'ready', controls: { node_01: true, maintenance: true }, revision: 1, health: {} }), false)
})
