import type { AdminLang, Page } from './i18n'

/** The five sidebar sections; each groups one or more report/management pages shown as tabs. */
export const sections = [
  { id: 'overview', pages: ['overview', 'live'] },
  {
    id: 'analytics',
    pages: ['visitors', 'sources', 'geography', 'devices', 'rooms', 'tools', 'terminal', 'journey'],
  },
  { id: 'lab', pages: ['availability', 'assistant', 'library', 'features', 'guestbook'] },
  { id: 'errors', pages: ['errors'] },
  { id: 'settings', pages: ['settings', 'security'] },
] as const satisfies readonly { id: string; pages: readonly Page[] }[]

export type SectionId = (typeof sections)[number]['id']
export type Section = (typeof sections)[number]

export function sectionOf(page: Page): Section {
  return sections.find((s) => (s.pages as readonly Page[]).includes(page)) ?? sections[0]
}

export const sectionCopy: Record<AdminLang, Record<SectionId, string>> = {
  en: {
    overview: 'Overview',
    analytics: 'Analytics',
    lab: 'Lab Controls',
    errors: 'Error Logs',
    settings: 'Settings & Security',
  },
  vi: {
    overview: 'Tổng quan',
    analytics: 'Phân tích',
    lab: 'Điều khiển Lab',
    errors: 'Nhật ký lỗi',
    settings: 'Cài đặt & Bảo mật',
  },
}

export const uiCopy = {
  en: {
    sectionTabs: 'Section pages',
    openSessions: (n: number) => `${n} open admin ${n === 1 ? 'session' : 'sessions'}`,
    actor: 'Actor',
    action: 'Action',
    time: 'Time',
    showMore: (n: number) => `Show ${n} more`,
    showLess: 'Show less',
    openConsole: 'Open command line',
    closeConsole: 'Close command line',
  },
  vi: {
    sectionTabs: 'Các trang trong mục',
    openSessions: (n: number) => `${n} phiên quản trị đang mở`,
    actor: 'Người thực hiện',
    action: 'Hành động',
    time: 'Thời gian',
    showMore: (n: number) => `Xem thêm ${n}`,
    showLess: 'Thu gọn',
    openConsole: 'Mở dòng lệnh',
    closeConsole: 'Đóng dòng lệnh',
  },
} as const

/** Badge tone for security audit actions. */
export function auditTone(action: string): 'ok' | 'danger' | 'neutral' {
  if (action === 'login') return 'ok'
  if (action === 'login_denied') return 'danger'
  return 'neutral'
}
