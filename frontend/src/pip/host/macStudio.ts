/*
 * The line between 01 / lab's Mac Studio and PIP: the room reports what the visitor does with
 * the Mac Studio (pulled out, turned round, cables plugged in, SD card pushed in, screen toggled,
 * or the whole room put to sleep and woken), and PIP's corner bubble, room observer and 3D body
 * listen. No React and no three.js here, like labMischief.ts.
 */

export type MacPort = 'hdmi' | 'ethernet' | 'usb'

export type MacStudioEvent =
  | { kind: 'out' }                                    // it has come out, seen from the front
  | { kind: 'turned'; side: 'front' | 'back' }         // the visitor has turned it to this side
  | { kind: 'plugged'; port: MacPort; ready: boolean } // ready false: that link is still empty, nothing opened
  | { kind: 'cv'; ready: boolean }                     // ready false: there is no CV file yet, nothing downloaded
  | { kind: 'power'; on: boolean }                     // the power cord plugged in, or pulled out (the screen goes dark)
  | { kind: 'noPower' }                                // the power button pressed without the cord: nothing happens
  | { kind: 'screen'; on: boolean }
  | { kind: 'room'; asleep: boolean }
  | { kind: 'back' }                                   // put back in the room

let roomAsleep = false
const watchers = new Set<(event: MacStudioEvent) => void>()

/** The room says what happened on the Mac Studio. */
export function reportMacStudio(event: MacStudioEvent): void {
  if (event.kind === 'room') roomAsleep = event.asleep
  for (const watch of [...watchers]) watch(event)
}

/** For PIP's UI and room listeners: every Mac Studio event, until the returned function unsubscribes. */
export function watchMacStudio(listener: (event: MacStudioEvent) => void): () => void {
  watchers.add(listener)
  return () => { watchers.delete(listener) }
}

/** From the last 'room' event. */
export function isRoomAsleep(): boolean {
  return roomAsleep
}
