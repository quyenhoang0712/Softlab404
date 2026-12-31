import * as T from 'three'
import { Interior, brass, halfPi, iron, ivory, placement } from '../interior'

import { chairPosition, deskPieceScale } from '../workstationLayout'
import { deskFrame } from './workstation'

export function taskChair(scene: Interior) {
  // Local +Z faces away from the desk, exposing the lumbar frame from the aisle.
  // The chair belongs to the desk frame, so it turns with the desk to face the window wall.
  // Drawn a third over life size; scaled to a 1.12 m chair.
  const base = deskFrame().multiply(placement(chairPosition)).scale(new T.Vector3(deskPieceScale, deskPieceScale, deskPieceScale))
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4
    const x = Math.sin(a),
      z = Math.cos(a)
    scene.rod([0, 0.255, 0], [0.48 * x, 0.12, 0.48 * z], 0.06, iron, base)
    scene.rod([0.47 * x, 0.12, 0.47 * z], [0.47 * x, 0.066, 0.47 * z], 0.039, brass, base)
    scene.part('cylinder', 'matte', '#393832', [0.47 * x, 0.069, 0.47 * z], [0.131, 0.096, 0.131], [0, a, halfPi], base)
  }
  scene.part('cylinder', 'metal', iron, [0, 0.34, 0], [0.105, 0.33, 0.105], undefined, base)
  scene.part('cylinder', 'metal', '#a99e8b', [0, 0.48, 0], [0.069, 0.18, 0.069], undefined, base)
  scene.part('pillow', 'matte', '#c2b197', [0, 0.55, 0], [0.84, 0.1, 0.72], undefined, base)
  // A deep, softly domed cream seat cushion with a waterfall front edge.
  scene.part('pillow', 'fabric', ivory, [0, 0.635, -0.02], [0.86, 0.19, 0.78], [-0.05, 0, 0], base)

  // Mould a continuous shell with a lumbar curve, shoulder taper and an open spine: taller and
  // slimmer than a desk chair's, with rounded wings that wrap the back.
  const surface = new T.PlaneGeometry(1, 1, 24, 28)
  const p = surface.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      t = p.getY(i) + 0.5
    const width = 0.31 + 0.11 * Math.sin(Math.PI * t) ** 0.7 - 0.05 * t * t
    p.setXYZ(
      i,
      u * width,
      0.7 + t * 0.86 - 0.05 * u * u * t,
      0.33 + 0.17 * t - 0.09 * u * u - 0.055 * Math.sin(t * Math.PI * 1.8),
    )
  }
  surface.computeVertexNormals()
  const rear = scene.cloth.clone()
  rear.color.set('#d6cab3')
  rear.side = T.DoubleSide
  scene.mesh(surface, rear, [0, 0, 0], base)
  for (const side of [-1, 1]) {
    scene.rod([0, 0.54, 0.17], [side * 0.09, 0.8, 0.37], 0.045, '#a38f74', base)
    scene.rod([side * 0.09, 0.8, 0.37], [side * 0.26, 1.3, 0.47], 0.04, '#b99e7d', base)
    // Slim arm posts curve up and out to narrow, rounded pads.
    scene.rod([side * 0.33, 0.58, 0.1], [side * 0.4, 0.78, 0.08], 0.032, iron, base)
    scene.rod([side * 0.4, 0.78, 0.08], [side * 0.43, 0.88, 0.05], 0.03, iron, base)
    scene.part('pillow', 'matte', '#d8ccb6', [side * 0.43, 0.905, 0.0], [0.082, 0.052, 0.33], undefined, base)
  }
  scene.part('pillow', 'fabric', '#dccfb8', [0, 1.66, 0.53], [0.5, 0.17, 0.14], [0.09, 0, 0], base)
  scene.rod([0, 1.5, 0.565], [0, 1.6, 0.565], 0.04, iron, base)
}


