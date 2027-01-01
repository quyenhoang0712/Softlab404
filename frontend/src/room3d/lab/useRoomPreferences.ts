import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { softlabCore } from '../../shared/core'
import { track } from '../../shared/analyticsEvents'
import { localDaypart, type LightingMode } from '../scene/lighting'
import { PIP_LIGHTING_EVENT } from '../../pip/PipContext'
import { reportMacStudio } from '../../pip/host/macStudio'
import { requestMove } from '../../pip/room/labMischief'
import { attachStudyTimer, reportStudyDone, setStudying } from '../../pip/room/studySession'
import { getPhoneGuard, usePhoneGuard, watchPhoneGuard } from './phoneGuard'
import { changeLighting, getRoomState, resetTimer, setWorkMinutes, settleLamps, startTimer, tickTimer, updateRoomState, watchRoomState } from './roomState'
import type { LightingState } from './visionModel'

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

function setLighting(patch: Partial<LightingState>): void {
  if ('deskLampOn' in patch) {
    track('lighting_changed','lamp')
    softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'desk_lamp', value: Boolean(patch.deskLampOn) })
  }
  if ('lightBarOn' in patch) {
    track('lighting_changed','bar')
    softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'light_bar', value: Boolean(patch.lightBarOn) })
  }
  changeLighting(patch)
}

function applyLightingPreset(preset: LightingMode): void {
  track('lighting_changed',preset)
  softlabCore.events.emit('room.preference.changed', 'room', { roomId: 'node_01', key: 'lighting_preset', value: preset })
  changeLighting({ preset })
}

/** The room's preferences: the lighting and the daypart it follows, the desk clock's timer, and the decorative motion. */
export function useRoomPreferences() {
  const { lighting: set, timer, focusMoment, screenOn, sleep } = useSyncExternalStore(watchRoomState, getRoomState)
  const asleep = sleep !== null
  // Asleep, the lamps are off to whoever looks: switching one on wakes the room.
  const lighting = useMemo(() => (asleep ? { ...set, deskLampOn: false, lightBarOn: false, benchLampOn: false } : set), [set, asleep])
  const { preset } = lighting
  const daypart = useSyncExternalStore(
    preset === 'auto' ? watchLocalClock : manualClock,
    () => preset === 'auto' ? localDaypart(new Date()) : preset,
  )
  // Before paint, so the room opens lit right.
  useLayoutEffect(() => settleLamps(daypart), [daypart])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(PIP_LIGHTING_EVENT, { detail: daypart }))
  }, [daypart])

  // By the clock, not one long timer: a laptop that slept through the end rings as soon as it wakes.
  const running = timer.endsAt !== null
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => tickTimer(), 250)
    return () => window.clearInterval(id)
  }, [running])
  // PIP studies along: still and quiet while the work runs, a cheer when it is done.
  const working = running && timer.phase === 'work'
  useEffect(() => {
    setStudying(working)
    return () => setStudying(false)
  }, [working])
  usePhoneGuard(useSyncExternalStore(watchPhoneGuard, getPhoneGuard).on, working)
  const cheered = useRef(focusMoment)
  useEffect(() => {
    if (cheered.current === focusMoment) return
    cheered.current = focusMoment
    if (focusMoment === 'done') {
      requestMove('victory')
      reportStudyDone(getRoomState().timer.minutes)
    } else if (focusMoment === 'breakOver') requestMove('big_stretch')
  }, [focusMoment])
  useEffect(() => attachStudyTimer({
    start: minutes => {
      resetTimer()
      setWorkMinutes(minutes)
      startTimer()
    },
    stop: resetTimer,
    minutes: () => getRoomState().timer.minutes,
  }), [])
  // However it falls asleep and wakes, PIP goes along.
  useEffect(() => {
    if (!asleep) return
    reportMacStudio({ kind: 'room', asleep: true })
    return () => reportMacStudio({ kind: 'room', asleep: false })
  }, [asleep])
  // Leaving for the Terminal ends it: nothing would be left to keep its time.
  useEffect(() => () => {
    resetTimer()
    updateRoomState({ focusMoment: null, screenOn: false, sleep: null })
  }, [])

  return {
    lighting, daypart, setLighting, applyLightingPreset, timer, focusMoment, screenOn, asleep,
  }
}
