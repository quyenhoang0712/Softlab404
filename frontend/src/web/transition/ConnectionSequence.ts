import type { Lang } from '../../shared/i18n'
import type { RoomNode } from '../../room3d/registry'
import type { AssetProgress, TransitionPhase } from '../../shared/transition'

export interface ConnectionLogLine {
  id: string
  tone: 'muted' | 'sand' | 'sage'
  text: string
}

/** What the room's models have done so far, and whether the wait for them is over. */
export interface AssetStatus extends AssetProgress {
  /** Every model settled, or the wait timed out (the rest carry on loading in the room). */
  ready: boolean
  timedOut?: boolean
}

export interface ConnectionProgressInput {
  phase: TransitionPhase
  chunkLoaded: boolean
  sceneReady: boolean
  elapsedMs: number
  /** Left out: no models to wait for. */
  assets?: AssetStatus | null
}

/** Share of the models settled, 0..1; no models (or none reported yet) count as none settled. */
function assetFraction(assets?: AssetProgress | null): number {
  if (!assets) return 0
  if (assets.total <= 0) return 1
  return Math.max(0, Math.min(1, assets.settled / assets.total))
}

/**
 * Computes honest loading/reconstruction progress grounded in real readiness: the room's code,
 * its first WebGL frame, then each model settled (the slow part, so it gets the widest span).
 * Never goes back, and never reports 100% before the room is shown.
 */
export function computeRealConnectionProgress({
  phase,
  chunkLoaded,
  sceneReady,
  elapsedMs,
  assets,
}: ConnectionProgressInput): number {
  if (phase === 'completed') return 100
  if (phase === 'lighting') return 97
  if (phase === 'materials') return 94
  if (phase === 'wireframe') return 90
  if (phase === 'connecting') {
    const timeFactor = Math.min(1, Math.max(0, elapsedMs / 700))
    if (!chunkLoaded) return Math.round(6 + timeFactor * 12) // max 18% until the room's code arrives
    if (!sceneReady) return Math.round(20 + timeFactor * 8) // max 28% until the first WebGL frame
    if (!assets || assets.ready) return assets ? 88 : 30
    return Math.round(30 + assetFraction(assets) * 56) // 30..86% as the models settle
  }
  return 0
}

/** "robot_arm.glb" from a path or URL. */
function fileName(path?: string) {
  return path ? decodeURIComponent(path.split('/').pop() ?? path) : ''
}

export function getConnectionSequenceLines(
  room: RoomNode,
  lang: Lang,
  chunkLoaded: boolean,
  sceneReady: boolean,
  phase: TransitionPhase,
  elapsedMs: number,
  assets?: AssetStatus | null,
): ConnectionLogLine[] {
  const vi = lang === 'vi'
  const lines: ConnectionLogLine[] = [
    {
      id: 'seq-resolve',
      tone: 'muted',
      text: vi ? `> đang định vị ${room.shortPath}...` : `> resolving ${room.shortPath}...`,
    },
  ]

  if (elapsedMs >= 130 || chunkLoaded || phase !== 'connecting') {
    lines.push({
      id: 'seq-connect',
      tone: 'muted',
      text: vi ? '> thiết lập kết nối không gian...' : '> establishing spatial connection...',
    })
  }

  if (elapsedMs >= 280 || chunkLoaded || phase !== 'connecting') {
    lines.push({
      id: 'seq-buffers',
      tone: chunkLoaded ? 'sand' : 'muted',
      text: vi
        ? chunkLoaded
          ? '> đã tải bộ đệm hình học...'
          : '> đang tải bộ đệm hình học...'
        : chunkLoaded
          ? '> geometry buffers loaded...'
          : '> loading geometry buffers...',
    })
  }

  if (assets && (sceneReady || phase !== 'connecting')) {
    const { settled, total, failed } = assets
    const counted = `${Math.min(settled, total)}/${total}`
    const file = fileName(assets.current)
    const missing = failed > 0
      ? vi ? ` · ${failed} lỗi, giữ khối dựng sẵn` : ` · ${failed} failed, stand-ins kept`
      : ''
    let text: string
    if (!assets.ready) {
      text = vi ? `> đang nạp mô hình 3D ${counted}${file ? ` · ${file}` : ''}...` : `> loading 3D models ${counted}${file ? ` · ${file}` : ''}...`
    } else if (assets.timedOut && settled < total) {
      text = vi ? `> mô hình 3D ${counted}, phần còn lại nạp tiếp trong phòng${missing}` : `> 3D models ${counted}, the rest keep loading in the room${missing}`
    } else {
      text = vi ? `> đã nạp mô hình 3D ${counted}${missing}` : `> 3D models loaded ${counted}${missing}`
    }
    lines.push({ id: 'seq-models', tone: assets.ready ? 'sand' : 'muted', text })
  }

  if (phase === 'wireframe' || phase === 'materials' || phase === 'lighting' || phase === 'completed') {
    lines.push({
      id: 'seq-reconstruct',
      tone: 'sand',
      text: vi ? '> đang tái dựng kiến trúc không gian...' : '> reconstructing environment...',
    })
  }

  if (phase === 'materials' || phase === 'lighting' || phase === 'completed') {
    lines.push({
      id: 'seq-materials',
      tone: 'sand',
      text: vi ? '> đang ánh xạ vật liệu bề mặt...' : '> mapping surface materials...',
    })
  }

  if (phase === 'lighting' || phase === 'completed') {
    lines.push({
      id: 'seq-lighting',
      tone: 'sand',
      text: vi ? '> đang hiệu chỉnh nguồn sáng...' : '> calibrating light sources...',
    })
  }

  if (sceneReady && (phase === 'wireframe' || phase === 'materials' || phase === 'lighting' || phase === 'completed')) {
    lines.push({
      id: 'seq-ready',
      tone: 'sage',
      text: vi ? '[ OK ] môi trường không gian đã sẵn sàng.' : '[ OK ] spatial environment ready.',
    })
  }

  return lines
}
