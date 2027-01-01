/*
 * What the visitor does in the room's popups, for PIP in their corner: the popups report it, PIP has a word for it
 * (room/popupEventLines.ts). The Mac Studio has a line of its own: macStudio.ts. No React here.
 */

export type PopupEvent =
  // The typing lessons.
  | { kind: 'mistakes'; key: string }                                       // the same key missed three times running; `key` as printed on it
  | { kind: 'lessonDone'; wpm: number; accuracy: number; last: boolean }    // accuracy 0 to 1; last: there is no lesson after it
  | { kind: 'switch'; feel: 'linear' | 'tactile' | 'clicky' }               // another switch put in
  | { kind: 'ime' }                                                         // Unikey, Vietkey or the like is on while they type
  // The clock.
  | { kind: 'timerStarted'; minutes: number }
  | { kind: 'timerPaused' }
  | { kind: 'timerReset' }
  // The notebooks.
  | { kind: 'taskAdded' }
  | { kind: 'taskDone'; left: number }                                      // left: tasks still to do
  | { kind: 'noteWritten' }                                                 // a few words about what today taught
  | { kind: 'guestSigned' }                                                 // the guestbook is signed
  | { kind: 'guestRude' }                                                   // it was not: the line was rude, and the book shuts
  | { kind: 'guestBlocked' }                                                // who was rude before opens it again, and it shuts
  // The turntable.
  | { kind: 'tracksAdded'; count: number }
  | { kind: 'musicOn' }
  | { kind: 'musicOff' }
  // The lamps.
  | { kind: 'lightOff' }
  | { kind: 'lightOn' }
  // What comes apart: the car, the arm, the clock.
  | { kind: 'apart' }
  | { kind: 'together' }

const watchers = new Set<(event: PopupEvent) => void>()

export function reportPopup(event: PopupEvent): void {
  for (const watch of [...watchers]) watch(event)
}

/** Every report, until the returned function is called. */
export function watchPopups(listener: (event: PopupEvent) => void): () => void {
  watchers.add(listener)
  return () => { watchers.delete(listener) }
}
