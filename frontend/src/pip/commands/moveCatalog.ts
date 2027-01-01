import type { BuddyMoveId } from '../room/labMischief'

export interface PipMoveCatalogEntry {
  readonly id: BuddyMoveId
  readonly en: string
  readonly vi: string
  readonly aliases?: readonly string[]
}

/** PIP's moves, shown first in 'pip play list'; their Vietnamese names work in its place. */
export const PIP_MOVE_CATALOG: readonly PipMoveCatalogEntry[] = [
  { id: 'twirl', en: 'spin in place', vi: 'xoay vòng' },
  { id: 'wiggle', en: 'wiggle side to side', vi: 'lắc lư' },
  { id: 'clap', en: 'clap with bounces', vi: 'vỗ tay' },
  { id: 'hum', en: 'hum a tune', vi: 'ngân nga' },
  { id: 'backflip', en: 'full backward flip', vi: 'lộn ngược' },
  { id: 'jumping_jacks', en: 'three jumping jacks', vi: 'nhảy dang tay' },
  { id: 'robot_dance', en: 'stiff robot dance', vi: 'nhảy robot', aliases: ['nhảy rô-bốt'] },
  { id: 'victory', en: 'cheer in victory', vi: 'ăn mừng' },
  { id: 'peekaboo', en: 'hide and peek', vi: 'ú òa' },
  { id: 'toe_circle', en: 'draw toe circles', vi: 'xoay mũi chân' },
  { id: 'stomp', en: 'stomp one foot', vi: 'giậm chân', aliases: ['dậm chân'] },
  { id: 'hmph', en: 'turn away hmph', vi: 'hứ quay đi' },
  { id: 'kick_pebble', en: 'kick a pebble', vi: 'đá viên sỏi' },
  { id: 'slump', en: 'slump down low', vi: 'ngồi xụi lơ' },
  { id: 'big_stretch', en: 'stretch and yawn', vi: 'vươn vai' },
  { id: 'look_out', en: 'scan the horizon', vi: 'ngó quanh' },
  { id: 'scratch_head', en: 'scratch its head', vi: 'gãi đầu' },
  { id: 'sneeze', en: 'sneeze and shake', vi: 'hắt xì' },
]
