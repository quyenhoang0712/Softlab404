import type { Lang } from '../../i18n'
import type { PipAnimationId } from '../types'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'

type Line = Readonly<Record<Lang, string>>

/** How a command run in the front Terminal ended. */
export type CommandOutcome = 'ok' | 'error' | 'entered-room'

export interface PipTourStep {
  id: string
  anchor: SpatialAnchorId
  animation: PipAnimationId
  text: Line
  /** Said instead on a touch screen. */
  touchText?: Line
  /** The command the step waits for. Without it, the step has a 'next' button. */
  passes?: (rawCmd: string, outcome: CommandOutcome) => boolean
}

export type PipIntroAction =
  /** PIP runs to the command's button and presses it. */
  | { kind: 'press'; button: SpatialAnchorId; command: string }
  | { kind: 'tour'; steps: readonly PipTourStep[] }

export interface PipIntroChoice {
  id: string
  label: Line
  action: PipIntroAction
}

export const PIP_INTRO_GREETING: Line = {
  vi: 'chào, mình là PIP, người hướng dẫn. bạn muốn làm gì?',
  en: "hi, I'm PIP, your guide. what would you like to do?",
}

/** The visitor types every command; PIP only says which. */
export const PIP_TOUR_STEPS: readonly PipTourStep[] = [
  {
    id: 'help',
    anchor: 'input_edge',
    animation: 'curious',
    text: { vi: 'gõ help rồi nhấn enter nha.', en: 'type help and press enter.' },
    passes: (rawCmd, outcome) => outcome === 'ok' && /^help\b/i.test(rawCmd),
  },
  {
    id: 'keys',
    anchor: 'input_edge',
    animation: 'happy',
    text: {
      vi: 'tab để tự hoàn thành, mũi tên lên xuống để xem lại lệnh.',
      en: 'tab to autocomplete, up and down arrows for past commands.',
    },
    touchText: { vi: 'bấm mấy nút bên dưới cho nhanh nha.', en: 'tap the buttons below.' },
  },
  {
    id: 'join',
    anchor: 'join_btn',
    animation: 'greeting',
    text: { vi: 'giờ gõ join lab để vô phòng.', en: 'now type join lab to enter the room.' },
    passes: (_rawCmd, outcome) => outcome === 'entered-room',
  },
]

/** Said when another command is run during the tour, before the step's own line. */
export const PIP_TOUR_NUDGE: Line = { vi: 'chạy được rồi đó, mình tiếp nha.', en: "that works, let's carry on." }
/** Said when the tour ends in the room, whichever step it was on. */
export const PIP_TOUR_CHEER: Line = { vi: 'giỏi lắm, vô thôi!', en: "nice, let's go!" }

/** What PIP offers after its greeting, in this order. A new way in is one more entry here. */
export const PIP_INTRO_CHOICES: readonly PipIntroChoice[] = [
  { id: 'enter-room', label: { vi: 'vào phòng luôn', en: 'enter the room' }, action: { kind: 'press', button: 'join_btn', command: 'join lab' } },
  { id: 'show-around', label: { vi: 'chỉ mình cách dùng', en: 'show me around' }, action: { kind: 'tour', steps: PIP_TOUR_STEPS } },
]
