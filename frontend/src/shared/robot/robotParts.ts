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
    { id: 'goggles', name: { en: 'Twin eyes', vi: 'Hai mắt ống nhòm' } },
    { id: 'screen', name: { en: 'Screen face', vi: 'Mặt màn hình' } },
    { id: 'dome', name: { en: 'Headphones', vi: 'Đầu tròn tai nghe' } },
  ],
  body: [
    { id: 'crate', name: { en: 'Hatch box', vi: 'Thân hộp có nắp' } },
    { id: 'suitcase', name: { en: 'Suitcase', vi: 'Thân vali' } },
    { id: 'toolbox', name: { en: 'Tool chest', vi: 'Thùng đồ nghề' } },
  ],
  wheels: [
    { id: 'tracks', name: { en: 'Tracks', vi: 'Bánh xích' } },
    { id: 'duo', name: { en: 'Two big wheels', vi: 'Hai bánh lớn' } },
    { id: 'rover', name: { en: 'Six small wheels', vi: 'Sáu bánh nhỏ' } },
  ],
  arms: [
    { id: 'claw', name: { en: 'Grippers', vi: 'Tay kẹp' } },
    { id: 'mitten', name: { en: 'Fingered hands', vi: 'Bàn tay ngón' } },
    { id: 'tripod', name: { en: 'Three fingers', vi: 'Tay ba ngón' } },
  ],
}

export function findRobotPart(slot: RobotSlot, id: unknown): RobotPartChoice | null {
  return ROBOT_PARTS[slot].find(choice => choice.id === id) ?? null
}
