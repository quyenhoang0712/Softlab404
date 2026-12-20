import type { Lang } from '../../i18n'
import type { PipAnimationId } from '../types'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { BktSnapshot } from '../tutor/knowledgeTracing'

const VISITOR_KEY = 'softlab.pip.visitor.v1'

export interface PipVisitorProfile {
  visits: number
  introSeen: boolean
  onboardingDisabled: boolean
  lastVisitMs: number
}

export type VisitorTier = 'first_visit' | 'returning' | 'experienced'

export interface PipIntroStep {
  id: string
  anchor: SpatialAnchorId
  animation: PipAnimationId
  holdMs: number
  text: { en: string; vi: string }
  hasChoices?: boolean
}

/**
 * Choreographed 5-step PIP Introduction.
 * PIP climbs up from behind the Terminal, discovers the user, moves across the roof
 * and right edge with matching expressions, and offers 3 non-blocking choices:
 * explore with PIP ('help'), go straight to the lab ('join lab'), or learn about PIP ('pip help').
 */
export const PIP_INTRO_STEPS: readonly PipIntroStep[] = [
  {
    id: 'discover',
    anchor: 'top_right',
    animation: 'surprised',
    holdMs: 2800,
    text: {
      vi: 'Hừm… có khách ghé nhà à?',
      en: 'Hmph… a visitor?',
    },
  },
  {
    id: 'greet',
    anchor: 'top_center',
    animation: 'greeting',
    holdMs: 3200,
    text: {
      vi: 'Chào bạn! Tôi là PIP — SoftLab là nhà của tôi.',
      en: "Hi! I'm PIP — SoftLab is my home.",
    },
  },
  {
    id: 'welcome',
    anchor: 'top_left',
    animation: 'happy',
    holdMs: 2800,
    text: {
      vi: 'Trong này có một căn phòng 3D ấm áp để bạn ngồi làm việc, nghe nhạc và đổi ánh sáng theo tâm trạng.',
      en: 'Inside is a warm 3D room to work, listen to music, and shift the light to your mood.',
    },
  },
  {
    id: 'role',
    anchor: 'right_mid',
    animation: 'curious',
    holdMs: 4200,
    text: {
      vi: "Gõ 'join lab' là bước vào phòng — tôi cũng ở trong đó, cùng bạn nghịch mấy món đồ thí nghiệm!",
      en: "Type 'join lab' to step inside — I'll be right there with you to explore the experiments!",
    },
  },
  {
    id: 'invite',
    anchor: 'input_edge',
    animation: 'sitting',
    holdMs: 0,
    text: {
      vi: 'Mình bắt đầu nhé?',
      en: 'Ready to head in?',
    },
    hasChoices: true,
  },
] as const

export function loadVisitorProfile(): PipVisitorProfile {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(VISITOR_KEY) : null
    if (!raw) {
      return { visits: 0, introSeen: false, onboardingDisabled: false, lastVisitMs: 0 }
    }
    const parsed = JSON.parse(raw) as Partial<PipVisitorProfile>
    return {
      visits: typeof parsed.visits === 'number' ? parsed.visits : 0,
      introSeen: Boolean(parsed.introSeen),
      onboardingDisabled: Boolean(parsed.onboardingDisabled),
      lastVisitMs: typeof parsed.lastVisitMs === 'number' ? parsed.lastVisitMs : 0,
    }
  } catch {
    return { visits: 0, introSeen: false, onboardingDisabled: false, lastVisitMs: 0 }
  }
}

export function saveVisitorProfile(profile: PipVisitorProfile): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VISITOR_KEY, JSON.stringify(profile))
    }
  } catch {
    // Ignore private-mode storage quota errors
  }
}

export function classifyVisitor(profile: PipVisitorProfile, bkt: BktSnapshot): VisitorTier {
  const masteredCount = Object.values(bkt.skills).filter(
    s => s.pMastery >= 0.8 && s.independentSuccessCount >= 3,
  ).length
  if (bkt.estimatedLevel === 'Advanced' || masteredCount >= 3) {
    return 'experienced'
  }
  if (!profile.introSeen && profile.visits <= 1) {
    return 'first_visit'
  }
  return 'returning'
}

export function getReturningGreeting(lang: Lang, tier: VisitorTier): string {
  if (tier === 'experienced') {
    return lang === 'vi'
      ? 'Chào mừng trở lại — tôi sẽ để bạn tự do thao tác.'
      : "Welcome back — I'll stay out of your way."
  }
  return lang === 'vi'
    ? "A, khách quen! Gõ 'join lab' để vào phòng, hoặc 'pip help' nếu cần tôi."
    : "Oh, a familiar face! Type 'join lab' to step in, or 'pip help' if you need me."
}
