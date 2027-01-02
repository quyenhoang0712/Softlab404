import type { Lang } from '../../../shared/i18n'

/*
 * A robot is drawn from a hundred small shapes, far too many to sort through. It comes apart into some two dozen pieces,
 * each one thing with a name. The small ones stay on the piece they are screwed to, and still take a colour of their own:
 * paint lands where the gun points, not on a whole piece.
 */

/** For each part from the drawers: which shapes make up which piece, the first that fits. `$1` is the side, or the number and side. */
const PIECES: Readonly<Record<string, readonly (readonly [RegExp, string])[]>> = {
  // Heads.
  goggles: [[/^(?:neck|post|yoke)$/, 'neck'], [/^(?:eye-\w+|eyelid)-(left|right)$/, 'eye-$1'], [/^ear-(left|right)$/, 'ear-$1'], [/^(?:slot|aerial)$/, 'slot']],
  screen: [[/^neck$/, 'neck'], [/^face-(?:rim|glass)$/, 'face'], [/^ear(?:-cap)?-(left|right)$/, 'ear-$1'], [/./, 'head-shell']],
  dome: [[/^neck$/, 'neck'], [/^face-(?:rim|glass)$/, 'face'], [/^ear(?:cup|-cap)-(left|right)$/, 'earcup-$1'], [/^headband$/, 'headband'], [/./, 'head-shell']],
  // Bodies.
  crate: [[/^(?:main-board|gyro|speaker)$/, 'innards'], [/^(?:hatch.*|bolt-[1-4]|gauge|chest-.*)$/, 'hatch'], [/^bolt-[5-8]$/, 'side-plate-left'], [/^bolt-\d+$/, 'side-plate-right'], [/^side-plate-(left|right)$/, 'side-plate-$1'], [/./, 'body-shell']],
  suitcase: [[/^(?:main-board|gyro|speaker)$/, 'innards'], [/^(?:strap|buckle)-(left|right)$/, 'strap-$1'], [/^case-handle$/, 'case-handle'], [/./, 'body-shell']],
  toolbox: [[/^(?:main-board|gyro|speaker)$/, 'innards'], [/^(?:chest-.*|latch-.*)$/, 'chest-lid'], [/^drawer(?:-pull)?-(\d)$/, 'drawer-$1'], [/./, 'body-shell']],
  // What it rolls on.
  tracks: [[/^battery/, 'battery'], [/^(?:belt|guard)-(left|right)$/, 'belt-$1'], [/^(?:idler|roller|hubcap)-\d-(left|right)$/, 'rollers-$1'], [/./, 'bed']],
  duo: [[/^battery/, 'battery'], [/^mudguard-(left|right)$/, 'mudguard-$1'], [/^(?:tyre|rim|hubcap)-(left|right)$/, 'wheel-$1'], [/^castor/, 'castor'], [/./, 'bed']],
  rover: [[/^battery/, 'battery'], [/^(?:tyre|rim|hubcap)-(\d-(?:left|right))$/, 'wheel-$1'], [/./, 'bed']],
}
/** The arms differ only in their hands. */
const ARM: readonly (readonly [RegExp, string])[] = [[/^(?:rail|carriage|rail-bolt|shoulder)-(left|right)$/, 'shoulder-$1'], [/^(?:upper-arm|elbow|forearm|wrist)-(left|right)$/, 'arm-$1'], [/^.*-(left|right)$/, 'hand-$1']]

/** The piece that a shape belongs to. */
export function pieceOf(partId: string, shape: string): string {
  for (const [fits, piece] of PIECES[partId] ?? ARM) {
    const found = fits.exec(shape)
    if (found) return piece.replace('$1', found[1] ?? '')
  }
  throw new Error(`${shape} of ${partId} belongs to no piece`)
}

/** What they are called; `-2` and `-left` after one of these tell it from its likes. */
const NAMES: Readonly<Record<string, Readonly<Record<Lang, string>>>> = {
  neck: { en: 'Neck', vi: 'Cổ' },
  eye: { en: 'Eye', vi: 'Mắt' },
  ear: { en: 'Ear', vi: 'Tai' },
  earcup: { en: 'Earcup', vi: 'Ốp tai nghe' },
  headband: { en: 'Headband', vi: 'Quai tai nghe' },
  slot: { en: 'Brain slot', vi: 'Khe cắm não' },
  face: { en: 'Face', vi: 'Mặt' },
  'head-shell': { en: 'Head shell', vi: 'Vỏ đầu' },
  'body-shell': { en: 'Body shell', vi: 'Vỏ thân' },
  hatch: { en: 'Hatch', vi: 'Nắp bụng' },
  'side-plate': { en: 'Side plate', vi: 'Tấm hông' },
  innards: { en: 'Innards', vi: 'Ruột máy' },
  strap: { en: 'Strap', vi: 'Đai' },
  'case-handle': { en: 'Handle', vi: 'Quai xách' },
  'chest-lid': { en: 'Chest lid', vi: 'Nắp thùng' },
  drawer: { en: 'Drawer', vi: 'Ngăn kéo' },
  bed: { en: 'Chassis', vi: 'Khung gầm' },
  battery: { en: 'Battery', vi: 'Cục pin' },
  belt: { en: 'Track', vi: 'Dây xích' },
  rollers: { en: 'Rollers', vi: 'Cụm con lăn' },
  mudguard: { en: 'Mudguard', vi: 'Chắn bùn' },
  wheel: { en: 'Wheel', vi: 'Bánh xe' },
  castor: { en: 'Castor', vi: 'Bánh phụ' },
  shoulder: { en: 'Shoulder', vi: 'Vai' },
  arm: { en: 'Arm', vi: 'Cánh tay' },
  hand: { en: 'Hand', vi: 'Bàn tay' },
}
const SIDES = { left: { en: 'left', vi: 'trái' }, right: { en: 'right', vi: 'phải' } } as const

export function pieceName(id: string, lang: Lang): string {
  const [, base, number, side] = /^(.+?)(?:-(\d))?(?:-(left|right))?$/.exec(id)!
  const name = NAMES[base]?.[lang]
  if (!name) throw new Error(`No name for the piece ${id}`)
  return [name, number, side && SIDES[side as 'left' | 'right'][lang]].filter(Boolean).join(' ')
}
