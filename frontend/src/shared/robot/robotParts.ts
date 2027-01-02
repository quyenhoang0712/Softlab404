import type { Lang } from '../i18n'

/** What a robot is put together from: one of each, every one out of its own drawer. */
export const ROBOT_SLOTS = ['head', 'body', 'wheels', 'arms'] as const
export type RobotSlot = (typeof ROBOT_SLOTS)[number]

type Words = Readonly<Record<Lang, string>>

/** One of the three things to choose from in a drawer. */
export interface RobotPartChoice {
  /** What is saved: never renamed. */
  id: string
  /** Its enamel, `#rrggbb`. */
  colour: string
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
    { id: 'dome', colour: '#d8563f', name: { en: 'Red dome', vi: 'Vòm đỏ' } },
    { id: 'goggles', colour: '#e3a72f', name: { en: 'Yellow goggles', vi: 'Ống nhòm vàng' } },
    { id: 'bell', colour: '#2f8f95', name: { en: 'Teal bell', vi: 'Chuông xanh ngọc' } },
  ],
  body: [
    { id: 'barrel', colour: '#3f6fb5', name: { en: 'Blue barrel', vi: 'Thùng xanh dương' } },
    { id: 'crate', colour: '#e07b2c', name: { en: 'Orange crate', vi: 'Hộp cam' } },
    { id: 'pear', colour: '#6f9b4a', name: { en: 'Green pear', vi: 'Quả lê xanh lá' } },
  ],
  wheels: [
    { id: 'duo', colour: '#c8433a', name: { en: 'Two red wheels', vi: 'Hai bánh đỏ' } },
    { id: 'tracks', colour: '#d9a92e', name: { en: 'Yellow tracks', vi: 'Bánh xích vàng' } },
    { id: 'quad', colour: '#7a5bb0', name: { en: 'Four purple wheels', vi: 'Bốn bánh tím' } },
  ],
  arms: [
    { id: 'claw', colour: '#2f8f95', name: { en: 'Teal claws', vi: 'Càng xanh ngọc' } },
    { id: 'mitten', colour: '#d96a8b', name: { en: 'Pink mittens', vi: 'Găng hồng' } },
    { id: 'magnet', colour: '#3f6fb5', name: { en: 'Blue magnets', vi: 'Nam châm xanh dương' } },
  ],
}

export function findRobotPart(slot: RobotSlot, id: unknown): RobotPartChoice | null {
  return ROBOT_PARTS[slot].find(choice => choice.id === id) ?? null
}
