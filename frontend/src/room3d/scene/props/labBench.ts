import { Interior, deskWalnut, placement } from '../interior'
import { labBenchMat, labBenchPosition, labBenchSize, labBenchYaw } from '../architecture'
import { createBenchMat } from './benchMat'

const blackIron = '#262624'

/**
 * A 2.55 × 0.9 m walnut work bench in the middle of the floor, 0.75 m high like the wall desk, on
 * two black steel sled frames. A blue ESD cutting mat with a measuring grid covers the working part
 * (see `benchMat`), with an even band of walnut round it; the soldering station stands on the bare
 * walnut at the left end. Two matte black storage bins stand underneath. Returns the mat, whose
 * print wants the renderer's anisotropy and is disposed of with the room.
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

  // Walnut slab and the grounded ESD mat on top.
  scene.part('board', 'wood', deskWalnut, [0, height - top / 2, 0], [length, top, depth], undefined, base)
  const { x: matX, z: matZ, length: matLength, depth: matDepth, thickness } = labBenchMat
  const mat = createBenchMat()
  mat.mesh.applyMatrix4(base.clone().multiply(placement([matX, height, matZ])))
  scene.root.add(mat.mesh)

  // The grounding snap: a slim steel press-stud in the near left corner, in the square where the
  // rulers meet (its lead is routed out of sight).
  const snap = placement([matX - matLength / 2 + 0.015, height + thickness, matZ + matDepth / 2 - 0.015])
  scene.part('cylinder', 'metal', '#9aa3a8', [0, 0.0012, 0], [0.016, 0.0024, 0.016], undefined, base.clone().multiply(snap))
  scene.part('cylinder', 'metal', '#c9cfd2', [0, 0.003, 0], [0.008, 0.0016, 0.008], undefined, base.clone().multiply(snap))

  // Two lidded felt bins in warm charcoal, 0.44 × 0.36 × 0.32 m, side by side under the robot-arm end
  // and toward the far side, leaving the knee space on the chair side of the working half clear.
  // Near-black (#1f2022) read as one flat shape in shadow; the lighter lid and the darker handle
  // slot mark the box out.
  for (const x of [0.35, 0.82]) {
    const bin = placement([x, 0, 0.07])
    scene.part('board', 'matte', '#3a3633', [0, 0.15, 0], [0.44, 0.3, 0.36], undefined, base.clone().multiply(bin))
    scene.part('board', 'matte', '#4a4541', [0, 0.31, 0], [0.45, 0.02, 0.37], undefined, base.clone().multiply(bin))
    scene.part('board', 'matte', '#1a1817', [0, 0.25, 0.181], [0.12, 0.03, 0.004], undefined, base.clone().multiply(bin))
  }
  return { mat }
}
