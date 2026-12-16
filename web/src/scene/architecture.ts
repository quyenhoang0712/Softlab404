import * as T from 'three'
import { floorboards, shadowMap, texture, wallPlasterTextures } from './artwork'
import { picture, type V3 } from './geometry'
import { Interior, brass, halfPi, iron, oak, walnut } from './interior'
import { paintView } from './sideWindow'
import { chairPosition } from './workstationLayout'
import type { Daypart } from './lighting'

const width = 7.8,
  depth = 6.0,
  height = 3.55
const postWidth = 0.09
const backPostStart = width / 2 - postWidth
const windowPostStart = depth / 2 - postWidth

function plate(scene: Interior, at: V3, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const map = texture(512, 96, draw)
  const mesh = picture(scene.root, [w, h], at, [0, 0, 0], new T.MeshStandardMaterial({ map, roughness: 0.67 }))
  mesh.raycast = () => {}
}

function createWallPlasterMaterial(): T.MeshStandardMaterial {
  const { map, bumpMap } = wallPlasterTextures()
  return new T.MeshStandardMaterial({
    color: '#B9AD9C',
    map,
    bumpMap,
    bumpScale: 0.0022,
    roughness: 0.93,
    metalness: 0,
  })
}

function worldScaledBox(sx: number, sy: number, sz: number): T.BoxGeometry {
  const geo = new T.BoxGeometry(sx, sy, sz)
  const pos = geo.getAttribute('position')
  const norm = geo.getAttribute('normal')
  const uv = geo.getAttribute('uv')
  // Project UVs in world meters so plaster micro-grain tiles uniformly across every wall pier.
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (nx > 0.5) uv.setXY(i, z, y)
    else if (ny > 0.5) uv.setXY(i, x, z)
    else uv.setXY(i, x, y)
  }
  uv.needsUpdate = true
  return geo
}

function windowWall(scene: Interior, wallMaterial: T.MeshStandardMaterial) {
  const x = -3.81,
    z = -1.055,
    cy = 2.24,
    w = 2.78,
    h = 1.52
  const edge = (za: number, zb: number, bottom: number, top: number) =>
    scene.mesh(
      worldScaledBox(0.17, top - bottom, zb - za),
      wallMaterial,
      [x, (bottom + top) / 2, (za + zb) / 2],
    )
  edge(-3, z - w / 2, 0, height)
  edge(z + w / 2, windowPostStart, 0, height)
  edge(z - w / 2, z + w / 2, 0, cy - h / 2)
  edge(z - w / 2, z + w / 2, cy + h / 2, height)

  const view = texture(600, 400, (ctx) => paintView(ctx, 'day'))
  const ctx = (view.image as HTMLCanvasElement).getContext('2d')!
  picture(scene.root, [w, h], [x - 0.048, cy, z], [0, halfPi, 0], new T.MeshBasicMaterial({ map: view, toneMapped: false }))
  const trim = (y: number, zz: number, sy: number, sz: number, thick: number, color: string) =>
    scene.part('board', 'wood', color, [-3.72, y, zz], [thick, sy, sz])
  for (const side of [-1, 1]) {
    trim(cy, z + (side * w) / 2, h + 0.09, 0.065, 0.16, oak)
    trim(cy + (side * h) / 2, z, 0.067, w + 0.1, 0.16, oak)
  }
  trim(cy - h / 2 - 0.04, z, 0.078, w + 0.2, 0.35, oak)
  for (const off of [-w / 6, w / 6]) trim(cy, z + off, h, 0.032, 0.07, '#8e795e')
  trim(cy - 0.18, z, 0.03, w, 0.06, '#8e795e')
  // Folded linen Roman blind and its timber headrail sit inside the reveal.
  for (let i = 0; i < 4; i++) {
    scene.part(
      'pillow',
      'fabric',
      ['#c7bda6', '#dfd2b9', '#eae0ca', '#d5c7af'][i],
      [-3.68 + i * 0.009, cy + h / 2 - 0.035 - i * 0.072, z],
      [0.064, 0.12, w - 0.05],
    )
  }
  trim(cy + h / 2 + 0.035, z, 0.08, w + 0.16, 0.21, walnut)
  return (part: Daypart, timeSec = 0) => {
    paintView(ctx, part, timeSec)
    view.needsUpdate = true
  }
}

function backWallWithDoor(scene: Interior, wallMaterial: T.MeshStandardMaterial) {
  const cx = 2.92, jamb = 0.047, opening = 1.14, head = 2.62
  const left = cx - opening / 2, right = cx + opening / 2
  const wall = new T.Shape()
  wall.moveTo(-width / 2, 0)
  wall.lineTo(left, 0)
  wall.lineTo(left, head)
  wall.lineTo(right, head)
  wall.lineTo(right, 0)
  wall.lineTo(backPostStart, 0)
  wall.lineTo(backPostStart, height)
  wall.lineTo(-width / 2, height)
  wall.closePath()
  scene.mesh(new T.ExtrudeGeometry(wall, { depth: 0.18, bevelEnabled: false }),
    wallMaterial, [0, 0, -3])

  // Seat the jamb inside the opening, with the architrave slightly proud of the plaster.
  for (const side of [-1, 1]) {
    const edge = cx + side * opening / 2
    scene.part('block', 'wood', walnut, [edge - side * jamb / 2, head / 2, -2.91], [jamb, head, 0.18])
    scene.part('board', 'wood', walnut, [edge, head / 2, -2.812], [0.068, head, 0.032])
  }
  scene.part('block', 'wood', walnut, [cx, head - jamb / 2, -2.91], [opening - 2 * jamb, jamb, 0.18])
  scene.part('board', 'wood', walnut, [cx, head, -2.812], [opening + 0.068, 0.068, 0.032])
  for (const [start, end] of [[-3.725, left - 0.034], [right + 0.034, backPostStart]]) {
    scene.part('block', 'wood', '#b8a184', [(start + end) / 2, 0.091, -2.797], [end - start, 0.17, 0.046])
  }

  // Assemble the leaf around a glazed light. Its front face sits behind the casing.
  const bottom = 0.021, top = head - jamb - 0.007, face = -2.853
  const paneX = cx + 0.20, paneWidth = 0.175, sill = 1.43, lintel = 2.31
  const paneLeft = paneX - paneWidth / 2, paneRight = paneX + paneWidth / 2
  const leafBoard = (x0: number, x1: number, y0: number, y1: number) =>
    scene.part('block', 'wood', '#a07b57', [(x0 + x1) / 2, (y0 + y1) / 2, face - 0.027],
      [y1 - y0, x1 - x0, 0.054], [0, 0, halfPi])
  leafBoard(left + jamb + 0.006, paneLeft, bottom, top)
  leafBoard(paneRight, right - jamb - 0.006, bottom, top)
  leafBoard(paneLeft, paneRight, bottom, sill)
  leafBoard(paneLeft, paneRight, lintel, top)
  const paneY = (sill + lintel) / 2
  scene.part('block', 'matte', '#c3c4af', [paneX, paneY, face - 0.023], [paneWidth, lintel - sill, 0.012])
  for (const x of [paneLeft, paneRight]) {
    scene.part('board', 'wood', walnut, [x, paneY, face], [0.018, lintel - sill, 0.021])
  }
  for (const y of [sill, lintel]) {
    scene.part('board', 'wood', walnut, [paneX, y, face], [paneWidth + 0.018, 0.018, 0.021])
  }
  scene.part('board', 'metal', iron, [cx - 0.34, 1.067, face + 0.009], [0.065, 0.156, 0.018])
  scene.part('cylinder', 'metal', brass, [cx - 0.34, 1.09, face + 0.047], [0.03, 0.065, 0.03], [halfPi, 0, 0])
  scene.part('board', 'metal', brass, [cx - 0.28, 1.09, face + 0.078], [0.15, 0.027, 0.031])
  plate(scene, [cx - 0.165, 1.78, face + 0.002], 0.366, 0.077, (ctx) => {
    ctx.fillStyle = '#48453c'
    ctx.fillRect(0, 0, 512, 96)
    ctx.fillStyle = '#eee2c6'
    ctx.font = '500 49px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('STUDIO 01', 256, 66)
  })
}

export function architecture(scene: Interior) {
  scene.part('board', 'wood', '#392d26', [0, -0.27, 0], [7.91, 0.245, 6.12])
  scene.part('board', 'metal', '#9c7d52', [0, -0.157, 0], [7.92, 0.023, 6.14])
  scene.part('board', 'wood', '#8b6749', [0, -0.074, 0], [7.96, 0.15, 6.18])
  const floor = picture(
    scene.root,
    [width, depth],
    [0, 0.006, 0],
    [-halfPi, 0, 0],
    new T.MeshStandardMaterial({ map: floorboards(23), color: '#eadfcb', roughness: 0.82 }),
  )
  floor.raycast = () => {}
  const wallMaterial = createWallPlasterMaterial()
  backWallWithDoor(scene, wallMaterial)
  const updateWindow = windowWall(scene, wallMaterial)
  // The plaster and skirting end at the inside face of each solid end post.
  // Run the grain up the posts and carry them from the slab to the underside of the cap.
  scene.part('block', 'wood', '#b89c7c', [backPostStart + postWidth / 2, height / 2, -2.887],
    [height, postWidth, 0.226], [0, 0, halfPi])
  scene.part('block', 'wood', '#b89c7c', [-3.783, height / 2, windowPostStart + postWidth / 2],
    [height, 0.224, postWidth], [0, 0, halfPi])
  scene.part('block', 'wood', '#9c7956', [0, height + 0.0325, -2.887], [width + 0.055, 0.065, 0.25])
  scene.part('block', 'wood', '#9c7956', [-3.783, height + 0.0325, 0.128], [0.25, 0.065, 5.78])
  const skirtingStart = -2.82
  scene.part('block', 'wood', '#b8a184', [-3.698, 0.091, (skirtingStart + windowPostStart) / 2],
    [0.054, 0.17, windowPostStart - skirtingStart])

  // Alternate timber battens and linen acoustic panels in one recessed joinery frame.
  scene.part('board', 'wood', '#6a5140', [-1.44, 1.96, -2.765], [4.12, 2.17, 0.094])
  for (let i = 0; i < 17; i++) {
    scene.part('board', 'wood', i % 3 === 0 ? '#886d55' : '#ac8f71', [-3.444 + i * 0.077, 1.96, -2.686], [0.045, 2.13, 0.06])
  }
  for (let i = 0; i < 3; i++) {
    scene.part('board', 'fabric', '#c8bda6', [-1.72 + i * 0.929, 1.96, -2.683], [0.915, 2.11, 0.079])
  }

  plate(scene, [-2.12, -0.243, 3.066], 1.46, 0.148, (ctx) => {
    ctx.fillStyle = '#443b2e'
    ctx.fillRect(0, 0, 512, 96)
    ctx.strokeStyle = '#a18a63'
    ctx.strokeRect(5, 5, 502, 86)
    ctx.fillStyle = '#edddba'
    ctx.font = '500 38px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('SOFTLAB  /  NODE 01', 256, 61)
  })
  return updateWindow
}

export function shadows(scene: Interior) {
  const texture = shadowMap()
  const mat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.78 })
  const ground = (at: V3, w: number, d: number) => {
    const p = picture(scene.root, [w, d], at, [-halfPi, 0, 0], mat)
    p.raycast = () => {}
  }
  ground([chairPosition[0], 0.01, chairPosition[2]], 1.48, 1.34)
  ground([-1.36, 0.011, -1.9], 4.7, 2.12)
  ground([-3.42, 0.011, 1.73], 0.88, 2.48) // left bookcase contact shadow
  ground([1.44, 0.011, -2.48], 1.52, 0.84) // back bookcase contact shadow
  ground([3.23, 0.012, -0.66], 1.08, 0.96) // floor plant contact shadow
  ground([0.26, -0.405, 0.29], 10.4, 8.4)
}
