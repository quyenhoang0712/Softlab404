import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'esbuild'
import { HEAVY_BYTES, scanModels } from '../scripts/model-sizes.mjs'
import { hashedStaticAssetsPlugin, hashHandVision, hashModels } from '../scripts/asset-hashes.mjs'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { connectedParts, dequantize, glbSource, loadGlbProp } from './src/room3d/scene/props/loadGlbProp';
      export { mountGlbProps, propsToLoad, PROP_SPECS } from './src/room3d/scene/props/hybridProps';
      export { computeRealConnectionProgress, getConnectionSequenceLines } from './src/web/transition/ConnectionSequence';
      export { getRoom } from './src/room3d/registry';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const { connectedParts, dequantize, glbSource, loadGlbProp, mountGlbProps, propsToLoad, PROP_SPECS, computeRealConnectionProgress, getConnectionSequenceLines, getRoom, T } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

// Read before any test swaps the specs for bare ones.
const chairSplit = PROP_SPECS.chair.materials?.find(rule => rule.split)?.split

/** A real binary glTF: one mesh, one material; by default, one triangle. */
function tinyGlb(points = [0, 0, 0, 1, 0, 0, 0, 1, 0]) {
  const positions = new Float32Array(points)
  const min = [0, 1, 2].map(k => Math.min(...points.filter((_, i) => i % 3 === k)))
  const max = [0, 1, 2].map(k => Math.max(...points.filter((_, i) => i % 3 === k)))
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Body' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ name: 'Shell', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: points.length / 3, type: 'VEC3', min, max }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength }],
    buffers: [{ byteLength: positions.byteLength }],
  }
  const pad = (bytes, fill) => {
    const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill)
    out.set(bytes)
    return out
  }
  const jsonChunk = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20)
  const binChunk = pad(new Uint8Array(positions.buffer), 0)
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, jsonChunk.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  out.set(jsonChunk, 20)
  view.setUint32(20 + jsonChunk.length, binChunk.length, true)
  view.setUint32(24 + jsonChunk.length, 0x004e4942, true)
  out.set(binChunk, 28 + jsonChunk.length)
  return out.buffer
}

const glbResponse = () => new Response(tinyGlb(), { status: 200, headers: { 'content-type': 'model/gltf-binary' } })
const htmlResponse = () => new Response('<!doctype html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } })

/** A fetch that answers from a table of url → response maker, and counts its calls. */
function fakeFetch(table) {
  const calls = []
  const fetchFile = async (url, { signal }) => {
    calls.push(url)
    if (signal.aborted) throw new DOMException('aborted', 'AbortError')
    const make = table[url]
    return make ? make() : new Response('missing', { status: 404, statusText: 'Not Found' })
  }
  return { fetchFile, calls }
}

/** Catches console.error lines for the length of `run`. */
async function capturingErrors(run) {
  const lines = []
  const original = console.error
  console.error = (...args) => lines.push(args.join(' '))
  try {
    await run()
  } finally {
    console.error = original
  }
  return lines
}

const spec = url => ({ url, fit: { x: 0.2 } })

test('a missing model reads as a plain error: SPA fallback HTML, 404, or not a GLB', async () => {
  const { fetchFile } = fakeFetch({ '/models/fallback.glb': htmlResponse, '/models/text.glb': () => new Response('hello', { status: 200 }) })
  const source = glbSource(fetchFile)
  await assert.rejects(source.load('/models/fallback.glb'), /HTML page.*missing from this deploy/)
  await assert.rejects(source.load('/models/gone.glb'), /HTTP 404/)
  await assert.rejects(source.load('/models/text.glb'), /not a binary glTF/)

  const errors = await capturingErrors(async () => {
    assert.equal(await loadGlbProp(spec('/models/gone.glb'), source), null)
  })
  assert.deepEqual(errors, ['[GLB Load Error] /models/gone.glb: HTTP 404 Not Found'])
  source.dispose()
})

test('one file is fetched once, and every prop made from it is its own copy', async () => {
  const { fetchFile, calls } = fakeFetch({ '/models/pair.glb': glbResponse })
  const source = glbSource(fetchFile)
  const [a, b] = await Promise.all([loadGlbProp(spec('/models/pair.glb'), source), loadGlbProp(spec('/models/pair.glb'), source)])
  assert.equal(calls.length, 1)
  assert.ok(a && b)
  assert.notEqual(a.object, b.object)
  assert.equal(a.object.userData.reconEdges, 'bbox')
  assert.equal(b.object.userData.reconEdges, 'bbox')

  const meshes = prop => { const out = []; prop.object.traverse(o => o.isMesh && out.push(o)); return out }
  const [meshA] = meshes(a), [meshB] = meshes(b)
  const cached = (await source.load('/models/pair.glb')).scene.getObjectByName('Body')
  assert.notEqual(meshA.material, meshB.material, 'props never share a material')
  assert.notEqual(meshA.material, cached.material, 'nor the cached file\'s')
  assert.ok(meshA.material.name.length > 0)

  // Freeing one prop leaves the other and the cache whole.
  let sharedFreed = 0
  cached.geometry.addEventListener('dispose', () => sharedFreed++)
  cached.material.addEventListener('dispose', () => sharedFreed++)
  let bFreed = 0
  meshB.material.addEventListener('dispose', () => bFreed++)
  a.dispose()
  assert.equal(sharedFreed, 0)
  assert.equal(bFreed, 0)
  assert.ok(new T.Box3().setFromObject(b.object).getSize(new T.Vector3()).x > 0.19)
  b.dispose()
  assert.equal(sharedFreed, 0)
  source.dispose()
})

test('a load after unmount is aborted and never reported as an error', async () => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  const fetchFile = async (url, { signal }) => {
    await gate
    if (signal.aborted) throw new DOMException('aborted', 'AbortError')
    return glbResponse()
  }
  const source = glbSource(fetchFile)
  const errors = await capturingErrors(async () => {
    const pending = loadGlbProp(spec('/models/slow.glb'), source)
    source.dispose()
    release()
    assert.equal(await pending, null)
  })
  assert.deepEqual(errors, [])
})

/** Slots for every prop, on a scratch parent, each with a stand-in. */
function slotsFor(ids, overrides = {}) {
  const parent = new T.Group()
  return ids.map(id => {
    const fallback = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1))
    parent.add(fallback)
    return { id, parent, at: [0, 0, 0], yaw: 0, fallback: [fallback], ...overrides[id] }
  })
}

test('the room mounts every model it can: one bad file or one bad placement leaves the rest', async () => {
  const ids = propsToLoad(slotsFor(Object.keys(PROP_SPECS)), false)
  const brokenFile = PROP_SPECS[ids[1]].url
  const table = {}
  for (const id of ids) if (PROP_SPECS[id].url !== brokenFile) table[PROP_SPECS[id].url] = glbResponse
  table[brokenFile] = htmlResponse
  const { fetchFile, calls } = fakeFetch(table)
  const badPlace = ids.find(id => PROP_SPECS[id].url !== brokenFile && id !== ids[0])
  const slots = slotsFor(ids, { [badPlace]: { place: () => { throw new Error('slot broke') } } })

  // A tiny GLB has none of the named nodes some specs pick or measure: keep only what the test needs.
  for (const id of ids) {
    const s = PROP_SPECS[id]
    PROP_SPECS[id] = { url: s.url, fit: { x: 0.2 }, heavy: s.heavy }
  }

  const progress = []
  let changes = 0
  let cleanup
  const errors = await capturingErrors(async () => {
    await new Promise(resolve => {
      cleanup = mountGlbProps(slots, {
        skipHeavy: false,
        delay: 0,
        source: glbSource(fetchFile),
        onChange: () => changes++,
        onProgress: p => {
          progress.push(p)
          if (p.settled === p.total) resolve()
        },
      })
    })
  })

  const last = progress.at(-1)
  assert.equal(progress[0].settled, 0)
  assert.equal(last.total, ids.length)
  assert.equal(last.settled, ids.length)
  const brokenCount = ids.filter(id => PROP_SPECS[id].url === brokenFile).length
  assert.equal(last.failed, brokenCount + 1)
  assert.equal(changes, ids.length - brokenCount - 1)
  for (let i = 1; i < progress.length; i++) assert.ok(progress[i].settled >= progress[i - 1].settled)
  // Downloads all start up front, one per file.
  assert.equal(calls.length, new Set(ids.map(id => PROP_SPECS[id].url)).size)
  assert.ok(errors.some(line => line.startsWith(`[GLB Load Error] ${decodeURI(brokenFile)}: the server answered with an HTML page`)))
  assert.ok(errors.some(line => line.endsWith(': slot broke')))

  const byId = new Map(slots.map(s => [s.id, s]))
  const mounted = slots[0].parent.children.filter(o => o.userData.reconEdges === 'bbox')
  assert.equal(mounted.length, changes)
  assert.ok(mounted.every(o => o.userData.reconEdges === 'bbox'))
  assert.equal(byId.get(ids[0]).fallback[0].visible, false, 'a mounted model hides its stand-in')
  assert.equal(byId.get(badPlace).fallback[0].visible, true, 'a failed one keeps it')

  cleanup()
  assert.equal(slots[0].parent.children.filter(o => o.userData.reconEdges === 'bbox').length, 0)
  assert.ok(slots.every(s => s.fallback[0].visible), 'every stand-in comes back')
})

test('the loading bar counts models honestly and never goes back', () => {
  const at = (phase, extra = {}) => computeRealConnectionProgress({ phase, chunkLoaded: true, sceneReady: true, elapsedMs: 699, ...extra })
  const steps = [
    computeRealConnectionProgress({ phase: 'connecting', chunkLoaded: false, sceneReady: false, elapsedMs: 0 }),
    computeRealConnectionProgress({ phase: 'connecting', chunkLoaded: false, sceneReady: false, elapsedMs: 699 }),
    computeRealConnectionProgress({ phase: 'connecting', chunkLoaded: true, sceneReady: false, elapsedMs: 699 }),
    ...Array.from({ length: 13 }, (_, settled) => at('connecting', { assets: { total: 12, settled, failed: 0, ready: false } })),
    at('connecting', { assets: { total: 12, settled: 12, failed: 0, ready: true } }),
    at('wireframe'), at('materials'), at('lighting'), at('completed'),
  ]
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] >= steps[i - 1], `step ${i}: ${steps[i - 1]} → ${steps[i]}`)
  assert.ok(steps.slice(0, -1).every(p => p < 100))
  assert.equal(steps.at(-1), 100)
  // The models are the wide middle of the bar.
  assert.ok(steps[15] - steps[3] >= 50)

  const room = getRoom('node_01')
  const loading = getConnectionSequenceLines(room, 'en', true, true, 'connecting', 699, { total: 12, settled: 5, failed: 0, current: 'mac%20studio2.glb', ready: false })
  assert.ok(loading.some(l => l.id === 'seq-models' && l.text.includes('5/12') && l.text.includes('mac studio2.glb')))
  assert.ok(!loading.some(l => l.id === 'seq-reconstruct'), 'the reconstruction waits for the models')
  const done = getConnectionSequenceLines(room, 'vi', true, true, 'wireframe', 900, { total: 12, settled: 12, failed: 2, ready: true })
  assert.ok(done.some(l => l.id === 'seq-models' && l.text.includes('12/12') && l.text.includes('2 lỗi')))
  const late = getConnectionSequenceLines(room, 'en', true, true, 'wireframe', 900, { total: 12, settled: 9, failed: 0, ready: true, timedOut: true })
  assert.ok(late.some(l => l.id === 'seq-models' && l.text.includes('keep loading in the room')))
})

test('model files: sizes listed, every prop file present, heavy ones flagged', async t => {
  const dir = fileURLToPath(new URL('../public/models/', import.meta.url))
  try {
    await access(dir)
  } catch {
    t.skip('public/models is not in this checkout: the room keeps its stand-ins')
    return
  }
  const files = await scanModels(dir)
  const names = new Set(files.map(f => f.file))
  for (const id of Object.keys(PROP_SPECS)) {
    const file = decodeURIComponent(PROP_SPECS[id].url.replace(/^\/models\//, ''))
    assert.ok(names.has(file), `${id}: ${file} is in public/models`)
  }
  for (const f of files.filter(f => f.file.endsWith('.glb'))) {
    assert.equal(f.heavy, f.bytes > HEAVY_BYTES)
    t.diagnostic(`${f.file}: ${(f.bytes / 1024 / 1024).toFixed(2)} MB${f.heavy ? ' (over 3 MB)' : ''}`)
  }
  // Compressed (meshopt geometry, WebP textures): no model over 3 MB, all of them under 3.6 MB.
  assert.deepEqual(files.filter(f => f.heavy).map(f => f.file), [])
  const total = files.reduce((sum, f) => sum + f.bytes, 0)
  assert.ok(total < 3.6 * 1024 * 1024, `${(total / 1024 / 1024).toFixed(2)} MB of models`)
  // Nothing in the folder that no prop loads (the textures the files already embed, .DS_Store).
  const loaded = new Set(Object.values(PROP_SPECS).map(s => decodeURIComponent(s.url.replace(/^\/models\//, ''))))
  assert.deepEqual(files.map(f => f.file).filter(f => !loaded.has(f)), [])

  // Guard against regressions: every file uses meshopt, textures stay within each prop's maxTexture,
  // and materials the loader flattens (`flat: true`) do not ship discarded baseColor textures.
  const webpSize = buf => {
    const chunk = buf.subarray(12, 16).toString('ascii')
    if (chunk === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff]
    if (chunk === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1] }
    if (chunk === 'VP8X') return [1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))]
    return [0, 0]
  }
  const specsByFile = new Map()
  for (const spec of Object.values(PROP_SPECS)) {
    const file = decodeURIComponent(spec.url.replace(/^\/models\//, ''))
    if (!specsByFile.has(file)) specsByFile.set(file, [])
    specsByFile.get(file).push(spec)
  }
  for (const [file, specs] of specsByFile) {
    const buf = await readFile(new URL(`../public/models/${file}`, import.meta.url))
    const jsonLen = buf.readUInt32LE(12)
    const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
    const bin = buf.subarray(20 + jsonLen + 8)
    assert.ok((json.extensionsUsed ?? []).includes('EXT_meshopt_compression'), `${file} uses meshopt`)
    const maxTex = Math.max(...specs.map(s => s.maxTexture ?? 1024))
    for (const img of json.images ?? []) {
      const bv = json.bufferViews[img.bufferView]
      const slice = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength)
      const [w, h] = webpSize(slice)
      assert.ok(w <= maxTex && h <= maxTex, `${file}: texture ${w}x${h} exceeds maxTexture ${maxTex}`)
    }
    const flatRules = specs.every(s => s.materials?.some(m => m.flat)) ? specs[0].materials.filter(m => m.flat) : []
    for (const mat of json.materials ?? []) {
      if (flatRules.some(r => !r.match || r.match.test(mat.name ?? ''))) {
        assert.equal(mat.pbrMetallicRoughness?.baseColorTexture, undefined, `${file}: ${mat.name} ships discarded baseColor`)
      }
    }
  }
})

test('meshopt-quantised vertices come back as plain floats before a prop is fitted', () => {
  // Positions as normalised int16, interleaved with a pad, the way EXT_meshopt_compression stores them.
  const stride = 4
  const data = new Int16Array([32767, -32767, 0, 0, 16384, 0, -16384, 0, 0, 32767, 0, 0])
  const positions = new T.InterleavedBufferAttribute(new T.InterleavedBuffer(data, stride), 3, 0, true)
  const normals = new T.BufferAttribute(new Int8Array([0, 127, 0, 0, 127, 0, 0, 127, 0]), 3, true)
  const uvs = new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('uv', uvs)
  const root = new T.Group()
  root.add(new T.Mesh(geometry), new T.Mesh(geometry))
  dequantize(root)
  for (const name of ['position', 'normal']) {
    const a = geometry.getAttribute(name)
    assert.ok(a.array instanceof Float32Array && !a.normalized && !a.isInterleavedBufferAttribute, name)
  }
  assert.equal(geometry.getAttribute('uv'), uvs, 'float attributes are left as they are')
  const p = geometry.getAttribute('position')
  assert.ok(Math.abs(p.getX(0) - 1) < 1e-4 && Math.abs(p.getY(0) + 1) < 1e-4 && Math.abs(p.getX(1) - 0.5) < 1e-4 && Math.abs(p.getZ(1) + 0.5) < 1e-4)
  assert.ok(Math.abs(geometry.getAttribute('normal').getY(2) - 1) < 1e-6)
  // Moved out of [-1, 1] the floats keep their values; a normalised integer would have clamped.
  geometry.applyMatrix4(new T.Matrix4().makeScale(3, 3, 3))
  assert.ok(Math.abs(geometry.getAttribute('position').getX(0) - 3) < 1e-3)
})

test('deploy: a missing model is a 404, not the app, and hashed models and hand-vision assets are cached immutable', async () => {
  const vercel = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'))
  const [rewrite] = vercel.rewrites
  const spa = new RegExp(`^${rewrite.source.replace(/:path\*/g, '.*')}$`)
  assert.equal(rewrite.destination, '/index.html')
  assert.ok(!spa.test('/models/a1b2c3d4/porsche_911.glb'), '/models/* must not fall back to index.html')
  assert.ok(!spa.test('/models/a1b2c3d4/mac-studio/source/mac%20studio2.glb'))
  assert.ok(!spa.test('/hand-vision/a1b2c3d4/tracker.js'))
  assert.ok(spa.test('/') && spa.test('/lab') && spa.test('/admin'), 'app routes still reach the SPA')

  const matchHeaders = path => vercel.headers
    .filter(h => new RegExp(`^${h.source.replace(/\/:\w+\*/g, '(?:/.*)?')}$`).test(path))
    .flatMap(h => h.headers)
  const headerOf = (path, key) => matchHeaders(path).find(h => h.key === key)?.value

  assert.equal(headerOf('/models/a1b2c3d4/porsche_911.glb', 'Cache-Control'), 'public, max-age=31536000, immutable')
  assert.equal(headerOf('/models/porsche_911.glb', 'Cache-Control'), undefined, 'unhashed model paths are not cached immutable')
  assert.equal(headerOf('/hand-vision/a1b2c3d4/tracker.js', 'Cache-Control'), 'public, max-age=31536000, immutable')
  assert.equal(headerOf('/hand-vision/a1b2c3d4/wasm/vision_wasm_internal.js', 'Cache-Control'), 'public, max-age=31536000, immutable')
  assert.equal(headerOf('/hand-vision/a1b2c3d4/wasm/vision_wasm_internal.wasm', 'Cache-Control'), 'public, max-age=31536000, immutable')
  assert.equal(headerOf('/hand-vision/a1b2c3d4/wasm/vision_wasm_internal.wasm', 'Content-Type'), 'application/wasm')
  assert.equal(headerOf('/hand-vision/a1b2c3d4/hand_landmarker.task', 'Cache-Control'), 'public, max-age=31536000, immutable')
  assert.equal(headerOf('/hand-vision/a1b2c3d4/hand_landmarker.task', 'Content-Type'), 'application/octet-stream')

  // Content hashes cover every model file (8-hex SHA-256) and stay deterministic.
  const dir = fileURLToPath(new URL('../public/models/', import.meta.url))
  const hashes = hashModels(dir)
  assert.equal(Object.keys(hashes).length, 15)
  for (const [file, hash] of Object.entries(hashes)) {
    assert.match(hash, /^[0-9a-f]{8}$/, `${file}: ${hash}`)
  }
  const visionDir = fileURLToPath(new URL('../public/hand-vision/', import.meta.url))
  const vHash = hashHandVision(visionDir)
  if (vHash) assert.match(vHash, /^[0-9a-f]{8}$/)

  // Dev server middleware strips the 8-hex hash prefix so public/ files serve without copying.
  let mw
  hashedStaticAssetsPlugin(hashes, vHash).configureServer({ middlewares: { use: fn => { mw = fn } } })
  for (const [raw, expected] of [
    ['/models/a1b2c3d4/porsche_911.glb', '/models/porsche_911.glb'],
    ['/models/88d6248d/mac-studio/source/mac%20studio2.glb', '/models/mac-studio/source/mac%20studio2.glb'],
    ['/hand-vision/93da94e1/wasm/vision_wasm_internal.wasm', '/hand-vision/wasm/vision_wasm_internal.wasm'],
    ['/assets/index.js', '/assets/index.js'],
  ]) {
    const req = { url: raw }
    let called = false
    mw(req, {}, () => { called = true })
    assert.equal(called, true)
    assert.equal(req.url, expected)
  }
})

test('a two-tone split paints each part one tone: no part is cut in half by the line', async () => {
  // One mesh, three parts, the way the task chair comes: a star base low down, a gas lift that
  // crosses the line, and a back high up. The lift's top corner sits above the line.
  const base = [0, 0, 0, 1, 0, 0, 0, 0.2, 0]
  const lift = [0.4, 0.1, 0, 0.6, 0.1, 0, 0.5, 0.5, 0]
  const back = [0, 0.6, 0, 1, 0.6, 0, 0.5, 1, 0]
  const { fetchFile } = fakeFetch({ '/models/chair.glb': () => new Response(tinyGlb([...base, ...lift, ...back]), { status: 200 }) })
  const source = glbSource(fetchFile)
  const tones = async byPart => {
    const prop = await loadGlbProp({ url: '/models/chair.glb', fit: { y: 1 }, materials: [{ split: { below: 0.4, low: '#000000', high: '#ffffff', byPart } }] }, source)
    let colors
    prop.object.traverse(o => { if (o.isMesh) colors = o.geometry.getAttribute('color') })
    const out = Array.from({ length: colors.count }, (_, i) => colors.getX(i))
    prop.dispose()
    return out
  }
  assert.deepEqual(await tones(false), [0, 0, 0, 0, 0, 1, 1, 1, 1], 'by vertex, the lift comes out two-tone')
  assert.deepEqual(await tones(true), [0, 0, 0, 0, 0, 0, 1, 1, 1], 'by part, the lift is one tone, by its middle')
  source.dispose()

  // Parts are joined by triangles and by vertices at one spot (a seam), never by being close.
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 2, 0, 0, 1, 1, 0, 5, 0, 0, 6, 0, 0, 5, 1, 0]), 3))
  const parts = connectedParts(g)
  assert.equal(new Set(parts.slice(0, 6)).size, 1, 'two triangles that share a corner are one part')
  assert.notEqual(parts[6], parts[0])

  assert.equal(chairSplit?.byPart, true, 'the chair is split by part')
})

test('an interactive object drawn by its model alone is reported missing when its model is not in', async () => {
  const saved = { ...PROP_SPECS }
  // No stand-in: the plant (file breaks), the bench lamp (loads), the car (heavy, skipped here).
  // With a stand-in: the chair (file breaks, but its stand-in stays and keeps the hotspot).
  PROP_SPECS.snakePlant = { url: '/models/plant.glb', fit: { y: 0.2 } }
  PROP_SPECS.benchLamp = { url: '/models/lamp.glb', fit: { y: 0.2 } }
  PROP_SPECS.porsche = { url: '/models/car.glb', fit: { x: 0.2 }, heavy: true }
  PROP_SPECS.chair = { url: '/models/chair-broken.glb', fit: { y: 0.2 } }
  const slots = slotsFor(['snakePlant', 'benchLamp', 'porsche', 'chair'], {
    snakePlant: { fallback: [], interactiveId: 'snake-plant' },
    benchLamp: { fallback: [], interactiveId: 'bench-lamp' },
    porsche: { fallback: [], interactiveId: 'porsche-911' },
    chair: { interactiveId: 'office-chair' },
  })
  const { fetchFile } = fakeFetch({ '/models/lamp.glb': glbResponse, '/models/car.glb': glbResponse })
  const progress = []
  let cleanup
  try {
    await capturingErrors(() => new Promise(resolve => {
      cleanup = mountGlbProps(slots, {
        skipHeavy: true, delay: 0, source: glbSource(fetchFile), onChange: () => {},
        onProgress: p => {
          progress.push(p)
          if (p.settled === p.total) resolve()
        },
      })
    }))
    // The skipped car is missing from the start; the plant once its file has failed.
    assert.deepEqual(progress[0].missing, ['porsche-911'])
    assert.deepEqual(progress.at(-1).missing, ['porsche-911', 'snake-plant'])
    assert.equal(progress.at(-1).failed, 2)
    // Each report is a copy: a later one never changes an earlier one.
    assert.deepEqual(progress[0].missing, ['porsche-911'])
  } finally {
    cleanup?.()
    Object.assign(PROP_SPECS, saved)
  }
})
