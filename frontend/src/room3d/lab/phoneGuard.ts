import { useEffect } from 'react'
import { reportPhone } from '../../pip/room/phoneLines'
import { createPhoneWatcher } from '../camera/phoneRules'
import { startPhoneWatch } from '../camera/phoneWatch'

/*
 * PIP watches for a phone in the visitor's hand while the clock counts down work. Off until the visitor switches it on, each
 * visit anew; the camera runs during the work only, and nothing it sees leaves the browser.
 */

export interface PhoneGuard {
  on: boolean
  status: 'off' | 'waiting' | 'starting' | 'watching' | 'denied' | 'failed'
}

export const PHONE_GUARD_WORDS: Record<PhoneGuard['status'], { vi: string; en: string }> = {
  off: { vi: 'Dùng camera, chỉ lúc đồng hồ chạy. Hình không rời khỏi máy bạn.', en: 'Uses the camera, only while the clock runs. No picture leaves your computer.' },
  waiting: { vi: 'Bấm bắt đầu làm việc thì PIP mới mở camera.', en: 'PIP opens the camera once the work starts.' },
  starting: { vi: 'PIP đang mở camera…', en: 'PIP is opening the camera…' },
  watching: { vi: 'Camera đang bật. PIP chỉ tìm điện thoại, hình không rời khỏi máy bạn.', en: 'The camera is on. PIP looks for a phone only; no picture leaves your computer.' },
  denied: { vi: 'Trình duyệt chưa cho dùng camera. Cho phép rồi bật lại nha.', en: 'The browser did not allow the camera. Allow it, then switch this on again.' },
  failed: { vi: 'Không mở được camera. Kiểm tra camera rồi bật lại nha.', en: 'The camera could not be opened. Check it, then switch this on again.' },
}

let current: PhoneGuard = { on: false, status: 'off' }
const listeners = new Set<() => void>()

function set(next: PhoneGuard): void {
  current = next
  for (const listener of [...listeners]) listener()
}

export const getPhoneGuard = (): PhoneGuard => current

export function watchPhoneGuard(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function switchPhoneGuard(on: boolean): void {
  if (on !== current.on) set({ on, status: on ? 'waiting' : 'off' })
}

/** Runs the camera while it is asked for and the work is on. */
export function usePhoneGuard(on: boolean, working: boolean): void {
  useEffect(() => {
    if (!on || !working) return
    set({ on: true, status: 'starting' })
    const judge = createPhoneWatcher()
    const stop = startPhoneWatch(
      score => {
        const event = judge(score, Date.now())
        if (event) reportPhone(event)
      },
      // It did not work out: switched off, and the panel says why.
      status => set({ on: status === 'watching', status }),
    )
    return () => {
      stop()
      if (current.on) set({ on: true, status: 'waiting' })
    }
  }, [on, working])
  // Leaving the room ends it.
  useEffect(() => () => set({ on: false, status: 'off' }), [])
}
