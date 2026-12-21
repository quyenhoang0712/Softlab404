export const lightingModes = ['auto', 'morning', 'day', 'sunset', 'night'] as const
export type LightingMode = typeof lightingModes[number]
export type Daypart = Exclude<LightingMode, 'auto'>

/** The evening dayparts: the lamps on, stronger and reaching further. */
export function isEvening(daypart: Daypart) {
  return daypart === 'sunset' || daypart === 'night'
}

/** The three lamps the time of day switches: the desk lamp, the monitor's light bar, the bench lamp. */
export interface DaypartLamps {
  deskLampOn: boolean
  lightBarOn: boolean
  benchLampOn: boolean
}

/** By day (morning, day) the window lights the room and the lamps are off; from sunset they are on. */
export function lampsForDaypart(daypart: Daypart): DaypartLamps {
  const on = isEvening(daypart)
  return { deskLampOn: on, lightBarOn: on, benchLampOn: on }
}

/**
 * The lamps follow the time of day: when the daypart changes (a preset picked, or `auto` crossing
 * an hour), and on the first reading (`from` null), the three lamps are set for it. Between changes
 * the state is the user's: each lamp stays as they switched it.
 */
export function followDaypart<S extends DaypartLamps>(state: S, from: Daypart | null, to: Daypart): S {
  if (from === to) return state
  const lamps = lampsForDaypart(to)
  if (state.deskLampOn === lamps.deskLampOn && state.lightBarOn === lamps.lightBarOn && state.benchLampOn === lamps.benchLampOn) return state
  return { ...state, ...lamps }
}

export function localDaypart(date: Date): Daypart {
  const hour = date.getHours()
  if (hour < 6 || hour >= 19) return 'night'
  if (hour < 10) return 'morning'
  if (hour < 17) return 'day'
  return 'sunset'
}

// Directions are relative to the open sides of the existing miniature.
interface RoomLight {
  sky: string
  ground: string
  ambient: number
  sun: string
  sunPower: number
  direction: [number, number, number]
  fill: string
  fillPower: number
  shadowStrength: number
  shadowRadius: number
  exposure: number
  shelf: number
  ceiling: number
  lamp: number
  bar: number
  monitor: number
  laptop: number
}

export const roomLight: Record<Daypart, RoomLight> = {
  morning: {
    sky: '#ffeed4', ground: '#9c8369', ambient: 1.38,
    sun: '#ffd7a3', sunPower: 2.2, direction: [5.8, 5.8, 2.8],
    fill: '#e8dcc8', fillPower: .68, shadowStrength: .56, shadowRadius: 9,
    exposure: 1.03, shelf: .2, ceiling: .52, lamp: 1.25, bar: .88, monitor: .24, laptop: .24,
  },
  day: {
    sky: '#fff9ef', ground: '#9e8d79', ambient: 1.62,
    sun: '#fff0d8', sunPower: 2.38, direction: [3.8, 8.6, 5.2],
    fill: '#e6e1d5', fillPower: .82, shadowStrength: .6, shadowRadius: 7,
    exposure: 1.03, shelf: .1, ceiling: .4, lamp: 1.02, bar: .75, monitor: .18, laptop: .18,
  },
  // Evening and night: a warm, well-lit room (the walls, the glass board, the pegboard and the bench
  // all read clearly), the lamps doing the work the sun did.
  sunset: {
    sky: '#ffdcc2', ground: '#9a7864', ambient: 1.3,
    sun: '#ffa85e', sunPower: 2.6, direction: [7.5, 3.0, 2.0],
    fill: '#d8c2c4', fillPower: .88, shadowStrength: .66, shadowRadius: 11,
    exposure: 1.07, shelf: .56, ceiling: .9, lamp: 2.6, bar: 1.75, monitor: .45, laptop: .48,
  },
  night: {
    sky: '#c4cfe2', ground: '#a08a76', ambient: 1.52,
    sun: '#becce8', sunPower: .72, direction: [2.1, 6, 5.8],
    fill: '#d6c8c8', fillPower: .72, shadowStrength: .4, shadowRadius: 9,
    exposure: 1.1, shelf: 1.05, ceiling: 1.1, lamp: 3.9, bar: 2.7, monitor: .9, laptop: 2.1,
  },
}
