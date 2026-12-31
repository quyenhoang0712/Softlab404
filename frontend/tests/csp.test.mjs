import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

// The public app's Content-Security-Policy in vercel.json. e2e/serve.mjs applies the same file, so `npm run e2e`
// checks it in a browser; this pins what the app needs so an edit that would break it fails here first.
const vercel = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'))
const pattern = source => new RegExp(`^${source.replace(/\/:\w+\*/g, '(?:/.*)?')}$`)
const policiesFor = path => vercel.headers
  .filter(rule => pattern(rule.source).test(path))
  .flatMap(rule => rule.headers.filter(h => h.key === 'Content-Security-Policy').map(h => h.value))
const directives = policy => Object.fromEntries(policy.split(';').map(part => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]))

test('the public app, its assets, models and hand-vision files are served under one CSP; the admin keeps its own', () => {
  for (const path of ['/', '/lab', '/assets/index.js', '/models/a1b2c3d4/macbook/source/ASSET.glb', '/hand-vision/a1b2c3d4/tracker.js', '/hand-vision/a1b2c3d4/wasm/vision_wasm_internal.wasm']) {
    assert.equal(policiesFor(path).length, 1, path)
  }
  const [admin] = policiesFor('/admin')
  assert.equal(policiesFor('/admin').length, 1)
  assert.match(admin, /frame-ancestors 'none'/)
})

test('the public CSP allows what the app loads, and of other origins only the Spotify player, in a frame', () => {
  const csp = directives(policiesFor('/')[0])
  assert.deepEqual(csp['default-src'], ["'self'"])
  // MediaPipe compiles its WebAssembly in the tracking worker (and in the page when workers are unavailable).
  assert.deepEqual(csp['script-src'], ["'self'", "'wasm-unsafe-eval'"])
  assert.ok(!csp['script-src'].includes("'unsafe-eval'") && !csp['script-src'].includes("'unsafe-inline'"))
  // The tracking worker is /hand-vision/tracker.js.
  assert.ok(csp['worker-src'].includes("'self'"))
  // three's GLTFLoader turns the textures inside a .glb into blob: URLs and fetches them.
  for (const name of ['img-src', 'connect-src']) assert.ok(csp[name].includes('blob:'), name)
  // Music from the visitor's own files plays from blob: URLs.
  assert.ok(csp['media-src'].includes('blob:'))
  // Fonts are bundled (fontsource); React sets inline style attributes.
  assert.deepEqual(csp['font-src'].filter(v => v.startsWith('http')), [])
  assert.ok(csp['style-src'].includes("'unsafe-inline'"))
  assert.deepEqual(csp['frame-src'], ['https://open.spotify.com'])
  for (const [name, values] of Object.entries(csp)) {
    if (name === 'frame-src') continue
    assert.deepEqual(values.filter(v => /^https?:|^\*$/.test(v)), [], `${name} names no other origin`)
  }
  assert.deepEqual(csp['object-src'], ["'none'"])
  assert.deepEqual(csp['base-uri'], ["'self'"])
  assert.deepEqual(csp['frame-ancestors'], ["'self'"])
})
