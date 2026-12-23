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
  | 'robot-arm'
  | 'pcb-bench'
  | 'soldering-station'
  | 'multimeter'
  | 'oscilloscope'
  | 'whiteboard'
  | 'pegboard'
  | 'pip-dock'
  | 'porsche-911'
  | 'lab-door'
  | 'bench-lamp'
  | 'bench-notebook'
  | 'window-blind'
  | 'snake-plant'
  | 'desk-drawer'
  | 'office-chair'

/** The lab's hands-on stations: each opens its own workspace (a shared preview, for now). */
export type StationId = Extract<
  InteractiveId,
  | 'robot-arm' | 'pcb-bench' | 'soldering-station' | 'multimeter' | 'oscilloscope' | 'whiteboard' | 'pegboard' | 'pip-dock' | 'porsche-911'
  | 'bench-notebook'
>

export type StationWorkspaceId =
  | 'station_robot_arm'
  | 'station_pcb_bench'
  | 'station_soldering_station'
  | 'station_multimeter'
  | 'station_oscilloscope'
  | 'station_whiteboard'
  | 'station_pegboard'
  | 'station_pip_dock'
  | 'station_porsche_911'
  | 'station_bench_notebook'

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
  | 'lab_exit'
  /** Something in the room moves or changes where it is (the chair, the drawer, the plant): no panel. */
  | 'room_action'
  | StationWorkspaceId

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
  | 'robot'
  | 'circuit'
  | 'solder'
  | 'meter'
  | 'wave'
  | 'board'
  | 'tools'
  | 'dock'
  | 'door'
  | 'blind'
  | 'plant'
  | 'drawer'
  | 'chair'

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
    name: { en: 'Main Display', vi: 'Màn hình chính' },
    description: {
      en: 'Opens Vision Studio',
      vi: 'Mở Vision Studio',
    },
    tooltip: { en: 'Open Vision Studio', vi: 'Mở Vision Studio' },
  },
  bookshelf: {
    id: 'bookshelf',
    workspace: 'cv_library',
    icon: 'book',
    anchor: [-3.3, 1.68, 1.52],
    priority: 90,
    name: { en: 'Bookshelf', vi: 'Kệ sách' },
    description: {
      en: 'Opens the Vision Library · 11 study modules',
      vi: 'Mở Thư viện thị giác · 11 chuyên đề',
    },
    tooltip: { en: 'Open Vision Library', vi: 'Mở Thư viện thị giác' },
  },
  macbook: {
    id: 'macbook',
    workspace: 'dev_terminal',
    icon: 'terminal',
    anchor: [-3.215, 1.0, 0.284],
    priority: 85,
    name: { en: 'MacBook & PIP', vi: 'MacBook & PIP' },
    description: {
      en: 'Opens the PIP Terminal',
      vi: 'Mở PIP Terminal',
    },
    tooltip: { en: 'Open PIP Terminal', vi: 'Mở PIP Terminal' },
  },
  compute_node: {
    id: 'compute_node',
    workspace: 'vehicle_vision',
    icon: 'car',
    anchor: [-3.455, 0.88, -1.78],
    priority: 80,
    name: { en: 'Mac Studio', vi: 'Mac Studio' },
    description: {
      en: 'Opens Vehicle Vision · 3D perception study',
      vi: 'Mở Thị giác xe · khảo sát mô hình 3D',
    },
    tooltip: { en: 'Open Vehicle Vision', vi: 'Mở Thị giác xe' },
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
    anchor: [-3.04, 0.88, -0.365],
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
    name: { en: 'Vinyl Turntable', vi: 'Mâm đĩa than' },
    description: {
      en: 'Background music player',
      vi: 'Trình phát nhạc nền',
    },
    tooltip: { en: 'Open music player', vi: 'Mở trình phát nhạc' },
  },
  'robot-arm': {
    id: 'robot-arm',
    workspace: 'station_robot_arm',
    icon: 'robot',
    anchor: [-1.33, 0.89, -1.44],
    priority: 38,
    name: { en: 'Robotic Arm', vi: 'Tay máy robot' },
    description: {
      en: 'Four-joint desktop arm: servos and reach',
      vi: 'Tay máy 4 khớp: servo và tầm với',
    },
    tooltip: { en: 'Robotic arm station', vi: 'Trạm tay máy robot' },
  },
  'pcb-bench': {
    id: 'pcb-bench',
    workspace: 'station_pcb_bench',
    icon: 'circuit',
    anchor: [-1.37, 0.77, -0.46],
    priority: 37,
    name: { en: 'PCB & Breadboard', vi: 'Mạch PCB & Breadboard' },
    description: {
      en: 'MCU board and breadboard prototypes',
      vi: 'Bo vi điều khiển và mạch thử trên breadboard',
    },
    tooltip: { en: 'Circuit prototyping', vi: 'Lắp mạch thử nghiệm' },
  },
  'soldering-station': {
    id: 'soldering-station',
    workspace: 'station_soldering_station',
    icon: 'solder',
    anchor: [-0.93, 0.84, -0.07],
    priority: 36,
    name: { en: 'Soldering Station', vi: 'Trạm hàn' },
    description: {
      en: 'Temperature-controlled iron in its stand',
      vi: 'Trạm hàn điều nhiệt và mỏ hàn trên giá',
    },
    tooltip: { en: 'Solder the parts', vi: 'Hàn linh kiện' },
  },
  multimeter: {
    id: 'multimeter',
    workspace: 'station_multimeter',
    icon: 'meter',
    anchor: [-1.59, 0.78, -0.92],
    priority: 36,
    name: { en: 'Multimeter', vi: 'Đồng hồ vạn năng' },
    description: {
      en: 'Digital meter and its two probes',
      vi: 'Đồng hồ đo số và hai que đo',
    },
    tooltip: { en: 'Measure volts, amps, ohms', vi: 'Đo điện áp, dòng, điện trở' },
  },
  oscilloscope: {
    id: 'oscilloscope',
    workspace: 'station_oscilloscope',
    icon: 'wave',
    anchor: [-3.36, 1.32, -2.71],
    priority: 35,
    name: { en: 'Oscilloscope', vi: 'Máy hiện sóng' },
    description: {
      en: 'Two-channel scope on the wall shelf',
      vi: 'Máy hiện sóng 2 kênh trên kệ tường',
    },
    tooltip: { en: 'Read the signals', vi: 'Xem tín hiệu' },
  },
  whiteboard: {
    id: 'whiteboard',
    workspace: 'station_whiteboard',
    icon: 'board',
    anchor: [-1.99, 1.5, -2.77],
    priority: 34,
    name: { en: 'AI Research Whiteboard', vi: 'Bảng kính AI' },
    description: {
      en: 'Glass board of research notes',
      vi: 'Bảng kính ghi chú nghiên cứu AI',
    },
    tooltip: { en: 'Research notes', vi: 'Ghi chú nghiên cứu' },
  },
  pegboard: {
    id: 'pegboard',
    workspace: 'station_pegboard',
    icon: 'tools',
    anchor: [-3.22, 1.7, -2.76],
    priority: 33,
    name: { en: 'Tool Pegboard', vi: 'Bảng dụng cụ' },
    description: {
      en: 'Hand tools on steel pegs',
      vi: 'Dụng cụ cầm tay trên móc thép',
    },
    tooltip: { en: 'Tool wall', vi: 'Tường dụng cụ' },
  },
  'pip-dock': {
    id: 'pip-dock',
    workspace: 'station_pip_dock',
    icon: 'dock',
    anchor: [-3.44, 0.78, -2.25],
    priority: 32,
    name: { en: 'PIP Charging Dock', vi: 'Dock sạc PIP' },
    description: {
      en: 'Where PIP rests and recharges',
      vi: 'Nơi PIP nghỉ và sạc pin',
    },
    tooltip: { en: 'PIP’s home base', vi: 'Trạm nghỉ của PIP' },
  },
  'porsche-911': {
    id: 'porsche-911',
    workspace: 'station_porsche_911',
    icon: 'car',
    anchor: [-3.47, 1.24, 1.52],
    priority: 31,
    name: { en: 'Porsche 911', vi: 'Porsche 911' },
    description: {
      en: 'Scale model on the bookcase',
      vi: 'Mô hình tỉ lệ trên kệ sách',
    },
    tooltip: { en: 'Scale model', vi: 'Mô hình tỉ lệ' },
  },
  'lab-door': {
    id: 'lab-door',
    workspace: 'lab_exit',
    icon: 'door',
    anchor: [-0.25, 1.03, -2.85],
    priority: 30,
    name: { en: 'Lab Door', vi: 'Cửa 01 / lab' },
    description: {
      en: 'Leave the lab, back to the Terminal',
      vi: 'Rời phòng, về Terminal',
    },
    tooltip: { en: 'Back to Terminal', vi: 'Về Terminal' },
  },
  'bench-lamp': {
    id: 'bench-lamp',
    workspace: 'lighting_panel',
    icon: 'lamp',
    anchor: [-0.93, 1.0, -0.52],
    priority: 29,
    name: { en: 'Bench Lamp', vi: 'Đèn bàn lab' },
    description: {
      en: 'Light over the lab bench',
      vi: 'Đèn chiếu sáng bàn lab',
    },
    tooltip: { en: 'Bench light on / off', vi: 'Bật / tắt đèn bàn lab' },
  },
  'bench-notebook': {
    id: 'bench-notebook',
    workspace: 'station_bench_notebook',
    icon: 'notebook',
    anchor: [-1.6, 0.77, -0.32],
    priority: 28,
    name: { en: 'Lab Notebook', vi: 'Sổ ghi chép lab' },
    description: {
      en: 'Servo map and PCB notes, open on the bench',
      vi: 'Sơ đồ servo và ghi chú PCB, mở trên bàn lab',
    },
    tooltip: { en: 'Read the bench notes', vi: 'Xem ghi chú trên bàn' },
  },
  'window-blind': {
    id: 'window-blind',
    workspace: 'lighting_panel',
    icon: 'blind',
    anchor: [-3.66, 2.12, -0.785],
    priority: 26,
    name: { en: 'Window Blind', vi: 'Rèm cửa sổ' },
    description: {
      en: 'Rolls down in three steps: open, half, closed',
      vi: 'Kéo xuống ba nấc: mở, nửa chừng, đóng',
    },
    tooltip: { en: 'Lower or raise the blind', vi: 'Kéo rèm lên hoặc xuống' },
  },
  'snake-plant': {
    id: 'snake-plant',
    workspace: 'room_action',
    icon: 'plant',
    anchor: [-1.013, 0.62, -2.52],
    priority: 22,
    name: { en: 'Snake Plant', vi: 'Cây lưỡi hổ' },
    description: {
      en: 'A floor plant by the door: give it some water',
      vi: 'Cây đứng cạnh cửa: tưới cho nó chút nước',
    },
    tooltip: { en: 'Water the plant', vi: 'Tưới cây' },
  },
  'desk-drawer': {
    id: 'desk-drawer',
    workspace: 'room_action',
    icon: 'drawer',
    anchor: [-2.92, 0.6, 0.65],
    priority: 20,
    name: { en: 'Desk Drawer', vi: 'Ngăn kéo bàn' },
    description: {
      en: 'The top drawer of the CV desk: pens, notes and a spare cable',
      vi: 'Ngăn trên của bàn CV: bút, giấy nhớ và một sợi cáp dự phòng',
    },
    tooltip: { en: 'Open or close the drawer', vi: 'Mở hoặc đóng ngăn kéo' },
  },
  'office-chair': {
    id: 'office-chair',
    workspace: 'room_action',
    icon: 'chair',
    anchor: [-2.49, 0.55, -0.785],
    priority: 21,
    name: { en: 'Office Chair', vi: 'Ghế xoay' },
    description: {
      en: 'Turns to the display, the MacBook, or the lab bench',
      vi: 'Xoay về màn hình, MacBook hoặc bàn lab',
    },
    tooltip: { en: 'Turn the chair', vi: 'Xoay ghế' },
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

/** Each station's workspace. All share one light preview for now; each gets its own tool later. */
export const STATION_WORKSPACES: Record<StationId, StationWorkspaceId> = {
  'robot-arm': 'station_robot_arm',
  'pcb-bench': 'station_pcb_bench',
  'soldering-station': 'station_soldering_station',
  multimeter: 'station_multimeter',
  oscilloscope: 'station_oscilloscope',
  whiteboard: 'station_whiteboard',
  pegboard: 'station_pegboard',
  'pip-dock': 'station_pip_dock',
  'porsche-911': 'station_porsche_911',
  'bench-notebook': 'station_bench_notebook',
}

/** The station a workspace belongs to, or null for any other workspace. */
export function stationOfWorkspace(workspace: WorkspaceId | null): StationId | null {
  if (!workspace) return null
  for (const [station, ws] of Object.entries(STATION_WORKSPACES) as [StationId, StationWorkspaceId][]) {
    if (ws === workspace) return station
  }
  return null
}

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
