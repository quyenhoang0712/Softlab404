import type { EventName } from './analyticsSpec'
type Receiver = (name: EventName, detail?: string, duration?: number) => void
let receiver: Receiver | undefined
let ready = false
export function track(name: EventName, detail?: string, duration?: number) {
  if (name === 'terminal_ready') ready = true
  receiver?.(name, detail, duration)
}
export function subscribe(next?: Receiver) {
  receiver = next
  if (next && ready) next('terminal_ready')
}
