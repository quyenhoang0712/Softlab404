/*
 * When a phone counts as in hand. One look is right about three times in four and mistaken about one time in a hundred
 * (measured on 281 labelled photos of people with and without a phone), so PIP goes by several looks, never by one.
 */

/** A look this sure of a phone counts. */
export const PHONE_SCORE = 0.35
/** In hand: seen in this many of the last looks. */
const LOOKS = 4
const SEEN_IN = 3
/** Put down: nothing seen for this many looks in a row. */
const CLEAR_LOOKS = 5
/** Still in hand after this long, PIP says it once more; then it leaves the visitor be until the phone is down. */
export const AGAIN_AFTER_MS = 60_000

export type PhoneEvent = 'picked' | 'still' | 'down'

export function createPhoneWatcher() {
  let looks: boolean[] = []
  let clear = 0
  let heldSince: number | null = null
  let toldAgain = false
  return (score: number, now: number): PhoneEvent | null => {
    const seen = score >= PHONE_SCORE
    looks = [...looks, seen].slice(-LOOKS)
    clear = seen ? 0 : clear + 1
    if (heldSince === null) {
      if (looks.filter(Boolean).length < SEEN_IN) return null
      heldSince = now
      toldAgain = false
      return 'picked'
    }
    if (clear >= CLEAR_LOOKS) {
      heldSince = null
      looks = []
      return 'down'
    }
    if (seen && !toldAgain && now - heldSince >= AGAIN_AFTER_MS) {
      toldAgain = true
      return 'still'
    }
    return null
  }
}
