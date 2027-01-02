import { track } from './analyticsEvents.ts'
import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'vi'

const STORAGE_KEY = 'softlab.lang'

function readStoredLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return saved === 'vi' ? 'vi' : 'en'
  } catch {
    return 'en'
  }
}

/** A boot line carries its own tone; `kind: 'api'` marks the line replaced by the live API check. */
interface BootLine {
  text: string
  tone: 'default' | 'muted' | 'sage' | 'sand' | 'amber'
  kind?: 'api'
}

export interface Dictionary {
  terminal: {
    skip: string
    /** Typed out before the Terminal (see TerminalIntro); the last line is the hint to go on. */
    introLines: readonly string[]
    /** The fake error windows that follow it. */
    introErrorTitle: string
    introErrorCount: (count: number) => string
    introErrors: readonly string[]
    ready: string
    connecting: string
    reconstructing: string
    mapping: string
    calibrating: string
    soundOn: string
    soundOff: string
    promptPlaceholder: string
    selectRoomPlaceholder: string
    joinPrimaryBtn: string
    backBtn: string
    retryBtn: string
    availableRoomsTitle: string
    availableBadge: string
    offlineBadge: string
    selectRoomPrompt: string
    bootLines: readonly BootLine[]
    /** Intro lines of 'about'; the room line is built from the registry by aboutRooms. */
    aboutLines: readonly string[]
    /** 'about' room line: the open lab(s), or a closed notice when none is open right now. */
    aboutRooms: (open: string) => string
    lsHeader: string
    roomsHeader: string
    roomStatusHeader: string
    helpHeader: string
    helpFooter: string
    /** One line per front-Terminal command (see FRONT_COMMANDS). */
    helpCommands: Record<'join lab' | 'help' | 'about' | 'status' | 'lang' | 'sound' | 'clear' | 'pip help', string>
    pipFrontTitle: string
    pipFrontHint: string
    keysHint: string
    noRoomsOnline: string
    alreadyRoot: string
    historyEmpty: string
    historyHeader: string
    didYouMean: (suggestion: string) => string
    secretLines: readonly string[]
    commandNotFound: (cmd: string) => string
    nodeNotFound: (target: string) => string
    nodeOffline: (path: string) => string
    langSwitched: (lang: Lang) => string
    langListHeader: string
    langUsage: string
    loadErrorTitle: string
    loadErrorHint: string
    inputLabel: string
    windowLabel: string
    languageLabel: string
    quickCommandsLabel: string
    suggestionsLabel: string
    privacy: string
    /** Before who is signed in, in the bar at the bottom. */
    session: string
    /** Who made the site, here and in the room. */
    credit: string
    /** The states of the services; a word not here is shown as it is. */
    states: Readonly<Record<string, string>>
  }
  room: {
    description: string
    terminalBtn: string
    fullscreen: string
    exitFullscreen: string
    fullscreenUnavailable: string
    loadingRoom: string
    loadingRoomLabel: string
    soundOn: string
    soundOff: string
    zoomOut: string
    zoomIn: string
    resetCamera: string
    webglUnavailable: string
    openWorkspace: string
  }
  camera: {
    awaitingHint: string
    playStream: string
    loadingModel: string
    trackingError: string
    errors: {
      inAppBlocked: string
      denied: string
      unavailable: string
      busy: string
      inAppUnsupported: string
      unknown: string
      apiUnavailable: string
      ended: string
    }
  }
}

const en: Dictionary = {
  terminal: {
    skip: 'skip',
    introLines: [
      "hi, I'm casablanca.",
      'this is my softlab.',
      'I build and learn things here.',
      '',
      '[ press enter ]',
    ],
    introErrorTitle: 'error',
    introErrorCount: count => `errors: ${count.toLocaleString('en-US')}`,
    introErrors: [
      'coffee.exe not found',
      'too many ideas',
      'segfault in motivation',
      'sleep() is deprecated',
      'todo.txt is too long to open',
      'undefined is not a weekend',
      'could not close 87 browser tabs',
      'it works on my machine only',
      'focus lost: cat on keyboard',
      'merge conflict in dinner plans',
      'side project limit exceeded',
      'plant.service needs water',
      'bug promoted to feature',
      'out of memory: where are my keys',
      'permission denied: go to bed',
      'infinite loop in "one more fix"',
      '404: free time not found',
    ],
    ready: 'ready',
    connecting: 'connecting',
    reconstructing: 'reconstructing',
    mapping: 'mapping materials',
    calibrating: 'calibrating light',
    soundOn: 'sound: on',
    soundOff: 'sound: off',
    promptPlaceholder: "type 'help' or 'join lab'...",
    selectRoomPlaceholder: "type '01', 'lab', or 'back'...",
    joinPrimaryBtn: 'join lab',
    backBtn: 'back',
    retryBtn: 'retry',
    availableRoomsTitle: 'available nodes:',
    availableBadge: 'ONLINE',
    offlineBadge: 'OFFLINE',
    selectRoomPrompt: "select an online node, or type 'back':",
    bootLines: [
      { text: '[ API ] checking control API...', tone: 'default', kind: 'api' },
      { text: "type 'join lab' to enter the lab, or 'help' to see what's here.", tone: 'muted' },
    ],
    aboutLines: [
      '>_ softlab — personal computing environment',
      'a warm 3D room in your browser: sit down to work, play some music, change the light, and explore the experiments around you — computer vision, microchips, local AI.',
      'crafted by casablanca.',
    ],
    aboutRooms: open => (open ? "type 'join lab' to step in." : 'the lab is temporarily closed.'),
    lsHeader: 'available nodes:',
    roomsHeader: 'spatial nodes:',
    roomStatusHeader: 'room status:',
    helpHeader: 'commands:',
    helpFooter: "new here? type 'join lab' to step into the lab.",
    helpCommands: {
      'join lab': 'enter the lab — listen, focus & explore',
      help: 'show this list',
      about: 'about Softlab',
      status: 'service status',
      lang: 'switch language',
      sound: 'Terminal sound',
      clear: 'clear the screen',
      'pip help': 'what PIP does here',
    },
    pipFrontTitle: 'PIP — your companion on this Terminal. Here PIP says hello and shows you the way in.',
    pipFrontHint: "type 'join lab' to enter the lab and explore everything Softlab has.",
    keysHint: 'Tab complete · ↑↓ history · Ctrl+R search history',
    noRoomsOnline: "no room is open right now. run 'status' for details.",
    alreadyRoot: "already at root terminal (guest@softlab). type 'join lab' to enter the lab.",
    historyEmpty: 'no commands executed in this session yet.',
    historyHeader: 'session history:',
    didYouMean: suggestion => `did you mean '${suggestion}'?`,
    secretLines: [
      '┌──────────────────────────────────────────┐',
      '│  stillness is also a kind of signal.     │',
      '│  brew warm tea. watch the hands speak.   │',
      '└──────────────────────────────────────────┘',
    ],
    commandNotFound: cmd => `command not found: ${cmd}. type 'help' for commands.`,
    nodeNotFound: target => `room not found: ${target}. type 'join lab' to enter the lab.`,
    nodeOffline: path => `[ OFFLINE ] ${path} is currently under development.`,
    langSwitched: lang => (lang === 'vi' ? 'language set to Vietnamese (vi).' : 'language set to English (en).'),
    langListHeader: 'available languages:',
    langUsage: "usage: 'lang en' or 'lang vi'",
    loadErrorTitle: 'failed to initialize 3D environment.',
    loadErrorHint: 'a required scene asset could not be loaded. check your connection and retry.',
    inputLabel: 'Terminal command input',
    windowLabel: 'softlab interactive terminal',
    languageLabel: 'Language',
    quickCommandsLabel: 'Quick commands',
    suggestionsLabel: 'Autocomplete',
    privacy: 'Privacy',
    session: 'session',
    credit: 'crafted by casablanca.',
    states: {},
  },
  room: {
    description: 'Listen · focus · explore',
    terminalBtn: 'terminal',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    fullscreenUnavailable: 'Fullscreen mode is unavailable in this browser.',
    loadingRoom: 'loading',
    loadingRoomLabel: 'Loading room…',
    soundOn: 'Turn the room’s sound on',
    soundOff: 'Turn the room’s sound off',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    resetCamera: 'Reset camera view',
    webglUnavailable: 'WebGL context unavailable on this browser.',
    openWorkspace: 'open vision studio',
  },
  camera: {
    awaitingHint: 'allow webcam access in your browser prompt',
    playStream: 'play stream',
    loadingModel: 'Loading MediaPipe hand model…',
    trackingError: 'Could not initialize hand tracking.',
    errors: {
      inAppBlocked: 'In-app browser blocked camera access. Open this page in Safari or Chrome over HTTPS.',
      denied: 'Camera permission was denied. Enable camera access in your browser settings and retry.',
      unavailable: 'No webcam detected. Connect a camera and try again.',
      busy: 'Camera is currently used by another app. Close it and retry.',
      inAppUnsupported: 'This in-app browser cannot start the webcam. Open the link in Safari or Chrome.',
      unknown: 'Could not start webcam. Verify camera connection and HTTPS access.',
      apiUnavailable: 'Webcam requires HTTPS (or localhost) and a compatible browser.',
      ended: 'Webcam stream ended. Reconnect camera and retry.',
    },
  },
}

const vi: Dictionary = {
  terminal: {
    skip: 'bỏ qua',
    introLines: [
      'chào, mình là casablanca.',
      'đây là softlab của mình.',
      'mình mày mò và học ở đây.',
      '',
      '[ nhấn enter ]',
    ],
    introErrorTitle: 'lỗi',
    introErrorCount: count => `lỗi: ${count.toLocaleString('en-US')}`,
    introErrors: [
      'không tìm thấy coffee.exe',
      'quá nhiều ý tưởng',
      'segfault ở động lực',
      'sleep() đã ngừng hỗ trợ',
      'todo.txt dài quá, không mở nổi',
      'undefined không phải cuối tuần',
      'không đóng nổi 87 tab trình duyệt',
      'chỉ chạy được trên máy mình',
      'mất tập trung: mèo nằm trên bàn phím',
      'xung đột merge: tối nay ăn gì',
      'vượt giới hạn dự án phụ',
      'plant.service cần tưới nước',
      'bug được thăng chức thành tính năng',
      'hết bộ nhớ: chìa khóa để đâu rồi',
      'từ chối quyền: đi ngủ đi',
      'lặp vô hạn ở "sửa nốt cái này"',
      '404: không tìm thấy thời gian rảnh',
    ],
    ready: 'sẵn sàng',
    connecting: 'đang kết nối',
    reconstructing: 'tái dựng hình học',
    mapping: 'ánh xạ vật liệu',
    calibrating: 'hiệu chỉnh ánh sáng',
    soundOn: 'âm: bật',
    soundOff: 'âm: tắt',
    promptPlaceholder: "nhập 'help' hoặc 'join lab'...",
    selectRoomPlaceholder: "nhập '01', 'lab', hoặc 'back'...",
    joinPrimaryBtn: 'join lab',
    backBtn: 'quay lại',
    retryBtn: 'thử lại',
    availableRoomsTitle: 'các phòng đang mở:',
    availableBadge: 'TRỰC TUYẾN',
    offlineBadge: 'NGOẠI TUYẾN',
    selectRoomPrompt: "chọn một phòng đang mở, hoặc nhập 'back':",
    bootLines: [
      { text: '[ API ] đang kiểm tra máy chủ điều khiển...', tone: 'default', kind: 'api' },
      { text: "gõ 'join lab' để vào phòng lab, hoặc 'help' để xem các lệnh.", tone: 'muted' },
    ],
    aboutLines: [
      '>_ softlab — góc máy tính cá nhân',
      'một căn phòng 3D ấm áp ngay trên trình duyệt: vào ngồi làm việc, nghe nhạc, đổi ánh sáng và tò mò khám phá các món đồ thí nghiệm — thị giác máy tính, vi mạch, AI cục bộ.',
      'làm bởi casablanca.',
    ],
    aboutRooms: open => (open ? "gõ 'join lab' để bước vào." : 'phòng lab đang tạm đóng.'),
    lsHeader: 'các phòng đang mở:',
    roomsHeader: 'danh sách phòng:',
    roomStatusHeader: 'trạng thái phòng:',
    helpHeader: 'các lệnh:',
    helpFooter: "mới đến? gõ 'join lab' để bước vào phòng lab.",
    helpCommands: {
      'join lab': 'bước vào phòng — nghe nhạc, làm việc & khám phá',
      help: 'xem danh sách này',
      about: 'giới thiệu Softlab',
      status: 'trạng thái dịch vụ',
      lang: 'đổi ngôn ngữ',
      sound: 'âm thanh Terminal',
      clear: 'xóa màn hình',
      'pip help': 'PIP làm gì ở đây',
    },
    pipFrontTitle: 'PIP — bạn đồng hành trên Terminal này. Ở đây PIP chào bạn và chỉ đường vào phòng.',
    pipFrontHint: "gõ 'join lab' để vào phòng lab và khám phá mọi thứ của Softlab.",
    keysHint: 'Tab tự hoàn thành · ↑↓ lịch sử · Ctrl+R tìm lịch sử',
    noRoomsOnline: "hiện chưa có phòng nào mở. chạy 'status' để xem chi tiết.",
    alreadyRoot: "bạn đang ở terminal gốc (guest@softlab). gõ 'join lab' để vào phòng lab.",
    historyEmpty: 'chưa có lệnh nào trong phiên làm việc này.',
    historyHeader: 'lịch sử phiên:',
    didYouMean: suggestion => `ý bạn là '${suggestion}'?`,
    secretLines: [
      '┌──────────────────────────────────────────┐',
      '│  sự tĩnh lặng cũng là một tín hiệu.      │',
      '│  pha ấm trà, đưa tay lên và quan sát.    │',
      '└──────────────────────────────────────────┘',
    ],
    commandNotFound: cmd => `không tìm thấy lệnh: ${cmd}. nhập 'help' để xem danh sách.`,
    nodeNotFound: target => `không tìm thấy phòng: ${target}. gõ 'join lab' để vào phòng lab.`,
    nodeOffline: path => `[ NGOẠI TUYẾN ] ${path} hiện đang trong quá trình phát triển.`,
    langSwitched: lang => (lang === 'vi' ? 'đã chuyển giao diện sang Tiếng Việt (vi).' : 'đã chuyển giao diện sang Tiếng Anh (en).'),
    langListHeader: 'ngôn ngữ hỗ trợ:',
    langUsage: "cú pháp: 'lang en' hoặc 'lang vi'",
    loadErrorTitle: 'không thể khởi tạo không gian 3D.',
    loadErrorHint: 'không tải được một phần của phòng. hãy kiểm tra kết nối và thử lại.',
    inputLabel: 'Ô nhập lệnh Terminal',
    windowLabel: 'Terminal của softlab',
    languageLabel: 'Ngôn ngữ',
    quickCommandsLabel: 'Lệnh nhanh',
    suggestionsLabel: 'Gợi ý lệnh',
    privacy: 'Quyền riêng tư',
    session: 'phiên',
    credit: 'làm bởi casablanca.',
    states: {
      on: 'bật',
      off: 'tắt',
      online: 'trực tuyến',
      offline: 'ngoại tuyến',
      disabled: 'đang tắt',
      unconfigured: 'chưa cài đặt',
      unknown: 'chưa rõ',
      checking: 'đang kiểm tra',
      degraded: 'gián đoạn',
      timeout: 'quá giờ chờ',
      connection_refused: 'không kết nối được',
      server_error: 'máy chủ lỗi',
      invalid_payload: 'dữ liệu trả về sai',
      production: 'bản chính',
      full_local: 'chạy tại máy',
      lite: 'bản gọn nhẹ',
    },
  },
  room: {
    description: 'Nghe nhạc · làm việc · khám phá',
    terminalBtn: 'terminal',
    fullscreen: 'Toàn màn hình',
    exitFullscreen: 'Thoát toàn màn hình',
    fullscreenUnavailable: 'Trình duyệt chưa hỗ trợ chế độ toàn màn hình.',
    loadingRoom: 'đang tải',
    loadingRoomLabel: 'Đang tải phòng…',
    soundOn: 'Bật âm thanh trong phòng',
    soundOff: 'Tắt âm thanh trong phòng',
    zoomOut: 'Thu nhỏ',
    zoomIn: 'Phóng to',
    resetCamera: 'Đặt lại góc nhìn',
    webglUnavailable: 'Trình duyệt này chưa hỗ trợ ngữ cảnh WebGL.',
    openWorkspace: 'mở vision studio',
  },
  camera: {
    awaitingHint: 'vui lòng cho phép dùng camera trong hộp thoại trình duyệt',
    playStream: 'phát luồng video',
    loadingModel: 'Đang tải model MediaPipe…',
    trackingError: 'Không thể khởi tạo nhận diện tay.',
    errors: {
      inAppBlocked: 'Trình duyệt trong ứng dụng đã chặn camera. Hãy mở trang bằng Safari hoặc Chrome qua HTTPS.',
      denied: 'Quyền camera đã bị từ chối. Hãy bật quyền camera trong cài đặt trình duyệt rồi thử lại.',
      unavailable: 'Không tìm thấy webcam. Hãy kiểm tra kết nối camera rồi thử lại.',
      busy: 'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.',
      inAppUnsupported: 'Trình duyệt trong ứng dụng không hỗ trợ bật webcam. Hãy mở liên kết bằng Safari hoặc Chrome.',
      unknown: 'Không thể bật webcam. Hãy kiểm tra kết nối camera và HTTPS.',
      apiUnavailable: 'Webcam yêu cầu kết nối HTTPS (hoặc localhost) và trình duyệt tương thích.',
      ended: 'Luồng webcam đã ngắt. Hãy kết nối lại camera và thử lại.',
    },
  },
}

const DICTIONARIES: Record<Lang, Dictionary> = { en, vi }

interface I18nContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Dictionary
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStoredLang)

  const setLang = useCallback((next: Lang) => {
    track('language_changed',next)
    setLangState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return createElement(I18nContext.Provider, { value: { lang, setLang, t: DICTIONARIES[lang] } }, children)
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}

export function getDictionary(lang: Lang): Dictionary {
  return DICTIONARIES[lang]
}
