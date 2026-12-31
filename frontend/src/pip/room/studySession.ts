/*
 * PIP studying along: the clock's timer in 01 / lab says when the visitor is at work, and PIP keeps still and quiet until
 * it is over; 'pip focus' asks for a stretch of work. No React and no three.js here, like labMischief.ts.
 */

/** The timer's own choices, in minutes. */
export const STUDY_MINUTES = [15, 25, 50] as const
export type StudyMinutes = (typeof STUDY_MINUTES)[number]

export const isStudyMinutes = (n: number): n is StudyMinutes => (STUDY_MINUTES as readonly number[]).includes(n)

/** A session asked for at the Terminal waits this long (ms) for the visitor to come into the room. */
export const STUDY_WISH_KEPT = 5 * 60_000

export interface StudyTimer {
  start: (minutes: StudyMinutes) => void
  stop: () => void
}

let studying = false
let timer: StudyTimer | null = null
let wish: { minutes: StudyMinutes; at: number } | null = null
const listeners = new Set<() => void>()

export const isStudying = () => studying

export function setStudying(next: boolean): void {
  if (studying === next) return
  studying = next
  for (const listener of [...listeners]) listener()
}

export function watchStudying(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** 'pip focus 25': now if the visitor is in the room, else as they next come in ('waiting'). */
export function requestStudy(minutes: StudyMinutes, now = Date.now()): 'started' | 'running' | 'waiting' {
  if (studying) return 'running'
  if (timer) {
    timer.start(minutes)
    return 'started'
  }
  wish = { minutes, at: now }
  return 'waiting'
}

/** 'pip focus stop': false if there was nothing to stop. */
export function stopStudy(): boolean {
  const had = studying || wish !== null
  wish = null
  if (studying) timer?.stop()
  return had
}

/** The room's timer takes requests while the room is there, beginning with the one that waited. */
export function attachStudyTimer(next: StudyTimer, now = Date.now()): () => void {
  timer = next
  // Not at once: React's strict mode attaches twice, and leaving the room in between resets the timer.
  const id = setTimeout(() => {
    const waiting = wish
    wish = null
    if (waiting && !studying && now - waiting.at < STUDY_WISH_KEPT) next.start(waiting.minutes)
  }, 0)
  return () => {
    clearTimeout(id)
    if (timer === next) timer = null
  }
}

const doneWatchers = new Set<(minutes: number) => void>()

/** The room's timer ran a stretch of work to its end. */
export function reportStudyDone(minutes: number): void {
  for (const watch of [...doneWatchers]) watch(minutes)
}

export function watchStudyDone(watch: (minutes: number) => void): () => void {
  doneWatchers.add(watch)
  return () => { doneWatchers.delete(watch) }
}
