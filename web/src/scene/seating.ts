import * as T from 'three'
import { Interior, brass, halfPi, iron, ivory, oak, placement, walnut } from './interior'

import { chairPosition, deskPieceScale } from './workstationLayout'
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

function throwBlanket(scene: Interior, base: T.Matrix4) {
  const profile = new T.SplineCurve(
    [
      [-0.55, 1.08],
      [-0.54, 1.39],
      [-0.49, 1.45],
      [-0.405, 1.435],
      [-0.32, 1.2],
      [-0.27, 0.9],
      [-0.21, 0.685],
      [0.03, 0.68],
      [0.29, 0.67],
      [0.43, 0.63],
      [0.46, 0.53],
      [0.47, 0.44],
    ].map(([z, y]) => new T.Vector2(z, y)),
  )
  const geo = new T.PlaneGeometry(1, 1, 22, 50)
  const p = geo.attributes.position
  const colors = []
  const green = new T.Color('#79806b'),
    hem = new T.Color('#c0b49a')
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      t = 0.5 - p.getY(i)
    const path = profile.getPoint(t)
    const fold = Math.sin(u * 22 + t * 3) * 0.015 + Math.cos(u * 13 - t * 3) * 0.012
    p.setXYZ(i, 0.026 + 0.44 * u + 0.048 * Math.sin(t * 4) + 0.03 * t, path.y + fold + 0.015 * Math.sin(u * 9) * t, path.x + fold)
    const stripe = (t > 0.85 && t < 0.88) || (t > 0.91 && t < 0.945)
    colors.push(...(stripe ? hem : green).toArray())
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mat = scene.cloth.clone()
  mat.vertexColors = true
  mat.side = T.DoubleSide
  scene.mesh(geo, mat, [0, 0, 0], base)
  for (let i = 0; i < 16; i++) {
    const u = i / 15,
      x = 0.02 + u * 0.44,
      y = 0.44 + Math.sin(u * 9) * 0.018
    scene.rod([x, y, 0.474], [x - 0.012, y - 0.052, 0.48], 0.009, '#989780', base, 'fabric')
  }
}

export function readingChair(scene: Interior) {
  const base = placement([1.93, 0.024, -0.37], -0.48).scale(new T.Vector3(1.12, 1.08, 1.1))
  for (const side of [-1, 1]) {
    const x = side * 0.53
    scene.rod([x, 0.075, 0.47], [side * 0.48, 0.73, 0.3], 0.08, walnut, base, 'wood')
    scene.rod([x, 0.075, -0.48], [side * 0.48, 0.72, -0.29], 0.085, walnut, base, 'wood')
    scene.rod([x, 0.31, 0.4], [x, 0.39, -0.44], 0.064, walnut, base, 'wood')
    scene.rod([x, 0.41, -0.35], [side * 0.47, 1.22, -0.52], 0.074, walnut, base, 'wood')
    scene.part('pillow', 'wood', oak, [x, 0.784, -0.015], [0.095, 0.084, 0.88], [-0.13, 0, 0], base)
    scene.part('ball', 'metal', brass, [side * 0.568, 0.38, -0.41], [0.018, 0.036, 0.036], undefined, base)
  }
  scene.part('pillow', 'wood', walnut, [0, 0.42, -0.005], [1.055, 0.12, 0.94], [-0.05, 0, 0], base)
  scene.part('pillow', 'fabric', '#dbcdb7', [0, 0.56, -0.006], [1.04, 0.245, 0.934], [-0.045, 0, 0], base)
  scene.part('pillow', 'fabric', '#e8ddc9', [0, 1.035, -0.405], [1.024, 0.86, 0.234], [-0.22, 0, 0], base)
  throwBlanket(scene, base)

  const stool = placement([1.76, 0.024, 1.08], -0.35)
  for (const x of [-0.3, 0.3])
    for (const z of [-0.21, 0.21]) {
      scene.rod([x * 1.08, 0.02, z * 1.11], [x, 0.3, z], 0.058, walnut, stool, 'wood')
    }
  scene.part('pillow', 'wood', walnut, [0, 0.28, 0], [0.85, 0.088, 0.67], undefined, stool)
  scene.part('pillow', 'fabric', '#d2bea2', [0, 0.393, 0], [0.88, 0.205, 0.69], undefined, stool)
}
