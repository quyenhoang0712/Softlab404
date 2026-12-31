import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import type { VisionContextValue } from '../../lab/VisionContext'
import { isEvening, roomLight } from '../lighting'
import type { makeMonitor, makeRoom } from '../room'
import type { RoomMotion } from '../roomMotion'
import { aimDeskLamp, AMBER_WARM, BENCH_SPOT, BULB_GLOW, LAMP_BULB_GLOW, LAMP_REACH, NEUTRAL_WARM } from '../roomView'

type Room = ReturnType<typeof makeRoom>
type Monitor = ReturnType<typeof makeMonitor>

/** How much of the daylight is left in the room while it sleeps: enough to find the way to the switch. */
const ASLEEP = 0.16

/**
 * The room's light for the time of day and the visitor's switches: the five lights the scene draws,
 * the lamps' fades (RoomMotion), the glowing bulbs and strips, and the exposure.
 */
export function useRoomLighting({
  vision,
  motion,
  parts,
  lightBarStrip,
  scene,
  gl,
  invalidate,
}: {
  vision: VisionContextValue
  motion: RoomMotion
  /** What makeRoom built: its lamps, bulbs, glowing panels and window. */
  parts: Room
  lightBarStrip: Monitor['lightBarStrip']
  scene: T.Scene
  gl: T.WebGLRenderer
  invalidate: () => void
}) {
  const { accentLights, benchLamp, lampBulb, shelfWash, cabinetLighting, laptopDisplay, updateWindow, deskLampHead } = parts
  const hemiLightRef = useRef<T.HemisphereLight>(null)
  const keyLightRef = useRef<T.DirectionalLight>(null)
  const fillLightRef = useRef<T.DirectionalLight>(null)
  const lampLightRef = useRef<T.SpotLight>(null)
  const barLightRef = useRef<T.PointLight>(null)

  const { lightBarOn, deskLampOn, benchLampOn, warmth, brightness } = vision.lighting
  // Each lamp as bright as it was set, dark when off.
  const lamp = deskLampOn ? vision.lighting.deskLampLevel : 0
  const bar = lightBarOn ? vision.lighting.lightBarLevel : 0
  const bench = benchLampOn ? vision.lighting.benchLampLevel : 0
  const mood = roomLight[vision.daypart]
  // The lamps pool warmer and stronger on the desk and the bench as the light outside goes.
  const evening = isEvening(vision.daypart)
  const lampBoost = evening ? 1.5 : 1
  // ...and reach further: the lamps' and the shelves' lights carry 40 % further in the evening.
  const lampReach = evening ? 1.4 : 1
  // Each lamp fades in and out (RoomMotion); the first setting is taken at once.
  const lampsSetRef = useRef(false)
  useLayoutEffect(() => {
    motion.setLamps({ lamp, bar, bench }, !lampsSetRef.current)
    motion.setAsleep(vision.asleep, !lampsSetRef.current)
    lampsSetRef.current = true
    invalidate()
  }, [motion, lamp, bar, bench, vision.asleep, invalidate])
  // The desk lamp points at the desk from the built-in lamp's head; the bought lamp moves it (useRoomResources).
  useLayoutEffect(() => {
    if (lampLightRef.current) aimDeskLamp(lampLightRef.current, deskLampHead)
  }, [deskLampHead])
  const warmColor = useMemo(() => NEUTRAL_WARM.clone().lerp(AMBER_WARM, warmth), [warmth])
  const sunlight = useMemo(
    () => new T.Color(mood.sun).multiply(new T.Color('white').lerp(AMBER_WARM, warmth * .26)),
    [mood, warmth],
  )

  // The shadow camera is static between periods. Re-bake only when the sun moves.
  useLayoutEffect(() => {
    if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
    updateWindow(vision.daypart)
    gl.toneMappingExposure = mood.exposure
    laptopDisplay.emissiveIntensity = mood.laptop
    invalidate()
  }, [vision.daypart, mood, gl, laptopDisplay, updateWindow, invalidate])

  // Display compartments and the bench glow warmer as the day goes on.
  const accentLevel = brightness * (0.35 + mood.shelf)
  // The desk lamp pools on the desk top; at full strength it burned a hot spot onto the wall beside it.
  const lampLevel = mood.lamp * brightness * 0.8 * lampBoost
  // Reflections follow the daylight: full by day, a third of it at night.
  // In the evening the lit lamps keep the walls and the floor's sheen up: never under 0.3.
  const environmentLevel = brightness * Math.max(0.12 + 0.22 * Math.min(1, mood.sunPower / 2.4), evening ? 0.3 : 0)

  /**
   * The lamps as they fade (RoomMotion's levels), and the daylight as the blind and sleep let it in. With
   * `materials`, the glowing bulbs and strip too (not during the reconstruction, which drives them).
   */
  const applyLights = useCallback((scale: number, materials: boolean) => {
    const lamps = motion.lightLevels(), blindNow = lamps.blind
    const day = ASLEEP + (1 - ASLEEP) * lamps.awake
    if (lampLightRef.current) {
      lampLightRef.current.intensity = lampLevel * lamps.lamp * scale
      lampLightRef.current.distance = LAMP_REACH.lamp * lampReach
    }
    if (barLightRef.current) {
      barLightRef.current.intensity = mood.bar * brightness * (evening ? 1.25 : 1) * lamps.bar * scale
      barLightRef.current.distance = LAMP_REACH.bar * lampReach
    }
    for (const a of accentLights) {
      // The bench's pools follow its lamp; the shelves' lights glow brighter in the evening.
      a.light.intensity = a.base * accentLevel * (a.bench ? lamps.bench * lampBoost * 1.3 : evening ? 1.3 : 1) * lamps.awake * scale
      a.light.distance = (a.light.userData.reach ??= a.light.distance) * lampReach
    }
    // The bench lamp's spot: about 5 lux on the board from 0.4 m, over twice the daylight there.
    benchLamp.light.intensity = BENCH_SPOT * brightness * lampBoost * lamps.bench * scale
    benchLamp.light.distance = LAMP_REACH.bench * lampReach
    if (!materials) return
    lampBulb.emissiveIntensity = .025 + (BULB_GLOW * brightness - .025) * lamps.lamp
    lightBarStrip.emissiveIntensity = .025 + (mood.bar * brightness - .025) * lamps.bar
    if (benchLamp.bulb) benchLamp.bulb.emissiveIntensity = .025 + (BULB_GLOW * brightness - .025) * lamps.bench
    // The blind shades the room: the sun and, a little, the sky.
    if (keyLightRef.current) keyLightRef.current.intensity = mood.sunPower * brightness * (1 - .5 * blindNow) * day
    if (hemiLightRef.current) hemiLightRef.current.intensity = mood.ambient * brightness * (1 - .12 * blindNow) * day
    if (fillLightRef.current) fillLightRef.current.intensity = mood.fillPower * brightness * day
    scene.environmentIntensity = environmentLevel * day
    // What glows by itself goes out with the lamps.
    shelfWash.emissiveIntensity = mood.shelf * brightness * lamps.awake
    cabinetLighting.emissiveIntensity = mood.ceiling * brightness * lamps.awake
    laptopDisplay.emissiveIntensity = mood.laptop * lamps.awake
  }, [motion, scene, environmentLevel, shelfWash, cabinetLighting, laptopDisplay, lampLevel, lampReach, mood, brightness, evening, accentLights, accentLevel, benchLamp, lampBoost, lampBulb, lightBarStrip])

  useLayoutEffect(() => {
    shelfWash.emissiveIntensity = mood.shelf * brightness
    cabinetLighting.emissiveIntensity = mood.ceiling * brightness
    // The bulb inside the desk lamp's shade: a small warm glow, the same in every mood.
    lampBulb.emissive.set(LAMP_BULB_GLOW)
    lightBarStrip.emissive.copy(warmColor)
    invalidate()
  }, [mood, brightness, warmColor, lampBulb, lightBarStrip, shelfWash, cabinetLighting, invalidate])

  return {
    lights: { hemiLightRef, keyLightRef, fillLightRef, lampLightRef, barLightRef },
    mood, brightness, deskLampOn, benchLampOn, lightBarOn, warmColor, sunlight, environmentLevel, applyLights,
  }
}

export type RoomLights = ReturnType<typeof useRoomLighting>['lights']
