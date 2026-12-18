import type { Lang } from '../i18n'

export type ReleaseChangeCategory = 'Added' | 'Improved' | 'Fixed' | 'Removed'

export interface ReleaseChange {
  category: ReleaseChangeCategory
  text: Record<Lang, string>
}

export interface DeploymentRelease {
  version: string
  date: string
  commit: string
  status: 'deployed'
  title: Record<Lang, string>
  changes: readonly ReleaseChange[]
  /** True for entries generated at build time from git history. */
  auto?: boolean
}

/**
 * Versioned Room 01 production deployment manifest (reverse chronological order).
 * Only records verified, shipped production deployments traced to repository commits.
 */
export const ROOM_01_RELEASES: readonly DeploymentRelease[] = [
  {
    version: 'v1.4.0',
    date: '2026-12-10',
    commit: '926b5a9',
    status: 'deployed',
    title: {
      en: 'Vision Studio & Fullscreen Camera Release',
      vi: 'Phát hành Vision Studio & Camera Toàn màn hình',
    },
    changes: [
      {
        category: 'Added',
        text: {
          en: 'Fullscreen Vision Studio HUD with live camera resolution and FPS telemetry.',
          vi: 'Giao diện Vision Studio toàn màn hình kèm thông số độ phân giải và FPS thời gian thực.',
        },
      },
      {
        category: 'Improved',
        text: {
          en: 'Shared webcam stream and MediaPipe HandLandmarker lifecycle across Room 01.',
          vi: 'Tối ưu vòng đời luồng webcam dùng chung và MediaPipe HandLandmarker trong Room 01.',
        },
      },
      {
        category: 'Fixed',
        text: {
          en: 'Overlay canvas cleanup and runtime stability on camera shutdown (f69190c).',
          vi: 'Khắc phục dọn dẹp canvas lớp phủ và độ ổn định runtime khi tắt camera (f69190c).',
        },
      },
    ],
  },
  {
    version: 'v1.3.0',
    date: '2026-12-07',
    commit: 'b79cc5c',
    status: 'deployed',
    title: {
      en: 'PIP Autonomous ML Companion',
      vi: 'Trợ lý ML Tự chủ PIP',
    },
    changes: [
      {
        category: 'Added',
        text: {
          en: 'Browser-local PIP ML Companion (TF-IDF Intent Classifier, BKT, Disjoint LinUCB, Markov Predictor) with IndexedDB persistence.',
          vi: 'Trợ lý ML PIP chạy cục bộ trên trình duyệt (TF-IDF Intent Classifier, BKT, Disjoint LinUCB, Markov Predictor) lưu trên IndexedDB.',
        },
      },
      {
        category: 'Improved',
        text: {
          en: 'Living Terminal spatial movement, spring-physics SVG animations, and bilingual Terminal Tutor.',
          vi: 'Chuyển động không gian quanh Terminal, hoạt ảnh SVG vật lý lò xo và Gia sư Terminal song ngữ.',
        },
      },
      {
        category: 'Removed',
        text: {
          en: 'Legacy MJ character system replaced by PIP.',
          vi: 'Loại bỏ hệ thống nhân vật MJ cũ và thay bằng PIP.',
        },
      },
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026-12-03',
    commit: '2d24f8b',
    status: 'deployed',
    title: {
      en: 'Softlab 3D Workspace & Bilingual Terminal',
      vi: 'Không gian 3D Softlab & Terminal Song ngữ',
    },
    changes: [
      {
        category: 'Added',
        text: {
          en: 'Warm Minimalism × Retro Hacker Terminal × Japandi 3D workspace (node_01) with EN/VI switching.',
          vi: 'Không gian làm việc 3D Warm Minimalism × Retro Hacker Terminal × Japandi (node_01) hỗ trợ song ngữ Anh/Việt.',
        },
      },
      {
        category: 'Improved',
        text: {
          en: 'Interactive desk objects, lazy-loaded modal workspaces, and responsive mobile dock.',
          vi: 'Hệ thống vật thể tương tác trên bàn, modal nạp lười và thanh điều hướng cảm ứng trên di động.',
        },
      },
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-11-30',
    commit: 'acba3fe',
    status: 'deployed',
    title: {
      en: 'Production Web Deployment & Canvas Ownership',
      vi: 'Triển khai Web Production & Sửa lỗi Canvas AR',
    },
    changes: [
      {
        category: 'Added',
        text: {
          en: 'Vercel production deployment pipeline and Web Worker MediaPipe hand tracking.',
          vi: 'Cấu hình triển khai production trên Vercel và theo dõi bàn tay MediaPipe trên Web Worker.',
        },
      },
      {
        category: 'Fixed',
        text: {
          en: 'Canvas ownership race condition between 3D monitor and Vision Studio (e154fae), plus monitor alignment.',
          vi: 'Khắc phục xung đột sở hữu canvas giữa màn hình 3D và Vision Studio (e154fae) cùng căn chỉnh màn hình.',
        },
      },
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-11-29',
    commit: 'c63b95b',
    status: 'deployed',
    title: {
      en: 'Initial Real-Time Camera Detection',
      vi: 'Khởi tạo Nhận diện Camera Thời gian thực',
    },
    changes: [
      {
        category: 'Added',
        text: {
          en: 'Python desktop vision pipeline (main.py, hand_tracking.py) with YOLO11n, MediaPipe HandLandmarker, and 41 unit tests.',
          vi: 'Pipeline Python desktop (main.py, hand_tracking.py) kết hợp YOLO11n, MediaPipe HandLandmarker và 41 unit tests.',
        },
      },
    ],
  },
] as const

/** Auto-generated entries (newest first) followed by the curated history. */
export function mergeReleases(
  auto: readonly DeploymentRelease[],
  curated: readonly DeploymentRelease[] = ROOM_01_RELEASES,
): DeploymentRelease[] {
  const known = new Set(curated.map(r => r.commit))
  return [...auto.filter(r => !known.has(r.commit)), ...curated]
}
