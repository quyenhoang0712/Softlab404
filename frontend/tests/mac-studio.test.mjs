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
      export * from './src/room3d/lab/roomState'
      export { musicEngine } from './src/room3d/lab/music/musicEngine'
      export { watchMacStudio } from './src/pip/host/macStudio'
      export { createRoomMotion } from './src/room3d/scene/roomMotion'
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
  assert.equal(macLink('usb', links), 'https://mail.google.com/mail/?view=cm&fs=1&to=me%40example.com')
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
  assert.match(clicked[1].href, /^https:\/\/mail\.google\.com\/.*me%40example\.com$/)
  assert.equal(clicked[1].target, '_blank')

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

/** The music as the room hears it: playing or not. */
function music(t, playing) {
  const was = { getSnapshot: mac.musicEngine.getSnapshot, togglePlay: mac.musicEngine.togglePlay }
  t.after(() => Object.assign(mac.musicEngine, was))
  const now = { playing, tracks: [{}] }
  mac.musicEngine.getSnapshot = () => ({ ...now })
  mac.musicEngine.togglePlay = () => { now.playing = !now.playing }
  return now
}

const { getRoomState, pressMacPower, releaseMacPower, HOLD_MS } = mac
/** The room awake and its screen off, the Mac Studio with its power cord in (`cord`), or without. */
function atRest(t, cord = true) {
  mac.updateRoomState({ sleep: null, screenOn: false })
  if (Boolean(getMacStudio().plugged.cord) === cord) return
  pushMacPiece('cord')
  t.mock.timers.tick(PLUG_MS)
}

test('without its power cord the button does nothing, however long it is held, and says why', t => {
  browser(t)
  atRest(t, false)
  for (const ms of [0, HOLD_MS + 1]) {
    pressMacPower()
    t.mock.timers.tick(ms)
    releaseMacPower()
    assert.equal(getMacStudio().note.kind, 'noPower')
    assert.equal(getRoomState().screenOn, false)
    assert.equal(getRoomState().sleep, null)
  }
})

test('the power cord stays in while the Mac Studio is put back; pulled out, the screen goes dark and a room asleep sleeps on', t => {
  browser(t)
  atRest(t, false)
  pushMacPiece('hdmi')
  pushMacPiece('cord')
  t.mock.timers.tick(PLUG_MS)
  pressMacPower()
  releaseMacPower()
  assert.equal(getRoomState().screenOn, true)
  resetMacStudio()
  assert.deepEqual(getMacStudio().plugged, { cord: true })
  pushMacPiece('cord')
  assert.equal(getRoomState().screenOn, false)
  assert.equal(getMacStudio().note.kind, 'cut')
  pushMacPiece('cord')
  t.mock.timers.tick(PLUG_MS)
  assert.equal(getMacStudio().note.kind, 'power')
  // Pulled out under a held button, nothing is left to put the room to sleep.
  pressMacPower()
  pushMacPiece('cord')
  t.mock.timers.tick(HOLD_MS)
  releaseMacPower()
  assert.equal(getRoomState().sleep, null)
  // Asleep, it takes the cord and the button to wake it.
  pushMacPiece('cord')
  t.mock.timers.tick(PLUG_MS)
  pressMacPower()
  t.mock.timers.tick(HOLD_MS)
  pushMacPiece('cord')
  pressMacPower()
  releaseMacPower()
  assert.ok(getRoomState().sleep)
  pushMacPiece('cord')
  t.mock.timers.tick(PLUG_MS)
  pressMacPower()
  releaseMacPower()
  assert.equal(getRoomState().sleep, null)
})

test('a short press of the power button turns the computer-vision screen on, and the next one off', t => {
  browser(t)
  const heard = music(t, true)
  atRest(t)
  for (const kind of ['screenOn', 'screenOff']) {
    pressMacPower()
    assert.equal(getMacStudio().pressing, true)
    t.mock.timers.tick(HOLD_MS - 1)
    assert.equal(getRoomState().sleep, null)
    releaseMacPower()
    assert.equal(getRoomState().screenOn, kind === 'screenOn')
    assert.equal(getMacStudio().note.kind, kind)
    // Nothing is left to go off later.
    t.mock.timers.tick(HOLD_MS)
    assert.equal(getRoomState().sleep, null)
  }
  pressMacPower()
  releaseMacPower(true)
  assert.equal(getRoomState().screenOn, false)
  assert.equal(heard.playing, true)
})

test('PIP is told of each thing as it happens: the side seen, a cable and whether it leads anywhere, the card, the screen', async t => {
  browser(t)
  const before = { ...OWNER_LINKS }
  atRest(t, false)
  const told = []
  const stop = mac.watchMacStudio(event => told.push(event))
  globalThis.fetch = async () => ({ ok: true, headers: new Headers({ 'content-type': 'text/html' }) })
  t.after(() => { stop(); Object.assign(OWNER_LINKS, before); delete globalThis.fetch })
  Object.assign(OWNER_LINKS, { github: 'https://github.com/someone', linkedin: '' })

  mac.seeMacSide('front')
  mac.seeMacSide('back')
  mac.seeMacSide('back')
  pushMacPiece('hdmi')
  assert.equal(told.length, 1, 'nothing until it is in')
  t.mock.timers.tick(PLUG_MS)
  pushMacPiece('hdmi')
  pushMacPiece('ethernet')
  t.mock.timers.tick(PLUG_MS)
  pushMacPiece('card')
  t.mock.timers.tick(PLUG_MS)
  await new Promise(resolve => setImmediate(resolve))
  for (let i = 0; i < 4; i++) {
    // The first press without the cord, the last two with it.
    if (i === 1) pushMacPiece('cord')
    t.mock.timers.tick(PLUG_MS)
    if (i === 1) continue
    mac.pressMacPower()
    mac.releaseMacPower()
  }
  pushMacPiece('cord')
  resetMacStudio()
  assert.deepEqual(told, [
    { kind: 'turned', side: 'back' },
    { kind: 'plugged', port: 'hdmi', ready: true },
    { kind: 'plugged', port: 'ethernet', ready: false },
    { kind: 'cv', ready: false },
    { kind: 'noPower' },
    { kind: 'power', on: true },
    { kind: 'screen', on: true },
    { kind: 'screen', on: false },
    { kind: 'power', on: false },
  ])
})

test('held for two seconds the whole room sleeps, and a press wakes it as it was', t => {
  browser(t)
  const heard = music(t, true)
  atRest(t)
  const { lighting } = getRoomState()
  pressMacPower()
  t.mock.timers.tick(HOLD_MS)
  assert.ok(getRoomState().sleep)
  assert.equal(heard.playing, false)
  // The finger leaving is no second press.
  releaseMacPower()
  assert.ok(getRoomState().sleep)
  assert.equal(getRoomState().screenOn, false)
  // The lamps are kept as they were set, to go back to.
  assert.equal(getRoomState().lighting, lighting)

  pressMacPower()
  t.mock.timers.tick(HOLD_MS * 2)
  assert.ok(getRoomState().sleep, 'held on, it still sleeps')
  releaseMacPower()
  assert.equal(getRoomState().sleep, null)
  assert.equal(heard.playing, true)
  assert.equal(getMacStudio().note.kind, 'awake')
  assert.equal(getRoomState().screenOn, false)
})

test('what was quiet stays quiet; a lamp switched on, or the timer started, wakes the room; put away in mid press, it stays awake', t => {
  browser(t)
  const heard = music(t, false)
  atRest(t)
  mac.sleepRoom()
  mac.changeLighting({ deskLampLevel: 0.5 })
  assert.equal(getRoomState().sleep, null)
  assert.equal(getRoomState().lighting.deskLampLevel, 0.5)
  assert.equal(heard.playing, false)
  mac.sleepRoom()
  mac.startTimer(1000)
  assert.equal(getRoomState().sleep, null)
  mac.resetTimer()
  pressMacPower()
  resetMacStudio()
  t.mock.timers.tick(HOLD_MS)
  assert.equal(getRoomState().sleep, null)
  // Sleep ends with the visit.
  mac.sleepRoom()
  assert.equal(mac.loadRoomState().sleep, null)
  atRest(t)
})

test('the room darkens and lights up again little by little, or at once when motion is reduced', () => {
  const motion = mac.createRoomMotion({}, 0)
  motion.update(0, { live: true })
  motion.setAsleep(true)
  assert.equal(motion.update(0.1, { live: true }), true)
  const { awake } = motion.lightLevels()
  assert.ok(awake > 0.5 && awake < 1)
  for (let i = 2; i < 40; i++) motion.update(i / 10, { live: true })
  assert.equal(motion.lightLevels().awake, 0)
  motion.setAsleep(false)
  motion.update(5, { live: true, still: true })
  assert.equal(motion.lightLevels().awake, 1)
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
  rig.step(0.016, rest, -1, null, 'off')
  root.updateMatrixWorld(true)
  for (const port of [...mac.MAC_PORTS, 'cord']) {
    const { from, to } = rig.slot(port)
    assert.ok(to.z < -0.09 && from.z < to.z - 0.02, `${port} waits behind the back`)
    assert.ok(to.y > 0 && to.y < 0.05, `${port} is low on the back`)
    assert.equal(rig.pick(rayAt(from, -5)), port)
  }
  const button = new T.Vector3(0.85 * 0.0856, 0.0269, 0)
  assert.equal(rig.pick(rayAt(button, -5)), 'power')
  // Seen from the front they are gone, and take nothing.
  rig.step(0.016, rest, 1, null, 'off')
  for (const port of mac.MAC_PORTS) assert.notEqual(rig.pick(rayAt(rig.slot(port).from, -5)), port)
  // Home in PLUG_MS, and then still.
  const plugged = { ...rest, plugged: { usb: true } }
  assert.equal(rig.step(PLUG_MS / 2000, plugged, -1, null, 'off'), true)
  assert.ok(rig.slot('usb').in > 0.4 && rig.slot('usb').in < 0.6)
  rig.step(PLUG_MS / 1000, plugged, -1, null, 'off')
  assert.equal(rig.slot('usb').in, 1)
  assert.equal(rig.step(0.016, plugged, -1, null, 'off'), false)
  // The hand has it wherever it is held.
  rig.step(0.016, plugged, -1, { piece: 'usb', in: 0.3 }, 'off')
  assert.equal(rig.slot('usb').in, 0.3)
  rig.dispose()
  assert.equal(root.children.length, 1)
})

test('the card is at the front, in line with its slot, and shows a little once in', () => {
  const { root, rig } = rigged()
  rig.step(0.016, getMacStudio(), 1, null, 'off')
  root.updateMatrixWorld(true)
  const { from, to } = rig.slot('card')
  assert.ok(from.z > to.z + 0.02 && Math.abs(from.x - to.x) < 1e-9 && Math.abs(from.y - to.y) < 1e-9)
  assert.equal(rig.pick(rayAt(from, 5)), 'card')
  rig.step(1, { ...getMacStudio(), plugged: { card: true } }, 1, null, 'off')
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

test('held, a whole case stands in for the model on the desk, which is back once it is put down; the cables hang out of sight', () => {
  const { root, rig } = rigged()
  const model = root.children[0]
  assert.equal(model.visible, false)
  root.updateMatrixWorld(true)
  const size = new T.Box3().setFromObject(rig.group.children[0]).getSize(new T.Vector3())
  assert.ok(Math.abs(size.x - 0.22) < 0.002 && Math.abs(size.z - 0.22) < 0.002, `${size.x} by ${size.z}`)
  // Five times its own width: more than the screen has below it, however it is tipped.
  assert.ok(new T.Box3().setFromObject(rig.group).min.y < -5 * 0.22)
  rig.dispose()
  assert.equal(model.visible, true)
  assert.equal(root.children.length, 1)
})
