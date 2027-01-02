import type { Lang } from '../i18n'

/** What a robot is put together from: one of each, every one out of its own drawer. */
export const ROBOT_SLOTS = ['head', 'body', 'wheels', 'arms'] as const
export type RobotSlot = (typeof ROBOT_SLOTS)[number]

type Words = Readonly<Record<Lang, string>>

/** What every part is made of, as it comes from its drawer: bare silver, not painted yet. */
export const BARE_METAL = '#c0c7cf'

/** One of the three things to choose from in a drawer. */
export interface RobotPartChoice {
  /** What is saved: never renamed. */
  id: string
  name: Words
}

export const ROBOT_SLOT_NAMES: Readonly<Record<RobotSlot, Words>> = {
  head: { en: 'Head', vi: 'Đầu' },
  body: { en: 'Body', vi: 'Thân' },
  wheels: { en: 'Wheels', vi: 'Bánh xe' },
  arms: { en: 'Arms', vi: 'Tay' },
}

/** What lies in the four drawers, left to right. */
export const ROBOT_PARTS: Readonly<Record<RobotSlot, readonly [RobotPartChoice, RobotPartChoice, RobotPartChoice]>> = {
  head: [
    { id: 'dome', name: { en: 'Slit visor', vi: 'Vòm khe sáng' } },
    { id: 'goggles', name: { en: 'Twin cameras', vi: 'Hai ống kính' } },
    { id: 'bell', name: { en: 'Single eye', vi: 'Mắt đơn' } },
  ],
  body: [
    { id: 'barrel', name: { en: 'Round hull', vi: 'Thân trụ' } },
    { id: 'crate', name: { en: 'Armoured box', vi: 'Thân giáp' } },
    { id: 'pear', name: { en: 'V torso', vi: 'Thân chữ V' } },
  ],
  wheels: [
    { id: 'duo', name: { en: 'Two big wheels', vi: 'Hai bánh lớn' } },
    { id: 'tracks', name: { en: 'Steel tracks', vi: 'Bánh xích thép' } },
    { id: 'quad', name: { en: 'Rover wheels', vi: 'Bốn bánh địa hình' } },
  ],
  arms: [
    { id: 'claw', name: { en: 'Grippers', vi: 'Tay kẹp' } },
    { id: 'mitten', name: { en: 'Fingered hands', vi: 'Bàn tay ngón' } },
    { id: 'magnet', name: { en: 'Magnets', vi: 'Nam châm' } },
  ],
}

export function findRobotPart(slot: RobotSlot, id: unknown): RobotPartChoice | null {
  return ROBOT_PARTS[slot].find(choice => choice.id === id) ?? null
}
