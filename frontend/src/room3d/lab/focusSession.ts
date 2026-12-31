import { STUDY_MINUTES, type StudyMinutes } from '../../pip/room/studySession.ts'
import type { LightingState } from './visionModel'

/** How long a stretch of work may be, in minutes; a break is always five. */
export const WORK_MINUTES = STUDY_MINUTES
export type WorkMinutes = StudyMinutes
export const BREAK_MINUTES = 5

/** The desk clock's timer: work, then a break. It runs while `endsAt` is set; at rest `leftMs` is what is left. */
export interface Pomodoro {
  phase: 'work' | 'break'
  minutes: WorkMinutes
  leftMs: number
  endsAt: number | null
}

export const freshPomodoro = (minutes: WorkMinutes = 25): Pomodoro => ({ phase: 'work', minutes, leftMs: minutes * 60_000, endsAt: null })

const phaseMs = ({ phase, minutes }: Pomodoro) => (phase === 'work' ? minutes : BREAK_MINUTES) * 60_000

export function timeLeft(timer: Pomodoro, now = Date.now()): number {
  return timer.endsAt === null ? timer.leftMs : Math.min(phaseMs(timer), Math.max(0, timer.endsAt - now))
}

/** Running, or paused part way: there is a count to show, and one to reset. */
export const isCounting = (timer: Pomodoro) => timer.endsAt !== null || timer.phase === 'break' || timer.leftMs < phaseMs(timer)

/** The room while someone concentrates: light on the desk, the lab bench dark, the rest turned down and a little cooler. */
export const FOCUS_LIGHTING: Partial<LightingState> = {
  deskLampOn: true, lightBarOn: true, benchLampOn: false, brightness: 0.75, warmth: 0.3,
}

/** "24:59". */
export function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/** What PIP says as work starts, is paused or reset, and as the work or the break runs out. */
export type FocusMoment = 'started' | 'stopped' | 'done' | 'breakOver'
export const FOCUS_LINES: Record<FocusMoment, { vi: string; en: string }> = {
  started: { vi: 'Bắt đầu nha. Tui canh giờ, bạn lo làm việc đi!', en: 'Off we go. I’ll watch the clock, you do the work!' },
  stopped: { vi: 'Nghỉ hả? Đèn với nhạc tui trả lại như cũ rồi đó.', en: 'Taking a break? Lights and music are back as they were.' },
  done: { vi: 'Hết giờ rồi! Đứng dậy vươn vai cái coi, nghỉ 5 phút nha.', en: 'Time’s up! Get up and have a stretch: five minutes off.' },
  breakOver: { vi: 'Hết giờ nghỉ rồi. Làm tiếp thì bấm đồng hồ nha!', en: 'Break’s over. Click the clock when you’re ready to go on!' },
}
