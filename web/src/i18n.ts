import { track } from './analytics/events.ts'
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
export interface BootLine {
  text: string
  tone: 'default' | 'muted' | 'sage' | 'sand' | 'amber'
  kind?: 'api'
}

export interface Dictionary {
  brandSlogan: string
  terminal: {
    skip: string
    /** Typed out before the Terminal (see TerminalIntro); the last line is the hint to go on. */
    introLines: readonly string[]
    /** The fake error windows that follow it. */
    introErrorTitle: string
    introErrorCount: (count: number) => string
    introErrors: readonly string[]
    ready: string
    connectedReady: string
    connecting: string
    reconstructing: string
    mapping: string
    calibrating: string
    soundOn: string
    soundOff: string
    promptPlaceholder: string
    selectRoomPlaceholder: string
    quickHelp: string
    quickLs: string
    quickAbout: string
    enterroomBtn: string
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
    helpCommands: Record<'join lab' | 'help' | 'about' | 'status' | 'lang' | 'sound' | 'clear' | 'pip intro' | 'pip help', string>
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
  }
  room: {
    description: string
    terminalBtn: string
    fullscreen: string
    exitFullscreen: string
    fullscreenUnavailable: string
    loadingRoom: string
    loadingRoomLabel: string
    musicOn: string
    musicOff: string
    zoomOut: string
    zoomIn: string
    resetCamera: string
    webglUnavailable: string
    openWorkspace: string
  }
  monitor: {
    focus: string
    room: string
    expand: string
    tabs: {
      camera: string
      pipeline: string
      tracking: string
      system: string
    }
  }
  camera: {
    standbyTitle: string
    standbyHint: string
    initBtn: string
    openStudio: string
    awaitingTitle: string
    awaitingHint: string
    errorPrefix: string
    retry: string
    studio: string
    live: string
    mirroredInStudio: string
    playStream: string
    front: string
    rear: string
    flip: string
    expand: string
    stop: string
    flipCamera: string
    stopCamera: string
    returnToMonitor: string
    workspaceTitle: string
    privacyNotice: string
    handPaused: string
    loadingModel: string
    trackingError: string
    showHands: string
    handDetected: string
    cameraStandby: string
    retryModel: string
    totalLabel: string
    fingerSingular: string
    fingerPlural: string
    gesturesTitle: string
    gestureGuides: readonly { name: string; desc: string }[]
    switches: {
      tracking: string
      skeleton: string
      heart: string
      cube: string
      portal: string
    }
    effects: {
      heart: string
      heartPair: string
      cube: string
      portal: string
    }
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
  pipeline: {
    modelLabel: string
    camLabel: string
    trackLabel: string
    infLabel: string
    latLabel: string
    stages: {
      input: string
      preprocess: string
      inference: string
      landmarks: string
      gesture: string
      ar: string
      output: string
    }
    states: {
      idle: string
      paused: string
      muted: string
      standby: string
      scanning: string
      handsCount: (n: number, pts: number) => string
      zeroHands: string
      skeletonOnly: string
      frontStream: string
      rearStream: string
      preprocessActive: string
      studioOut: string
      monitorOut: string
    }
  }
  tracking: {
    handsDetected: string
    totalLandmarks: string
    totalFingers: string
    trackingFps: string
    leftHand: string
    rightHand: string
    confidence: string
    gestureAr: string
    notDetected: string
    none: string
    perHandSuffix: string
  }
  system: {
    appVersion: string
    activeNode: string
    runtime: string
    webgl: string
    cameraStatus: string
    modelStatus: string
    inferenceBackend: string
    renderFps: string
    inferenceFps: string
    processingLatency: string
    paused: string
    idle: string
    worker: string
    mainThread: string
  }
}

const en: Dictionary = {
  brandSlogan: 'a little space for curious minds.',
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
    connectedReady: 'connected / ready',
    connecting: 'connecting',
    reconstructing: 'reconstructing',
    mapping: 'mapping materials',
    calibrating: 'calibrating light',
    soundOn: 'sound: on',
    soundOff: 'sound: off',
    promptPlaceholder: "type 'help' or 'join lab'...",
    selectRoomPlaceholder: "type '01', 'lab', or 'back'...",
    quickHelp: 'help',
    quickLs: 'ls',
    quickAbout: 'about',
    enterroomBtn: 'enterroom',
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
      'pip intro': 'meet PIP, your Terminal companion',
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
  },
  room: {
    description: 'Listen · focus · explore',
    terminalBtn: 'terminal',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    fullscreenUnavailable: 'Fullscreen mode is unavailable in this browser.',
    loadingRoom: 'loading',
    loadingRoomLabel: 'Loading room…',
    musicOn: 'Play music',
    musicOff: 'Pause music',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    resetCamera: 'Reset camera view',
    webglUnavailable: 'WebGL context unavailable on this browser.',
    openWorkspace: 'open vision studio',
  },
  monitor: {
    focus: 'focus',
    room: 'room',
    expand: 'expand',
    tabs: {
      camera: 'Camera',
      pipeline: 'Pipeline',
      tracking: 'Tracking',
      system: 'System',
    },
  },
  camera: {
    standbyTitle: 'camera: standby',
    standbyHint: 'on-device processing · permission requested only on click',
    initBtn: '> initialize camera',
    openStudio: 'open studio',
    awaitingTitle: 'camera: awaiting permission...',
    awaitingHint: 'allow webcam access in your browser prompt',
    errorPrefix: 'camera',
    retry: 'retry',
    studio: 'studio',
    live: 'live',
    mirroredInStudio: 'stream active in expanded studio',
    playStream: 'play stream',
    front: 'front',
    rear: 'rear',
    flip: 'flip',
    expand: 'expand',
    stop: 'stop',
    flipCamera: 'flip camera',
    stopCamera: 'stop camera',
    returnToMonitor: 'return to monitor',
    workspaceTitle: 'Vision Studio',
    privacyNotice: 'on-device inference only — video frames are never uploaded or stored.',
    handPaused: 'Hand tracking paused',
    loadingModel: 'Loading MediaPipe hand model…',
    trackingError: 'Could not initialize hand tracking.',
    showHands: 'Show your hands in frame',
    handDetected: 'hand detected',
    cameraStandby: 'camera standby',
    retryModel: 'retry model',
    totalLabel: 'Total',
    fingerSingular: 'finger',
    fingerPlural: 'fingers',
    gesturesTitle: 'Gestures & AR toggles',
    gestureGuides: [
      { name: 'Heart', desc: 'Cross thumb and index finger, or form a two-hand heart for ~0.4s.' },
      { name: 'Energy Cube', desc: 'Open both hands and spread apart; bring palms close to collapse and burst.' },
      { name: 'Portal', desc: 'Point index up, curl middle/ring/pinky, and extend thumb into an L shape.' },
    ],
    switches: {
      tracking: 'Hand Tracking',
      skeleton: 'Hand Skeleton',
      heart: 'Heart',
      cube: 'Energy Cube',
      portal: 'Portal',
    },
    effects: {
      heart: 'Heart',
      heartPair: 'Two-hand heart',
      cube: 'Energy Cube',
      portal: 'Energy Portal',
    },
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
  pipeline: {
    modelLabel: 'model: MediaPipe HandLandmarker',
    camLabel: 'cam',
    trackLabel: 'track',
    infLabel: 'inf',
    latLabel: 'lat',
    stages: {
      input: 'Camera Input',
      preprocess: 'Frame Preprocessing',
      inference: 'Model Inference',
      landmarks: 'Hand Landmarks',
      gesture: 'Gesture Recognition',
      ar: 'AR Rendering',
      output: 'Output',
    },
    states: {
      idle: 'idle',
      paused: 'paused',
      muted: 'muted',
      standby: 'standby',
      scanning: 'scanning',
      handsCount: (n, pts) => `${n} hand(s) · ${pts} pts`,
      zeroHands: '0 hands',
      skeletonOnly: 'skeleton',
      frontStream: 'front stream',
      rearStream: 'rear stream',
      preprocessActive: '640px scale · ImageBitmap',
      studioOut: 'studio',
      monitorOut: '3d monitor',
    },
  },
  tracking: {
    handsDetected: 'hands detected',
    totalLandmarks: 'total landmarks',
    totalFingers: 'total fingers',
    trackingFps: 'tracking fps',
    leftHand: 'left hand',
    rightHand: 'right hand',
    confidence: 'confidence',
    gestureAr: 'gesture / AR',
    notDetected: 'not detected',
    none: 'none',
    perHandSuffix: '21/hand',
  },
  system: {
    appVersion: 'app version',
    activeNode: 'active node',
    runtime: 'runtime',
    webgl: 'webgl',
    cameraStatus: 'camera status',
    modelStatus: 'model status',
    inferenceBackend: 'inference backend',
    renderFps: 'render fps',
    inferenceFps: 'inference fps',
    processingLatency: 'processing latency',
    paused: 'paused',
    idle: 'idle',
    worker: 'web worker',
    mainThread: 'main thread',
  },
}

const vi: Dictionary = {
  brandSlogan: 'một góc nhỏ cho những tâm hồn tò mò.',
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
    connectedReady: 'đã kết nối / sẵn sàng',
    connecting: 'đang kết nối',
    reconstructing: 'tái dựng hình học',
    mapping: 'ánh xạ vật liệu',
    calibrating: 'hiệu chỉnh ánh sáng',
    soundOn: 'âm: bật',
    soundOff: 'âm: tắt',
    promptPlaceholder: "nhập 'help' hoặc 'join lab'...",
    selectRoomPlaceholder: "nhập '01', 'lab', hoặc 'back'...",
    quickHelp: 'help',
    quickLs: 'ls',
    quickAbout: 'about',
    enterroomBtn: 'enterroom',
    joinPrimaryBtn: 'join lab',
    backBtn: 'quay lại',
    retryBtn: 'thử lại',
    availableRoomsTitle: 'các node hiện có:',
    availableBadge: 'TRỰC TUYẾN',
    offlineBadge: 'NGOẠI TUYẾN',
    selectRoomPrompt: "chọn node đang hoạt động, hoặc nhập 'back':",
    bootLines: [
      { text: '[ API ] đang kiểm tra máy chủ điều khiển...', tone: 'default', kind: 'api' },
      { text: "gõ 'join lab' để vào phòng lab, hoặc 'help' để xem các lệnh.", tone: 'muted' },
    ],
    aboutLines: [
      '>_ softlab — personal computing environment',
      'một căn phòng 3D ấm áp ngay trên trình duyệt: vào ngồi làm việc, nghe nhạc, đổi ánh sáng và tò mò khám phá các món đồ thí nghiệm — Computer Vision, vi mạch, AI cục bộ.',
      'crafted by casablanca.',
    ],
    aboutRooms: open => (open ? "gõ 'join lab' để bước vào." : 'phòng lab đang tạm đóng.'),
    lsHeader: 'các node hiện có:',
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
      'pip intro': 'làm quen với PIP, bạn đồng hành của Terminal',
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
    nodeOffline: path => `[ OFFLINE ] ${path} hiện đang trong quá trình phát triển.`,
    langSwitched: lang => (lang === 'vi' ? 'đã chuyển giao diện sang Tiếng Việt (vi).' : 'đã chuyển giao diện sang Tiếng Anh (en).'),
    langListHeader: 'ngôn ngữ hỗ trợ:',
    langUsage: "cú pháp: 'lang en' hoặc 'lang vi'",
    loadErrorTitle: 'không thể khởi tạo không gian 3D.',
    loadErrorHint: 'tài nguyên scene không thể tải. hãy kiểm tra kết nối và thử lại.',
  },
  room: {
    description: 'Nghe nhạc · làm việc · khám phá',
    terminalBtn: 'terminal',
    fullscreen: 'Toàn màn hình',
    exitFullscreen: 'Thoát toàn màn hình',
    fullscreenUnavailable: 'Trình duyệt chưa hỗ trợ chế độ toàn màn hình.',
    loadingRoom: 'đang tải',
    loadingRoomLabel: 'Đang tải phòng…',
    musicOn: 'Bật nhạc',
    musicOff: 'Tắt nhạc',
    zoomOut: 'Thu nhỏ',
    zoomIn: 'Phóng to',
    resetCamera: 'Đặt lại góc nhìn',
    webglUnavailable: 'Trình duyệt này chưa hỗ trợ ngữ cảnh WebGL.',
    openWorkspace: 'mở vision studio',
  },
  monitor: {
    focus: 'phóng',
    room: 'phòng',
    expand: 'mở rộng',
    tabs: {
      camera: 'Camera',
      pipeline: 'Pipeline',
      tracking: 'Tracking',
      system: 'System',
    },
  },
  camera: {
    standbyTitle: 'camera: chờ kích hoạt',
    standbyHint: 'xử lý trực tiếp trên thiết bị · chỉ xin quyền khi bạn bấm',
    initBtn: '> initialize camera',
    openStudio: 'mở studio',
    awaitingTitle: 'camera: đang chờ cấp quyền...',
    awaitingHint: 'vui lòng cho phép dùng camera trong hộp thoại trình duyệt',
    errorPrefix: 'camera',
    retry: 'thử lại',
    studio: 'studio',
    live: 'trực tiếp',
    mirroredInStudio: 'luồng camera đang mở ở chế độ studio mở rộng',
    playStream: 'phát luồng video',
    front: 'trước',
    rear: 'sau',
    flip: 'đổi cam',
    expand: 'mở rộng',
    stop: 'tắt',
    flipCamera: 'đổi camera',
    stopCamera: 'tắt camera',
    returnToMonitor: 'thu nhỏ về màn hình',
    workspaceTitle: 'Vision Studio',
    privacyNotice: 'xử lý cục bộ trên thiết bị — video không bao giờ được tải lên hay lưu trữ.',
    handPaused: 'Nhận diện bàn tay đang tắt',
    loadingModel: 'Đang tải model MediaPipe…',
    trackingError: 'Không thể khởi tạo nhận diện tay.',
    showHands: 'Đưa tay vào trước camera',
    handDetected: 'đã nhận diện tay',
    cameraStandby: 'camera đang chờ',
    retryModel: 'tải lại model',
    totalLabel: 'Tổng',
    fingerSingular: 'ngón',
    fingerPlural: 'ngón',
    gesturesTitle: 'Cử chỉ & hiệu ứng AR',
    gestureGuides: [
      { name: 'Trái tim', desc: 'Bắt chéo ngón cái và ngón trỏ, hoặc ghép hai tay tạo trái tim ~0,4 giây.' },
      { name: 'Khối năng lượng', desc: 'Mở hai bàn tay rồi tách ra; đưa hai lòng bàn tay lại gần để nén và nổ.' },
      { name: 'Cổng năng lượng', desc: 'Dựng ngón trỏ, gập ba ngón còn lại và mở ngón cái thành hình chữ L.' },
    ],
    switches: {
      tracking: 'Nhận diện tay',
      skeleton: 'Khung xương tay',
      heart: 'Trái tim',
      cube: 'Khối năng lượng',
      portal: 'Cổng năng lượng',
    },
    effects: {
      heart: 'Trái tim',
      heartPair: 'Trái tim hai tay',
      cube: 'Khối năng lượng',
      portal: 'Cổng năng lượng',
    },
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
  pipeline: {
    modelLabel: 'model: MediaPipe HandLandmarker',
    camLabel: 'cam',
    trackLabel: 'track',
    infLabel: 'inf',
    latLabel: 'độ trễ',
    stages: {
      input: 'Camera Input',
      preprocess: 'Frame Preprocessing',
      inference: 'Model Inference',
      landmarks: 'Hand Landmarks',
      gesture: 'Gesture Recognition',
      ar: 'AR Rendering',
      output: 'Output',
    },
    states: {
      idle: 'chờ',
      paused: 'tạm dừng',
      muted: 'tắt',
      standby: 'chờ',
      scanning: 'đang quét',
      handsCount: (n, pts) => `${n} bàn tay · ${pts} điểm`,
      zeroHands: '0 bàn tay',
      skeletonOnly: 'khung xương',
      frontStream: 'luồng cam trước',
      rearStream: 'luồng cam sau',
      preprocessActive: 'thu nhỏ 640px · ImageBitmap',
      studioOut: 'studio mở rộng',
      monitorOut: 'màn hình 3D',
    },
  },
  tracking: {
    handsDetected: 'số bàn tay',
    totalLandmarks: 'tổng landmarks',
    totalFingers: 'tổng số ngón',
    trackingFps: 'tracking fps',
    leftHand: 'tay trái',
    rightHand: 'tay phải',
    confidence: 'độ tin cậy',
    gestureAr: 'cử chỉ / AR',
    notDetected: 'chưa thấy',
    none: 'không có',
    perHandSuffix: '21/tay',
  },
  system: {
    appVersion: 'phiên bản',
    activeNode: 'node hiện tại',
    runtime: 'môi trường chạy',
    webgl: 'webgl',
    cameraStatus: 'trạng thái camera',
    modelStatus: 'trạng thái model',
    inferenceBackend: 'backend suy luận',
    renderFps: 'render fps',
    inferenceFps: 'inference fps',
    processingLatency: 'độ trễ xử lý',
    paused: 'đang tắt',
    idle: 'chờ',
    worker: 'web worker',
    mainThread: 'luồng chính',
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
