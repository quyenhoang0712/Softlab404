/**
 * PIP as the lab's guide: the line it says about a thing when its stroll brings it up to it, the tour
 * of everything that can be clicked (from the top bar), and the small
 * habits PIP draws on (which things the visitor never opened, which one they keep coming back to).
 */
import { INTERACTIVE_LIST, INTERACTIVE_REGISTRY, type InteractiveId, type WorkspaceId } from '../rooms/node_01/vision/interactions'

export interface RoomTourStop {
  /** The object the room highlights while PIP talks about it. */
  focus: InteractiveId
  /** Every object this stop introduces, the focus included. */
  covers: readonly InteractiveId[]
  vi: string
  en: string
}

/** The hidden archive is left out on purpose: finding it is the fun. */
export const ROOM_TOUR: readonly RoomTourStop[] = [
  {
    focus: 'main_computer',
    covers: ['main_computer'],
    vi: 'Màn hình bự này: bấm vô là mở Vision Studio đó.',
    en: 'The big display: click it to open Vision Studio.',
  },
  {
    focus: 'macbook',
    covers: ['macbook'],
    vi: 'MacBook là Terminal của tui nè, gõ lệnh trong đó được.',
    en: 'The MacBook is my Terminal. Type commands in there.',
  },
  {
    focus: 'bookshelf',
    covers: ['bookshelf', 'porsche-911'],
    vi: 'Kệ sách có 11 chuyên đề thị giác. Con Porsche trên kệ cũng bấm được.',
    en: 'The bookshelf holds 11 vision modules. The Porsche on it clicks too.',
  },
  {
    focus: 'compute_node',
    covers: ['compute_node'],
    vi: 'Cái hộp Mac Studio này mở Thị giác xe, coi mô hình 3D.',
    en: 'This Mac Studio opens Vehicle Vision, a 3D car study.',
  },
  {
    focus: 'turntable',
    covers: ['turntable', 'speakers'],
    vi: 'Mâm đĩa than với cặp loa: bật nhạc ở đây nha.',
    en: 'Turntable and speakers: music lives here.',
  },
  {
    focus: 'lighting_lamp',
    covers: ['lighting_lamp', 'lighting_bar', 'bench-lamp', 'window-blind'],
    vi: 'Đèn bàn, đèn thanh, đèn lab, rèm cửa: bấm là đổi ánh sáng.',
    en: 'Lamps, light bar and blind: click to change the light.',
  },
  {
    focus: 'notebook',
    covers: ['notebook', 'coffee', 'clock'],
    vi: 'Sổ tay là nhật ký dự án. Đồng hồ với ly cà phê cũng bấm được.',
    en: 'The notebook is the changelog. Clock and coffee click too.',
  },
  {
    focus: 'robot-arm',
    covers: ['robot-arm', 'pcb-bench', 'soldering-station', 'multimeter', 'oscilloscope', 'whiteboard', 'pegboard', 'bench-notebook'],
    vi: 'Khu bàn lab: tay máy, mạch, mỏ hàn, máy đo, bảng ghi chú. Ngó thử đi.',
    en: 'The lab bench: robot arm, boards, iron, meters, notes. Have a look.',
  },
  {
    focus: 'pip-dock',
    covers: ['pip-dock', 'snake-plant', 'desk-drawer', 'office-chair'],
    vi: 'Dock sạc của tui nè. Cây, ngăn kéo, ghế xoay cũng táy máy được.',
    en: 'My charging dock. The plant, drawer and chair move too.',
  },
  {
    focus: 'lab-door',
    covers: ['lab-door'],
    vi: 'Cửa này dẫn về Terminal. Hết rồi đó, quậy đi bạn!',
    en: 'This door leads back to the Terminal. That’s the tour, go play!',
  },
]

/** The stops that still exist for this visitor: a stop goes when every object in it is off or missing. */
export function availableTourStops(isShown: (id: InteractiveId) => boolean): RoomTourStop[] {
  return ROOM_TOUR.flatMap(stop => {
    const covers = stop.covers.filter(isShown)
    if (covers.length === 0) return []
    return [{ ...stop, covers, focus: isShown(stop.focus) ? stop.focus : covers[0] }]
  })
}

export interface ObjectIntro {
  id: InteractiveId
  /** The stops of PIP's stroll (buddyMap) that are right by the object. */
  near: readonly string[]
  vi: string
  en: string
}

/** What PIP says about each thing the first time it walks up to it. The hidden archive stays a secret. */
export const OBJECT_INTROS: readonly ObjectIntro[] = [
  { id: 'main_computer', near: ['cv-screen'], vi: 'Màn hình bự này: bấm vô là mở Vision Studio đó.', en: 'The big display: click it to open Vision Studio.' },
  { id: 'lighting_bar', near: ['cv-screen'], vi: 'Đèn thanh trên màn hình: bấm để bật tắt nha.', en: 'The light bar up there: click to switch it.' },
  { id: 'speakers', near: ['cv-screen', 'macbook'], vi: 'Cặp loa này: bấm vô là mở trình phát nhạc.', en: 'These speakers open the music player.' },
  { id: 'clock', near: ['cv-screen'], vi: 'Đồng hồ lật nè, bấm vô coi giờ.', en: 'A flip clock. Click it for the time.' },
  { id: 'compute_node', near: ['mac-studio'], vi: 'Cái hộp Mac Studio này mở Thị giác xe, coi mô hình 3D.', en: 'This Mac Studio opens Vehicle Vision, a 3D car study.' },
  { id: 'macbook', near: ['macbook'], vi: 'MacBook là Terminal của tui nè, gõ lệnh trong đó được.', en: 'The MacBook is my Terminal. Type commands in there.' },
  { id: 'coffee', near: ['macbook', 'aisle-middle'], vi: 'Ly cà phê: bấm để tạm dừng mấy hiệu ứng trong phòng.', en: 'The coffee: click to pause the room’s ambient motion.' },
  { id: 'window-blind', near: ['macbook'], vi: 'Rèm cửa sổ kéo được ba nấc đó, bấm thử đi.', en: 'The blind has three stops. Give it a click.' },
  { id: 'desk-drawer', near: ['macbook', 'aisle-middle'], vi: 'Bàn này có ngăn kéo mở được đó, bấm thử coi có gì.', en: 'This desk has a drawer that opens. Click to peek inside.' },
  { id: 'notebook', near: ['aisle-north', 'bookcase'], vi: 'Sổ tay trên bàn là nhật ký dự án đó.', en: 'The notebook on the desk is the project changelog.' },
  { id: 'lighting_lamp', near: ['bookcase', 'aisle-north'], vi: 'Đèn bàn kìa: bấm là bật tắt.', en: 'The desk lamp: click to switch it.' },
  { id: 'bookshelf', near: ['bookcase'], vi: 'Kệ sách này có 11 chuyên đề thị giác, bấm vô đọc nha.', en: 'This bookshelf holds 11 vision modules. Click to read.' },
  { id: 'turntable', near: ['bookcase'], vi: 'Mâm đĩa than nè: bật nhạc ở đây nha.', en: 'The turntable: music lives here.' },
  { id: 'porsche-911', near: ['bookcase'], vi: 'Con Porsche trên kệ bấm được đó, nó nháy đèn cho coi.', en: 'Click the Porsche on the shelf, it flashes its lights.' },
  { id: 'oscilloscope', near: ['desk-front', 'aisle-south'], vi: 'Máy hiện sóng trên kệ tường: bấm vô coi tín hiệu.', en: 'The oscilloscope on the wall shelf: click to see signals.' },
  { id: 'pegboard', near: ['aisle-south', 'desk-front'], vi: 'Bảng treo dụng cụ của lab nè, bấm vô coi từng món.', en: 'The tool pegboard. Click to see what hangs there.' },
  { id: 'whiteboard', near: ['glass-board'], vi: 'Bảng kính ghi chú nghiên cứu AI đó, bấm vô đọc thử.', en: 'The glass board has AI research notes. Click to read.' },
  { id: 'snake-plant', near: ['bench-south', 'plant-west', 'plant-east', 'door'], vi: 'Cây lưỡi hổ nè: bấm để tưới nước cho nó.', en: 'The snake plant: click to water it.' },
  { id: 'lab-door', near: ['door'], vi: 'Cửa này dẫn về Terminal đó.', en: 'This door leads back to the Terminal.' },
  { id: 'robot-arm', near: ['robot-arm', 'bench-end', 'bench-east'], vi: 'Tay máy 4 khớp nè, bấm là nó nhúc nhích.', en: 'A 4-joint robot arm. Click and it moves.' },
  { id: 'multimeter', near: ['bench-west', 'aisle-bench'], vi: 'Đồng hồ vạn năng: đo điện áp, dòng, điện trở.', en: 'The multimeter: volts, amps and ohms.' },
  { id: 'pcb-bench', near: ['bench-middle'], vi: 'Mạch với breadboard nè, bấm để bật tắt nguồn.', en: 'The PCB and breadboard: click to switch the power.' },
  { id: 'bench-lamp', near: ['bench-middle', 'rug-west'], vi: 'Đèn bàn lab: bấm để bật tắt.', en: 'The bench lamp: click to switch it.' },
  { id: 'soldering-station', near: ['bench-solder', 'rug-bench'], vi: 'Trạm hàn nè: bấm để bật tắt mỏ hàn.', en: 'The soldering station: click to switch the iron.' },
  { id: 'bench-notebook', near: ['aisle-east'], vi: 'Sổ ghi chép lab trên bàn: có sơ đồ servo với ghi chú mạch.', en: 'The lab notebook up here: servo sketches and PCB notes.' },
  { id: 'office-chair', near: ['aisle-east', 'aisle-middle', 'aisle-desk'], vi: 'Ghế xoay nè: bấm vô là nó xoay, tui hay ngủ ké ở đây.', en: 'The swivel chair: click to turn it. I nap here sometimes.' },
  { id: 'pip-dock', near: ['home'], vi: 'Dock sạc của tui nè, bấm để gọi tui ra vô.', en: 'My charging dock. Click it to call me in or out.' },
]

/** Whether PIP, at `stop` on its stroll, is right by the object. */
export function isPipNear(id: InteractiveId, stop: string | null): boolean {
  return stop !== null && OBJECT_INTROS.some(intro => intro.id === id && intro.near.includes(stop))
}

/** The next thing by `stop` that PIP has not introduced to this visitor yet. */
export function pickNearbyIntro(
  stop: string | null,
  introduced: ReadonlySet<InteractiveId>,
  isShown: (id: InteractiveId) => boolean,
): ObjectIntro | null {
  if (stop === null) return null
  return OBJECT_INTROS.find(intro => intro.near.includes(stop) && !introduced.has(intro.id) && isShown(intro.id)) ?? null
}

const INTRODUCED_KEY = 'softlab.pip.introduced.v1'

export function loadIntroduced(): Set<InteractiveId> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(INTRODUCED_KEY) ?? '[]')
    return new Set(Array.isArray(saved) ? OBJECT_INTROS.map(intro => intro.id).filter(id => saved.includes(id)) : [])
  } catch {
    return new Set()
  }
}

export function saveIntroduced(introduced: ReadonlySet<InteractiveId>): void {
  try {
    window.localStorage.setItem(INTRODUCED_KEY, JSON.stringify([...introduced]))
  } catch {
    // Private mode: PIP introduces things again next visit.
  }
}

/** A click on these switches something or lets PIP out instead of opening a panel to read. */
const SWITCHES: ReadonlySet<InteractiveId> = new Set(['lighting_lamp', 'lighting_bar', 'bench-lamp', 'coffee', 'pip-dock'])

/** The first clickable thing this visitor has never opened and PIP hasn't pointed at yet. */
export function pickUnvisitedObject(
  visits: Readonly<Record<string, number>>,
  alreadySuggested: ReadonlySet<InteractiveId>,
  isShown: (id: InteractiveId) => boolean,
): InteractiveId | null {
  for (const stop of ROOM_TOUR) {
    const id = stop.focus
    const { workspace } = INTERACTIVE_REGISTRY[id]
    // Room actions and the door open no workspace, so no visit is ever counted for them.
    if (workspace === 'room_action' || workspace === 'lab_exit' || SWITCHES.has(id)) continue
    if ((visits[workspace] ?? 0) > 0 || alreadySuggested.has(id) || !isShown(id)) continue
    return id
  }
  return null
}

/** The workspace this visitor keeps coming back to (3 visits or more), or null. */
export function favoriteWorkspace(visits: Readonly<Record<string, number>>): WorkspaceId | null {
  let best: WorkspaceId | null = null
  let bestCount = 2
  for (const meta of INTERACTIVE_LIST) {
    const { workspace } = meta
    // Coffee has no panel to reopen.
    if (workspace === 'room_action' || workspace === 'lab_exit' || workspace === 'coffee_break') continue
    const count = visits[workspace] ?? 0
    if (count > bestCount) {
      best = workspace
      bestCount = count
    }
  }
  return best
}
