import { followDaypart, lightingModes, type Daypart } from '../scene/lighting'
import { primeChime, ringChime } from './chime'
import {
  BREAK_MINUTES, FOCUS_LIGHTING, freshPomodoro, isCounting, timeLeft, type FocusMoment, type Pomodoro, type WorkMinutes,
} from './focusSession'
import { DEFAULT_LIGHTING, type LightingState } from './visionModel'
import { musicEngine } from './music/musicEngine'

/** What the room and its popups share: the light, and the desk clock's timer. */
export interface RoomState {
  lighting: LightingState
  /** The daypart the lamps were last set for: until it changes, each is the visitor's to switch. */
  lampsDaypart: Daypart | null
  timer: Pomodoro
  /** While the timer counts down work: what its end gives back, the light, and silence if it put the music on. */
  focus: { lightingBefore: LightingState; startedMusic: boolean } | null
  /** The last thing that happened to the timer: PIP has a word for it. */
  focusMoment: FocusMoment | null
  /** The computer-vision screen on the main display: the Mac Studio's power button turns it on and off. */
  screenOn: boolean
  /** The room sleeps: dark and quiet, whatever `lighting` says, which stays as it was for when it wakes. `stoppedMusic`: it has music to give back. */
  sleep: { stoppedMusic: boolean } | null
}

const SETTINGS_KEY = 'softlab.room.settings.v1'
const LAMPS = ['deskLampOn', 'lightBarOn', 'benchLampOn'] as const
const LEVELS = ['deskLampLevel', 'lightBarLevel', 'benchLampLevel'] as const

/** The settings kept from the last visit. The timer, the screen and sleep are not kept: they end with the room. */
export function loadRoomState(): RoomState {
  const state: RoomState = { lighting: { ...DEFAULT_LIGHTING }, lampsDaypart: null, timer: freshPomodoro(), focus: null, focusMoment: null, screenOn: false, sleep: null }
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<RoomState> | null
    const preset = lightingModes.find(mode => mode === saved?.lighting?.preset)
    if (preset) state.lighting.preset = preset
    for (const lamp of LAMPS) {
      const on = saved?.lighting?.[lamp]
      if (typeof on === 'boolean') state.lighting[lamp] = on
    }
    for (const lamp of LEVELS) {
      const level = saved?.lighting?.[lamp]
      if (typeof level === 'number' && level >= 0 && level <= 1) state.lighting[lamp] = level
    }
    state.lampsDaypart = lightingModes.find((mode): mode is Daypart => mode !== 'auto' && mode === saved?.lampsDaypart) ?? null
  } catch {
    // Private mode, or not saved by us: the room as on a first visit.
  }
  return state
}

let current = loadRoomState()
const listeners = new Set<() => void>()

function set(next: RoomState): void {
  current = next
  for (const listener of [...listeners]) listener()
}

function save(): void {
  const { lighting, lampsDaypart, focus } = current
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lighting: focus?.lightingBefore ?? lighting, lampsDaypart }))
  } catch {
    // Private mode: it holds until the page is reloaded.
  }
}

export function getRoomState(): RoomState {
  return current
}

export function watchRoomState(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function updateRoomState(patch: Partial<RoomState>): void {
  set({ ...current, ...patch })
  save()
}

export function toggleScreen(): void {
  updateRoomState({ screenOn: !current.screenOn })
}

/** Lights out and music off. */
export function sleepRoom(): void {
  if (current.sleep) return
  const stoppedMusic = musicEngine.getSnapshot().playing
  if (stoppedMusic) musicEngine.togglePlay()
  updateRoomState({ sleep: { stoppedMusic } })
}

/** The room as it was before it slept. */
export function wakeRoom(): void {
  const { sleep } = current
  if (!sleep) return
  updateRoomState({ sleep: null })
  if (sleep.stoppedMusic && !musicEngine.getSnapshot().playing) musicEngine.togglePlay()
}

/** A change the visitor makes to the light: a sleeping room wakes for it. In a focus session it is theirs, not the session's: the end keeps it. */
export function changeLighting(patch: Partial<LightingState>): void {
  wakeRoom()
  const { lighting, focus } = current
  updateRoomState({
    lighting: { ...lighting, ...patch },
    focus: focus && { ...focus, lightingBefore: { ...focus.lightingBefore, ...patch } },
  })
}

/** Sets the lamps for the daypart when it has changed; during a focus session, the lamps to go back to. */
export function settleLamps(daypart: Daypart): void {
  const { lighting, lampsDaypart, focus } = current
  if (lampsDaypart === daypart) return
  set({
    ...current,
    lampsDaypart: daypart,
    ...(focus
      ? { focus: { ...focus, lightingBefore: followDaypart(focus.lightingBefore, lampsDaypart, daypart) } }
      : { lighting: followDaypart(lighting, lampsDaypart, daypart) }),
  })
  save()
}

/** Lights down and music on for the work, unless they are already. */
function beginFocus(): Pick<RoomState, 'focus' | 'lighting'> {
  const { focus, lighting } = current
  if (focus) return { focus, lighting }
  const snap = musicEngine.getSnapshot()
  const startedMusic = !snap.playing && snap.tracks.length > 0
  if (startedMusic) musicEngine.togglePlay()
  return { focus: { lightingBefore: lighting, startedMusic }, lighting: { ...lighting, ...FOCUS_LIGHTING } }
}

/** Gives the room back; music that was on before the work plays on. */
function endFocus(): Pick<RoomState, 'focus' | 'lighting'> {
  const { focus, lighting } = current
  if (focus?.startedMusic && musicEngine.getSnapshot().playing) musicEngine.togglePlay()
  return { focus: null, lighting: focus?.lightingBefore ?? lighting }
}

/** Starts the timer, or goes on from where it was paused. */
export function startTimer(now = Date.now()): void {
  const { timer } = current
  if (timer.endsAt !== null) return
  wakeRoom()
  primeChime()
  const running = { ...timer, endsAt: now + timer.leftMs }
  updateRoomState(timer.phase === 'work' ? { ...beginFocus(), timer: running, focusMoment: 'started' } : { timer: running })
}

/** What PIP has to say when the work is broken off; a break broken off is nothing to speak of. */
const brokenOff = (): Pick<RoomState, 'focusMoment'> => ({ focusMoment: current.focus ? 'stopped' : current.focusMoment })

export function pauseTimer(now = Date.now()): void {
  const { timer } = current
  if (timer.endsAt === null) return
  updateRoomState({ ...brokenOff(), ...endFocus(), timer: { ...timer, leftMs: timeLeft(timer, now), endsAt: null } })
}

export function resetTimer(): void {
  updateRoomState({ ...brokenOff(), ...endFocus(), timer: freshPomodoro(current.timer.minutes) })
}

export function setWorkMinutes(minutes: WorkMinutes): void {
  if (!isCounting(current.timer)) updateRoomState({ timer: freshPomodoro(minutes) })
}

/** Once the time is up: rings, and goes from the work into its break, or from the break back to a timer at rest. */
export function tickTimer(now = Date.now()): void {
  const { timer } = current
  if (timer.endsAt === null || now < timer.endsAt) return
  if (!musicEngine.silent()) ringChime()
  const breakMs = BREAK_MINUTES * 60_000
  updateRoomState(timer.phase === 'work'
    ? { ...endFocus(), timer: { ...timer, phase: 'break', leftMs: breakMs, endsAt: now + breakMs }, focusMoment: 'done' }
    : { timer: freshPomodoro(timer.minutes), focusMoment: 'breakOver' })
}
