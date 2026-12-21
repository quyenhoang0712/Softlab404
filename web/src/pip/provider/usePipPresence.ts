import { useEffect, useState } from 'react'
import { localDaypart, type Daypart } from '../../scene/lighting'
import type { PipThemeMode } from '../types'

export const PIP_LIGHTING_EVENT = 'softlab:lighting-daypart'

function daypartToTheme(daypart: Daypart): PipThemeMode {
  return daypart === 'night' || daypart === 'sunset' ? 'night' : 'day'
}

/** Whether PIP is shown, acting on its own, paused or quiet, and its day or night look (following the room's lighting). */
export function usePipPresence() {
  const [muted, setMuted] = useState(false)
  const [visible, setVisible] = useState(true)
  const [autoMode, setAutoModeState] = useState(true)
  const [paused, setPausedState] = useState(false)
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [spatialDebugOverlay, setSpatialDebugOverlay] = useState(false)
  const [theme, setTheme] = useState<PipThemeMode>(() => daypartToTheme(localDaypart(new Date())))

  // Sync with Room 01 day/night lighting preset events
  useEffect(() => {
    const onLighting = (event: Event) => {
      const detail = (event as CustomEvent<Daypart>).detail
      if (detail) {
        setTheme(daypartToTheme(detail))
      }
    }
    window.addEventListener(PIP_LIGHTING_EVENT, onLighting)
    return () => window.removeEventListener(PIP_LIGHTING_EVENT, onLighting)
  }, [])

  return {
    muted, setMuted, visible, setVisible, autoMode, setAutoModeState, paused, setPausedState,
    dashboardOpen, setDashboardOpen, spatialDebugOverlay, setSpatialDebugOverlay, theme, setTheme,
  }
}
