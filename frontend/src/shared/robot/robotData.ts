import { BARE_METAL, findRobotPart, ROBOT_SLOTS, type RobotSlot } from './robotParts'

/*
 * The visitor's own robot, in one record for everything done with it: building it, teaching it, playing with it and
 * mending it all read and write this, and nothing else. Kept in this browser only. So far only the building is made:
 * `learned`, `personality` and `faults` are there, and keep what they are given, for what comes after.
 */

/**
 * Goes up when the record changes shape or meaning: then `readRobotData` learns to read the older one.
 * 2: parts are bare metal until they are painted. In 1 each came in an enamel of its own, which nobody had chosen.
 * 3: a new robot stands dark until its brain is fitted; those of 1 and 2 were saved awake and keep theirs. The parts were
 * drawn anew, and five of them became something else: see `REPLACED`.
 */
export const ROBOT_DATA_VERSION = 3
/** What took the place of a part that versions 1 and 2 knew. */
const REPLACED: Readonly<Record<string, string>> = { bell: 'screen', barrel: 'suitcase', pear: 'toolbox', quad: 'rover', magnet: 'tripod' }
export const ROBOT_KEY = 'softlab.robot'
export const ROBOT_NAME_MAX = 16

/** A part that is on the robot: which one, and its colour (bare metal; a later phase may paint it). */
export interface RobotPart { id: string; colour: string }

/** Something it was taught, and how well it knows it: 0 … 1. */
export interface RobotSkill { id: string; level: number; at: number }

/** What it is like, each 0 … 1. */
export const ROBOT_TRAITS = ['energy', 'curiosity', 'courage', 'kindness'] as const
export type RobotTrait = (typeof ROBOT_TRAITS)[number]

/** Something wrong with it now. */
export interface RobotFault { id: string; part: RobotSlot | 'brain'; at: number }

/** How its paint shines once it is dry. */
export const PAINT_FINISHES = ['satin', 'gloss', 'metallic'] as const
export type PaintFinish = (typeof PAINT_FINISHES)[number]

export interface Robot {
  /** Empty until it is given one. */
  name: string
  parts: Record<RobotSlot, RobotPart>
  /** Fitted last, after its circuits pass; dark and still until then. */
  brain: boolean
  /** It has been through the spray booth, and came out painted or silver, as its owner wished. */
  painted: boolean
  finish: PaintFinish
  builtAt: number
  learned: RobotSkill[]
  personality: Record<RobotTrait, number>
  faults: RobotFault[]
}

export interface RobotData {
  version: typeof ROBOT_DATA_VERSION
  /** Chosen from the drawers and not put together yet: the ids of the parts. */
  chosen: Partial<Record<RobotSlot, string>>
  /** The one that stands on the bench. */
  robot: Robot | null
}

export type ChosenParts = Record<RobotSlot, string>

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const unit = (value: unknown, otherwise: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : otherwise)
const time = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const COLOUR = /^#[0-9a-f]{6}$/i

export function emptyRobotData(): RobotData {
  return { version: ROBOT_DATA_VERSION, chosen: {}, robot: null }
}

/** One line, no spaces round it or doubled in it, and not too long. Cut by letters, so none is halved. */
export function cleanRobotName(name: string): string {
  return [...name.replace(/\s+/g, ' ').trim().normalize('NFC')].slice(0, ROBOT_NAME_MAX).join('').trim()
}

/** The part a saved id means today, or null. */
function readPart(slot: RobotSlot, id: unknown, version: number) {
  return findRobotPart(slot, version < 3 && typeof id === 'string' && Object.hasOwn(REPLACED, id) ? REPLACED[id] : id)
}

function readRobot(saved: unknown, version: number): Robot | null {
  if (!isObject(saved) || !isObject(saved.parts)) return null
  const painted = version >= 2
  const parts = {} as Record<RobotSlot, RobotPart>
  for (const slot of ROBOT_SLOTS) {
    const part = saved.parts[slot]
    const choice = isObject(part) ? readPart(slot, part.id, version) : null
    // Without one of its parts it is no robot.
    if (!choice || !isObject(part)) return null
    parts[slot] = { id: choice.id, colour: painted && typeof part.colour === 'string' && COLOUR.test(part.colour) ? part.colour : BARE_METAL }
  }
  const list = (value: unknown) => (Array.isArray(value) ? value.filter(isObject).filter(entry => typeof entry.id === 'string') : [])
  const nature = isObject(saved.personality) ? saved.personality : {}
  return {
    name: typeof saved.name === 'string' ? cleanRobotName(saved.name) : '',
    parts,
    brain: version < 3 ? true : saved.brain === true,
    painted: saved.painted === true,
    finish: PAINT_FINISHES.find(finish => finish === saved.finish) ?? 'satin',
    builtAt: time(saved.builtAt),
    learned: list(saved.learned).map(skill => ({ id: String(skill.id), level: unit(skill.level, 0), at: time(skill.at) })),
    personality: Object.fromEntries(ROBOT_TRAITS.map(trait => [trait, unit(nature[trait], 0.5)])) as Record<RobotTrait, number>,
    faults: list(saved.faults)
      .filter(fault => fault.part === 'brain' || ROBOT_SLOTS.includes(fault.part as RobotSlot))
      .map(fault => ({ id: String(fault.id), part: fault.part as RobotFault['part'], at: time(fault.at) })),
  }
}

/** Whatever was saved, as a record of today's shape: what cannot be read is left out, never guessed at. */
export function readRobotData(saved: unknown): RobotData {
  const data = emptyRobotData()
  // No version, or one from a later softlab: its parts may mean something else.
  if (!isObject(saved) || (saved.version !== 1 && saved.version !== 2 && saved.version !== ROBOT_DATA_VERSION)) return data
  data.robot = readRobot(saved.robot, saved.version)
  const chosen = isObject(saved.chosen) ? saved.chosen : {}
  for (const slot of ROBOT_SLOTS) {
    const choice = readPart(slot, chosen[slot], saved.version)
    if (choice && !data.robot) data.chosen[slot] = choice.id
  }
  return data
}

/** All four chosen, or null while one is missing. */
export function allChosen(chosen: RobotData['chosen']): ChosenParts | null {
  return ROBOT_SLOTS.every(slot => findRobotPart(slot, chosen[slot])) ? { ...chosen } as ChosenParts : null
}

/** A new robot of these parts: it stands without a brain yet, knows nothing, has no faults, and is of an even temper. */
export function newRobot(chosen: ChosenParts, now: number): Robot {
  return {
    name: '',
    parts: Object.fromEntries(ROBOT_SLOTS.map(slot => [slot, { id: chosen[slot], colour: BARE_METAL }])) as Record<RobotSlot, RobotPart>,
    brain: false,
    painted: false,
    finish: 'satin',
    builtAt: now,
    learned: [],
    personality: Object.fromEntries(ROBOT_TRAITS.map(trait => [trait, 0.5])) as Record<RobotTrait, number>,
    faults: [],
  }
}
