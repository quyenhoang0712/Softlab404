import { seeded } from './artwork'
import * as T from 'three'
import { Interior, placement } from './interior'
import type { V3 } from './geometry'

export function tree(scene: Interior, at: V3, scale: number, seed: number) {
  const base = placement(at).scale(new T.Vector3(scale, scale, scale))
  const rand = seeded(seed)
  const pot = new T.LatheGeometry(
    [
      [0.16, 0],
      [0.2, 0.014],
      [0.256, 0.09],
      [0.29, 0.32],
      [0.278, 0.41],
      [0.254, 0.43],
      [0.235, 0.407],
      [0.23, 0.34],
    ].map(([x, y]) => new T.Vector2(x, y)),
    32,
  )
  const porcelain = new T.MeshStandardMaterial({ color: '#c9bca4', roughness: 0.83, side: T.DoubleSide })
  scene.mesh(pot, porcelain, [0, 0, 0], base)
  scene.part('cylinder', 'matte', '#514538', [0, 0.38, 0], [0.473, 0.019, 0.473], undefined, base)
  const greens = ['#607054', '#849267', '#57694d', '#737f54', '#929568', '#4b6049']
  const trunk: V3[] = [
    [0, 0.37, 0],
    [0.032, 0.75, 0.02],
    [-0.055, 1.11, 0.01],
    [0.02, 1.49, -0.015],
    [-0.07, 1.88, -0.025],
  ]
  for (let i = 0; i < trunk.length - 1; i++) scene.rod(trunk[i], trunk[i + 1], 0.047 - i * 0.009, '#77634c', base, 'wood')
  const canopyPivot = new T.Group()
  canopyPivot.position.set(at[0], at[1] + 0.72 * scale, at[2])
  canopyPivot.scale.setScalar(scale)

  const leafGeo = new T.BufferGeometry()
  leafGeo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0, -0.43, 0.03, 0.27, 0, 0.12, 0.49, 0.43, 0.03, 0.27, -0.48, 0, 0.58, 0.48, 0, 0.58, 0, -0.09, 1],
      3,
    ),
  )
  leafGeo.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 5, 3, 4, 6, 2, 2, 6, 5])
  leafGeo.computeVertexNormals()
  const leafMat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.72, metalness: 0.02 })
  const leaves: { matrix: T.Matrix4; color: T.Color }[] = []

  for (let j = 0; j < 13; j++) {
    const a = j * 2.39996 + rand() * 0.35,
      level = 0.76 + j * 0.079
    const reach = 0.32 + rand() * 0.22 - Math.max(0, j - 8) * 0.052
    const dx = Math.sin(a),
      dz = Math.cos(a)
    const fork: V3 = [dx * reach * 0.49, level + 0.12, dz * reach * 0.49]
    const tip: V3 = [dx * reach, level + 0.24 + rand() * 0.17, dz * reach]
    scene.rod([-0.009, level, 0], fork, 0.02, '#7a6b4d', base, 'wood')
    scene.rod(fork, tip, 0.013, '#7f7656', base, 'wood')
    for (let k = 0; k < 13; k++) {
      const t = k / 13
      const ax = fork[0] + (tip[0] - fork[0]) * t,
        az = fork[2] + (tip[2] - fork[2]) * t
      const y = fork[1] + (tip[1] - fork[1]) * t - 0.72
      const yaw = a + (k % 2 ? 1 : -1) * (0.45 + rand() * 0.95)
      const len = 0.15 + rand() * 0.13
      const mat = new T.Matrix4().compose(
        new T.Vector3(ax, y, az),
        new T.Quaternion().setFromEuler(new T.Euler(-0.12 - rand() * 0.57, yaw, rand() * 0.54 - 0.27)),
        new T.Vector3(len * 0.6, len, len),
      )
      leaves.push({ matrix: mat, color: new T.Color(greens[Math.floor(rand() * greens.length)]) })
    }
  }
  const inst = new T.InstancedMesh(leafGeo, leafMat, leaves.length)
  leaves.forEach(({ matrix, color }, idx) => {
    inst.setMatrixAt(idx, matrix)
    inst.setColorAt(idx, color)
  })
  inst.castShadow = true
  inst.receiveShadow = true
  inst.raycast = () => {}
  canopyPivot.add(inst)
  scene.root.add(canopyPivot)
  return canopyPivot
}
