import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { softlabCore } from '../../../core'
import { track } from '../../../analytics/events'
import { followDaypart, localDaypart, type Daypart, type LightingMode } from '../../../scene/lighting'
import { PIP_LIGHTING_EVENT } from '../../../pip/PipContext'
import { DEFAULT_LIGHTING, type LightingState } from './visionModel'

// A minute-aligned check also picks up local clock and time-zone adjustments.
// Resume events catch up immediately after the browser or device was sleeping.
function watchLocalClock(notify: () => void) {
  let timer: number
  const refresh = () => {
    window.clearTimeout(timer)
    notify()
    timer = window.setTimeout(refresh, 60_000 - Date.now() % 60_000)
  }
  refresh()
  window.addEventListener('focus', refresh)
  window.addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', refresh)
  return () => {
    window.clearTimeout(timer)
    window.removeEventListener('focus', refresh)
    window.removeEventListener('pageshow', refresh)
    document.removeEventListener('visibilitychange', refresh)
  }
}
const manualClock = () => () => {}

/** The room's preferences: the clock format, the lighting and the daypart it follows, and the decorative motion. */
export function useRoomPreferences() {
  const [clock24h, setClock24hState] = useState(true)
  const setClock24h = useCallback((use24h: boolean) => {
    setClock24hState(use24h)
    softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'clock24h', value: use24h })
  }, [])
  const [lighting, setLightingState] = useState<LightingState>(DEFAULT_LIGHTING)
  const daypart = useSyncExternalStore(
    lighting.preset === 'auto' ? watchLocalClock : manualClock,
    () => lighting.preset === 'auto' ? localDaypart(new Date()) : lighting.preset,
  )
  // The lamps follow the time of day: off by day, on from sunset, set as the daypart changes (and
  // on the first render, so the room opens lit right); in between, each is the user's to switch.
  const [lampsDaypart, setLampsDaypart] = useState<Daypart | null>(null)
  if (lampsDaypart !== daypart) {
    setLampsDaypart(daypart)
    setLightingState(prev => followDaypart(prev, lampsDaypart, daypart))
  }
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(PIP_LIGHTING_EVENT, { detail: daypart }))
  }, [daypart])
  const [decorativePaused, setDecorativePausedState] = useState(false)
  const setDecorativePaused = useCallback((paused: boolean) => {
    setDecorativePausedState(paused)
    softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'decorative_paused', value: paused })
  }, [])

  const setLighting = useCallback((patch: Partial<LightingState>) => {
    if ('deskLampOn' in patch) {
      track('lighting_changed','lamp')
      softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'desk_lamp', value: Boolean(patch.deskLampOn) })
    }
    if ('lightBarOn' in patch) {
      track('lighting_changed','bar')
      softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'light_bar', value: Boolean(patch.lightBarOn) })
    }
    setLightingState(prev => ({ ...prev, ...patch }))
  }, [])

  const applyLightingPreset = useCallback((preset: LightingMode) => {
    track('lighting_changed',preset)
    softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'lighting_preset', value: preset })
    setLightingState(prev => ({ ...prev, preset }))
  }, [])

  return {
    clock24h, setClock24h, lighting, daypart, setLighting, applyLightingPreset, decorativePaused, setDecorativePaused,
  }
}
