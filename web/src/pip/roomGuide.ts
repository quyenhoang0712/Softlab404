/**
 * PIP as the lab's guide: the tour of everything that can be clicked in the 3D room, and the small
 * habits PIP draws on (which things the visitor never opened, which one they keep coming back to).
 */
import type { Lang } from '../i18n'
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

export const ROOM_TOUR_OFFER: Record<Lang, string> = {
  vi: 'Trong này nhiều món bấm được lắm. Tui chỉ cho một vòng nha?',
  en: 'Lots of things in here can be clicked. Want a quick tour?',
}

/** The stops that still exist for this visitor: a stop goes when every object in it is off or missing. */
export function availableTourStops(isShown: (id: InteractiveId) => boolean): RoomTourStop[] {
  return ROOM_TOUR.flatMap(stop => {
    const covers = stop.covers.filter(isShown)
    if (covers.length === 0) return []
    return [{ ...stop, covers, focus: isShown(stop.focus) ? stop.focus : covers[0] }]
  })
}

const TOUR_KEY = 'softlab.pip.roomTour.v1'

export function wasRoomTourOffered(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(TOUR_KEY) === '1'
  } catch {
    return false
  }
}

export function markRoomTourOffered(): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(TOUR_KEY, '1')
  } catch {
    // Private mode: the tour is offered again next visit.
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
