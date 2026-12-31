/*
 * Lightweight mood bridge between PIP's 2D brain (frontend/src/pip/) and the 3D lab room
 * (frontend/src/room3d/scene/, VisionRoom.tsx). Zero Three.js dependencies, matching labMischief.ts.
 */
import { PIP_BATTERY } from './autonomy/internalState'
import type { PipMoodId, PipMoodState } from './autonomy/emotionEngine'
import { FEELING_EMOTIONS, type Feelings } from './feelings/feelingsModel'

/** Minimum change in any feeling probability, valence, or arousal before notifying subscribers. */
export const FEELINGS_PUBLISH_THRESHOLD = 0.04

/** True when feelings appeared/disappeared or any probability, valence, or arousal shifted visibly. */
export function feelingsChangedVisibly(
  a: Feelings | undefined,
  b: Feelings | undefined,
  threshold = FEELINGS_PUBLISH_THRESHOLD,
): boolean {
  if (!a && !b) return false
  if (!a || !b) return true
  if (Math.abs(a.valence - b.valence) >= threshold) return true
  if (Math.abs(a.arousal - b.arousal) >= threshold) return true
  for (let i = 0; i < FEELING_EMOTIONS.length; i++) {
    const em = FEELING_EMOTIONS[i]
    if (Math.abs(a.p[em] - b.p[em]) >= threshold) return true
  }
  return false
}

/** True when two mood snapshots would look the same to the room and UI. */
export function isMoodVisiblyUnchanged(prev: PipMoodState, next: PipMoodState): boolean {
  return (
    prev.mood === next.mood &&
    Math.abs(prev.intensity - next.intensity) < FEELINGS_PUBLISH_THRESHOLD &&
    prev.sinceMs === next.sinceMs &&
    prev.reason.en === next.reason.en &&
    prev.emotion3d?.emotion === next.emotion3d?.emotion &&
    prev.emotion3d?.sinceMs === next.emotion3d?.sinceMs &&
    prev.emotion3d?.reason.en === next.emotion3d?.reason.en &&
    !feelingsChangedVisibly(prev.feelings, next.feelings)
  )
}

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
// Tracked separately from currentMood so gradual drifts still trigger once they cross 0.04 total.
let lastPublishedMood: PipMoodState = cloneMood(currentMood)

const listeners = new Set<(state: PipMoodState, prevMood: PipMoodId) => void>()
let moodRefreshHook: ((nowMs?: number) => void) | null = null

/** Registers PipProvider's refresh callback so callers like tab-return greetings evaluate feelings before reading. */
export function registerPipMoodRefresh(fn: ((nowMs?: number) => void) | null): () => void {
  moodRefreshHook = fn
  return () => {
    if (moodRefreshHook === fn) moodRefreshHook = null
  }
}

/** Evaluates feelings at `nowMs` (including offline energy recovery) before returning the shared mood snapshot. */
export function refreshPipMood(nowMs = Date.now()): PipMoodState {
  moodRefreshHook?.(nowMs)
  return getPipMood()
}

function cloneMood(state: PipMoodState): PipMoodState {
  const cloned: PipMoodState = {
    ...state,
    scores: { ...state.scores },
    reason: { ...state.reason },
  }
  if (state.emotion3d) {
    cloned.emotion3d = { ...state.emotion3d, reason: { ...state.emotion3d.reason } }
  }
  if (state.feelings) {
    cloned.feelings = { ...state.feelings, p: { ...state.feelings.p } }
  }
  return cloned
}

/** Reads PIP's latest shared mood state (safe outside React). */
export function getPipMood(): PipMoodState {
  return cloneMood(currentMood)
}

/** Publishes an updated mood state from PipProvider to all subscribers (including 3D PIP). */
export function publishPipMood(next: PipMoodState): void {
  const prevMood = lastPublishedMood.mood
  const unchanged = isMoodVisiblyUnchanged(lastPublishedMood, next)
  currentMood = cloneMood(next)
  if (unchanged) return
  lastPublishedMood = cloneMood(next)
  const snapshot = cloneMood(lastPublishedMood)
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
  /** In the dock or asleep, and not full yet. */
  charging: boolean
  /** Below 20%: PIP complains and slows down. */
  low: boolean
  /** Below 10%: PIP heads back to the dock and stays until fully charged. */
  critical: boolean
}

/** How many of the battery icon's three bars are lit; the last one stays until it is all but empty. */
export function batteryBars(energy: number): 0 | 1 | 2 | 3 {
  return energy < 0.03 ? 0 : energy <= 1 / 3 ? 1 : energy <= 2 / 3 ? 2 : 3
}

let currentBattery: PipBatterySnapshot = {
  energy: 0.82,
  percent: 82,
  charging: false,
  low: false,
  critical: false,
}

const batteryListeners = new Set<(state: PipBatterySnapshot) => void>()

export function getPipBattery(): PipBatterySnapshot {
  return { ...currentBattery }
}

export function publishPipBattery(energy: number, charging = false): void {
  const clamped = Math.max(0, Math.min(1, energy))
  const percent = Math.round(clamped * 100)
  const low = clamped < PIP_BATTERY.low
  const critical = clamped < PIP_BATTERY.critical
  if (
    currentBattery.percent === percent &&
    currentBattery.charging === charging &&
    currentBattery.low === low &&
    currentBattery.critical === critical
  ) {
    currentBattery.energy = clamped
    return
  }
  currentBattery = { energy: clamped, percent, charging, low, critical }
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
  lastPublishedMood = cloneMood(DEFAULT_MOOD_STATE)
  currentBattery = { energy: 0.82, percent: 82, charging: false, low: false, critical: false }
}

// Which workspaces the visitor has opened, so the room can speak to their habits.
let roomVisits: Readonly<Record<string, number>> = {}

export function publishPipRoomVisits(visits: Readonly<Record<string, number>>): void {
  roomVisits = { ...visits }
}

export function getPipRoomVisits(): Readonly<Record<string, number>> {
  return roomVisits
}
