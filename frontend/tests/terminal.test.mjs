import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as T from 'three';
      export * from './src/web/terminal/commands';
      export { BOOT_STEP_DELAYS_MS } from './src/web/terminal/TerminalBoot';
      export { getDictionary } from './src/shared/i18n';
      export * from './src/room3d/registry';
      export * from './src/shared/config/system';
      export * from './src/shared/transition';
      export * from './src/web/transition/ConnectionSequence';
      export * from './src/room3d/scene/SpatialReconstruction';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  T,
  BOOT_STEP_DELAYS_MS,
  getDictionary,
  runTerminalCommand,
  autocompleteCommand,
  getInlineSuggestion,
  suggestCommands,
  ROOM_REGISTRY,
  ACTIVE_ROOMS,
  resolveRoomTarget,
  getRoom,
  isRoomAvailable,
  applyRoomOverrides,
  SYSTEM_CONFIG,
  TOOL_REGISTRY,
  isTransitionRunning,
  isTerminalVisiblePhase,
  isSceneMountedPhase,
  phaseAtElapsedMs,
  toReconstructionStage,
  computeRealConnectionProgress,
  getConnectionSequenceLines,
  SpatialReconstructionController,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('room registry exposes active node_01 / lab and offline node_02 / personal', () => {
  assert.equal(ACTIVE_ROOMS.length, 1)
  assert.equal(ACTIVE_ROOMS[0].id, 'node_01')
  assert.equal(ROOM_REGISTRY.length, 2)
  assert.equal(ROOM_REGISTRY[0].id, 'node_01')
  assert.equal(ROOM_REGISTRY[0].slug, 'lab')
  assert.equal(ROOM_REGISTRY[0].shortPath, '01 / lab')
  assert.equal(ROOM_REGISTRY[0].status, 'active')
  assert.equal(ROOM_REGISTRY[1].shortPath, '02 / personal')
  assert.equal(ROOM_REGISTRY[1].status, 'offline')

  assert.equal(resolveRoomTarget('').id, 'node_01')
  assert.equal(resolveRoomTarget('01').id, 'node_01')
  assert.equal(resolveRoomTarget('1').id, 'node_01')
  assert.equal(resolveRoomTarget('lab').id, 'node_01')
  assert.equal(resolveRoomTarget('01 / lab').id, 'node_01')
  // Legacy names keep resolving for backward compatibility.
  assert.equal(resolveRoomTarget('workspace').id, 'node_01')
  assert.equal(resolveRoomTarget('vision').id, 'node_01')
  assert.equal(resolveRoomTarget('personal').id, 'node_02')
  assert.equal(resolveRoomTarget('02').id, 'node_02')
  assert.equal(resolveRoomTarget('nonexistent'), null)
})

test('terminal V2 command registry handles joinroom, cd, rooms, history, neofetch, and offline room guard', () => {
  assert.equal(runTerminalCommand('help').kind, 'output')
  assert.match(runTerminalCommand('about').lines[0].text, /softlab/)
  assert.match(runTerminalCommand('ls').lines[1].text, /01 \/ lab/)
  // 'rooms' lists only enterable rooms; 'room status' reports every room.
  const roomList = runTerminalCommand('rooms').lines.map(l => l.text).join('\n')
  // The hint is the taught spelling.
  assert.ok(roomList.includes('join lab'))
  assert.ok(!roomList.includes('joinroom'))
  assert.ok(!roomList.includes('personal'))
  const roomStatus = runTerminalCommand('room status').lines
  assert.match(roomStatus[1].text, /01 \/ lab\s+online/)
  assert.equal(roomStatus.length, 2, 'rooms still in development are not listed')
  assert.ok(runTerminalCommand('help').lines.some(l => l.text.includes('pip help')))
  assert.equal(runTerminalCommand('whoami').lines[0].text, 'guest@softlab')
  assert.equal(runTerminalCommand('clear').kind, 'clear')
  assert.equal(runTerminalCommand('exit').kind, 'output')
  assert.equal(runTerminalCommand('secret').kind, 'output')
  assert.ok(runTerminalCommand('date').lines[0].text.length > 0)

  const neofetch = runTerminalCommand('neofetch')
  assert.equal(neofetch.kind, 'output')
  assert.ok(neofetch.lines.some(l => l.text.includes('casablanca')))

  const emptyHist = runTerminalCommand('history', 'en', false, [])
  assert.equal(emptyHist.kind, 'output')
  const populatedHist = runTerminalCommand('history', 'en', false, ['ls', 'joinroom 01'])
  assert.ok(populatedHist.lines.some(l => l.text.includes('joinroom 01')))

  // Language commands
  assert.equal(runTerminalCommand('language').kind, 'output')
  assert.equal(runTerminalCommand('lang').kind, 'output')
  const switchVi = runTerminalCommand('lang vi')
  assert.equal(switchVi.kind, 'set-lang')
  assert.equal(switchVi.lang, 'vi')
  const switchEn = runTerminalCommand('lang en')
  assert.equal(switchEn.kind, 'set-lang')
  assert.equal(switchEn.lang, 'en')

  // Unified room navigation commands
  assert.equal(runTerminalCommand('enterroom').kind, 'room-selector')
  assert.equal(runTerminalCommand('enterroom 01').roomId, 'node_01')
  assert.equal(runTerminalCommand('enterroom workspace').roomId, 'node_01')
  assert.equal(runTerminalCommand('enterroom vision').roomId, 'node_01')
  assert.equal(runTerminalCommand('joinroom').roomId, 'node_01')
  assert.equal(runTerminalCommand('joinroom 01').roomId, 'node_01')
  assert.equal(runTerminalCommand('joinroom lab').roomId, 'node_01')
  assert.equal(runTerminalCommand('cd lab').roomId, 'node_01')
  assert.equal(runTerminalCommand('room join lab').roomId, 'node_01')
  assert.equal(runTerminalCommand('joinroom workspace').roomId, 'node_01')
  assert.equal(runTerminalCommand('cd workspace').roomId, 'node_01')
  assert.equal(runTerminalCommand('enter').roomId, 'node_01')
  assert.equal(runTerminalCommand('enter vision').roomId, 'node_01')
  assert.equal(runTerminalCommand('01', 'en', true).roomId, 'node_01')
  assert.equal(runTerminalCommand('lab', 'vi', true).roomId, 'node_01')
  assert.equal(runTerminalCommand('workspace', 'vi', true).roomId, 'node_01')
  assert.equal(runTerminalCommand('back', 'en', true).kind, 'back')

  // Offline node_02 / personal must NEVER navigate
  const offlineCd = runTerminalCommand('cd personal')
  assert.equal(offlineCd.kind, 'output')
  assert.equal(offlineCd.lines[0].tone, 'amber')
  assert.match(offlineCd.lines[0].text, /OFFLINE/)

  const offlineJoin = runTerminalCommand('joinroom 02')
  assert.equal(offlineJoin.kind, 'output')
  assert.equal(offlineJoin.lines[0].tone, 'amber')

  const invalidNode = runTerminalCommand('enter mars')
  assert.equal(invalidNode.kind, 'output')
  assert.equal(invalidNode.lines[0].tone, 'error')

  const typoCmd = runTerminalCommand('jion lab')
  assert.equal(typoCmd.kind, 'output')
  assert.equal(typoCmd.lines[0].tone, 'error')
  assert.match(typoCmd.lines[1].text, /join lab/)
})

const findHelp = (command, lang) =>
  runTerminalCommand('help', lang).lines.map(l => l.text.trim()).find(t => t.startsWith(command + ' '))?.split('· ')[1]

test('terminal autocomplete offers only the front commands', () => {
  assert.equal(autocompleteCommand('he'), 'help')
  assert.equal(autocompleteCommand('join'), 'join lab')
  assert.equal(autocompleteCommand('join r'), 'join r', "the earlier 'join room' is never offered")
  assert.equal(findHelp('join lab', 'en'), 'enter the lab — listen, focus & explore')
  assert.equal(findHelp('join lab', 'vi'), 'bước vào phòng — nghe nhạc, làm việc & khám phá')
  assert.equal(autocompleteCommand('pip i'), 'pip i', "the earlier 'pip intro' is gone")
  assert.equal(autocompleteCommand('pip h'), 'pip help')
  assert.equal(autocompleteCommand('lang v'), 'lang vi')
  assert.equal(autocompleteCommand('sound o'), 'sound on')
  assert.equal(autocompleteCommand('sec'), 'secret')
  assert.equal(getInlineSuggestion('join'), ' lab')
  assert.equal(getInlineSuggestion('st'), 'atus')

  // Every hidden command still runs but is never offered, whatever the visitor starts typing.
  const offered = new Set([...'abcdefghijklmnopqrstuvwxyz'].flatMap(ch => suggestCommands(ch))
    .concat(['join r', 'join room', 'joinroom ', 'room ', 'cd ', 'enter', 'neo', 'hist', 'api ', 'pip ', 'pip a', 'pip t', 'pip ml'].flatMap(q => suggestCommands(q))))
  const front = ['join lab', 'help', 'about', 'status', 'lang', 'sound', 'clear', 'pip help',
    'lang vi', 'lang en', 'sound on', 'sound off', 'secret']
  for (const c of offered) assert.ok(front.includes(c), `hidden command offered: ${c}`)
})

test('spatial reconstruction state machine maps phases, real loading progress, and bilingual sequence lines', () => {
  assert.equal(isTransitionRunning('idle'), false)
  assert.equal(isTransitionRunning('connecting'), true)
  assert.equal(isTransitionRunning('wireframe'), true)
  assert.equal(isTransitionRunning('materials'), true)
  assert.equal(isTransitionRunning('lighting'), true)
  assert.equal(isTransitionRunning('completed'), false)

  assert.equal(isTerminalVisiblePhase('idle'), true)
  assert.equal(isSceneMountedPhase('connecting'), true)
  assert.equal(isSceneMountedPhase('idle'), false)

  assert.equal(phaseAtElapsedMs(150), 'connecting')
  assert.equal(phaseAtElapsedMs(900), 'wireframe')
  assert.equal(phaseAtElapsedMs(1600), 'materials')
  assert.equal(phaseAtElapsedMs(2300), 'lighting')
  assert.equal(phaseAtElapsedMs(3000), 'completed')

  assert.equal(toReconstructionStage('connecting'), 'hidden')
  assert.equal(toReconstructionStage('wireframe'), 'wireframe')
  assert.equal(toReconstructionStage('materials'), 'materials')
  assert.equal(toReconstructionStage('lighting'), 'lighting')
  assert.equal(toReconstructionStage('completed'), 'active')

  // Real readiness gating: connecting never reports 100% before sceneReady
  assert.ok(computeRealConnectionProgress({ phase: 'connecting', chunkLoaded: false, sceneReady: false, elapsedMs: 650 }) <= 30)
  assert.ok(computeRealConnectionProgress({ phase: 'connecting', chunkLoaded: true, sceneReady: false, elapsedMs: 650 }) <= 50)
  assert.equal(computeRealConnectionProgress({ phase: 'completed', chunkLoaded: true, sceneReady: true, elapsedMs: 2800 }), 100)

  const room = getRoom('node_01')
  const enLines = getConnectionSequenceLines(room, 'en', true, true, 'lighting', 2400)
  const viLines = getConnectionSequenceLines(room, 'vi', true, true, 'lighting', 2400)
  assert.ok(enLines.some(l => l.text.includes('spatial environment ready')))
  assert.ok(viLines.some(l => l.text.includes('sẵn sàng')))
})

test('single source of truth centralizes system metadata, tools, neofetch output, and safe room gating', () => {
  assert.equal(SYSTEM_CONFIG.osName, 'softlab-os')
  assert.equal(SYSTEM_CONFIG.routes.admin, '/admin')
  assert.equal(SYSTEM_CONFIG.routes.apiBase, '/api')
  assert.equal(SYSTEM_CONFIG.features.adminControlCenter, true)
  assert.equal(SYSTEM_CONFIG.features.aiTerminalAssistant, false)
  assert.ok(TOOL_REGISTRY.some(t => t.id === 'vision_workspace'))
  assert.ok(TOOL_REGISTRY.some(t => t.id === 'vehicle_vision'))

  assert.equal(isRoomAvailable(getRoom('node_01')), true)
  assert.equal(isRoomAvailable(getRoom('node_02')), false)

  // Future Admin override check: unimplemented rooms stay offline until implemented.
  const overridden = applyRoomOverrides([{ id: 'node_02', status: 'active' }])
  assert.equal(overridden.find(r => r.id === 'node_02')?.status, 'offline')

  const neo = runTerminalCommand('neofetch', 'en')
  assert.equal(neo.kind, 'output')
  const joined = neo.lines.map(l => l.text).join('\n')
  assert.ok(joined.includes(SYSTEM_CONFIG.osName))
  assert.ok(joined.includes('01/lab [online]'))
  assert.ok(!/02 ?\/ ?personal|node_02/.test(joined))
})

test('SpatialReconstructionController temporarily applies clay materials and restores originals cleanly', () => {
  const scene = new T.Scene()
  const room = new T.Group()
  const monitor = new T.Group()

  const walnutMat = new T.MeshStandardMaterial({ color: '#594438' })
  const wallMat = new T.MeshStandardMaterial({ color: '#E8DECE' })
  const desk = new T.Mesh(new T.BoxGeometry(2, 0.1, 1), walnutMat)
  desk.position.set(0, 0.8, 0)
  const wall = new T.Mesh(new T.BoxGeometry(4, 3, 0.2), wallMat)
  wall.position.set(0, 1.5, -2)
  room.add(desk, wall)
  scene.add(room, monitor)

  const ctrl = new SpatialReconstructionController(scene, room, monitor, false)
  const wf = ctrl.update('wireframe', 0.6)
  assert.notEqual(desk.material, walnutMat)
  assert.equal(wf.screenOpacity, 0)

  const matMid = ctrl.update('materials', 0.5)
  assert.ok(matMid.lightScale > 0.38)

  const done = ctrl.update('lighting', 1.0)
  assert.equal(desk.material, walnutMat)
  assert.equal(wall.material, wallMat)
  assert.equal(done.screenOpacity, 1)

  ctrl.dispose()
  assert.equal(desk.material, walnutMat)
  assert.equal(wall.material, wallMat)
})

test('SpatialReconstructionController scales every emissive material, honours userData flags and rescans', () => {
  const scene = new T.Scene()
  const room = new T.Group()
  const monitor = new T.Group()

  const ledMat = new T.MeshStandardMaterial({ color: '#111', emissive: '#91a187', emissiveIntensity: 0.9 })
  const led = new T.Mesh(new T.BoxGeometry(0.02, 0.02, 0.02), ledMat)
  led.position.set(1, 0.9, 0)
  const floor = new T.Mesh(new T.BoxGeometry(12, 0.1, 9), new T.MeshStandardMaterial())
  const steam = new T.Group()
  steam.userData.recon = 'skip'
  const steamMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0.6 })
  const wisp = new T.Mesh(new T.PlaneGeometry(0.1, 0.1), steamMat)
  steam.add(wisp)
  const board = new T.Group()
  board.userData.reconEdges = 'bbox'
  board.userData.reconOrder = 0.5
  for (let i = 0; i < 3; i++) {
    const pin = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.05, 24), new T.MeshStandardMaterial())
    pin.position.set(i * 0.1, 1, 0)
    board.add(pin)
  }
  room.add(floor, led, steam, board)
  scene.add(room, monitor)

  const ctrl = new SpatialReconstructionController(scene, room, monitor, false)
  const edges = scene.getObjectByName('spatial-reconstruction-overlay').children.find(o => o.isLineSegments)
  const edgeCountWithBox = edges.geometry.attributes.position.count

  ctrl.update('wireframe', 0.5)
  assert.equal(wisp.material, steamMat, 'skipped subtree keeps its material')
  ctrl.update('materials', 0.5)
  assert.ok(ledMat.emissiveIntensity < 0.9 && ledMat.emissiveIntensity > 0, 'LED is dimmed with the room')

  // The scene rewrites the LED meanwhile: that becomes the new base value.
  ledMat.emissiveIntensity = 0.5
  ctrl.update('lighting', 0.5)
  assert.ok(ledMat.emissiveIntensity < 0.5)

  // An object loaded later is picked up by rescan().
  const late = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), new T.MeshStandardMaterial({ emissive: '#fff', emissiveIntensity: 2 }))
  late.position.set(-2, 0.5, 1)
  room.add(late)
  ctrl.rescan()
  assert.ok(edges.geometry.attributes.position.count > edgeCountWithBox)
  ctrl.update('materials', 0.1)
  assert.ok(late.material.emissiveIntensity < 2)

  ctrl.dispose()
  assert.equal(ledMat.emissiveIntensity, 0.5)
  assert.equal(late.material.emissiveIntensity, 2)
  assert.equal(scene.getObjectByName('spatial-reconstruction-overlay'), undefined)
})

test('reconstruction leaves skipped screens clean and hides its overlay once the room is active', () => {
  const scene = new T.Scene()
  const room = new T.Group()
  const monitor = new T.Group()
  const screenMat = new T.MeshStandardMaterial({ emissive: '#424a3c', emissiveIntensity: 0.6 })
  screenMat.userData.recon = 'skip'
  const screen = new T.Mesh(new T.PlaneGeometry(1.6, 0.86), screenMat)
  const bezel = new T.Mesh(new T.BoxGeometry(1.7, 0.96, 0.08), new T.MeshStandardMaterial())
  monitor.add(bezel, screen)
  monitor.userData.reconEdges = 'bbox'
  scene.add(room, monitor)

  const ctrl = new SpatialReconstructionController(scene, room, monitor, false)
  const overlay = scene.getObjectByName('spatial-reconstruction-overlay')
  const edges = overlay.children.find(o => o.isLineSegments)
  assert.equal(edges.geometry.attributes.position.count, 24, 'only the 12 outline edges of the monitor')
  assert.equal(edges.material.depthTest, true)
  assert.equal(edges.material.depthWrite, false)

  ctrl.update('wireframe', 0.6)
  assert.equal(screen.material, screenMat, 'screen keeps its own material')
  assert.notEqual(bezel.material.type, undefined)
  ctrl.update('materials', 0.3)
  assert.equal(screenMat.emissiveIntensity, 0.6, 'screen glow is not rescaled')
  ctrl.update('lighting', 1)
  assert.equal(edges.visible, false, 'faded edges are not drawn')
  ctrl.update('active', 1)
  assert.equal(overlay.visible, false)
  ctrl.dispose()
})

test('admin command routes privately and stays out of help and autocomplete', () => {
  assert.equal(runTerminalCommand('/admin').kind, 'admin')
  assert.equal(runTerminalCommand('/admin ignored argument').kind, 'admin')
  assert.equal(autocompleteCommand('/ad'), '/ad')
  assert.equal(getInlineSuggestion('/ad'), '')
  assert.ok(!runTerminalCommand('help').lines.some(line => line.text.includes('/admin')))
})

test('runtime room closure is reflected in listings, selectors and direct navigation', () => {
  const rooms = applyRoomOverrides([{ id: 'node_01', status: 'offline' }, { id: 'node_02', status: 'active' }])
  assert.equal(rooms[1].status, 'offline')
  for (const command of ['join lab', 'joinroom 01', 'joinroom lab', 'cd workspace', 'enterroom node_01']) {
    assert.equal(runTerminalCommand(command, 'en', false, [], rooms).kind, 'output')
  }
  assert.match(runTerminalCommand('1', 'vi', true, [], rooms).lines[0].text, /tạm đóng/)
  assert.match(runTerminalCommand('ls', 'en', false, [], rooms).lines[0].text, /no room is open/)
  assert.match(runTerminalCommand('room status', 'en', false, [], rooms).lines[1].text, /offline/)
  assert.equal(runTerminalCommand('/admin', 'en', true, [], rooms).kind, 'admin')
})

test('about, status and the room selector content come from the room registry', () => {
  const about = runTerminalCommand('about', 'en').lines
  assert.equal(about[0].tone, 'sand')
  assert.equal(about.at(-1).tone, 'muted')
  assert.ok(about.some(l => l.text === "type 'join lab' to step in."))
  assert.ok(runTerminalCommand('about', 'vi').lines.some(l => l.text === "gõ 'join lab' để bước vào."))

  // A runtime closure of room 01 is reflected without any hard-coded room text.
  const closed = applyRoomOverrides([{ id: 'node_01', status: 'offline' }])
  assert.ok(runTerminalCommand('about', 'en', false, [], closed).lines.some(l => l.text === 'the lab is temporarily closed.'))
  assert.ok(runTerminalCommand('about', 'vi', false, [], closed).lines.some(l => l.text === 'phòng lab đang tạm đóng.'))

  const status = runTerminalCommand('status', 'en').lines.map(l => l.text)
  assert.ok(status.some(t => /^ {2}lab +online/.test(t)))
  assert.ok(!status.some(t => t.includes('room_02')), 'unimplemented rooms are not service rows')
  assert.ok(runTerminalCommand('status', 'en', false, [], closed).lines.some(l => /^ {2}lab +offline/.test(l.text) && l.tone === 'amber'))

  // 'about' states SoftLab's goal: a warm 3D room to work, listen, change the light and explore experiments.
  assert.ok(about.some(l => l.text.startsWith('a warm 3D room in your browser: sit down to work, play some music, change the light')))
  assert.ok(runTerminalCommand('about', 'vi').lines.some(l => l.text.startsWith('một căn phòng 3D ấm áp ngay trên trình duyệt: vào ngồi làm việc, nghe nhạc, đổi ánh sáng')))
  assert.equal(runTerminalCommand('about', 'en').lines.length, 4)

  // The front Terminal's own output never mentions the room still in development.
  for (const lang of ['en', 'vi']) {
    for (const input of ['help', 'about', 'status', 'pip help', 'rooms', 'room status', 'neofetch']) {
      const text = runTerminalCommand(input, lang).lines.map(l => l.text).join('\n')
      // ('personal computing environment' describes Softlab itself, not room 02.)
      assert.ok(!/02 ?\/ ?personal|node_02|\bpersonal room|phòng cá nhân/i.test(text), `${lang} ${input}`)
      if (input !== 'status') assert.ok(!/ngoại tuyến/.test(text), `${lang} ${input}`)
    }
  }
})

test('help lists exactly the front commands, in both languages, and hides everything else', () => {
  const front = ['join lab', 'help', 'about', 'status', 'lang vi|en', 'sound on|off', 'clear', 'pip help']
  for (const lang of ['en', 'vi']) {
    const lines = runTerminalCommand('help', lang).lines
    assert.equal(lines[0].tone, 'sand')
    const commands = lines.slice(1, -1).map(l => l.text.trim().split('·')[0].trim())
    assert.deepEqual(commands, front, lang)
    assert.match(lines.at(-1).text, /join lab/)
    const all = lines.map(l => l.text).join('\n')
    assert.ok(!/\b(rooms|ls|enterroom|joinroom|neofetch|history|whoami|version|config|api|cd)\b/.test(all), `${lang}: hidden command shown`)
    assert.ok(!/pip (ask|tutor|interact|ml|settings|dev)/.test(all), `${lang}: deep PIP group shown`)
    // Unknown help topics fall back to the same list instead of naming the categories.
    assert.deepEqual(runTerminalCommand('help nothing', lang).lines, lines)
  }
  assert.match(runTerminalCommand('help', 'vi').lines[1].text, /bước vào phòng — nghe nhạc, làm việc & khám phá/)
  // Hidden but still working: category help for anyone who knows it.
  assert.ok(runTerminalCommand('help workspace').lines.some(l => l.text.startsWith('room status')))
})

test("'join lab' and every earlier spelling enter 01 / lab directly, without a target or the selector", () => {
  // 'join lab' is taught; 'join room', 'joinroom', 'room join', 'enter', 'cd' keep working for backward compatibility.
  for (const input of ['join lab', 'JOIN LAB', 'join lab 01', 'join room', 'joinroom', 'joinroom 01', 'joinroom lab', 'room join', 'enter', 'cd lab', 'join room lab']) {
    const result = runTerminalCommand(input)
    assert.equal(result.kind, 'enter', input)
    assert.equal(result.roomId, 'node_01', input)
  }
  assert.equal(runTerminalCommand('join lab 02').lines[0].tone, 'amber')
  // A bare 'join' takes a room like 'joinroom' does, and enters the lab with none.
  for (const input of ['join', 'join 01', 'join 1', 'JOIN LAB']) assert.equal(runTerminalCommand(input).roomId, 'node_01', input)
  assert.equal(runTerminalCommand('join 02').lines[0].tone, 'amber')
  assert.equal(runTerminalCommand('join nowhere').lines[0].tone, 'error')
  // Hidden multi-room and system commands keep working.
  for (const input of ['rooms', 'ls', 'room list', 'room status', 'room info 01', 'neofetch', 'version', 'history', 'whoami', 'date', 'config', 'api status', 'language']) {
    assert.equal(runTerminalCommand(input).kind, 'output', input)
  }
  assert.equal(runTerminalCommand('enterroom').kind, 'room-selector')
  assert.equal(runTerminalCommand('cls').kind, 'clear')
  assert.equal(runTerminalCommand('/admin').kind, 'admin')
})

test("bare 'sound' tells how it stands, in the Terminal's language; a bad argument is a localized usage error", () => {
  assert.match(runTerminalCommand('sound', 'en', false, [], undefined, true).lines[0].text, /^sound: on · type 'sound on' or 'sound off'$/)
  assert.match(runTerminalCommand('sound', 'vi', false, [], undefined, false).lines[0].text, /^âm thanh: tắt/)
  assert.equal(runTerminalCommand('sound', 'en').lines[0].tone, 'sand')
  const bad = runTerminalCommand('sound loud', 'vi').lines[0]
  assert.equal(bad.tone, 'error')
  assert.equal(bad.text, 'Cú pháp: sound on|off')
  assert.deepEqual(runTerminalCommand('sound on'), { kind: 'sound', enabled: true })
})

test('the boot has one step per line, in both languages', () => {
  for (const lang of ['en', 'vi']) {
    assert.equal(getDictionary(lang).terminal.bootLines.length, BOOT_STEP_DELAYS_MS.length, lang)
  }
})

test('in Vietnamese no command answers with a state or a line in English', () => {
  for (const input of ['help', 'about', 'status', 'sound', 'config', 'rooms', 'room status', 'api status', 'lang', 'pip help', 'nope']) {
    const text = runTerminalCommand(input, 'vi').lines.map(l => l.text).join('\n')
    assert.doesNotMatch(text, /\b(online|offline|unavailable|available|disabled|unconfigured|unknown|crafted by|environment|client-side)\b/i, input)
  }
  const status = runTerminalCommand('status', 'vi').lines.map(l => l.text)
  assert.ok(status.some(t => /^ {2}lab +trực tuyến/.test(t)))
  assert.match(runTerminalCommand('about', 'vi').lines.at(-1).text, /^làm bởi casablanca\.$/)
})
