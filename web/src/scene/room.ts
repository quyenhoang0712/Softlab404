import { architecture, shadows } from './architecture'
import { bookcase } from './library'
import { taskChair } from './seating'
import { Interior, halfPi, placement } from './interior'
import { tree } from './greenery'
import { workstation } from './workstation'

export { makeMonitor } from './workstation'
export { monitorPosition, monitorYaw, monitorScale, lampPosition, barPosition } from './workstationLayout'

function floorRug(scene: Interior) {
  const rug = placement([1.72, 0.019, 0.3], -0.16)
  scene.part('board', 'fabric', '#b5a084', [0, 0, 0], [2.58, 0.02, 2.89], undefined, rug)
  scene.part('board', 'fabric', '#d1c1a5', [0, 0.01, 0], [2.53, 0.007, 2.84], undefined, rug)
  for (const side of [-1, 1]) {
    for (const inset of [0.1, 0.14]) {
      scene.part('block', 'fabric', '#a68e6e', [side * (1.28 - inset), 0.016, 0], [0.012, 0.003, 2.86 - inset * 2], undefined, rug)
      scene.part('block', 'fabric', '#a68e6e', [0, 0.016, side * (1.43 - inset)], [2.55 - inset * 2, 0.003, 0.012], undefined, rug)
    }
    for (let i = 0; i < 46; i++) {
      scene.part(
        'block',
        'fabric',
        '#cabb9f',
        [-1.2 + i * 0.053, 0.002, side * 1.472],
        [0.015, 0.008, 0.071],
        [0, 0.08 * Math.sin(i), 0],
        rug,
      )
    }
  }
}

export function makeRoom() {
  const scene = new Interior()
  const updateWindow = architecture(scene)
  bookcase(scene, placement([-3.48, 0, 1.73], halfPi), 2.25, 2, 40, true)
  bookcase(scene, placement([1.44, 0, -2.54]), 1.28, 1, 26, false)
  taskChair(scene)
  const equipment = workstation(scene)
  floorRug(scene)
  const floorCanopy = tree(scene, [3.23, 0.01, -0.66], 1.1, 21)
  // A small ceramic planter sits on the free return, under the window.
  const deskCanopy = tree(scene, [-3.43, 0.99, -2.46], 0.32, 87)
  shadows(scene)
  return { ...scene.finish(), ...equipment, canopies: [floorCanopy, deskCanopy], updateWindow }
}
