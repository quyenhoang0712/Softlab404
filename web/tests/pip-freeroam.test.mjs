import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/scene/deskBuddy';
      export * as map from './src/scene/buddyMap';
      export * as layout from './src/scene/workstationLayout';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const { createDeskBuddy, map, layout } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const make = (seed, mood = 'curious') => {
  const b = createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed,
  })
  b.setEmotion(mood)
  return b
}

test('Free-roam curved walking stays collision-free, on-surface, and uses curved trajectories', () => {
  let curvedLegs = 0
  let pauses = 0

  for (const mood of ['happy', 'bored', 'tired', 'curious']) {
    const buddy = make(1207, mood)
    let lastStop = buddy.standingAt()
    let segStart = null
    let maxLateral = 0
    let stillTicksMidWalk = 0
    let prevPos = buddy.object.position.clone()

    for (let t = 0; t <= 160; t += 0.05) {
      buddy.update(t)
      const p = buddy.object.position
      const st = buddy.standingAt()

      // When walking on floor (not jumping), verify point is clear of floor obstacles
      if (p.y < 0.05) {
        assert.equal(map.isWalkClear(p.x, p.z, 'floor'), true, `${mood} hit obstacle or edge at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`)
      }

      if (st !== null) {
        if (segStart && lastStop !== null && st !== lastStop && maxLateral > 0.015) {
          curvedLegs++
        }
        lastStop = st
        segStart = p.clone()
        maxLateral = 0
        stillTicksMidWalk = 0
      } else if (segStart && p.y < 0.05) {
        // Track lateral deviation on floor walks
        const dx = p.x - segStart.x, dz = p.z - segStart.z
        const stepDist = p.distanceTo(prevPos)
        if (stepDist < 1e-4 && Math.hypot(dx, dz) > 0.15) {
          stillTicksMidWalk++
          if (stillTicksMidWalk === 10) pauses++
        } else {
          stillTicksMidWalk = 0
        }
        // Check lateral bend relative to chord from segStart to next stop
        const curStop = map.buddyStops[lastStop]
        if (curStop) {
          const distFromStart = Math.hypot(dx, dz)
          if (distFromStart > 0.25) {
            // Measure deviation from any direct walk path leaving lastStop
            const neighbors = map.buddyPaths
              .filter(e => e.kind === 'walk' && (e.a === lastStop || e.b === lastStop))
              .map(e => map.buddyStops[e.a === lastStop ? e.b : e.a])
            if (neighbors.length > 0) {
              let minPerp = Infinity
              for (const nb of neighbors) {
                const vx = nb.at[0] - curStop.at[0], vz = nb.at[2] - curStop.at[2]
                const len = Math.hypot(vx, vz)
                if (len < 0.1) continue
                const perp = Math.abs((p.x - curStop.at[0]) * vz - (p.z - curStop.at[2]) * vx) / len
                minPerp = Math.min(minPerp, perp)
              }
              if (minPerp < 0.25) maxLateral = Math.max(maxLateral, minPerp)
            }
          }
        }
      }
      prevPos = p.clone()
    }
  }

  assert.ok(curvedLegs >= 2, `expected curved free-roam walks, saw ${curvedLegs}`)
  assert.ok(pauses >= 1, `expected at least one mid-walk pause-and-look, saw ${pauses}`)
})

test('Mood shapes 3D PIP destinations: tired favors chair/home, bored wanders open floor, curious visits object POIs', () => {
  const chairOrHome = new Set(['home', 'aisle-east', 'aisle-middle', 'aisle-desk', 'aisle-bench'])
  const wanderNames = new Set(['rug-middle', 'open-floor', 'north-east', 'behind-cart', 'north-west', 'aisle-south', 'door', 'rug-north'])

  const collectVisits = (mood, seconds = 220) => {
    const visited = []
    for (const seed of [7, 42]) {
      const b = make(seed, mood)
      let prev = b.standingAt()
      for (let t = 0; t <= seconds; t += 0.05) {
        b.update(t)
        const cur = b.standingAt()
        if (cur !== null && cur !== prev) {
          visited.push(map.buddyStops[cur].name)
          prev = cur
        }
      }
    }
    return visited
  }

  const tiredVisits = collectVisits('tired')
  const boredVisits = collectVisits('bored')
  const curiousVisits = collectVisits('curious')

  const tiredRatio = tiredVisits.filter(n => chairOrHome.has(n)).length / Math.max(1, tiredVisits.length)
  const boredWanderCount = boredVisits.filter(n => wanderNames.has(n)).length
  const curiousPoiCount = curiousVisits.filter(n => {
    const s = map.buddyStops.find(x => x.name === n)
    return Boolean(s?.poi && s.poi.kind !== 'dock' && s.poi.kind !== 'rug')
  }).length

  assert.ok(tiredRatio >= 0.35, `tired PIP should spend significant visits near chair/home (ratio=${tiredRatio.toFixed(2)})`)
  assert.ok(boredWanderCount >= 4, `bored PIP should wander open spots (count=${boredWanderCount})`)
  assert.ok(curiousPoiCount >= 4, `curious PIP should inspect object POIs (count=${curiousPoiCount})`)
  assert.ok(new Set(boredVisits).size >= 6, 'bored PIP should visit diverse stops without repeating one track')
})

test('PIP walks and jumps across floor, desk, bench, and shelves without clipping or floating', () => {
  const b = make(29, 'curious')
  const shelfNames = ['shelf-turntable', 'shelf-porsche', 'wall-shelf-east', 'wall-shelf-mid', 'back-shelf-left', 'back-shelf-right']
  let t = 0
  for (const name of shelfNames) {
    const idx = map.buddyStops.findIndex(s => s.name === name)
    assert.ok(idx >= 0, `missing shelf stop ${name}`)
    assert.equal(b.visit(idx, t), true, `could not route to ${name}`)
    let reached = false
    for (let s = 0; s < 90; s += 0.05) {
      t += 0.05
      b.update(t)
      const p = b.object.position
      if (b.standingAt() === idx) {
        const ground = map.surfaceBelow(p.x, p.z, p.y)
        assert.ok(Math.abs(p.y - ground) < 0.008, `${name} floating: y=${p.y.toFixed(4)} vs ground=${ground.toFixed(4)}`)
        assert.equal(map.isWalkClear(p.x, p.z, 'shelf', p.y), true, `${name} not clear on shelf`)
        reached = true
        break
      }
    }
    assert.equal(reached, true, `PIP never reached shelf stop ${name}`)
  }
})
