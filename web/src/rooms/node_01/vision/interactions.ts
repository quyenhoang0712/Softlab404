export type V3 = [number, number, number]

export type InteractiveId =
  | 'main_computer'
  | 'macbook'
  | 'bookshelf'
  | 'hidden_archive'
  | 'compute_node'
  | 'speakers'
  | 'clock'
  | 'lighting_lamp'
  | 'lighting_bar'
  | 'notebook'
  | 'coffee'
  | 'turntable'

export type WorkspaceId =
  | 'vision_workspace'
  | 'dev_terminal'
  | 'cv_library'
  | 'hidden_archive'
  | 'porsche_gallery'
  | 'vehicle_vision'
  | 'jersey_display'
  | 'music_player'
  | 'clock_panel'
  | 'lighting_panel'
  | 'changelog'
  | 'coffee_break'

export type InteractiveIconName =
  | 'monitor'
  | 'focus'
  | 'terminal'
  | 'book'
  | 'lock'
  | 'car'
  | 'speaker'
  | 'clock'
  | 'lamp'
  | 'lightbar'
  | 'notebook'
  | 'coffee'
  | 'record'

export interface InteractiveMeta {
  id: InteractiveId
  workspace: WorkspaceId
  icon: InteractiveIconName
  anchor: V3
  priority: number
  minZoomRatio?: number
  name: { en: string; vi: string }
  description: { en: string; vi: string }
  tooltip: { en: string; vi: string }
}

export const INTERACTIVE_REGISTRY: Record<InteractiveId, InteractiveMeta> = {
  main_computer: {
    id: 'main_computer',
    workspace: 'vision_workspace',
    icon: 'monitor',
    anchor: [-3.205, 1.28, -0.945],
    priority: 100,
    name: { en: 'Vision Studio', vi: 'Vision Studio' },
    description: {
      en: 'Open computer',
      vi: 'Mở máy tính',
    },
    tooltip: { en: 'Open computer', vi: 'Mở máy tính' },
  },
  bookshelf: {
    id: 'bookshelf',
    workspace: 'cv_library',
    icon: 'book',
    anchor: [-3.3, 1.68, 1.52],
    priority: 90,
    name: { en: 'Vision Library', vi: 'Thư viện thị giác' },
    description: {
      en: '11 study modules',
      vi: '11 chuyên đề',
    },
    tooltip: { en: '11 study modules', vi: '11 chuyên đề' },
  },
  macbook: {
    id: 'macbook',
    workspace: 'dev_terminal',
    icon: 'terminal',
    anchor: [-3.215, 1.0, 0.284],
    priority: 85,
    name: { en: 'PIP Terminal', vi: 'PIP Terminal' },
    description: {
      en: 'PIP companion shell',
      vi: 'Terminal trợ lý PIP',
    },
    tooltip: { en: 'PIP companion shell', vi: 'Terminal trợ lý PIP' },
  },
  compute_node: {
    id: 'compute_node',
    workspace: 'vehicle_vision',
    icon: 'car',
    anchor: [-3.455, 0.88, -1.78],
    priority: 80,
    name: { en: 'Vehicle Vision', vi: 'Thị giác xe' },
    description: {
      en: '3D perception study',
      vi: 'Khảo sát mô hình 3D',
    },
    tooltip: { en: '3D perception study', vi: 'Khảo sát mô hình 3D' },
  },
  lighting_lamp: {
    id: 'lighting_lamp',
    workspace: 'lighting_panel',
    icon: 'lamp',
    anchor: [-3.45, 1.15, 0.77],
    priority: 72,
    name: { en: 'Desk Lamp', vi: 'Đèn bàn' },
    description: {
      en: 'Lighting preset',
      vi: 'Chỉnh ánh sáng',
    },
    tooltip: { en: 'Lighting preset', vi: 'Chỉnh ánh sáng' },
  },
  speakers: {
    id: 'speakers',
    workspace: 'music_player',
    icon: 'speaker',
    anchor: [-3.425, 0.98, -1.45],
    priority: 65,
    name: { en: 'Speakers', vi: 'Loa bàn' },
    description: {
      en: 'Ambient audio',
      vi: 'Âm thanh ambient',
    },
    tooltip: { en: 'Ambient audio', vi: 'Âm thanh ambient' },
  },
  clock: {
    id: 'clock',
    workspace: 'clock_panel',
    icon: 'clock',
    anchor: [-3.37, 0.8, -0.785],
    priority: 60,
    minZoomRatio: 0.78,
    name: { en: 'Flip Clock', vi: 'Đồng hồ bàn' },
    description: {
      en: 'Local time',
      vi: 'Giờ thực tế',
    },
    tooltip: { en: 'Local time', vi: 'Giờ thực tế' },
  },
  lighting_bar: {
    id: 'lighting_bar',
    workspace: 'lighting_panel',
    icon: 'lightbar',
    anchor: [-3.44, 1.45, -0.785],
    priority: 55,
    minZoomRatio: 0.8,
    name: { en: 'Light Bar', vi: 'Đèn thanh' },
    description: {
      en: 'Task lighting',
      vi: 'Ánh sáng bàn',
    },
    tooltip: { en: 'Task lighting', vi: 'Ánh sáng bàn' },
  },
  notebook: {
    id: 'notebook',
    workspace: 'changelog',
    icon: 'notebook',
    anchor: [-3.08, 0.78, 0.653],
    priority: 50,
    minZoomRatio: 0.82,
    name: { en: 'Notebook', vi: 'Sổ tay' },
    description: {
      en: 'Project changelog',
      vi: 'Nhật ký dự án',
    },
    tooltip: { en: 'Project changelog', vi: 'Nhật ký dự án' },
  },
  coffee: {
    id: 'coffee',
    workspace: 'coffee_break',
    icon: 'coffee',
    anchor: [-3.04, 0.88, -0.285],
    priority: 45,
    minZoomRatio: 0.82,
    name: { en: 'Coffee', vi: 'Cà phê' },
    description: {
      en: 'Quiet pause',
      vi: 'Khoảng nghỉ nhẹ',
    },
    tooltip: { en: 'Quiet pause', vi: 'Khoảng nghỉ nhẹ' },
  },
  turntable: {
    id: 'turntable',
    workspace: 'music_player',
    icon: 'record',
    anchor: [-3.45, 0.68, 1.52],
    priority: 62,
    name: { en: 'Turntable', vi: 'Mâm đĩa than' },
    description: {
      en: 'Play or pause music',
      vi: 'Bật hoặc tắt nhạc nền',
    },
    tooltip: { en: 'Play / pause music', vi: 'Bật / tắt nhạc nền' },
  },
  hidden_archive: {
    id: 'hidden_archive',
    workspace: 'hidden_archive',
    icon: 'lock',
    anchor: [-3.35, 1.6, 1.72],
    priority: 40,
    name: { en: 'Unlisted Volume', vi: 'Tập lưu trữ ẩn' },
    description: {
      en: 'Hidden archive',
      vi: 'Kho ghi chú ẩn',
    },
    tooltip: { en: 'Hidden archive', vi: 'Kho ghi chú ẩn' },
  },
}

export const INTERACTIVE_LIST: readonly InteractiveMeta[] = Object.values(INTERACTIVE_REGISTRY)

export type DockItem =
  | {
      key: 'enter_computer'
      kind: 'studio'
      icon: 'monitor'
      label: { en: string; vi: string }
      workspace: 'vision_workspace'
    }
  | {
      key: 'inspect_monitor'
      kind: 'focus'
      icon: 'focus'
      label: { en: string; vi: string }
    }
  | {
      key: InteractiveId
      kind: 'object'
      objectId: InteractiveId
      workspace: WorkspaceId
      icon: InteractiveIconName
      label: { en: string; vi: string }
    }

const DOCK_OBJECT_ORDER: readonly InteractiveId[] = [
  'macbook',
  'bookshelf',
  'compute_node',
  'speakers',
  'turntable',
  'clock',
  'lighting_lamp',
  'lighting_bar',
  'notebook',
  'coffee',
  'hidden_archive',
]

export function buildMobileDockItems(): DockItem[] {
  const orderedIds = [
    ...DOCK_OBJECT_ORDER.filter(id => id in INTERACTIVE_REGISTRY),
    ...INTERACTIVE_LIST.map(m => m.id).filter(
      id => id !== 'main_computer' && !DOCK_OBJECT_ORDER.includes(id),
    ),
  ]

  return [
    {
      key: 'enter_computer',
      kind: 'studio',
      icon: 'monitor',
      label: { en: 'Vision Studio', vi: 'Vision Studio' },
      workspace: 'vision_workspace',
    },
    {
      key: 'inspect_monitor',
      kind: 'focus',
      icon: 'focus',
      label: { en: 'Inspect Monitor', vi: 'Soi màn hình' },
    },
    ...orderedIds.map(id => {
      const meta = INTERACTIVE_REGISTRY[id]
      return {
        key: id,
        kind: 'object' as const,
        objectId: id,
        workspace: meta.workspace,
        icon: meta.icon,
        label: meta.name,
      }
    }),
  ]
}
