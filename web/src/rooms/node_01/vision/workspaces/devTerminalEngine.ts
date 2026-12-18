import type { GestureSnapshot } from '../../../../camera/vision/gesture/types.ts'
import type { Lang } from '../../../../i18n'

export const DEV_TERMINAL_COMMANDS = [
  'help',
  'about',
  'ls',
  'status',
  'gesture',
  'python',
  'vision',
  'pipeline',
  'models',
  'version',
  'clear',
  'date',
  'whoami',
  'exit',
  'room exit',
] as const

export type DevCommandName = (typeof DEV_TERMINAL_COMMANDS)[number]

export interface DevRuntimeSnapshot {
  cameraStatus: string
  modelStatus: string
  backend: string
  inferenceFps: number
  renderFps: number
  latencyMs: number
  stages: { label: string; detail: string; state: string }[]
  gesture?: GestureSnapshot
}

export interface DevTerminalOutputLine {
  kind: 'cmd' | 'out' | 'accent' | 'muted'
  text: string
}

export type DevCommandAction =
  | { type: 'append'; lines: DevTerminalOutputLine[] }
  | { type: 'clear' }
  | { type: 'exit' }
  | { type: 'exit-room' }

export function autocompleteDevCommand(prefix: string): string | null {
  const clean = prefix.trim().toLowerCase()
  if (!clean) return 'help'
  const matches = DEV_TERMINAL_COMMANDS.filter(c => c.startsWith(clean))
  return matches.length === 1 ? matches[0] : matches[0] ?? null
}

export function executeDevCommand(
  rawInput: string,
  lang: Lang,
  snapshot: DevRuntimeSnapshot,
  now: Date = new Date(),
): DevCommandAction {
  const cmd = rawInput.trim().toLowerCase()
  if (!cmd) return { type: 'append', lines: [] }

  if (cmd.replace(/\s+/g, ' ') === 'room exit') return { type: 'exit-room' }
  if (cmd === 'clear') return { type: 'clear' }
  if (cmd === 'exit') return { type: 'exit' }

  const vi = lang === 'vi'
  let out: DevTerminalOutputLine[] = []

  switch (cmd) {
    case 'help':
      out = [
        { kind: 'accent', text: vi ? 'Lệnh được hỗ trợ:' : 'Whitelisted developer commands:' },
        { kind: 'out', text: '  help      about     ls        status    gesture' },
        { kind: 'out', text: '  python    vision    pipeline  models' },
        { kind: 'out', text: '  version   date      whoami    clear   exit    room exit' },
      ]
      break
    case 'gesture': {
      const g = snapshot.gesture
      out = [
        { kind: 'accent', text: vi ? 'Trạng thái Gesture Protocol V1:' : 'Gesture Protocol V1 state:' },
        { kind: 'out', text: `  active   : ${g?.activeId ? `${g.activeId} (${g.activeName})` : 'none'}` },
        { kind: 'out', text: `  phase    : ${g?.phase ?? 'IDLE'} · progress=${Math.round((g?.progress ?? 0) * 100)}% · hand=${g?.handLabel ?? '?'}` },
        { kind: 'out', text: `  cooldown : ${Math.round(g?.cooldownRemainingMs ?? 0)} ms · last=${g?.lastExecutedId ?? 'none'} (${g?.lastReason ?? 'idle'})` },
        { kind: 'muted', text: '  registered: SGP-001 POINTER, SGP-004 PINCH, SGP-005 DUAL_PINCH, SGP-006 ELECTRIC_LINK, SGP-003 HELLO (reserved)' },
      ]
      break
    }
    case 'about':
      out = [
        { kind: 'accent', text: 'softlab — node_01 / workspace' },
        {
          kind: 'out',
          text: vi
            ? 'Không gian làm việc 3D tương tác mang phong cách Warm Minimalism × Retro Hacker Terminal × Japandi.'
            : 'Interactive 3D workspace built in Warm Minimalism × Retro Hacker Terminal × Japandi aesthetics.',
        },
        { kind: 'muted', text: 'crafted by casablanca.' },
      ]
      break
    case 'ls':
      out = [
        { kind: 'out', text: 'drwxr-xr-x  camera/        drwxr-xr-x  vision/' },
        { kind: 'out', text: 'drwxr-xr-x  workspaces/    drwxr-xr-x  models/' },
        { kind: 'out', text: '-rw-r--r--  README.md      -rw-r--r--  package.json' },
      ]
      break
    case 'status':
      out = [
        { kind: 'accent', text: vi ? 'Trạng thái runtime hiện tại:' : 'Current runtime telemetry:' },
        { kind: 'out', text: `  camera   : ${snapshot.cameraStatus}` },
        { kind: 'out', text: `  model    : ${snapshot.modelStatus} (${snapshot.backend})` },
        { kind: 'out', text: `  inf_fps  : ${snapshot.inferenceFps || '0'} fps · ${snapshot.latencyMs || '0'} ms` },
        { kind: 'out', text: `  scene_fps: ${snapshot.renderFps || '—'} fps` },
      ]
      break
    case 'python':
      out = [
        { kind: 'accent', text: vi ? 'Python trong repo (chỉ dùng offline, không chạy trên trình duyệt):' : 'Python in this repo (offline only, never runs in the browser):' },
        { kind: 'out', text: vi ? '  ml/pip_tutor/  pipeline huấn luyện bộ phân loại ý định của PIP' : '  ml/pip_tutor/  training pipeline for the PIP intent classifier' },
        { kind: 'muted', text: vi ? '  Nhận diện tay chạy hoàn toàn trên trình duyệt. Bản desktop Python cũ được lưu ở git tag desktop-final.' : '  Hand tracking runs fully in the browser. The old Python desktop app is archived at git tag desktop-final.' },
      ]
      break
    case 'vision':
      out = [
        { kind: 'accent', text: vi ? 'Pipeline Vision trên trình duyệt:' : 'Browser Vision Pipeline:' },
        {
          kind: 'out',
          text: vi
            ? '  MediaPipe HandLandmarker (21 điểm mốc/tay) -> Gesture Protocol V1 (POINTER, PINCH, DUAL_PINCH, ELECTRIC_LINK).'
            : '  MediaPipe HandLandmarker (21 landmarks/hand) -> Gesture Protocol V1 (POINTER, PINCH, DUAL_PINCH, ELECTRIC_LINK).',
        },
        { kind: 'muted', text: vi ? '  Mẹo: đóng terminal và nhấn màn hình chính để mở Webcam Studio.' : '  Tip: exit terminal and click the main monitor to launch Vision Studio.' },
      ]
      break
    case 'pipeline':
      out = [
        { kind: 'accent', text: vi ? 'Các bước pipeline:' : 'Live pipeline stages:' },
        ...snapshot.stages.map(s => ({
          kind: 'out' as const,
          text: `  [${s.state.toUpperCase().padEnd(6)}] ${s.label.padEnd(20)} · ${s.detail}`,
        })),
      ]
      break
    case 'models':
      out = [
        { kind: 'accent', text: vi ? 'Mô hình đang hoạt động:' : 'Active repository models:' },
        { kind: 'out', text: '  1. MediaPipe HandLandmarker (web/models/hand_landmarker.task, 21-point hand pose, Web Worker)' },
        { kind: 'out', text: '  2. PIP Local ML (TF-IDF Intent Classifier + LinUCB + BKT, IndexedDB; trained in ml/pip_tutor/)' },
      ]
      break
    case 'version':
      out = [
        { kind: 'out', text: 'softlab/node_01 · Core Engine V1 · Gesture Protocol V1 (three.js + react + mediapipe)' },
        { kind: 'muted', text: 'crafted by casablanca.' },
      ]
      break
    case 'date':
      out = [{ kind: 'out', text: now.toLocaleString(vi ? 'vi-VN' : 'en-US', { dateStyle: 'full', timeStyle: 'medium' }) }]
      break
    case 'whoami':
      out = [{ kind: 'out', text: 'guest@softlab (node_01/workspace)' }]
      break
    default:
      out = [
        {
          kind: 'muted',
          text: vi
            ? `Lệnh không nằm trong whitelist: "${cmd}". Gõ "help" để xem danh sách.`
            : `Command not in sandbox whitelist: "${cmd}". Type "help" for available commands.`,
        },
      ]
      break
  }

  return { type: 'append', lines: out }
}
