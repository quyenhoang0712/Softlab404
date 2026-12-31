/**
 * PIP as the lab's guide: the line it says about a thing when its stroll brings it up to it, the tour
 * of everything that can be clicked (from the top bar), and the small
 * habits PIP draws on (which things the visitor never opened, which one they keep coming back to).
 */
import { INTERACTIVE_LIST, INTERACTIVE_REGISTRY, NO_POPUP, type InteractiveId, type WorkspaceId } from '../host'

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
    covers: ['main_computer', 'keyboard'],
    vi: 'Màn hình chính đang làm; bấm bàn phím ngay dưới để luyện gõ 10 ngón nha.',
    en: 'Main display is in progress; click the keyboard below to practise typing.',
  },
  {
    focus: 'macbook',
    covers: ['macbook'],
    vi: 'MacBook là góc của tui: bấm vô để chat, hỏi bài hay đấu oẳn tù tì nha.',
    en: 'MacBook is my corner: click to chat, ask questions, or play RPS with me.',
  },
  {
    focus: 'bookshelf',
    covers: ['bookshelf', 'porsche-911'],
    vi: 'Bấm kệ mở sách AI20K, Python, CV; con Porsche trên đó lấy ra tháo rời được.',
    en: 'Click the shelf to read AI20K, Python, CV; pull the Porsche to take it apart.',
  },
  {
    focus: 'compute_node',
    covers: ['compute_node'],
    vi: 'Bấm vô Mac Studio để coi profile của casablanca.: CV, GitHub, LinkedIn, mail.',
    en: 'Click the Mac Studio for casablanca.’s profile: CV, GitHub, LinkedIn, email.',
  },
  {
    focus: 'turntable',
    covers: ['turntable', 'speakers', 'electric-guitar'],
    vi: 'Bấm mâm đĩa thêm MP3 hay Spotify, loa chỉnh âm lượng, guitar bấm để gảy đàn.',
    en: 'Turntable plays MP3s or Spotify, speakers set volume, guitar strums on click.',
  },
  {
    focus: 'lighting_lamp',
    covers: ['lighting_lamp', 'lighting_bar', 'bench-lamp', 'window-blind'],
    vi: 'Bấm các cây đèn để bật tắt, chỉnh độ sáng; bấm rèm cửa để kéo ba nấc nha.',
    en: 'Click any lamp to switch or dim it; click the window blind for three stops.',
  },
  {
    focus: 'notebook',
    covers: ['notebook', 'coffee', 'clock'],
    vi: 'Sổ tay ghi việc cần làm, đồng hồ đếm Pomodoro, ly cà phê bấm lấy ra xoay.',
    en: 'Notebook keeps tasks, clock runs a Pomodoro timer, coffee pulls out to spin.',
  },
  {
    focus: 'robot-arm',
    covers: ['robot-arm', 'pcb-bench', 'soldering-station', 'multimeter', 'oscilloscope', 'whiteboard', 'pegboard', 'bench-notebook'],
    vi: 'Bàn lab: tháo tay máy, đọc bảng kính, ghi sổ. Mấy món mạch thì còn đang làm.',
    en: 'The lab bench: take the arm apart, read the board. The rest is still coming.',
  },
  {
    focus: 'pip-dock',
    covers: ['pip-dock', 'snake-plant', 'desk-drawer', 'office-chair'],
    vi: 'Bấm dock sạc gọi tui, bấm cây để tưới, ngăn kéo mở ra, ghế bấm là xoay.',
    en: 'Click my dock to call me, plant to water, drawer to open, chair to spin.',
  },
  {
    focus: 'lab-door',
    covers: ['lab-door'],
    vi: 'Bấm cánh cửa này để rời phòng 3D về Terminal. Hết tour rồi, quậy đi bạn!',
    en: 'Click this door to leave the lab for the Terminal. Tour’s over, go play!',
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
  { id: 'main_computer', near: ['cv-screen'], vi: 'Màn hình bự này còn trống, sắp có đồ chơi đó.', en: 'The big display is still empty. Something’s coming!' },
  { id: 'lighting_bar', near: ['cv-screen'], vi: 'Đèn thanh trên màn hình: bấm để chỉnh sáng tối nha.', en: 'The light bar up there: click to set it.' },
  { id: 'speakers', near: ['cv-screen', 'macbook'], vi: 'Cặp loa này: bấm vô chỉnh to nhỏ, có nhạc là nó đập theo.', en: 'These speakers set the volume. They thump to the music.' },
  { id: 'clock', near: ['cv-screen'], vi: 'Đồng hồ lật nè, bấm vô đếm giờ làm việc nha.', en: 'A flip clock. Click it to time your work.' },
  { id: 'keyboard', near: ['cv-screen', 'mac-studio'], vi: 'Bấm vô bàn phím để luyện gõ 10 ngón tiếng Anh đó, đổi tiếng switch được luôn!', en: 'Click the keyboard to learn ten-finger typing. You can swap its switches too!' },
  { id: 'compute_node', near: ['mac-studio'], vi: 'Bấm vô Mac Studio đi: profile của casablanca., người làm web này, ở trong đó.', en: 'Click the Mac Studio: that’s where casablanca., who built this, has a profile.' },
  { id: 'macbook', near: ['macbook'], vi: 'MacBook là góc của tui: bấm lệnh hay nhắn tin cho tui ở đó.', en: 'The MacBook is my corner: my commands, and a chat with me.' },
  { id: 'coffee', near: ['macbook', 'aisle-middle'], vi: 'Ly cà phê nè, bấm vô lấy ra xoay coi.', en: 'The coffee: click to pick it up and turn it.' },
  { id: 'window-blind', near: ['macbook'], vi: 'Rèm cửa sổ kéo được ba nấc đó, bấm thử đi.', en: 'The blind has three stops. Give it a click.' },
  { id: 'desk-drawer', near: ['macbook', 'aisle-middle'], vi: 'Bàn này có ngăn kéo mở được đó, bấm thử coi có gì.', en: 'This desk has a drawer that opens. Click to peek inside.' },
  { id: 'notebook', near: ['aisle-north', 'bookcase'], vi: 'Sổ tay trên bàn: bấm vô ghi việc cần làm nha.', en: 'The notebook on the desk: click to jot down your tasks.' },
  { id: 'lighting_lamp', near: ['bookcase', 'aisle-north'], vi: 'Đèn bàn kìa: bấm là chỉnh sáng tối được.', en: 'The desk lamp: click to set it.' },
  { id: 'bookshelf', near: ['bookcase'], vi: 'Kệ sách này có AI20K, Python với Computer Vision, bấm vô đọc nha.', en: 'This bookshelf holds AI20K, Python and Computer Vision. Click to read.' },
  { id: 'turntable', near: ['bookcase'], vi: 'Mâm đĩa than nè, bấm vô lấy ra coi đĩa quay.', en: 'The turntable: click to pick it up and watch it spin.' },
  { id: 'electric-guitar', near: ['bookcase', 'aisle-north'], vi: 'Đàn guitar của tui đó, ngầu hông? Bấm vô nghe thử một phát!', en: 'My guitar. Cool, huh? Click it and hear it sing!' },
  { id: 'porsche-911', near: ['bookcase'], vi: 'Con Porsche trên kệ kìa, bấm vô lấy ra xoay coi.', en: 'The Porsche on the shelf: click to pick it up and turn it.' },
  { id: 'oscilloscope', near: ['desk-front', 'aisle-south'], vi: 'Máy hiện sóng trên kệ tường kìa, sóng chạy hoài luôn.', en: 'The oscilloscope on the wall shelf. The wave never stops.' },
  { id: 'pegboard', near: ['aisle-south', 'desk-front'], vi: 'Bảng treo dụng cụ của lab nè, món nào chỗ nấy.', en: 'The tool pegboard. Everything in its place.' },
  { id: 'whiteboard', near: ['glass-board'], vi: 'Bảng nghiên cứu của tui đó, bấm vô lấy ra đọc cho đã!', en: 'My research board! Click to pull it out and read it.' },
  { id: 'snake-plant', near: ['bench-south', 'plant-west', 'plant-east', 'door'], vi: 'Cây lưỡi hổ nè, bấm vô lấy ra xoay coi.', en: 'The snake plant: click to pick it up and turn it.' },
  { id: 'lab-door', near: ['door'], vi: 'Cửa này dẫn về Terminal đó.', en: 'This door leads back to the Terminal.' },
  { id: 'robot-arm', near: ['robot-arm', 'bench-end', 'bench-east'], vi: 'Tay máy robot nè, bấm vô lấy ra tháo tung coi.', en: 'A robot arm. Click to pick it up and take it apart.' },
  { id: 'multimeter', near: ['bench-west', 'aisle-bench'], vi: 'Đồng hồ vạn năng: đo điện áp, dòng, điện trở.', en: 'The multimeter: volts, amps and ohms.' },
  { id: 'pcb-bench', near: ['bench-middle'], vi: 'Mạch với breadboard nè, bấm để bật tắt nguồn.', en: 'The PCB and breadboard: click to switch the power.' },
  { id: 'bench-lamp', near: ['bench-middle', 'rug-west'], vi: 'Đèn bàn lab: bấm để chỉnh sáng tối.', en: 'The bench lamp: click to set it.' },
  { id: 'soldering-station', near: ['bench-solder', 'rug-bench'], vi: 'Trạm hàn nè: bấm để bật tắt mỏ hàn.', en: 'The soldering station: click to switch the iron.' },
  { id: 'bench-notebook', near: ['aisle-east'], vi: 'Sổ ghi chép lab trên bàn: bấm vô ghi việc cần làm.', en: 'The lab notebook up here: click to jot down your tasks.' },
  { id: 'office-chair', near: ['aisle-east', 'aisle-middle', 'aisle-desk'], vi: 'Ghế xoay nè: bấm vô là nó xoay, tui hay ngủ ké ở đây.', en: 'The swivel chair: click to turn it. I nap here sometimes.' },
  { id: 'pip-dock', near: ['home'], vi: 'Dock sạc của tui nè, bấm để gọi tui ra vô.', en: 'My charging dock. Click it to call me in or out.' },
]

export interface Brag {
  id: string
  vi: string
  en: string
}

/** New things on the desk that take no click: PIP shows them off, once a visit, from the stop right by them. */
export const DESK_BRAGS: readonly (Brag & { near: readonly string[] })[] = [
  { id: 'mouse', near: ['cv-screen', 'mac-studio'], vi: 'Chuột gaming đó nha! Trong phòng này chỉ có tui bấm nhanh hơn nó.', en: 'That’s a gaming mouse! Only I click faster around here.' },
]

/** What PIP says once the visitor is back from playing the guitar, one after another. */
export const GUITAR_BRAGS: readonly Brag[] = [
  { id: 'guitar_1', vi: 'Nghe đã hông? Đàn của tui chỉnh dây hết đó, khỏi khen!', en: 'Sweet, right? I tuned every string. Hold the applause!' },
  { id: 'guitar_2', vi: 'Mi thứ bảy đó nha! Tui mà có thêm tay là thành rock star rồi.', en: 'E minor seven! With bigger hands I’d be a rock star.' },
  { id: 'guitar_3', vi: 'Cây này màu sunburst, độc nhất lab luôn. Gảy nhẹ tay thôi nha!', en: 'Sunburst finish, the only one in the lab. Easy on the strings!' },
]

/** The next thing on the desk by `stop` that PIP has not shown off yet this visit. */
export function pickDeskBrag(stop: string | null, said: ReadonlySet<string>): Brag | null {
  return DESK_BRAGS.find(brag => stop !== null && brag.near.includes(stop) && !said.has(brag.id)) ?? null
}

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

/** A click on these sets a light, pauses the room or lets PIP out: no panel to read. */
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
    // No popup to reopen.
    if (workspace === 'lab_exit' || NO_POPUP.has(meta.id)) continue
    const count = visits[workspace] ?? 0
    if (count > bestCount) {
      best = workspace
      bestCount = count
    }
  }
  return best
}
