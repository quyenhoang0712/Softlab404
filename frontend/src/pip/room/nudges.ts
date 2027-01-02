/**
 * What PIP says out in the room to get a visitor to use what is there: it teases, and each line names a thing to click
 * and what that does. `dare` is for a thing not used yet; `more` is said once it is put back, of what else it does.
 * Neither says what the visitor did in there: PIP does not know.
 */

import { INTERACTIVE_REGISTRY, type InteractiveId, type Lang } from '../host'
import { isPipNear } from './roomGuide'

type Say = Record<Lang, string>
const say = (vi: string, en: string): Say => ({ vi, en })

export interface Nudge {
  id: InteractiveId
  dare: readonly Say[]
  more: readonly Say[]
}

const LIGHTS_MORE: readonly Say[] = [
  say('Đèn đóm xong rồi thì kiếm gì làm đi chứ, đây đâu phải tiệm đèn!', 'Lights sorted? Then go do something. This isn’t a lamp shop!'),
  say('Một bảng Đèn chỉnh đủ ba cây đó, khỏi chạy vòng vòng bấm từng cây!', 'One Lights panel runs all three lamps. No need to run laps!'),
]

/** The most worth trying first. Left out: what is not finished, PIP's dock, the door (it leads out) and the secret. */
export const NUDGES: readonly Nudge[] = [
  {
    id: 'keyboard',
    dare: [
      say('Bạn gõ mấy ngón vậy? Hai ngón thì bấm bàn phím tập 10 ngón lẹ đi!', 'How many fingers do you type with? If it’s two, click the keyboard!'),
      say('Dám thử tốc độ gõ hông? Bấm bàn phím đi, tui đếm từng lỗi cho coi!', 'Dare to test your typing speed? Click the keyboard. I count typos!'),
      say('Bàn phím cơ để đó mà không ai gõ, phí ghê! Bấm vô học 10 ngón nè.', 'A mechanical keyboard and nobody types? Click it: ten-finger lessons!'),
    ],
    more: [
      say('Được mấy WPM đó? Dưới 40 thì vô gõ lại, tui chưa công nhận đâu!', 'How many WPM? Under 40, go again. I’m not impressed yet!'),
      say('Cuối danh sách bài gõ có mấy bài văn ngắn á. Dám gõ hết một bài hông?', 'The last typing lessons are short essays. Dare to finish one?'),
      say('Tiếng phím nghe chán thì đổi Switch bên trái bàn phím, đừng đổ thừa tay!', 'Bored of the key sound? Swap the Switch on the left. No excuses!'),
    ],
  },
  {
    id: 'compute_node',
    dare: [
      say('Biết ai làm ra tui hông? Không biết thì bấm Mac Studio mà coi, quê ghê!', 'Know who made me? No? Awkward. Click the Mac Studio and find out!'),
      say('Đi ngang Mac Studio mà không bấm hả? Profile casablanca. nằm trỏng đó!', 'Walking right past? Click the Mac Studio, casablanca.’s profile is in it!'),
    ],
    more: [
      say('Coi CV chưa hay mới ngó cái vỏ? Đẩy thẻ SD ở mặt trước Mac Studio là có!', 'Seen the CV, or just the case? Push in the SD card on the front!'),
      say('Sau lưng Mac Studio có dây GitHub với LinkedIn kìa. Cắm đi, không giật đâu!', 'GitHub and LinkedIn cables are behind the Mac Studio. They don’t bite!'),
      say('Ngó người ta xong thì gửi lời chào đi! Cắm dây USB sau Mac Studio là mail.', 'Done snooping? Say hi! The USB cable behind the Mac Studio is email.'),
    ],
  },
  {
    id: 'macbook',
    dare: [
      say('Bấm MacBook hỏi tui một câu coi. Hay sợ tui trả lời hay hơn bạn?', 'Click the MacBook and ask me something. Or scared I’ll outsmart you?'),
      say('Trong MacBook có nút bắt tui diễn trò. Được sai khiến tui mà không bấm hả?', 'The MacBook has buttons to make me do tricks. And you’re not clicking?'),
    ],
    more: [
      say('Oẳn tù tì với tui chưa? Nút nằm ở cột Lệnh trong MacBook, nhát thì thôi!', 'Played me at rock-paper-scissors? It’s under Commands. Unless you’re scared!'),
      say('Nhật ký của tui ở mục Hỏi thăm PIP trong MacBook. Cấm đọc… mà đọc cũng được.', 'My diary is in the MacBook, under Get to know PIP. Don’t read it. Or do.'),
      say('MacBook có nút Học chung 25 phút. Ngồi nổi hông hay năm phút là trốn?', 'The MacBook has Study together, 25 minutes. Can you last more than five?'),
    ],
  },
  {
    id: 'bookshelf',
    dare: [
      say('Kệ có 3 cuốn mà bạn chỉ ngắm gáy sách hả? Bấm vô rút một cuốn ra đọc!', 'Three books and you only look at the spines? Click the shelf, pull one!'),
      say('Bấm kệ sách đi, có Python, AI20K, Computer Vision. Đọc một trang không đau đâu!', 'Click the shelf: Python, AI20K, Computer Vision. One page won’t hurt!'),
    ],
    more: [
      say('Đọc tới đâu sách nhớ tới đó, khỏi viện cớ quên trang nha!', 'The books remember your page, so “I lost my place” won’t work on me!'),
      say('Lười lật thì bấm Mục lục trong sách mà nhảy bài. Tui biết bạn hay nhảy cóc!', 'Too lazy to flip? Use Contents in the book. I know you skip ahead!'),
    ],
  },
  {
    id: 'turntable',
    dare: [
      say('Gu nhạc của bạn dám cho tui nghe hông? Bấm mâm đĩa, thêm file MP3 vô!', 'Brave enough to show me your music? Click the turntable, add an MP3!'),
      say('Không có MP3 hả? Khỏi viện cớ, bấm mâm đĩa là có nút mở Spotify!', 'No MP3s? No excuse: click the turntable, it has Spotify!'),
    ],
    more: [
      say('Mâm đĩa có Playlist giữ nhạc giùm bạn đó. Thêm vài bài đi, ngó đĩa không hả?', 'The turntable keeps your Playlist. Add songs, or just stare at the disc?'),
      say('Có nhiều bài thì bấm Phát tất cả trong Playlist, khỏi canh như DJ tập sự!', 'Lots of songs? Hit Play all in the Playlist, rookie DJ!'),
    ],
  },
  {
    id: 'clock',
    dare: [
      say('Ngồi yên làm việc nổi 25 phút hông? Bấm đồng hồ lật đi, tui canh cho!', 'Can you focus for 25 minutes? Click the flip clock. I’ll be watching!'),
      say('Đồng hồ lật đâu phải để ngó giờ không! Bấm vô đặt Pomodoro làm việc đi.', 'The flip clock isn’t just for the time! Click it and start a Pomodoro.'),
    ],
    more: [
      say('Đồng hồ có mức 15 phút cho người mau nản đó. Tui không nói ai đâu nha!', 'The clock has a 15-minute setting for quitters. Not naming names!'),
      say('Đồng hồ bấm Tách rời là bung hết ruột ra. Tháo đi, có nút Ráp lại mà sợ gì!', 'Take apart opens the clock right up. Go on, there’s a Put together!'),
    ],
  },
  {
    id: 'electric-guitar',
    dare: [
      say('Đàn guitar dựng đó mà không ai dám gảy hả? Bấm một phát, hư tui chịu!', 'Nobody dares touch the guitar? Click it. If it breaks, blame me!'),
      say('Không biết đàn cũng gảy được cây guitar này: bấm một cái là ra hợp âm!', 'Can’t play? This guitar doesn’t care: one click, one chord!'),
    ],
    more: [
      say('Mi thứ bảy đó nha! Bấm đàn lần nữa coi, rock star ai gảy có một cái!', 'E minor seven! Click it again. No rock star stops at one chord!'),
      say('Tiếng đàn nhỏ hả? Đừng đổ thừa cây đàn, qua cặp loa mà vặn lên!', 'Too quiet? Don’t blame the guitar. Go turn the speakers up!'),
      say('Nghe đã hông? Dây tui chỉnh hết đó. Bấm gảy lại đi, khỏi khen!', 'Sweet, right? I tuned every string. Play it again, hold the applause!'),
    ],
  },
  {
    id: 'robot-arm',
    dare: [
      say('Bấm tay máy robot rồi Tách rời coi. Ngán mấy con servo hả kỹ sư?', 'Click the robot arm, then Take apart. Scared of a few servos?'),
      say('Bấm tay máy robot trên bàn lab mà tháo thử đi, tui không méc đâu!', 'Click the robot arm and take it apart. Go on, I won’t tell!'),
    ],
    more: [
      say('Xoay tay máy thì ai xoay chẳng được. Bấm Tách rời coi 4 khớp bên trong kìa!', 'Anyone can spin the arm. Hit Take apart and see its four joints!'),
      say('Tháo tay máy rồi thì rê chuột lên từng mảnh, có tên hết. Đoán trước coi!', 'With the arm apart, point at a piece for its name. Guess first!'),
    ],
  },
  {
    id: 'porsche-911',
    dare: [
      say('Tui cũng đâu mua nổi Porsche. Bấm chiếc trên kệ, tháo tung ra chơi đỡ!', 'I can’t afford a Porsche either. Click the one on the shelf, strip it!'),
      say('Chiếc Porsche trên kệ tháo rời được đó. Bấm đi, khỏi cần bằng lái!', 'The Porsche on the shelf comes apart. Click it, no licence needed!'),
    ],
    more: [
      say('Chỉ xoay Porsche ngắm thôi hả? Bấm Tách rời, rê chuột coi tên từng món!', 'Only admiring the Porsche? Hit Take apart and point at the pieces!'),
      say('Tháo Porsche xong có nút Ráp lại đó, khỏi lo dư con ốc nào!', 'The Porsche has a Put together button, so no leftover screws!'),
    ],
  },
  {
    id: 'whiteboard',
    dare: [
      say('Ai cũng đi ngang bảng kính. Bấm vô coi SoftLab làm được gì rồi nè!', 'Everyone walks past the glass board. Click it: see how far SoftLab got!'),
    ],
    more: [
      say('Thấy ngày tui ra đời trên bảng kính chưa? 07/12, nhớ mà tặng quà đó!', 'Saw my birthday on the glass board? 7 December. I like presents!'),
    ],
  },
  {
    id: 'notebook',
    dare: [
      say('Nhớ hết việc trong đầu hả? Tui không tin. Bấm sổ học ghi ra một việc coi!', 'All your tasks in your head? Doubt it. Click the notebook, write one!'),
    ],
    more: [
      say('Ghi việc vô sổ rồi thì làm đi nha, sổ không làm giùm đâu!', 'Writing a task in the notebook isn’t doing it. Off you go!'),
      say('Lật sổ học sang trang hôm nay, ghi coi học được gì, hay chưa học gì hết?', 'Turn to today’s page and write what you learned. Or was it nothing?'),
      say('Việc nào xong thì mở sổ học tick một cái coi, cho tui lé mắt chơi!', 'Finished something? Tick it off in the notebook. Go on, impress me!'),
    ],
  },
  {
    id: 'speakers',
    dare: [
      say('Cặp loa kéo tới 100% được đó. Bấm vô vặn lên, hay sợ hàng xóm?', 'The speakers go up to 100%. Click and turn them up, or scared of neighbours?'),
    ],
    more: [
      say('Loa chỉnh rồi mà không có tiếng thì chỉnh chi? Bấm đàn guitar thử coi!', 'What’s the volume for if nothing plays? Click the guitar and test it!'),
    ],
  },
  {
    id: 'snake-plant',
    dare: [
      say('Cây lưỡi hổ cạnh cửa chờ nước kìa. Bấm một cái là tưới, lười cỡ nào cũng nổi!', 'The snake plant is waiting. One click waters it: even you can do that!'),
    ],
    more: [
      say('Tưới cây có một lần mà tưởng làm vườn giỏi hả? Mai ghé bấm tiếp nha!', 'Watered the plant once and call yourself a gardener? Again tomorrow!'),
    ],
  },
  {
    id: 'coffee',
    dare: [
      say('Buồn ngủ hả? Cà phê trên bàn kìa, bấm lấy ra xoay. Uống thì… không được nha!', 'Sleepy? Click the coffee on the desk and spin it. No drinking, sorry!'),
    ],
    more: [
      say('Xoay ly cà phê chứ có uống được đâu. Tỉnh rồi thì kiếm món khác nghịch đi!', 'You can’t drink that coffee, only spin it. Awake now? Go play!'),
    ],
  },
  {
    id: 'bench-notebook',
    dare: [
      say('Sổ lưu bút trên bàn lab đâu phải để trang trí. Bấm vô ký một câu coi!', 'The guestbook on the lab bench isn’t decor. Click it, sign your name!'),
    ],
    more: [
      say('Ký sổ rồi hả? Lật mấy trang sau coi ai ghé trước bạn, toàn người quen!', 'Signed already? Leaf through and see who came by before you!'),
    ],
  },
  {
    id: 'my-robot',
    dare: [
      say('Robot của bạn đâu? Chưa có hả? Bấm vô chế một con đi, tui chờ nè!', 'Where’s your robot? None yet? Click and build one, I’m waiting!'),
      say('Bấm chế robot đi: bạn chọn đồ, tay máy lắp, còn tui đứng chỉ tay năm ngón!', 'Click to build a robot: you choose, the arm works, I stand and boss around!'),
    ],
    more: [
      say('Bấm vô robot rồi vào buồng sơn đi: xịt màu xong xuôi mới tới lượt gắn não!', 'Click the robot and take it to the spray booth! Its brain goes in after that.'),
      say('Chán con này rồi hả? Bấm nó rồi Chế lại là được con khác liền!', 'Bored of this one? Click it, then Rebuild, and there’s another!'),
    ],
  },
  {
    id: 'pcb-bench',
    dare: [
      say('Bấm bàn lắp mạch nối não cho robot coi! Hay sợ làm cháy LED đỏ?', 'Click the circuit bench to wire your robot’s brain! Scared to fry an LED?'),
      say('Breadboard trên bàn lab trống trơn kìa. Bấm vô nối năm mạch cho robot đi!', 'That breadboard sits empty. Click it and wire all five robot circuits!'),
    ],
    more: [
      say('Qua hết năm mạch rồi quay lại robot gắn não nha, lúc đó nó mới tỉnh dậy đó!', 'Pass all five circuits, then fit the brain in your robot to wake it up!'),
      say('Mạch đứng im thì đừng đoán mò: kẹp hai que đo vô coi áp tới đâu rồi!', 'Circuit playing dead? Stop guessing and put the two probes on the board!'),
    ],
  },
  {
    id: 'robot-head-drawer',
    dare: [
      say('Chế robot thì bắt đầu từ cái đầu. Bấm ngăn Đầu bên bàn máy tính coi!', 'A robot starts with a head. Click the Head drawer in the work desk!'),
    ],
    more: [],
  },
  {
    id: 'robot-body-drawer',
    dare: [
      say('Ngăn Thân có ba cái bụng robot đó. Bấm chọn đi, cái nào cũng dễ thương!', 'The Body drawer has three robot tummies. Click and choose, all cute!'),
    ],
    more: [],
  },
  {
    id: 'robot-wheels-drawer',
    dare: [
      say('Bánh xích hay bánh tròn? Bấm ngăn Bánh xe rồi chọn cho robot của bạn!', 'Tracks or wheels? Click the Wheels drawer and choose for your robot!'),
    ],
    more: [],
  },
  {
    id: 'robot-arms-drawer',
    dare: [
      say('Tay kẹp, tay ngón hay tay ba ngón? Bấm ngăn Tay coi có ngầu hơn tay tui!', 'Grippers, fingers or a tripod? Click the Arms drawer. Cooler than mine?'),
    ],
    more: [],
  },
  {
    id: 'desk-drawer',
    dare: [
      say('Ngăn kéo bàn mở được đó. Bấm đi, ai mà không tò mò đồ người ta!', 'The desk drawer opens. Click it. You know you want to snoop!'),
    ],
    more: [],
  },
  {
    id: 'window-blind',
    dare: [
      say('Rèm cửa sổ có ba nấc đó. Bấm cái coi, ngồi nheo mắt chi cho khổ!', 'The blind has three stops. Click it instead of squinting!'),
    ],
    more: [],
  },
  {
    id: 'office-chair',
    dare: [
      say('Bấm ghế xoay đi, nó quay còn bạn khỏi chóng mặt. Lời quá còn gì!', 'Click the swivel chair: it spins, you don’t get dizzy. What a deal!'),
    ],
    more: [],
  },
  {
    id: 'lighting_lamp',
    dare: [
      say('Muốn sáng thì tự bấm đèn bàn nha, tui là robot chứ đâu phải công tắc!', 'Want more light? Click the desk lamp. I’m a robot, not a switch!'),
    ],
    more: LIGHTS_MORE,
  },
  {
    id: 'lighting_bar',
    dare: [
      say('Đèn thanh trên màn hình kéo được 0 tới 100% đó. Bấm đi, đừng để làm kiểng!', 'The light bar goes from 0 to 100%. Click it, it isn’t just decor!'),
    ],
    more: LIGHTS_MORE,
  },
  {
    id: 'bench-lamp',
    dare: [
      say('Bấm đèn bàn lab chỉnh sáng lên coi, rồi tháo tay máy khỏi đổ thừa mắt kém!', 'Click the bench lamp, light up the robot arm, and no blaming your eyes!'),
    ],
    more: LIGHTS_MORE,
  },
]

const BY_ID = new Map(NUDGES.map(nudge => [nudge.id, nudge]))

/** Of the things not used yet, this many of the first ones are in the draw. */
const DRAW_FROM = 4

export interface RoomNow {
  /** The stop of its stroll PIP is at. */
  stop: string | null
  used: ReadonlySet<InteractiveId>
  isShown: (id: InteractiveId) => boolean
}

/** What to try next, in one line, and the thing it is about. */
export interface NextThing {
  id: InteractiveId
  text: string
}

/** One visit's talk: no line comes again before all that would fit have been said. */
export function createNudger(random: () => number = Math.random) {
  const said = new Set<Say>()
  const pick = <T>(from: readonly T[]): T => from[Math.min(from.length - 1, Math.floor(random() * from.length))]
  const fresh = (lines: readonly Say[]) => lines.filter(line => !said.has(line))

  /** Something to try, but for `not`: near PIP and unused first, then unused, then more of what they know. */
  const next = (lang: Lang, { stop, used, isShown }: RoomNow, not?: InteractiveId): NextThing | null => {
    const shown = NUDGES.filter(({ id }) => id !== not && isShown(id))
    const draw = () => {
      const unused = shown.filter(({ id, dare }) => !used.has(id) && fresh(dare).length > 0)
      const near = unused.filter(({ id }) => isPipNear(id, stop))
      const known = shown.filter(({ id, more }) => used.has(id) && fresh(more).length > 0)
      const pool = near.length > 0 ? near : unused.length > 0 ? unused.slice(0, DRAW_FROM) : known
      if (pool.length === 0) return null
      const nudge = pick(pool)
      return { id: nudge.id, line: pick(fresh(used.has(nudge.id) ? nudge.more : nudge.dare)) }
    }
    let drawn = draw()
    if (!drawn) {
      said.clear()
      drawn = draw()
    }
    if (!drawn) return null
    said.add(drawn.line)
    return { id: drawn.id, text: drawn.line[lang] }
  }

  /** What else the thing just put back does; null once all of it is said, or there is no more to it. */
  const more = (lang: Lang, id: InteractiveId): string | null => {
    const left = fresh(BY_ID.get(id)?.more ?? [])
    if (left.length === 0) return null
    const line = pick(left)
    said.add(line)
    return line[lang]
  }

  return { next, more }
}

const USED_KEY = 'softlab.pip.used.v1'

/** What this visitor has used in the room, on this visit or before. */
export function loadUsed(): Set<InteractiveId> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(USED_KEY) ?? '[]')
    return new Set(Array.isArray(saved) ? NUDGES.map(({ id }) => id).filter(id => saved.includes(id)) : [])
  } catch {
    return new Set()
  }
}

export function saveUsed(used: ReadonlySet<InteractiveId>): void {
  try {
    window.localStorage.setItem(USED_KEY, JSON.stringify([...used].filter(id => id in INTERACTIVE_REGISTRY)))
  } catch {
    // Private mode: PIP takes them for a newcomer next visit.
  }
}
