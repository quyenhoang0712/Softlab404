import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `
      export * as T from 'three'
      export * from './src/room3d/lab/macStudio'
      export * from './src/room3d/scene/props/macStudioRig'
      export * from './src/room3d/scene/props/heldObject'
      export { CV_FILE, OWNER_LINKS } from './src/shared/config/owner'
      export { LOOK_AT, OBJECT_PANELS, isUnfinished } from './src/room3d/lab/interactions'
    `,
    resolveDir: process.cwd(), sourcefile: 'mac-studio-entry.ts', loader: 'ts',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', target: 'es2022',
})
const mac = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const { T, getMacStudio, macLink, pushMacPiece, resetMacStudio, CV_FILE, OWNER_LINKS, PLUG_MS } = mac

/** What a pushed piece opens: the links clicked meanwhile. */
function browser(t) {
  const clicked = []
  globalThis.document = { createElement: () => ({ click() { clicked.push({ ...this }) } }) }
  t.after(() => { delete globalThis.document })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  resetMacStudio()
  return clicked
}

test('the Mac Studio is picked up like the clock, and is no longer still being made', () => {
  assert.ok(mac.LOOK_AT.has('compute_node'))
  assert.equal(mac.OBJECT_PANELS.compute_node, undefined)
  assert.equal(mac.isUnfinished('compute_node'), false)
})

test('a link is opened only when it is one: https for a page, an address for the email', () => {
  const links = { github: ' https://github.com/someone ', linkedin: 'javascript:alert(1)', email: 'me@example.com' }
  assert.equal(macLink('hdmi', links), 'https://github.com/someone')
  assert.equal(macLink('ethernet', links), null)
  assert.equal(macLink('usb', links), 'mailto:me@example.com')
  assert.equal(macLink('usb', { ...links, email: 'me@example.com?bcc=x@y.z' }), null)
  for (const port of mac.MAC_PORTS) assert.equal(macLink(port, { github: '', linkedin: '', email: '' }), null)
  // What is filled in is right.
  const at = { hdmi: 'github', ethernet: 'linkedin', usb: 'email' }
  for (const port of mac.MAC_PORTS) if (OWNER_LINKS[at[port]]) assert.ok(macLink(port), `${at[port]} in shared/config/owner.ts cannot be opened`)
})

test('a plug opens its link once it is in; an empty link opens nothing and says so; pulled out in time, nothing happens', t => {
  const clicked = browser(t)
  const before = { ...OWNER_LINKS }
  t.after(() => Object.assign(OWNER_LINKS, before))
  Object.assign(OWNER_LINKS, { github: 'https://github.com/someone', linkedin: '', email: 'me@example.com' })

  pushMacPiece('hdmi')
  assert.equal(getMacStudio().plugged.hdmi, true)
  assert.equal(clicked.length, 0)
  t.mock.timers.tick(PLUG_MS)
  assert.deepEqual(clicked.map(({ href, target, rel }) => ({ href, target, rel })), [{ href: 'https://github.com/someone', target: '_blank', rel: 'noopener noreferrer' }])
  assert.deepEqual(getMacStudio().note, { kind: 'opened', port: 'hdmi' })
  // Out again: it opens nothing.
  pushMacPiece('hdmi')
  t.mock.timers.tick(PLUG_MS)
  assert.equal(clicked.length, 1)

  pushMacPiece('ethernet')
  t.mock.timers.tick(PLUG_MS)
  assert.equal(clicked.length, 1)
  assert.deepEqual(getMacStudio().note, { kind: 'empty', port: 'ethernet' })

  pushMacPiece('usb')
  t.mock.timers.tick(PLUG_MS)
  assert.equal(clicked[1].href, 'mailto:me@example.com')
  assert.equal(clicked[1].target, undefined)

  resetMacStudio()
  pushMacPiece('hdmi')
  pushMacPiece('hdmi')
  t.mock.timers.tick(PLUG_MS)
  assert.equal(clicked.length, 2)
  // Put back before the plug was home.
  pushMacPiece('hdmi')
  resetMacStudio()
  t.mock.timers.tick(PLUG_MS)
  assert.equal(clicked.length, 2)
  assert.deepEqual(getMacStudio().plugged, {})
})

test('the card downloads the CV once it is in, and says so when the file is not there', async t => {
  const clicked = browser(t)
  const before = globalThis.fetch
  t.after(() => { globalThis.fetch = before })
  const site = (ok, type) => { globalThis.fetch = async (url, { method }) => ({ url, method, ok, headers: new Headers({ 'content-type': type }) }) }
  const push = async () => {
    resetMacStudio()
    pushMacPiece('card')
    t.mock.timers.tick(PLUG_MS)
    assert.equal(getMacStudio().note.kind, 'reading')
    await new Promise(resolve => setImmediate(resolve))
    return getMacStudio().note?.kind
  }
  site(true, 'application/pdf')
  assert.equal(await push(), 'cv')
  assert.equal(clicked.length, 1)
  assert.equal(clicked[0].href, `/${CV_FILE}`)
  assert.equal(clicked[0].download, CV_FILE)
  // The site's own page, for a path it does not have: that is no CV.
  site(true, 'text/html; charset=utf-8')
  assert.equal(await push(), 'noCv')
  site(false, 'text/plain')
  assert.equal(await push(), 'noCv')
  globalThis.fetch = async () => { throw new TypeError('offline') }
  assert.equal(await push(), 'noCv')
  assert.equal(clicked.length, 1)
  // Put back while it was being read.
  site(true, 'application/pdf')
  pushMacPiece('card')
  pushMacPiece('card')
  t.mock.timers.tick(PLUG_MS)
  resetMacStudio()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(clicked.length, 1)
})

/** A stand-in the size of the model, its foot at the floor, with the rig on it. */
function rigged() {
  const root = new T.Group()
  const body = new T.Mesh(new T.BoxGeometry(0.22, 0.097, 0.22))
  body.position.y = 0.05
  root.add(body)
  return { root, rig: mac.createMacStudioRig([root], mac.HELD_LAYER) }
}

/** A ray at `point`, from out in front of the side it is on. */
function rayAt(point, side) {
  const ray = new T.Raycaster(new T.Vector3(point.x, point.y, side), new T.Vector3(0, 0, -Math.sign(side)))
  ray.layers.set(mac.HELD_LAYER)
  return ray
}

test('the cables are at the back, can be taken only from there, and slide home', () => {
  const { root, rig } = rigged()
  const rest = getMacStudio()
  rig.step(0.016, rest, -1, null)
  root.updateMatrixWorld(true)
  for (const port of mac.MAC_PORTS) {
    const { from, to } = rig.slot(port)
    assert.ok(to.z < -0.09 && from.z < to.z - 0.02, `${port} waits behind the back`)
    assert.ok(to.y > 0 && to.y < 0.05, `${port} is low on the back`)
    assert.equal(rig.pick(rayAt(from, -5)), port)
  }
  // Seen from the front they are gone, and take nothing.
  rig.step(0.016, rest, 1, null)
  for (const port of mac.MAC_PORTS) assert.notEqual(rig.pick(rayAt(rig.slot(port).from, -5)), port)
  // Home in PLUG_MS, and then still.
  const plugged = { ...rest, plugged: { usb: true } }
  assert.equal(rig.step(PLUG_MS / 2000, plugged, -1, null), true)
  assert.ok(rig.slot('usb').in > 0.4 && rig.slot('usb').in < 0.6)
  rig.step(PLUG_MS / 1000, plugged, -1, null)
  assert.equal(rig.slot('usb').in, 1)
  assert.equal(rig.step(0.016, plugged, -1, null), false)
  // The hand has it wherever it is held.
  rig.step(0.016, plugged, -1, { piece: 'usb', in: 0.3 })
  assert.equal(rig.slot('usb').in, 0.3)
  rig.dispose()
  assert.equal(root.children.length, 1)
})

test('the card is at the front, in line with its slot, and shows a little once in', () => {
  const { root, rig } = rigged()
  rig.step(0.016, getMacStudio(), 1, null)
  root.updateMatrixWorld(true)
  const { from, to } = rig.slot('card')
  assert.ok(from.z > to.z + 0.02 && Math.abs(from.x - to.x) < 1e-9 && Math.abs(from.y - to.y) < 1e-9)
  assert.equal(rig.pick(rayAt(from, 5)), 'card')
  rig.step(1, { ...getMacStudio(), plugged: { card: true } }, 1, null)
  root.updateMatrixWorld(true)
  assert.equal(rig.pick(rayAt(rig.slot('card').to, 5)), 'card')
  rig.dispose()
})

test('it turns to the side asked for by the shorter way, and tips no further than there is something to see', () => {
  const front = mac.firstTurn('compute_node')
  const back = mac.sideTurn('compute_node', true, front)
  assert.ok(Math.abs(Math.abs(back.yaw - front.yaw) - Math.PI) < 1e-9)
  // Spun three times round by hand, it does not unwind.
  const spun = { yaw: front.yaw + 6 * Math.PI + 0.3, tip: 0 }
  assert.ok(Math.abs(mac.sideTurn('compute_node', false, spun).yaw - spun.yaw) <= Math.PI)
  assert.ok(mac.dragged(front, 0, 1000, 'compute_node').tip < 1)
  assert.ok(mac.dragged(front, 0, 1000).tip > 1.4)
})
