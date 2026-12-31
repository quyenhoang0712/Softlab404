import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy, groundUnder } from './src/pip/body/deskBuddy';
      export { createPipDock, DOCK_INSIDE } from './src/pip/body/pipDock';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as map from './src/room3d/scene/buddyMap';
      export { roomFloor, ROOM_W, ROOM_D } from './src/room3d/scene/architecture';
      export { PIP_COLORS } from './src/pip/palette';
      export { deskWalnut } from './src/room3d/scene/interior';
      export { Box3, Color, Matrix4, Vector3 } from 'three';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { createDeskBuddy, groundUnder, createPipDock, DOCK_INSIDE, layout, map, roomFloor, ROOM_W, ROOM_D, PIP_COLORS, deskWalnut, Box3, Color, Matrix4, Vector3 } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
)

const make = (seed) => createDeskBuddy({
  stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
  viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
})
const part = (buddy, name) => buddy.object.getObjectByName(`pip-${name}`)
const stopNamed = name => map.buddyStops.find(s => s.name === name)
const surfaceNamed = name => map.buddySurfaces.find(s => s.name === name)
const NEED = map.PIP_RADIUS + map.PIP_CLEARANCE

/** Distance from (x, z) to a footprint's edge (negative inside a circle). */
function gap(f, x, z) {
  if (f.box) {
    const [u, v] = map.inBox(f.box, x, z)
    return Math.hypot(Math.max(Math.abs(u) - f.box.hw, 0), Math.max(Math.abs(v) - f.box.hd, 0))
  }
  if (f.rect) {
    const { x0, x1, z0, z1 } = f.rect
    return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
  }
  return Math.hypot(x - f.circle.x, z - f.circle.z) - f.circle.r
}
const toEdge = (x, z) => Math.min(x - roomFloor.x0, roomFloor.x1 - x, z - roomFloor.z0, roomFloor.z1 - z)
const inside = (s, x, z, inset = 0) => map.onSurface(s, x, z, inset)
/** The table top PIP stands on at (x, y, z), if any: the nearest in height, within 2 cm (the dock's steps are 5–19 mm up). */
/**
 * The table PIP stands on: the CV desk, a step of the dock on it, or the lab bench. The ESD mat on
 * the bench is no table of its own, only 3.5 mm of rubber on it: on it, PIP is on the bench.
 */
const tableAt = (x, y, z) => map.buddySurfaces
  .filter(s => s.y > 0.5 && s.name !== 'lab-mat' && Math.abs(s.y - y) < 0.02 && inside(s, x, z))
  .sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]
const SHELF_SURFACES = new Set(['wall-shelf', 'side-shelf-lower', 'side-shelf-upper', 'back-shelf'])
/** The CV desk, the dock on it, the lab bench, or a shelf. */
const levelOf = table => (table.name === 'lab-bench' ? 'bench' : SHELF_SURFACES.has(table.name) ? 'shelf' : 'desk')
/** Floor obstacle owned by a raised surface (so jumping onto a bookcase shelf is allowed to cross its own bookcase footprint). */
const obstacleOwner = surfaceName =>
  surfaceName === 'side-shelf-lower' || surfaceName === 'side-shelf-upper'
    ? 'left-bookcase'
    : surfaceName === 'back-shelf'
      ? 'back-bookcase'
      : surfaceName
/** (x, z) in the dock's own frame: across it, and out of its open front. */
const inDock = (x, z) => map.inBox(map.dockBox, x, z)
/** On the one way into the dock: straight along its middle, from home out to the doorstep. */
const onDockPath = (x, z) => Math.abs(inDock(x, z)[0]) < 0.003

/** Clearance problems for PIP standing at (x, y, z): an empty list when it is clear. */
function problems(x, y, z, slack = 0) {
  const out = []
  if (y < 0.1) {
    if (toEdge(x, z) < NEED - slack) out.push(`wall/edge ${toEdge(x, z).toFixed(3)}`)
    for (const f of map.floorObstacles) if (gap(f, x, z) < NEED - slack) out.push(`${f.name} ${gap(f, x, z).toFixed(3)}`)
  } else {
    const table = tableAt(x, y, z)
    // On the dock's steps, its lip is checked mesh by mesh (see the dock tests).
    const inset = table?.name.startsWith('pip-dock') ? 0 : table?.name === 'wall-shelf' ? 0.075 - slack : 0.095 - slack
    if (!table || !inside(table, x, z, inset)) out.push(`off the table top at ${x.toFixed(2)}, ${z.toFixed(2)}`)
    if (table && SHELF_SURFACES.has(table.name)) {
      for (const f of map.shelfObstacles) {
        if (f.surface === table.name && gap(f, x, z) < map.PIP_RADIUS - slack) out.push(`${f.name} ${gap(f, x, z).toFixed(3)}`)
      }
    } else {
      for (const f of map.topObstacles) {
        if (f.name === 'pip-dock' && onDockPath(x, z)) continue
        if (gap(f, x, z) < map.PIP_RADIUS - slack) out.push(`${f.name} ${gap(f, x, z).toFixed(3)}`)
      }
    }
  }
  return out
}

/** Runs PIP for `seconds` at 60 fps from `start`, calling `each(t)` after every frame. */
function run(buddy, seconds, each = () => {}, start = 10) {
  let active = 0
  const frames = Math.round(seconds * 60)
  for (let i = 0; i <= frames; i++) {
    const t = start + i / 60
    if (buddy.update(t)) active++
    if (each(t) === false) break
  }
  return active / frames
}

/** The surface under PIP's feet, toes to heels, as PIP itself finds it. */
function ground(buddy) {
  const { x, y, z } = buddy.object.position
  return groundUnder(map.surfaceBelow, x, z, buddy.object.rotation.y, buddy.object.scale.x, y)
}

/** Standing on a surface (walking or still), as opposed to in a jump's flight. */
function standing(buddy) {
  return Math.abs(buddy.object.position.y - ground(buddy)) < 0.012
}

test('3D PIP wears only the 2D companion’s palette', async () => {
  const allowed = [PIP_COLORS.body, PIP_COLORS.trim, PIP_COLORS.screen].map(hex => new Color(hex))
  const buddy = make()
  let checked = 0
  buddy.object.traverse(obj => {
    const colors = obj.isMesh && obj.geometry.attributes.color
    if (!colors) return
    for (let i = 0; i < colors.count; i++) {
      const c = new Color(colors.getX(i), colors.getY(i), colors.getZ(i))
      assert.ok(allowed.some(a => Math.abs(a.r - c.r) + Math.abs(a.g - c.g) + Math.abs(a.b - c.b) < 1e-5), `${obj.parent?.name}: off-palette #${c.getHexString()}`)
      checked++
    }
  })
  assert.ok(checked > 1000)
  // Every PIP material is PIP's own: nothing is shared with, or recoloured by, another piece.
  const materials = new Set()
  buddy.object.traverse(obj => obj.isMesh && materials.add(obj.material))
  make().object.traverse(obj => obj.isMesh && assert.ok(!materials.has(obj.material)))

  const svg = await readFile(new URL('../src/pip/svg/PipCharacterSvg.tsx', import.meta.url), 'utf8')
  assert.match(svg, /const bodyFill = PIP_COLORS\.body/)
  assert.match(svg, /const bodyStroke = PIP_COLORS\.trim/)
  assert.match(svg, /const eyeFill = PIP_COLORS\.screen/)
  assert.deepEqual(PIP_COLORS, { body: '#B4BCA8', trim: '#88947C', screen: '#292822', heat: '#CB7962' })
})

test('3D PIP’s home is the middle of its dock’s charging disc, standing on it, facing out of the open front', () => {
  const buddy = make()
  const home = layout.deskToWorld(layout.buddyPosition)
  assert.equal(map.buddyStops[0].name, 'home')
  assert.deepEqual(map.buddyStops[0].at, home)
  assert.deepEqual(buddy.object.position.toArray(), home)
  assert.ok(Math.abs(buddy.object.rotation.y - (layout.buddyYaw + layout.deskYaw)) < 1e-12)
  // Facing out of the dock is facing the room view.
  assert.ok(Math.abs(layout.buddyYaw + layout.deskYaw - map.buddyViewYaw) < 1e-12)
  assert.equal(tableAt(...home)?.name, 'pip-dock')
  assert.ok(Math.abs(home[1] - (layout.deskHeight + layout.PIP_DOCK.floor)) < 1e-12)
  const [u, v] = inDock(home[0], home[2])
  assert.ok(Math.abs(u) < 1e-9 && Math.abs(v - DOCK_INSIDE.disc.z) < 1e-9, `home at ${u}, ${v} in the dock`)
  // Standing exactly on the disc's top: no sinking in, no gap.
  const dock = createPipDock()
  const disc = new Box3().setFromPoints(cornersIn(dock.object.getObjectByName('pip-dock-disc'), dockFrame(dock)))
  assert.ok(Math.abs(disc.max.y - DOCK_INSIDE.floor) < 1e-6, `disc top ${disc.max.y}`)
  assert.ok(Math.abs(ground(buddy) - home[1]) < 1e-9 && Math.abs(buddy.object.position.y - home[1]) < 1e-9)
  assert.equal(buddy.docked(), true)
  // The only way out: home ─ dock-door, straight out of the front along the dock's middle.
  const door = map.buddyStops[map.DOCK_DOOR]
  assert.equal(door.name, 'dock-door')
  const homePaths = map.buddyPaths.filter(p => p.a === 0 || p.b === 0)
  assert.deepEqual(homePaths.map(p => [p.a, p.b, p.kind]), [[0, map.DOCK_DOOR, 'walk']])
  const [du, dv] = inDock(door.at[0], door.at[2])
  assert.ok(Math.abs(du) < 1e-9, 'the doorstep is straight out of the front')
  assert.ok(dv - map.PIP_RADIUS > DOCK_INSIDE.front, 'PIP turns at the doorstep clear of the dock')
})

test('the stroll map: desk, bench and floor stops, every walk in clear floor, every jump between two surfaces', () => {
  assert.equal(ROOM_W, 4.8)
  assert.equal(ROOM_D, 4.8)
  const levels = { desk: [], bench: [], floor: [], shelf: [] }
  for (const { name, at: [x, y, z] } of map.buddyStops) {
    assert.deepEqual(problems(x, y, z), [], name)
    const table = tableAt(x, y, z)
    levels[table ? levelOf(table) : 'floor'].push(name)
  }
  assert.ok(levels.desk.length >= 3 && levels.bench.length >= 2 && levels.floor.length >= 10 && levels.shelf.length >= 2, JSON.stringify(levels))
  // The rug, the plant and door, the left bookcase and the aisle between the desks are all visited.
  const rug = surfaceNamed('rug')
  assert.ok(map.buddyStops.some(s => inside(rug, s.at[0], s.at[2])))
  assert.ok(gap(map.floorObstacles.find(f => f.name === 'snake-plant'), ...stopNamed('door').at.filter((_, i) => i !== 1)) < 0.6)
  assert.ok(gap(map.floorObstacles.find(f => f.name === 'left-bookcase'), ...stopNamed('bookcase').at.filter((_, i) => i !== 1)) < 0.6)
  for (const name of ['aisle-south', 'aisle-middle', 'aisle-north']) {
    const [x] = stopNamed(name).at
    assert.ok(x > surfaceNamed('cv-desk').x1 && x < surfaceNamed('lab-bench').x0, name)
  }

  for (const { a, b, kind } of map.buddyPaths) {
    const [A, B] = [map.buddyStops[a], map.buddyStops[b]]
    const label = `${A.name} → ${B.name}`
    if (kind === 'walk') {
      assert.ok(Math.abs(A.at[1] - B.at[1]) < 0.02, `${label} walks between heights`)
      for (let t = 0; t <= 1; t += 0.01) {
        const x = A.at[0] + (B.at[0] - A.at[0]) * t, z = A.at[2] + (B.at[2] - A.at[2]) * t
        assert.deepEqual(problems(x, A.at[1], z), [], `${label} at ${t.toFixed(2)}`)
      }
    } else {
      assert.ok(Math.abs(A.at[1] - B.at[1]) > 0.45, `${label} jumps without changing surface`)
      assert.ok(Math.hypot(B.at[0] - A.at[0], B.at[2] - A.at[2]) < 0.7, `${label} is too long a jump`)
      // A jump crosses only the edge of the table or bookcase it leaves or lands on.
      const tables = [tableAt(...A.at), tableAt(...B.at)].filter(Boolean).map(s => obstacleOwner(s.name))
      for (let t = 0; t <= 1; t += 0.02) {
        const x = A.at[0] + (B.at[0] - A.at[0]) * t, z = A.at[2] + (B.at[2] - A.at[2]) * t
        for (const f of map.floorObstacles) {
          if (!tables.includes(f.name)) assert.ok(gap(f, x, z) > map.PIP_RADIUS, `${label} over ${f.name}`)
        }
      }
    }
  }

  // One connected graph.
  const seen = new Set([0])
  for (let grew = true; grew;) {
    grew = false
    for (const { a, b } of map.buddyPaths) {
      if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); grew = true }
    }
  }
  assert.equal(seen.size, map.buddyStops.length)
})

/** The stop PIP stands at, if any. */
const stopAt = buddy => {
  const p = buddy.object.position
  return map.buddyStops.findIndex(s => Math.hypot(s.at[0] - p.x, s.at[2] - p.z) < 1e-6)
}

test('in 180 s PIP strolls all three levels by varied routes, never off the floor or into anything', () => {
  const { CV_DESK } = layout
  for (const seed of [1207, 7, 42, 99]) {
    const buddy = make(seed)
    const visited = { desk: false, floor: false, bench: false }
    const prev = new Vector3().copy(buddy.object.position)
    let maxStep = 0, flights = 0, wasStanding = true, minEye = 1, maxHead = 0
    const plays = [], jumps = new Set(), legs = new Set()
    let lastStop = 0, lastPlay = null
    const activeShare = run(buddy, 180, () => {
      const { x, y, z } = buddy.object.position
      maxStep = Math.max(maxStep, buddy.object.position.distanceTo(prev))
      prev.copy(buddy.object.position)
      minEye = Math.min(minEye, part(buddy, 'eye-l').scale.y)
      maxHead = Math.max(maxHead, Math.abs(part(buddy, 'torso').rotation.y))

      // Never past the walls or the open edges of the 4.8 × 4.8 m floor.
      assert.ok(toEdge(x, z) > map.PIP_RADIUS, `off the floor at ${x}, ${z}`)
      const isStanding = standing(buddy)
      if (isStanding) {
        assert.deepEqual(problems(x, y, z, 0.001), [], `seed ${seed} at ${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}`)
        if (y < 0.05) visited.floor = true
        else visited[levelOf(tableAt(x, y, z))] = true
      } else {
        // In flight: never through a table top (PIP's body is 0.16 m deep).
        const curStop = map.buddyStops[lastStop]
        for (const s of map.buddySurfaces) {
          if (SHELF_SURFACES.has(s.name)) continue
          if (curStop?.zone === 'shelf') continue
          if (s.y > 0.5 && inside(s, x, z, -0.08)) assert.ok(y >= s.y - 0.005, `through ${s.name}: y ${y.toFixed(3)}`)
        }
        if (wasStanding) flights++
      }
      wasStanding = isStanding
      // The stops it passes, and the links between them.
      const here = stopAt(buddy)
      if (here >= 0 && here !== lastStop) {
        const link = map.buddyPaths.find(p => (p.a === lastStop && p.b === here) || (p.b === lastStop && p.a === here))
        if (link) (link.kind === 'jump' ? jumps : legs).add(`${Math.min(link.a, link.b)}-${Math.max(link.a, link.b)}`)
        lastStop = here
      }
      const play = buddy.activity()
      if (play && play !== lastPlay) plays.push(`${play}@${map.buddyStops[stopAt(buddy)].name}`)
      lastPlay = play
    })
    assert.equal(visited.desk && visited.floor && visited.bench, true, `seed ${seed}: ${plays}`)
    // Many routes, not one loop: at least four points of interest, by three or more different
    // jumps and a dozen different walks, and none of them twice in a row.
    assert.ok(new Set(plays).size >= 4, `seed ${seed}: ${plays}`)
    assert.ok(jumps.size >= 3 && legs.size >= 12, `seed ${seed}: ${jumps.size} jumps, ${legs.size} walks`)
    for (let i = 1; i < plays.length; i++) assert.notEqual(plays[i], plays[i - 1], `seed ${seed}: ${plays}`)
    assert.ok(flights >= 3, `${flights} jumps`)
    // Smooth: the fastest frame is a jump's fall, under 4 m/s.
    assert.ok(maxStep < 0.065, `jerk of ${maxStep.toFixed(3)} m in one frame`)
    assert.ok(minEye < 0.3, 'PIP never blinked')
    assert.ok(maxHead > 0.2, `seed ${seed}: PIP never turned its head (${maxHead.toFixed(3)}; ${plays})`)
    assert.ok(activeShare < 0.95, `seed ${seed}: active ${activeShare}`)
  }
  assert.equal(CV_DESK.length, 3.35)
})

test('the room’s graph branches: jumps between all four levels (floor, desk, bench, shelf), and more than one way between stops', () => {
  const jumps = map.buddyPaths.filter(p => p.kind === 'jump')
  assert.equal(jumps.length, 9)
  const zones = jumps.map(({ a, b }) => [map.buddyStops[a].zone, map.buddyStops[b].zone].sort().join('↔'))
  assert.deepEqual([...new Set(zones)].sort(), ['bench↔floor', 'desk↔floor', 'floor↔shelf'])
  assert.equal(zones.filter(z => z === 'desk↔floor').length, 3)
  // Take away any one walk on the floor and every stop is still reachable: the floor is a loop.
  const floorWalks = map.buddyPaths.filter(p => p.kind === 'walk' && map.buddyStops[p.a].zone === 'floor')
  const loops = floorWalks.filter(cut => {
    const seen = new Set([0])
    for (let grew = true; grew;) {
      grew = false
      for (const p of map.buddyPaths) if (p !== cut && seen.has(p.a) !== seen.has(p.b)) { seen.add(p.a); seen.add(p.b); grew = true }
    }
    return seen.size === map.buddyStops.length
  })
  assert.ok(loops.length >= floorWalks.length - 4, `${floorWalks.length - loops.length} floor walks are bridges`)
  // The points of interest: on every level, each with something to do.
  const pois = map.buddyStops.filter(s => s.poi)
  assert.deepEqual([...new Set(pois.map(s => s.poi.kind))].sort(), [
    'cv-screen', 'dock', 'door-plant', 'macbook', 'pcb-solder', 'robot-arm', 'rug', 'turntable-shelf', 'whiteboard-wall',
  ])
  for (const zone of ['desk', 'bench', 'floor']) assert.ok(pois.filter(s => s.zone === zone).length >= 2, zone)
})

test('at each point of interest PIP turns to the thing and plays with it; home to charge every four to six strolls', () => {
  const seen = new Map()
  for (const seed of [1207, 7, 42, 99, 3, 11]) {
    const buddy = make(seed)
    let current = null, since = 0, strolls = 0
    const between = []
    run(buddy, 600, t => {
      const play = buddy.activity()
      if (play !== current) {
        if (current) seen.get(current).length.push(t - since)
        if (play) {
          since = t
          const s = map.buddyStops[stopAt(buddy)]
          assert.ok(s?.poi?.kind === play, `${play} away from its stop`)
          // Facing it.
          assert.ok(Math.abs(Math.atan2(Math.sin(buddy.object.rotation.y - s.yaw), Math.cos(buddy.object.rotation.y - s.yaw))) < 0.13, `${play} facing away: ${buddy.object.rotation.y} vs ${s.yaw} at ${s.name}`)
          if (!seen.has(play)) seen.set(play, { length: [], marks: new Set() })
          if (play === 'dock') { between.push(strolls); strolls = 0 } else strolls++
        }
        current = play
      }
      if (!play) return
      const marks = seen.get(play).marks
      const torso = part(buddy, 'torso')
      if (torso.rotation.x < -0.2) marks.add('looks up')
      if (torso.rotation.x > 0.2) marks.add('leans in')
      if (Math.abs(torso.rotation.z) > 0.12) marks.add('tilts')
      if (part(buddy, 'arm-r').rotation.z > 1.5) marks.add('waves')
      if (Math.abs(part(buddy, 'antenna').rotation.z) > 0.25) marks.add('antenna')
      if (buddy.object.position.y > ground(buddy) + 0.02) marks.add('hops')
      else if (buddy.object.position.y > ground(buddy) + 0.005) marks.add('bounces')
      if (Math.abs(torso.rotation.y) > 0.3) marks.add('looks round')
      if (part(buddy, 'eye-l').scale.y < 0.4) marks.add('slow blink')
    })
    // Home after four to six strolls, every time (the first trip out starts from home).
    for (const n of between.slice(1)) assert.ok(n >= 4 && n <= 6, `seed ${seed}: home after ${n} strolls`)
  }
  const expect = {
    'dock': ['slow blink'],
    'cv-screen': ['tilts'],
    'macbook': ['tilts'],
    'robot-arm': ['looks up', 'waves', 'antenna'],
    'pcb-solder': ['leans in', 'antenna'],
    'turntable-shelf': ['bounces', 'tilts'],
    'whiteboard-wall': ['looks up'],
    'rug': ['hops', 'looks round'],
    'door-plant': ['looks round', 'tilts'],
  }
  assert.deepEqual([...seen.keys()].sort(), Object.keys(expect).sort())
  for (const [kind, marks] of Object.entries(expect)) {
    for (const m of marks) assert.ok(seen.get(kind).marks.has(m), `${kind}: never ${m} (${[...seen.get(kind).marks]})`)
    for (const length of seen.get(kind).length) {
      const [least, most] = kind === 'dock' ? [6, 10.1] : [2, 4.1]
      assert.ok(length >= least && length <= most, `${kind} for ${length.toFixed(2)} s`)
    }
  }
})

test('a jump crouches, arcs and lands, its shadow straight below on the surface under PIP', () => {
  const buddy = make()
  const shadow = part(buddy, 'shadow')
  const world = new Vector3()
  let restScale = 0, crouched = false, highest = null, landedSquash = false, sawAir = false
  run(buddy, 120, () => {
    const { x, y, z } = buddy.object.position
    buddy.object.updateMatrixWorld(true)
    shadow.getWorldPosition(world)
    const under = ground(buddy)
    assert.ok(Math.abs(world.y - under) < 0.003, `shadow at ${world.y.toFixed(3)}, surface ${under}`)
    assert.ok(Math.abs(world.x - x) < 1e-6 && Math.abs(world.z - z) < 1e-6)
    if (standing(buddy)) restScale = Math.max(restScale, shadow.scale.x)
    if (part(buddy, 'torso').scale.y < 0.92 && standing(buddy)) (sawAir ? (landedSquash = true) : (crouched = true))
    if (!standing(buddy)) {
      sawAir = true
      const up = y - under
      if (!highest || up > highest.up) highest = { up, scale: shadow.scale.x, arms: part(buddy, 'arm-r').rotation.z }
    }
  })
  assert.ok(crouched, 'no crouch before the jump')
  assert.ok(landedSquash, 'no squash on landing')
  assert.ok(highest && highest.up > 0.3, 'no arc')
  assert.ok(highest.scale < restScale * 0.8, 'the shadow did not shrink in the air')
  assert.ok(highest.arms > 0.3, 'arms did not swing up')
})

test('hover and click work anywhere: PIP stops and waves on the floor, hops, finishes a jump first, and rests at home', () => {
  const buddy = make()
  let t = 0
  // Out on the floor, away from the desk.
  run(buddy, 120, now => { t = now; return !(standing(buddy) && buddy.object.position.y < 0.05 && buddy.object.position.x > -2) })
  assert.ok(buddy.object.position.y < 0.05, 'PIP never reached the floor')
  buddy.react('hover', t)
  assert.equal(buddy.update(t + 0.5), true)
  const where = buddy.object.position.clone()
  assert.ok(part(buddy, 'arm-r').rotation.z > 1.5, 'no wave')
  run(buddy, 2, () => assert.ok(buddy.object.position.distanceTo(where) < 1e-9, 'PIP kept walking'), t + 0.5)

  buddy.react('click', t + 3)
  buddy.update(t + 3.25)
  assert.ok(buddy.object.position.y > where.y + 0.02, 'no hop')

  // Hovered in mid-air, PIP lands on its stop before stopping.
  const flier = make()
  run(flier, 120, now => { t = now; return standing(flier) })
  assert.ok(!standing(flier), 'PIP never jumped')
  flier.react('hover', t)
  run(flier, 2, () => {}, t)
  const { x, y, z } = flier.object.position
  assert.ok(map.buddyStops.some(s => Math.hypot(s.at[0] - x, s.at[1] - y, s.at[2] - z) < 1e-6), 'PIP stopped in the air')

  for (const pip of [buddy, flier]) {
    pip.rest()
    assert.deepEqual(pip.object.position.toArray(), map.buddyStops[0].at)
    assert.ok(Math.abs(pip.object.rotation.y - map.buddyStops[0].yaw) < 1e-12)
    assert.equal(part(pip, 'eye-l').scale.y, 1)
    assert.equal(part(pip, 'arm-r').rotation.z, 0)
  }
})

/** World → dock frame. */
function dockFrame(dock) {
  dock.object.updateMatrixWorld(true)
  return new Matrix4().copy(dock.object.matrixWorld).invert()
}

/** Every corner of every mesh's box under `root` (but the contact shadow and the invisible hitboxes), in the frame `toFrame`. */
function cornersIn(root, toFrame, skip = /pip-shadow|hitbox/) {
  root.updateMatrixWorld(true)
  const out = []
  root.traverse(o => {
    if (!o.isMesh || skip.test(o.name) || skip.test(o.parent?.name ?? '')) return
    o.geometry.computeBoundingBox()
    const { min, max } = o.geometry.boundingBox
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      out.push(new Vector3(x, y, z).applyMatrix4(o.matrixWorld).applyMatrix4(toFrame))
    }
  })
  return out
}

/** What of PIP pokes into the dock's lip or plinth: an empty list when it is all clear. */
function dockClashes(buddy, toDock) {
  const out = []
  const I = DOCK_INSIDE
  for (const c of cornersIn(buddy.object, toDock)) {
    // Out past the plinth's front nothing is in the way.
    if (c.z > I.front + 0.002) continue
    if (c.y < I.floor - 0.002 && Math.abs(c.x) < 0.12 && c.z < 0.1) out.push(`into the plinth at y ${c.y.toFixed(3)}`)
    // The lip, sampled across the corner's neighbourhood: bounding-box corners are sparse.
    for (const dx of [-0.002, 0, 0.002]) for (const dz of [-0.002, 0, 0.002]) {
      const lip = I.lipTop(c.x + dx, c.z + dz)
      if (lip > 0 && c.y < lip + 0.002) out.push(`lip at ${c.x.toFixed(3)}, ${c.y.toFixed(3)}, ${c.z.toFixed(3)}`)
    }
  }
  return [...new Set(out)]
}

test('the charging dock: a low 0.28 × 0.25 m stepped plinth in the desk’s back-right corner, its cable along the desk', () => {
  const dock = createPipDock()
  const { PIP_DOCK, PIP_DOCK_TIERS, deskToWorld, deskToDock, dockPosition, miniPosition, deskLeft, deskRight, deskBack, deskFront, deskHeight, deskPieceScale } = layout
  assert.deepEqual(PIP_DOCK, { width: 0.28, depth: 0.25, height: 0.054, floor: 0.019, seat: 0.015 })
  assert.equal(dock.object.userData.reconEdges, 'bbox')
  assert.deepEqual(dock.object.position.toArray(), deskToWorld(dockPosition))

  const toDock = dockFrame(dock)
  const bounds = name => {
    const points = []
    dock.object.traverse(o => o.isMesh && o.name === name && points.push(...cornersIn(o, toDock)))
    return new Box3().setFromPoints(points)
  }
  const shell = new Box3().setFromPoints(cornersIn(dock.object, toDock, /pip-dock-cable|hitbox/))
  const size = shell.getSize(new Vector3())
  assert.ok(Math.abs(size.x - 0.28) < 0.002, `width ${size.x.toFixed(3)}`)
  assert.ok(Math.abs(size.z - 0.25) < 0.002, `depth ${size.z.toFixed(3)}`)
  assert.ok(Math.abs(shell.max.y - 0.054) < 0.001 && Math.abs(shell.min.y) < 1e-6, `height ${shell.min.y} → ${shell.max.y}`)

  // Low and simple: no backrest, armrests, nameplate or black contact plate.
  const names = new Set()
  dock.object.traverse(o => o.isMesh && names.add(o.name))
  assert.deepEqual([...names].sort(), ['pip-dock-cable', 'pip-dock-contact', 'pip-dock-disc', 'pip-dock-foot', 'pip-dock-glow', 'pip-dock-hitbox', 'pip-dock-led', 'pip-dock-lip', 'pip-dock-plinth'])
  // A 5 mm walnut foot, the desk's walnut, a touch wider than the plinth.
  const foot = bounds('pip-dock-foot')
  assert.ok(Math.abs(foot.max.y - 0.005) < 1e-6 && foot.min.y > -1e-6)
  assert.equal(dock.object.getObjectByName('pip-dock-foot').material.color.getHexString(), new Color(deskWalnut).getHexString())
  // The plinth: warm matte cream, two steps, the bottom 0.27 × 0.24 m, the top 12 mm in from it,
  // its corners rounded 4–5 cm; PIP stands 1.9 cm over the desk.
  const steps = []
  dock.object.traverse(o => o.name === 'pip-dock-plinth' && steps.push(new Box3().setFromPoints(cornersIn(o, toDock))))
  assert.equal(steps.length, 2)
  const [bottom, top] = steps.map(b => b.getSize(new Vector3()))
  assert.ok(Math.abs(bottom.x - 0.27) < 1e-6 && Math.abs(bottom.z - 0.24) < 1e-6, `bottom step ${bottom.x} × ${bottom.z}`)
  assert.ok(Math.abs(bottom.x - top.x - 0.024) < 1e-6 && Math.abs(bottom.z - top.z - 0.024) < 1e-6)
  assert.ok(Math.abs(steps[1].max.y - DOCK_INSIDE.floor) < 1e-6 && DOCK_INSIDE.floor >= 0.018 && DOCK_INSIDE.floor <= 0.022)
  for (const t of PIP_DOCK_TIERS.slice(0, 2)) assert.ok(t.corner >= 0.04 && t.corner <= 0.05)
  const cream = dock.object.getObjectByName('pip-dock-plinth').material
  assert.equal(cream.color.getHexString(), 'ebe2d2')
  assert.equal(cream.roughness, 0.45)
  assert.equal(cream.metalness, 0.05)
  assert.equal(dock.object.getObjectByName('pip-dock-lip').material, cream)
  // The charging disc: matte charcoal, 0.16 m across, flush with the top, its LED ring 4–5 mm wide
  // just inside its rim.
  const disc = bounds('pip-dock-disc')
  assert.ok(Math.abs(disc.getSize(new Vector3()).x - 0.16) < 1e-6 && Math.abs(disc.max.y - DOCK_INSIDE.floor) < 1e-6)
  const discMaterial = dock.object.getObjectByName('pip-dock-disc').material
  assert.equal(discMaterial.color.getHexString(), '24262a')
  assert.equal(discMaterial.roughness, 0.75)
  const { radius, width } = DOCK_INSIDE.led
  assert.ok(width >= 0.004 && width <= 0.005 && radius + width / 2 < DOCK_INSIDE.disc.radius && radius > DOCK_INSIDE.disc.radius - 0.02)
  // The lip: 3–4 cm over the top, along the back and round its corners, down to nothing along the sides.
  const lip = bounds('pip-dock-lip')
  const rise = lip.max.y - DOCK_INSIDE.floor
  assert.ok(rise >= 0.03 && rise <= 0.04, `the lip rises ${rise.toFixed(3)}`)
  assert.ok(lip.min.z > -PIP_DOCK.depth / 2 && lip.max.z < 0, 'the lip stays at the back')
  assert.ok(DOCK_INSIDE.lipTop(0, -0.102) > 0.05 && DOCK_INSIDE.lipTop(0.117, -0.05) < 0.05 && DOCK_INSIDE.lipTop(0.117, 0) === 0)
  // Two tiny polished copper dots on its inner face, in the middle.
  const dots = []
  dock.object.traverse(o => o.name === 'pip-dock-contact' && dots.push(o))
  assert.equal(dots.length, 2)
  for (const d of dots) {
    assert.equal(d.material.color.getHexString(), 'c99c57')
    assert.equal(d.material.metalness, 0.85)
    assert.equal(d.material.roughness, 0.25)
    assert.ok(Math.abs(d.position.x) < 0.02 && d.position.z > lip.min.z && d.position.y < lip.max.y)
  }

  // On the desk top, 3 cm and more from its edges, clear of the Mac Studio and of the window sill.
  const deskCorners = cornersIn(dock.object, new Matrix4().fromArray(layout.deskFrameElements()).invert(), /pip-dock-cable|hitbox/)
  const half = (0.304 * deskPieceScale) / 2
  for (const c of deskCorners) {
    assert.ok(c.x > deskLeft + 0.02 && c.x < deskRight - 0.02 && c.z > deskBack + 0.02 && c.z < deskFront - 0.02, `off the desk at ${c.x.toFixed(3)}, ${c.z.toFixed(3)}`)
    assert.ok(c.x > miniPosition[0] + half + 0.12, `${(c.x - miniPosition[0] - half).toFixed(3)} m from the Mac Studio`)
  }
  assert.ok(deskCorners.every(c => c.y >= deskHeight - 1e-6))

  // The cable: straight out of the middle of the back, never across the dock, flat on the desk top,
  // under the Mac Studio's back.
  const points = dock.cable.getSpacedPoints(200)
  assert.ok(Math.abs(points[0].x) < 1e-9 && points[0].z > -PIP_DOCK.depth / 2 && points[0].y < 0.006, 'out of the middle of the back')
  for (const p of points) {
    const outside = p.z <= -PIP_DOCK.depth / 2 + 0.012 || Math.abs(p.x) > PIP_DOCK.width / 2 + 0.006
    assert.ok(outside, `cable across the dock at ${p.x.toFixed(3)}, ${p.z.toFixed(3)}`)
    assert.ok(p.y > 0.002 && p.y < 0.006, `cable off the desk top: ${p.y.toFixed(4)}`)
    const d = layout.dockToDesk([p.x, p.y, p.z])
    assert.ok(d[2] > deskBack + 0.008 && d[0] < deskRight - 0.01, `cable off the desk at ${d[0].toFixed(3)}, ${d[2].toFixed(3)}`)
  }
  const end = layout.dockToDesk(points.at(-1).toArray())
  assert.ok(Math.abs(end[0] - miniPosition[0]) < half && Math.abs(end[2] - miniPosition[2]) < half, 'the cable ends under the Mac Studio')
  assert.ok(Math.hypot(...deskToDock(dockPosition)) < 1e-12)
})

test('PIP fits its dock: resting, looking round, waving and hopping, nothing pokes into the lip or the plinth', () => {
  const dock = createPipDock()
  const toDock = dockFrame(dock)
  const buddy = make()
  assert.deepEqual(dockClashes(buddy, toDock), [])
  // Stay home: hover and click every few seconds, between its own blinks and looks.
  let maxHead = 0, waved = false, hopped = false
  run(buddy, 40, t => {
    const k = Math.round(t * 60)
    if (k % 150 === 0) buddy.react(k % 300 === 0 ? 'hover' : 'click', t)
    assert.deepEqual(dockClashes(buddy, toDock), [], `at ${t.toFixed(2)} s`)
    maxHead = Math.max(maxHead, Math.abs(part(buddy, 'torso').rotation.y))
    waved ||= part(buddy, 'arm-r').rotation.x < -1.5
    hopped ||= buddy.object.position.y > map.buddyStops[0].at[1] + 0.03
    assert.ok(buddy.docked(), 'PIP left home while it was being petted')
  })
  assert.ok(waved, 'no wave: inside, the arm goes up forward')
  assert.ok(hopped, 'no hop')
  // Out on the floor the wave goes out to the side again.
  const out = make()
  let t = 0
  run(out, 120, now => { t = now; return !(standing(out) && out.object.position.y < 0.05) })
  out.react('hover', t)
  out.update(t + 0.5)
  assert.ok(part(out, 'arm-r').rotation.z > 1.5 && Math.abs(part(out, 'arm-r').rotation.x) < 0.2)
})

test('PIP walks out of its dock forward, reverses back in, and never touches the lip on the way', () => {
  const dock = createPipDock()
  const toDock = dockFrame(dock)
  const homeYaw = map.buddyStops[0].yaw
  const turned = a => Math.abs(Math.atan2(Math.sin(a - homeYaw), Math.cos(a - homeYaw)))
  let exits = 0, returns = 0, checked = 0
  for (const seed of [1207, 7, 42, 99]) {
    const buddy = make(seed)
    let wasDocked = buddy.docked()
    run(buddy, 300, () => {
      const { x, z } = buddy.object.position
      const [u, v] = inDock(x, z)
      if (v < DOCK_INSIDE.front + map.PIP_RADIUS && Math.abs(u) < 0.2) {
        checked++
        assert.deepEqual(dockClashes(buddy, toDock), [], `seed ${seed} at ${u.toFixed(3)}, ${v.toFixed(3)}, turned ${turned(buddy.object.rotation.y).toFixed(3)}, arms ${part(buddy, 'arm-r').rotation.toArray().slice(0, 3).map(a => a.toFixed(2))}`)
        // Inside, or with any of it inside, PIP faces out: it never turns in there.
        if (v < DOCK_INSIDE.front + 0.07) assert.ok(turned(buddy.object.rotation.y) < 0.06, `seed ${seed}: turned ${turned(buddy.object.rotation.y).toFixed(3)} at depth ${v.toFixed(3)}`)
        assert.ok(Math.abs(u) < 0.003, `seed ${seed}: off the dock's middle by ${u.toFixed(4)}`)
      }
      const docked = buddy.docked()
      if (wasDocked && !docked) exits++
      if (!wasDocked && docked) returns++
      wasDocked = docked
    })
  }
  assert.ok(exits >= 4, `${exits} exits`)
  assert.ok(returns >= 2, `${returns} returns home`)
  assert.ok(checked > 1000)
})

test('the dock’s LED breathes green while PIP charges and eases to an amber standby while it is out', () => {
  const dock = createPipDock()
  const led = dock.object.getObjectByName('pip-dock-led').material
  const glow = dock.object.getObjectByName('pip-dock-glow').material
  const charging = []
  for (let t = 0; t < 8; t += 1 / 15) {
    dock.update(t, true)
    charging.push(led.emissiveIntensity)
    assert.ok(led.emissive.g > led.emissive.r && led.emissive.g > led.emissive.b, 'not green while charging')
  }
  const span = Math.max(...charging) - Math.min(...charging)
  assert.ok(span > 0.6, `breath of ${span.toFixed(2)}`)
  // A breath, not a flicker: no jump over 0.1 in a 15 Hz tick.
  for (let i = 1; i < charging.length; i++) assert.ok(Math.abs(charging[i] - charging[i - 1]) < 0.1)

  let easing = 0
  for (let t = 8; t < 12; t += 1 / 30) if (dock.update(t, false)) easing++
  assert.ok(easing > 10, 'the change to standby was not eased')
  assert.equal(dock.update(12.1, false), false)
  assert.ok(led.emissive.r > led.emissive.g && led.emissive.g > led.emissive.b, 'standby is not amber')
  assert.ok(led.emissiveIntensity < 0.4 && glow.opacity < 0.08)
  const standby = led.emissiveIntensity
  dock.update(13, false)
  assert.ok(Math.abs(led.emissiveIntensity - standby) < 1e-9, 'standby does not breathe')

  dock.rest(true)
  assert.ok(led.emissive.g > led.emissive.r)
})
