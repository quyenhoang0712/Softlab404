export const lightingModes = ['auto', 'morning', 'day', 'sunset', 'night'] as const
export type LightingMode = typeof lightingModes[number]
export type Daypart = Exclude<LightingMode, 'auto'>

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
  sunset: {
    sky: '#ffdbc0', ground: '#8c6c5b', ambient: .88,
    sun: '#ffa85e', sunPower: 2.6, direction: [7.5, 3.0, 2.0],
    fill: '#c4b0bc', fillPower: .56, shadowStrength: .72, shadowRadius: 11,
    exposure: 1.01, shelf: .38, ceiling: .76, lamp: 2.1, bar: 1.38, monitor: .45, laptop: .48,
  },
  night: {
    sky: '#b6c6e0', ground: '#8d7a69', ambient: 1.06,
    sun: '#becce8', sunPower: .64, direction: [2.1, 6, 5.8],
    fill: '#c3b8cf', fillPower: .3, shadowStrength: .44, shadowRadius: 9,
    exposure: 1.02, shelf: .84, ceiling: .96, lamp: 3.35, bar: 2.28, monitor: .9, laptop: 2.1,
  },
}
