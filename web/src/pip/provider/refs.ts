import { useRef, useState, type MutableRefObject } from 'react'
import type { TerminalSpatialMap } from '../spatial/terminalEnvironment'

/** Runs a command in the open Terminal. With `approach`, by its button, pressed once PIP has got to it. */
export type PipCommandRunner = (cmd: string, approach?: (arrived: () => void) => void) => void

/** The mutable bookkeeping PIP's hooks share: timestamps, counters and timers that never cause a render. */
export interface PipRefs {
  readonly spatialMap: MutableRefObject<TerminalSpatialMap | null>
  readonly lastKeystrokeMs: MutableRefObject<number>
  readonly lastActivityMs: MutableRefObject<number>
  readonly lastScrollMs: MutableRefObject<number>
  readonly speechId: MutableRefObject<number>
  readonly introTimer: MutableRefObject<number | null>
  readonly introActive: MutableRefObject<boolean>
  readonly bootNotified: MutableRefObject<boolean>
  readonly recentClickTimestamps: MutableRefObject<number[]>
  readonly recentErrorCount: MutableRefObject<number>
  readonly recentSuccessCount: MutableRefObject<number>
  readonly pointerNear: MutableRefObject<boolean>
  readonly commandRunner: MutableRefObject<PipCommandRunner | null>
  readonly errorHintAt: MutableRefObject<number>
  readonly nextQuip: MutableRefObject<Map<string, number>>
  readonly nextPoke: MutableRefObject<number>
  readonly roomOnline: MutableRefObject<boolean>
  readonly lastMoodSpokeAt: MutableRefObject<number>
  readonly lastIgnoredAtMs: MutableRefObject<number>
  /** How many events PIP had felt when the command now running was entered. */
  readonly feltBeforeCommand: MutableRefObject<number>
}

export function usePipRefs(): PipRefs {
  const spatialMap = useRef<TerminalSpatialMap | null>(null)
  const lastKeystrokeMs = useRef<number>(0)
  const lastActivityMs = useRef<number>(Date.now())
  const lastScrollMs = useRef<number>(0)
  const speechId = useRef<number>(0)
  const introTimer = useRef<number | null>(null)
  const introActive = useRef<boolean>(false)
  const bootNotified = useRef<boolean>(false)
  const recentClickTimestamps = useRef<number[]>([])
  const recentErrorCount = useRef<number>(0)
  const recentSuccessCount = useRef<number>(0)
  const pointerNear = useRef<boolean>(false)
  const commandRunner = useRef<PipCommandRunner | null>(null)
  const errorHintAt = useRef(0)
  const nextQuip = useRef(new Map<string, number>())
  const nextPoke = useRef(0)
  const roomOnline = useRef(false)
  const lastMoodSpokeAt = useRef(0)
  const lastIgnoredAtMs = useRef(0)
  const feltBeforeCommand = useRef(0)
  // One object for the provider's lifetime: every field is a ref, so it never needs rebuilding.
  const [refs] = useState<PipRefs>(() => ({
    spatialMap, lastKeystrokeMs, lastActivityMs, lastScrollMs, speechId, introTimer, introActive, bootNotified,
    recentClickTimestamps, recentErrorCount, recentSuccessCount, pointerNear, commandRunner, errorHintAt, nextQuip, nextPoke,
    roomOnline, lastMoodSpokeAt, lastIgnoredAtMs, feltBeforeCommand,
  }))
  return refs
}
