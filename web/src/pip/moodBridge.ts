/*
 * Lightweight mood bridge between PIP's 2D brain (web/src/pip/) and the 3D lab room
 * (web/src/scene/, VisionRoom.tsx). Zero Three.js dependencies, matching labMischief.ts.
 */
import type { PipMoodId, PipMoodState } from './autonomy/emotionEngine'

const DEFAULT_MOOD_STATE: PipMoodState = {
  mood: 'curious',
  intensity: 0.62,
  scores: { happy: 0.52, bored: 0.14, tired: 0.16, curious: 0.62 },
  reason: {
    vi: 'Đang quan sát xung quanh với tâm trạng tò mò.',
    en: 'Curiously observing the workspace.',
  },
  sinceMs: 0,
}

let currentMood: PipMoodState = {
  ...DEFAULT_MOOD_STATE,
  scores: { ...DEFAULT_MOOD_STATE.scores },
  reason: { ...DEFAULT_MOOD_STATE.reason },
}

const listeners = new Set<(state: PipMoodState, prevMood: PipMoodId) => void>()

function cloneMood(state: PipMoodState): PipMoodState {
  return {
    ...state,
    scores: { ...state.scores },
    reason: { ...state.reason },
  }
}

/** Reads PIP's latest shared mood state (safe outside React). */
export function getPipMood(): PipMoodState {
  return cloneMood(currentMood)
}

/** Publishes an updated mood state from PipProvider to all subscribers (including 3D PIP). */
export function publishPipMood(next: PipMoodState): void {
  const prevMood = currentMood.mood
  const unchanged =
    prevMood === next.mood &&
    currentMood.intensity === next.intensity &&
    currentMood.sinceMs === next.sinceMs &&
    currentMood.reason.en === next.reason.en
  currentMood = cloneMood(next)
  if (unchanged) return
  const snapshot = cloneMood(currentMood)
  for (const listener of [...listeners]) {
    listener(snapshot, prevMood)
  }
}

/** Subscribes to PIP mood updates. Returns an unsubscribe function. */
export function watchPipMood(listener: (state: PipMoodState, prevMood: PipMoodId) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export interface PipBatterySnapshot {
  /** Reuse internalState.energy (0..1) — single source of truth. */
  energy: number
  percent: number
  charging: boolean
  low: boolean
}

let currentBattery: PipBatterySnapshot = {
  energy: 0.82,
  percent: 82,
  charging: false,
  low: false,
}

const batteryListeners = new Set<(state: PipBatterySnapshot) => void>()

export function getPipBattery(): PipBatterySnapshot {
  return { ...currentBattery }
}

export function publishPipBattery(energy: number, charging = false): void {
  const clamped = Math.max(0, Math.min(1, energy))
  const percent = Math.round(clamped * 100)
  const low = percent < 20
  if (
    currentBattery.percent === percent &&
    currentBattery.charging === charging &&
    currentBattery.low === low
  ) {
    currentBattery.energy = clamped
    return
  }
  currentBattery = { energy: clamped, percent, charging, low }
  const snap = { ...currentBattery }
  for (const listener of [...batteryListeners]) listener(snap)
}

export function watchPipBattery(listener: (state: PipBatterySnapshot) => void): () => void {
  batteryListeners.add(listener)
  return () => {
    batteryListeners.delete(listener)
  }
}

/** Resets the bridge to its default state (primarily for tests). */
export function resetPipMoodBridge(): void {
  currentMood = cloneMood(DEFAULT_MOOD_STATE)
  currentBattery = { energy: 0.82, percent: 82, charging: false, low: false }
}

// Which workspaces the visitor has opened, so the room can speak to their habits.
let roomVisits: Readonly<Record<string, number>> = {}

export function publishPipRoomVisits(visits: Readonly<Record<string, number>>): void {
  roomVisits = { ...visits }
}

export function getPipRoomVisits(): Readonly<Record<string, number>> {
  return roomVisits
}
