import { Interior, deskWalnut, placement } from './interior'
import { labBenchMat, labBenchPosition, labBenchSize, labBenchYaw } from './architecture'

const blackIron = '#262624'
// Matte charcoal rather than black, so boards and leads read against it.
const matGrey = '#2a2c30'

/**
 * A 2.55 × 0.9 m walnut work bench in the middle of the floor, 0.75 m high like the wall desk, on
 * two black steel sled frames. A matte charcoal anti-static runner runs down the middle; parts and
 * tools sit on the walnut either side. Two matte black storage bins stand underneath.
 */
export function labBench(scene: Interior) {
  const base = placement(labBenchPosition, labBenchYaw)
  const { length, depth, height } = labBenchSize
  const { top } = labBenchSize
  const tube = 0.04
  const frameTop = height - top
  const legX = length / 2 - 0.09,
    legZ = depth / 2 - 0.05

  // A closed square-tube frame at each end, standing on its own floor runner.
  for (const x of [-legX, legX]) {
    for (const sz of [-1, 1]) {
      scene.part('block', 'metal', blackIron, [x, frameTop / 2, sz * legZ], [tube, frameTop, tube], undefined, base)
    }
    for (const y of [tube / 2, frameTop - tube / 2]) {
      scene.part('block', 'metal', blackIron, [x, y, 0], [tube, tube, 2 * legZ + tube], undefined, base)
    }
  }
  // Long rails tie the frames together just under the top.
  for (const sz of [-1, 1]) {
    scene.part('block', 'metal', blackIron, [0, frameTop - 0.025, sz * legZ], [2 * legX, 0.04, 0.03], undefined, base)
  }

  // Walnut slab and the grounded anti-static mat on top.
  scene.part('board', 'wood', deskWalnut, [0, height - top / 2, 0], [length, top, depth], undefined, base)
  const { x: matX, length: matLength, depth: matDepth } = labBenchMat
  const matY = height + 0.003
  scene.part('board', 'matte', matGrey, [matX, matY, 0], [matLength, 0.006, matDepth], undefined, base)

  // Grounding snap at the mat's far-left corner (its lead is routed out of sight).
  const snap: [number, number, number] = [matX - matLength / 2 + 0.06, matY + 0.006, matDepth / 2 - 0.06]
  scene.part('cylinder', 'metal', '#b5b1a6', snap, [0.026, 0.008, 0.026], undefined, base)

  // Two matte black lidded bins, 0.44 × 0.36 × 0.32 m, side by side under the robot-arm end and
  // toward the far side, leaving the knee space on the chair side of the working half clear.
  for (const x of [0.35, 0.82]) {
    const bin = placement([x, 0, 0.07])
    scene.part('board', 'matte', '#1f2022', [0, 0.15, 0], [0.44, 0.3, 0.36], undefined, base.clone().multiply(bin))
    scene.part('board', 'matte', '#2a2b2e', [0, 0.31, 0], [0.45, 0.02, 0.37], undefined, base.clone().multiply(bin))
    scene.part('board', 'matte', '#141516', [0, 0.25, 0.181], [0.12, 0.03, 0.004], undefined, base.clone().multiply(bin))
  }
}
