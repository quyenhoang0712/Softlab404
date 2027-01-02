/**
 * PIP as the lab's guide: the line it says about a thing when its stroll brings it up to it, the tour
 * of everything that can be clicked (from the top bar), and the small
 * habit PIP draws on (which thing the visitor keeps coming back to). What it teases them to try is in nudges.ts.
 */
import { INTERACTIVE_LIST, isUnfinished, NO_POPUP, type InteractiveId, type WorkspaceId } from '../host'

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
    vi: 'Sổ học ghi việc và điều mới học, đồng hồ đếm Pomodoro, ly cà phê để xoay.',
    en: 'The notebook holds tasks and what you learn, the clock times your work.',
  },
  {
    focus: 'robot-arm',
    covers: ['robot-arm', 'pcb-bench', 'soldering-station', 'multimeter', 'oscilloscope', 'whiteboard', 'pegboard', 'bench-notebook'],
    vi: 'Bàn lab: tháo tay máy, đọc bảng kính, ký lưu bút. Mấy món mạch còn đang làm.',
    en: 'Lab bench: take the arm apart, read the board, sign the book. More is coming.',
  },
  {
    focus: 'my-robot',
    covers: ['my-robot', 'robot-head-drawer', 'robot-body-drawer', 'robot-wheels-drawer', 'robot-arms-drawer'],
    vi: 'Bốn ngăn kéo có nhãn đựng đồ chế robot. Chọn đủ là tay máy lắp cho bạn một con.',
    en: 'Four labelled drawers hold robot parts. Pick from each; the arm builds it.',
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

/** What PIP says about each thing the first time it walks up to it: what a click does, with a tease. The hidden archive stays a secret. */
export const OBJECT_INTROS: readonly ObjectIntro[] = [
  { id: 'main_computer', near: ['cv-screen'], vi: 'Màn hình bự này casablanca. còn đang làm. Bấm bàn phím ngay dưới chơi trước đi!', en: 'casablanca. is still building the big display. Click the keyboard below instead!' },
  { id: 'lighting_bar', near: ['cv-screen'], vi: 'Đèn thanh trên màn hình nè: bấm vô kéo độ sáng, ngồi tối chi cho cận!', en: 'The light bar up there: click to set how bright. Stop squinting!' },
  { id: 'speakers', near: ['cv-screen', 'macbook'], vi: 'Bấm cặp loa để vặn nhạc với đàn to lên. Nhát thì để nhỏ xíu cũng được!', en: 'Click the speakers to turn the music and guitar up. Or stay quiet, chicken!' },
  { id: 'clock', near: ['cv-screen'], vi: 'Đồng hồ lật này đếm Pomodoro đó. Bấm vô coi bạn ngồi yên nổi mấy phút!', en: 'This flip clock runs a Pomodoro. Click it: how long can you sit still?' },
  { id: 'keyboard', near: ['cv-screen', 'mac-studio'], vi: 'Gõ mổ cò hả? Bấm bàn phím tập 10 ngón đi. Nhớ tắt Unikey, Vietkey nha!', en: 'Hunt and peck? Click the keyboard, learn ten fingers. Unikey, Vietkey off!' },
  { id: 'compute_node', near: ['mac-studio'], vi: 'Bấm Mac Studio coi ai làm ra web này: CV, GitHub, LinkedIn của casablanca. đó!', en: 'Click the Mac Studio to meet casablanca., who made this: CV, GitHub, LinkedIn!' },
  { id: 'macbook', near: ['macbook'], vi: 'MacBook là góc của tui. Bấm vô hỏi tui, sai tui diễn trò, hay đấu oẳn tù tì!', en: 'The MacBook is my corner. Click to chat, order me about, or play me!' },
  { id: 'coffee', near: ['macbook', 'aisle-middle'], vi: 'Ly cà phê này bấm lấy ra xoay được. Uống thì không, đừng có ráng!', en: 'Click the coffee to pick it up and spin it. Drinking it? Don’t even try!' },
  { id: 'window-blind', near: ['macbook'], vi: 'Rèm cửa sổ bấm một cái xuống một nấc. Kéo đi, đừng bắt robot lùn như tui kéo!', en: 'Each click moves the blind one stop. You do it, I’m too short!' },
  { id: 'desk-drawer', near: ['macbook', 'aisle-middle'], vi: 'Ngăn kéo bàn này bấm là mở. Coi lén đi, tui quay mặt chỗ khác cho!', en: 'Click this desk drawer and it opens. Snoop away, I’ll look elsewhere!' },
  { id: 'robot-head-drawer', near: ['aisle-south', 'aisle-desk'], vi: 'Ngăn này toàn đầu robot không. Bấm kéo ra chọn một cái, đừng lựa đầu tui nha!', en: 'This drawer is full of robot heads. Click it, pick one. Not mine, though!' },
  { id: 'robot-body-drawer', near: ['aisle-south', 'aisle-desk'], vi: 'Thân robot nằm ngăn này nè. Bấm chọn một cái đi, cái nào cũng ngầu hơn bụng tui!', en: 'Robot bodies live here. Click and choose one. All cooler than my belly!' },
  { id: 'robot-wheels-drawer', near: ['aisle-north', 'aisle-middle'], vi: 'Ngăn bánh xe đó. Bấm chọn cho robot của bạn lăn, chứ đi bộ như tui mỏi lắm!', en: 'The wheel drawer. Click and let your robot roll. Walking like me is tiring!' },
  { id: 'robot-arms-drawer', near: ['aisle-north', 'aisle-middle'], vi: 'Ngăn dưới này đựng tay robot. Bấm chọn một cặp đi, tay tui thì hông cho mượn!', en: 'Robot arms, bottom drawer. Click and choose a pair. Mine aren’t for loan!' },
  { id: 'my-robot', near: ['bench-east', 'bench-middle'], vi: 'Chỗ này để dành cho robot của bạn. Bấm vô chế một con đi, tui cần đàn em!', en: 'This spot is for a robot of yours. Click and build one. I need a sidekick!' },
  { id: 'notebook', near: ['aisle-north', 'bookcase'], vi: 'Hôm nay học được gì rồi? Bấm sổ học ghi ra đi, tui đâu có nhớ giùm bạn!', en: 'Learned something? Write it in the notebook. I won’t remember it for you!' },
  { id: 'lighting_lamp', near: ['bookcase', 'aisle-north'], vi: 'Bấm đèn bàn là chỉnh được cả ba đèn trong lab. Ngồi tối chi vậy bạn?', en: 'Click the desk lamp to set all three lamps. Why sit in the dark?' },
  { id: 'bookshelf', near: ['bookcase'], vi: 'Kệ có AI20K, Python, Computer Vision. Bấm rút một cuốn, đừng ngắm gáy không!', en: 'AI20K, Python, Computer Vision. Click, pull one out, don’t just look!' },
  { id: 'turntable', near: ['bookcase'], vi: 'Bấm mâm đĩa để thêm nhạc MP3 hay mở Spotify. Để coi gu bạn tới đâu!', en: 'Click the turntable to add MP3s or open Spotify. Let’s judge your taste!' },
  { id: 'electric-guitar', near: ['bookcase', 'aisle-north'], vi: 'Đàn guitar của tui đó. Bấm gảy thử một phát, không biết đàn cũng kêu!', en: 'My guitar. Click it for a chord. It works even if you can’t play!' },
  { id: 'porsche-911', near: ['bookcase'], vi: 'Porsche nè, bấm lấy ra tháo tung được. Xe thiệt thì đừng có thử nha!', en: 'A Porsche! Click it and take it apart. Don’t try that on a real one!' },
  { id: 'oscilloscope', near: ['desk-front', 'aisle-south'], vi: 'Máy hiện sóng casablanca. còn đang làm. Rảnh thì qua tháo tay máy robot kìa!', en: 'casablanca. is still making the oscilloscope. Go take the robot arm apart!' },
  { id: 'pegboard', near: ['aisle-south', 'desk-front'], vi: 'Bảng dụng cụ chưa lấy đồ được đâu, đừng với! Bấm bảng kính đọc đỡ đi.', en: 'The pegboard tools stay put for now, hands off! Read the glass board instead.' },
  { id: 'whiteboard', near: ['glass-board'], vi: 'SoftLab làm tới đâu ghi hết trên bảng kính. Bấm lấy ra đọc, đừng đoán mò!', en: 'How far SoftLab has come is on the glass board. Click it, don’t guess!' },
  { id: 'snake-plant', near: ['bench-south', 'plant-west', 'plant-east', 'door'], vi: 'Cây lưỡi hổ nè, bấm một cái là tưới. Đứng ngó không thì cây khát đó!', en: 'The snake plant: one click waters it. Staring won’t!' },
  { id: 'lab-door', near: ['door'], vi: 'Cửa này bấm vô là ra khỏi lab, về Terminal. Mà chưa quậy đủ thì đừng về!', en: 'Click this door and you’re out, back at the Terminal. Too soon, though!' },
  { id: 'robot-arm', near: ['robot-arm', 'bench-end', 'bench-east'], vi: 'Tay máy robot nè. Bấm vô rồi Tách rời, coi bạn gan tới đâu!', en: 'A robot arm. Click it, then Take apart. Let’s see how brave you are!' },
  { id: 'multimeter', near: ['bench-west', 'aisle-bench'], vi: 'Đồng hồ vạn năng chưa đo được đâu, casablanca. đang làm. Chọt tay máy kìa!', en: 'The multimeter can’t measure yet, it’s in the works. Poke the robot arm!' },
  { id: 'pcb-bench', near: ['bench-middle'], vi: 'Mạch này còn đang làm, mà bấm vô là đèn TX/RX nháy đó. Bấm cho vui đi!', en: 'The circuit isn’t done, but a click makes its TX/RX lights blink. Go on!' },
  { id: 'bench-lamp', near: ['bench-middle', 'rug-west'], vi: 'Đèn bàn lab nè: bấm vô chỉnh sáng, rồi soi tay máy robot cho rõ mà tháo!', en: 'The bench lamp: click to set it, then take a good look at the robot arm!' },
  { id: 'soldering-station', near: ['bench-solder', 'rug-bench'], vi: 'Trạm hàn còn đang làm, bấm chỉ bật tắt mỏ hàn thôi. Đừng có sờ thử nha!', en: 'The soldering station isn’t done: a click just heats the iron. Don’t touch!' },
  { id: 'bench-notebook', near: ['aisle-east'], vi: 'Ghé lab mà chưa ký sổ lưu bút là tui dỗi đó. Bấm vô ký một câu đi!', en: 'Visiting without signing the guestbook? I’ll sulk. Click it and leave a line!' },
  { id: 'office-chair', near: ['aisle-east', 'aisle-middle', 'aisle-desk'], vi: 'Ghế xoay, bấm là quay. Trễ là tui leo lên ngủ mất chỗ đó!', en: 'The swivel chair turns when clicked. Be quick or I’ll nap on it!' },
  { id: 'pip-dock', near: ['home'], vi: 'Dock sạc của tui. Bấm là tui phải lết về, bạn khoái sai tui lắm chứ gì!', en: 'My charging dock. Click it and I have to come home. You’d love that!' },
]

export interface Brag {
  id: string
  vi: string
  en: string
}

/** New things on the desk that take no click: PIP shows them off, once a visit, from the stop right by them. */
export const DESK_BRAGS: readonly (Brag & { near: readonly string[] })[] = [
  { id: 'mouse', near: ['cv-screen', 'mac-studio'], vi: 'Chuột gaming đó, chỉ để ngắm. Muốn khoe tay nhanh thì bấm bàn phím kế bên!', en: 'A gaming mouse, just for looks. Fast hands? Prove it: click the keyboard!' },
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

/** The workspace this visitor keeps coming back to (3 visits or more), or null. */
export function favoriteWorkspace(visits: Readonly<Record<string, number>>): WorkspaceId | null {
  let best: WorkspaceId | null = null
  let bestCount = 2
  for (const meta of INTERACTIVE_LIST) {
    const { workspace } = meta
    // No popup to reopen, or nothing in it yet.
    if (workspace === 'lab_exit' || NO_POPUP.has(meta.id) || isUnfinished(meta.id)) continue
    const count = visits[workspace] ?? 0
    if (count > bestCount) {
      best = workspace
      bestCount = count
    }
  }
  return best
}
