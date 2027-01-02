type V3 = [number, number, number]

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
  | 'robot-head-drawer'
  | 'robot-body-drawer'
  | 'robot-wheels-drawer'
  | 'robot-arms-drawer'
  | 'my-robot'
  | 'office-chair'
  | 'electric-guitar'
  | 'keyboard'

/** The lab's hands-on stations: each has a workspace of its own. */
type StationWorkspaceId =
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
  /** Something in the room moves or changes where it is (the chair, the drawer, the plant): not a tool of its own. */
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
  | 'guitar'
  | 'keyboard'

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
      en: 'Coming soon',
      vi: 'Sắp có',
    },
    tooltip: { en: 'Open Main Display', vi: 'Mở Màn hình chính' },
  },
  keyboard: {
    id: 'keyboard',
    workspace: 'room_action',
    icon: 'keyboard',
    anchor: [-3.09, 0.88, -0.785],
    priority: 60,
    name: { en: 'Keyboard', vi: 'Bàn phím' },
    description: { en: 'Learn to type with ten fingers', vi: 'Luyện gõ 10 ngón' },
    tooltip: { en: 'Practise typing', vi: 'Luyện gõ 10 ngón' },
  },
  bookshelf: {
    id: 'bookshelf',
    workspace: 'cv_library',
    icon: 'book',
    anchor: [-3.3, 1.68, 1.52],
    priority: 90,
    name: { en: 'Bookshelf', vi: 'Kệ sách' },
    description: {
      en: 'Three books: AI20K, Python for AI engineers, and Computer Vision',
      vi: 'Ba cuốn sách: AI20K, Python cho AI Engineer và Computer Vision',
    },
    tooltip: { en: 'Open Bookshelf', vi: 'Mở Kệ sách' },
  },
  macbook: {
    id: 'macbook',
    workspace: 'dev_terminal',
    icon: 'terminal',
    anchor: [-3.215, 1.0, 0.284],
    priority: 85,
    name: { en: 'MacBook & PIP', vi: 'MacBook & PIP' },
    description: {
      en: 'PIP: its commands, and a chat',
      vi: 'PIP: các lệnh và nói chuyện',
    },
    tooltip: { en: 'Open PIP', vi: 'Mở PIP' },
  },
  compute_node: {
    id: 'compute_node',
    workspace: 'vehicle_vision',
    icon: 'car',
    anchor: [-3.455, 0.88, -1.78],
    priority: 80,
    name: { en: 'Mac Studio', vi: 'Mac Studio' },
    description: {
      en: 'The CV, and cables to GitHub, LinkedIn and email',
      vi: 'CV, và dây cắm ra GitHub, LinkedIn, email',
    },
    tooltip: { en: 'Pick up the Mac Studio', vi: 'Cầm Mac Studio lên' },
  },
  lighting_lamp: {
    id: 'lighting_lamp',
    workspace: 'lighting_panel',
    icon: 'lamp',
    anchor: [-3.45, 1.15, 0.77],
    priority: 72,
    name: { en: 'Desk Lamp', vi: 'Đèn bàn' },
    description: {
      en: 'Opens Lights: switch and brightness',
      vi: 'Mở Đèn: công tắc và độ sáng',
    },
    tooltip: { en: 'Open Lights', vi: 'Mở Đèn' },
  },
  speakers: {
    id: 'speakers',
    workspace: 'music_player',
    icon: 'speaker',
    anchor: [-3.425, 0.98, -1.45],
    priority: 65,
    name: { en: 'Speakers', vi: 'Loa bàn' },
    description: {
      en: 'How loud the music is',
      vi: 'Chỉnh nhạc to nhỏ',
    },
    tooltip: { en: 'Set the volume', vi: 'Chỉnh âm lượng' },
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
      en: 'The time, and a Pomodoro timer',
      vi: 'Xem giờ và đếm giờ Pomodoro',
    },
    tooltip: { en: 'Pomodoro timer', vi: 'Đếm giờ Pomodoro' },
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
    tooltip: { en: 'Open Lights', vi: 'Mở Đèn' },
  },
  notebook: {
    id: 'notebook',
    workspace: 'changelog',
    icon: 'notebook',
    anchor: [-3.08, 0.78, 0.653],
    priority: 50,
    minZoomRatio: 0.82,
    name: { en: 'Study Notebook', vi: 'Sổ học' },
    description: {
      en: 'What to do, and what each day taught you',
      vi: 'Việc cần làm và điều học được mỗi ngày',
    },
    tooltip: { en: 'Write in it', vi: 'Mở sổ ra viết' },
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
      en: 'A mug of hot coffee',
      vi: 'Cốc cà phê nóng',
    },
    tooltip: { en: 'Take it out', vi: 'Lấy ra xem' },
  },
  turntable: {
    id: 'turntable',
    workspace: 'music_player',
    icon: 'record',
    anchor: [-3.45, 0.68, 1.52],
    priority: 62,
    name: { en: 'Vinyl Turntable', vi: 'Mâm đĩa than' },
    description: {
      en: 'A record player: it turns while music plays',
      vi: 'Mâm đĩa quay theo nhạc',
    },
    tooltip: { en: 'Take it out', vi: 'Lấy ra xem' },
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
    tooltip: { en: 'Take it out', vi: 'Lấy ra xem' },
  },
  'pcb-bench': {
    id: 'pcb-bench',
    workspace: 'station_pcb_bench',
    icon: 'circuit',
    anchor: [-1.37, 0.77, -0.46],
    priority: 37,
    name: { en: 'PCB & Breadboard', vi: 'Mạch PCB & Breadboard' },
    description: {
      en: 'Wire your robot’s brain on a breadboard: five circuits, one meter',
      vi: 'Nối mạch não cho robot trên breadboard: năm mạch và đồng hồ đo',
    },
    tooltip: { en: 'Wire the robot’s brain', vi: 'Nối mạch não robot' },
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
    name: { en: 'SoftLab Glass Board', vi: 'Bảng kính SoftLab' },
    description: {
      en: 'The goal, badges and progress of SoftLab',
      vi: 'Mục tiêu, huy hiệu và tiến độ của SoftLab',
    },
    tooltip: { en: 'Take it out', vi: 'Lấy ra xem' },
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
    tooltip: { en: 'Take it out', vi: 'Lấy ra xem' },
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
    tooltip: { en: 'Open Lights', vi: 'Mở Đèn' },
  },
  'bench-notebook': {
    id: 'bench-notebook',
    workspace: 'station_bench_notebook',
    icon: 'notebook',
    anchor: [-1.6, 0.77, -0.32],
    priority: 28,
    name: { en: 'Guestbook', vi: 'Sổ lưu bút' },
    description: {
      en: 'Sign it, and read who came by',
      vi: 'Ký tên và đọc lời khách để lại',
    },
    tooltip: { en: 'Sign the guestbook', vi: 'Ký sổ lưu bút' },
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
      en: 'A floor plant by the door',
      vi: 'Cây đứng cạnh cửa',
    },
    tooltip: { en: 'Take it out', vi: 'Lấy ra xem' },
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
  'robot-head-drawer': {
    id: 'robot-head-drawer',
    workspace: 'room_action',
    icon: 'drawer',
    anchor: [-2.92, 0.57, -2.22],
    priority: 19,
    name: { en: 'Drawer: Heads', vi: 'Ngăn: Đầu robot' },
    description: {
      en: 'Three heads for a robot of your own',
      vi: 'Ba cái đầu để chế robot của bạn',
    },
    tooltip: { en: 'Choose a head', vi: 'Chọn đầu' },
  },
  'robot-body-drawer': {
    id: 'robot-body-drawer',
    workspace: 'room_action',
    icon: 'drawer',
    anchor: [-2.92, 0.37, -2.22],
    priority: 18,
    name: { en: 'Drawer: Bodies', vi: 'Ngăn: Thân robot' },
    description: {
      en: 'Three bodies for a robot of your own',
      vi: 'Ba cái thân để chế robot của bạn',
    },
    tooltip: { en: 'Choose a body', vi: 'Chọn thân' },
  },
  'robot-wheels-drawer': {
    id: 'robot-wheels-drawer',
    workspace: 'room_action',
    icon: 'drawer',
    anchor: [-2.92, 0.37, 0.65],
    priority: 17,
    name: { en: 'Drawer: Wheels', vi: 'Ngăn: Bánh xe robot' },
    description: {
      en: 'Three sets of wheels for a robot of your own',
      vi: 'Ba bộ bánh xe để chế robot của bạn',
    },
    tooltip: { en: 'Choose wheels', vi: 'Chọn bánh xe' },
  },
  'robot-arms-drawer': {
    id: 'robot-arms-drawer',
    workspace: 'room_action',
    icon: 'drawer',
    anchor: [-2.92, 0.17, 0.65],
    priority: 16,
    name: { en: 'Drawer: Arms', vi: 'Ngăn: Tay robot' },
    description: {
      en: 'Three pairs of arms for a robot of your own',
      vi: 'Ba cặp tay để chế robot của bạn',
    },
    tooltip: { en: 'Choose arms', vi: 'Chọn tay' },
  },
  'my-robot': {
    id: 'my-robot',
    workspace: 'room_action',
    icon: 'robot',
    anchor: [-1.24, 0.88, -1.06],
    priority: 45,
    name: { en: 'Your Robot', vi: 'Robot của bạn' },
    description: {
      en: 'Build it from the parts in the desk drawers; it lives on the lab bench',
      vi: 'Chế từ đồ trong ngăn kéo bàn, chế xong thì đứng trên bàn lab',
    },
    tooltip: { en: 'See your robot', vi: 'Xem robot của bạn' },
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
  'electric-guitar': {
    id: 'electric-guitar',
    workspace: 'room_action',
    icon: 'guitar',
    anchor: [-3.1, 0.6, 1.06],
    priority: 24,
    name: { en: 'Electric Guitar', vi: 'Đàn guitar' },
    description: {
      en: 'On its stand by the record shelf: click for a chord',
      vi: 'Dựng trên giá cạnh kệ đĩa than: bấm để gảy một hợp âm',
    },
    tooltip: { en: 'Play a chord', vi: 'Gảy đàn' },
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

/** What comes out of the room when clicked, to be turned round by hand with the room blurred behind: the clock with its timer, the turntable with its music, the speakers with their volume and the Mac Studio with its cables and card in a small panel, a small bookcase, the two notebooks to write in, and things just to look at. */
export const LOOK_AT: ReadonlySet<InteractiveId> = new Set(['bench-notebook', 'bookshelf', 'clock', 'coffee', 'compute_node', 'keyboard', 'notebook', 'pcb-bench', 'porsche-911', 'robot-arm', 'snake-plant', 'speakers', 'turntable', 'whiteboard'])

/** Of these, what comes out facing the visitor, to be read: as large as its face fits. */
export const FACES_YOU: ReadonlySet<InteractiveId> = new Set(['bookshelf', 'keyboard', 'whiteboard'])

/** Of these, what no hand turns: the board, the bookcase, the turntable, seen from above while it plays, and what is typed or written on. */
export const STAYS_PUT: ReadonlySet<InteractiveId> = new Set(['bench-notebook', 'bookshelf', 'keyboard', 'notebook', 'pcb-bench', 'turntable', 'whiteboard'])

/** What the camera moves up to when clicked: it stays where it stands, with its name and a close button over it. */
export const ZOOM_TO: ReadonlySet<InteractiveId> = new Set([
  'electric-guitar', 'robot-head-drawer', 'robot-body-drawer', 'robot-wheels-drawer', 'robot-arms-drawer', 'my-robot',
])

/** What can be taken apart. The plant is one mesh, and its licence allows no derivatives. */
export const COMES_APART: ReadonlySet<InteractiveId> = new Set(['clock', 'porsche-911', 'robot-arm'])

/** Decoration, and things that act on the spot (the chair turns, the blind and the drawer move): a click opens no popup. */
export const NO_POPUP: ReadonlySet<InteractiveId> = new Set([
  'porsche-911', 'snake-plant', 'office-chair', 'window-blind', 'desk-drawer', 'coffee', 'electric-guitar',
])

/** What a popup can hold. */
export type PanelId = 'lights' | 'pip'

/** The objects whose popup has something in it; any other is still being made: see isUnfinished. */
export const OBJECT_PANELS: Partial<Record<InteractiveId, PanelId>> = {
  lighting_lamp: 'lights',
  lighting_bar: 'lights',
  'bench-lamp': 'lights',
  macbook: 'pip',
  'pip-dock': 'pip',
}

/** Whether a click opens a popup that has nothing in it yet but the word that it is being made. */
export function isUnfinished(id: InteractiveId): boolean {
  return id !== 'lab-door' && !OBJECT_PANELS[id] && !LOOK_AT.has(id) && !ZOOM_TO.has(id) && !NO_POPUP.has(id)
}

export const INTERACTIVE_LIST: readonly InteractiveMeta[] = Object.values(INTERACTIVE_REGISTRY)

/** The object that stands for a workspace: the first one listed when several share it. */
export function objectOfWorkspace(workspace: WorkspaceId): InteractiveId | null {
  return INTERACTIVE_LIST.find(meta => meta.workspace === workspace)?.id ?? null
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
  'my-robot',
  'bookshelf',
  'compute_node',
  'keyboard',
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
      label: { en: 'Main Display', vi: 'Màn hình chính' },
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
