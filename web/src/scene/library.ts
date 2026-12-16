import { seeded } from './artwork'
import { Matrix4 } from 'three'
import { Interior, walnut, oak, brass } from './interior'
import type { V3 } from './geometry'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'

const jackets = ['#afa382', '#596355', '#d3bca1', '#845b48', '#363e3a', '#e3d7bf', '#8c8a75', '#b4795c', '#677673']

function shelfGarden(scene: Interior, base: Matrix4, x: number, y: number) {
  for (const [offset, diameter, height, color] of [
    [0, 0.19, 0.15, '#cec1a6'],
    [0.27, 0.14, 0.105, '#a88062'],
  ] as const) {
    const pot = base.clone().multiply(new Matrix4().makeTranslation(x + offset, y, 0.14))
    scene.part('pillow', 'matte', color, [0, height / 2, 0], [diameter, height, diameter], undefined, pot, 'bookshelf')
    scene.part('cylinder', 'matte', '#675943', [0, height * 0.96, 0], [diameter * 0.67, 0.012, diameter * 0.67], undefined, pot)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        length = 0.133 + (i % 4) * 0.016
      scene.part(
        'leaf',
        'foliage',
        ['#708262', '#596f50', '#889771'][i % 3],
        [0, height, 0],
        [0.064, length, length],
        [-0.35 - (i % 3) * 0.29, a, 0],
        pot,
      )
    }
  }
}

export function bookcase(scene: Interior, base: Matrix4, width: number, bays: number, seed: number, archive: boolean) {
  const rand = seeded(seed)
  const library = 'bookshelf'
  const box = (finish: 'wood' | 'matte' | 'metal' | 'glow', color: string, at: V3, size: V3, id: InteractiveId = library) =>
    scene.part('board', finish, color, at, size, undefined, base, id)
  const bay = width / bays
  box('wood', '#674b37', [0, 1.66, -0.19], [width, 3.26, 0.09])
  box('wood', '#4a392c', [0, 0.08, 0.015], [width - 0.09, 0.15, 0.46])
  for (let i = 0; i <= bays; i++) {
    box('wood', walnut, [-width / 2 + i * bay, 1.73, 0.03], [0.065, 3.28, 0.53])
  }
  const levels = [0.79, 1.29, 1.8, 2.3, 2.81, 3.34]
  for (const y of levels) {
    box('wood', walnut, [0, y, 0.04], [width + 0.065, 0.06, 0.56])
    if (y > 1) scene.part('block', 'niche', '#ffffff', [0, y - 0.254, -0.135], [width - 0.045, 0.48, 0.012], undefined, base, library)
    if (y > 1) box('glow', '#e9c891', [0, y - 0.036, 0.217], [width - 0.08, 0.013, 0.032])
  }
  for (let j = 0; j < bays; j++) {
    const left = -width / 2 + j * bay + 0.063
    const center = left + (bay - 0.12) / 2
    for (const side of [-1, 1]) {
      const x = center + side * bay * 0.236
      box('wood', oak, [x, 0.464, 0.257], [bay * 0.46, 0.6, 0.066])
      box('metal', brass, [center + side * 0.057, 0.65, 0.302], [0.026, 0.096, 0.022])
    }
    for (let row = 0; row < 5; row++) {
      const y = levels[row] + 0.032
      if (!archive && row === 3) {
        shelfGarden(scene, base, center - 0.1, y)
        continue
      }
      const style = (row + j * 2 + seed) % 5
      let x = left + 0.025
      const stop = left + bay - (style < 2 ? 0.51 : 0.19)
      let bookIndex = 0
      while (x < stop - 0.11) {
        const w = 0.036 + rand() * 0.068,
          h = 0.2 + rand() * 0.195,
          d = 0.21 + rand() * 0.095
        const isArchive = archive && j === 0 && row === 2 && bookIndex === 0
        const z = 0.056 + rand() * 0.038 + (isArchive ? 0.12 : 0)
        // Natural leaning variation at cluster ends and subtle spine tilt without clipping neighbors
        const atClusterEnd = x + 0.25 > stop && (style === 3 || style === 4)
        const angle = isArchive ? 0 : atClusterEnd ? -0.17 : (rand() < 0.08 ? (rand() - 0.5) * 0.06 : 0)
        const yaw = isArchive ? 0 : (rand() - 0.5) * 0.045
        const id = isArchive ? 'hidden_archive' : library
        const mid = x + w / 2 + (Math.sin(-angle) * h) / 2
        const color = isArchive ? '#34493c' : jackets[Math.floor(rand() * jackets.length)]
        scene.part('block', 'matte', color, [mid, y + h / 2, z], [w, h, d], [0, yaw, angle], base, id)
        const bands = isArchive || w > 0.082 ? [0.2, 0.76] : w > 0.056 ? [0.78] : []
        for (const t of bands) {
          scene.part(
            'block',
            'matte',
            '#d2be96',
            [mid + Math.sin(-angle) * (t - 0.5) * h, y + h * t, z + d / 2 + 0.002],
            [w * 0.71, isArchive ? 0.015 : 0.007, 0.004],
            [0, yaw, angle],
            base,
            id,
          )
        }
        // Occasional small organic gap between book clusters
        const gap = !isArchive && rand() < 0.16 ? 0.028 + rand() * 0.035 : 0.009 + rand() * 0.006
        x += w + gap
        bookIndex += 1
      }
      if (style === 0 || style === 4) {
        const stackCount = style === 0 ? 3 : 2
        for (let k = 0; k < stackCount; k++) {
          const stackH = 0.048 + rand() * 0.016
          const pos: V3 = [left + bay - 0.35 + (rand() - 0.5) * 0.03, y + stackH / 2 + k * 0.056, 0.082 + (rand() - 0.5) * 0.016]
          scene.part(
            'board',
            'matte',
            jackets[(row * 3 + k + j) % jackets.length],
            pos,
            [0.34 - k * 0.028, stackH, 0.25 - k * 0.012],
            [0, (rand() - 0.5) * 0.14, 0],
            base,
            library,
          )
        }
      } else if (style === 1) {
        box('matte', '#aaa591', [left + bay - 0.33, y + 0.105, 0.085], [0.32, 0.21, 0.285])
        box('matte', '#c8bda7', [left + bay - 0.33, y + 0.205, 0.085], [0.337, 0.032, 0.3])
        box('metal', brass, [left + bay - 0.33, y + 0.121, 0.23], [0.097, 0.045, 0.009])
      }
    }
  }
}
