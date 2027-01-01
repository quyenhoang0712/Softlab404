/*
 * PIP studying along: the clock's timer in 01 / lab says when the visitor is at work, and PIP keeps still and quiet until
 * it is over; 'pip focus' asks for a stretch of work. No React and no three.js here, like labMischief.ts.
 */

/** The timer's own choices, in minutes. */
export const STUDY_MINUTES = [15, 25, 50] as const
export type StudyMinutes = (typeof STUDY_MINUTES)[number]

export const isStudyMinutes = (n: number): n is StudyMinutes => (STUDY_MINUTES as readonly number[]).includes(n)

export interface StudyTimer {
  start: (minutes: StudyMinutes) => void
  stop: () => void
  /** What it is set to. */
  minutes: () => number
}

let studying = false
let timer: StudyTimer | null = null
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

/** 'pip focus 25': 'away' while there is no clock to start. Asked for another length part way, the clock starts over with it. */
export function requestStudy(minutes: StudyMinutes): 'started' | 'changed' | 'running' | 'away' {
  if (!timer) return 'away'
  if (studying && timer.minutes() === minutes) return 'running'
  const changed = studying
  timer.start(minutes)
  return changed ? 'changed' : 'started'
}

/** 'pip focus stop': false if there was nothing to stop. */
export function stopStudy(): boolean {
  const had = studying
  if (had) timer?.stop()
  return had
}

/** The room's timer takes requests while the room is there. */
export function attachStudyTimer(next: StudyTimer): () => void {
  timer = next
  return () => {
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
