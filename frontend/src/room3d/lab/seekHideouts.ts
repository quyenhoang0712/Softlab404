import type { InteractiveId } from './interactions'

/**
 * Hide-and-seek: where PIP stands for each object it hides by. Measured on pictures of the room: from the first view 47 to
 * 72 % of PIP shows, its face more than its feet, and some of it still does whichever way the room is turned.
 */
export const SEEK_HIDEOUTS: Partial<Record<InteractiveId, readonly [number, number, number]>> = {
  'electric-guitar': [-3.3, 0.75, 0.78],
  whiteboard: [-2.5, 0.006, -2.66],
  'bench-lamp': [-1.42, 0.753, -0.78],
  'soldering-station': [-1.06, 0.011, 0.38],
  'robot-arm': [-1.42, 0.754, -1.74],
  'snake-plant': [-0.94, 0.011, -1.94],
  'office-chair': [-2.62, 0.438, -0.66],
  'bench-notebook': [-1.98, 0.006, 0.38],
  'lab-door': [0.14, 0.006, -2.5],
}
