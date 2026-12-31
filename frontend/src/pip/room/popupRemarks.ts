import type { InteractiveId, Lang } from '../host'
import type { VoiceTone } from '../feelings/voice'

/** What PIP says from the corner when something in the room is opened: a word each time, until it has said them all. */

type Say = readonly [vi: string, en: string]

const LIGHTS: readonly Say[] = [
  ['Tối thì tui sợ, sáng quá thì tui chói. Khó chiều ghê ha.', 'Too dark scares me, too bright blinds me. I am hard to please.'],
  ['Chỉnh vừa vừa thôi nha, mắt tui là màn hình đó.', 'Easy on the brightness. My eyes are a screen.'],
]
const TASKS: readonly Say[] = [
  ['Ghi ra đi cho nhẹ đầu. Để tui nhìn chừng cho.', 'Write it down and clear your head. I will keep watch.'],
  ['Việc nhỏ làm trước đi, tick một cái là đã liền.', 'Start with a small one. That first tick feels great.'],
]

/** The MacBook and PIP's dock are not here: PIP itself is what they open. What is still being made has craftingLines.ts. */
const POPUP_REMARKS: Partial<Record<InteractiveId, readonly Say[]>> = {
  bookshelf: [
    ['Lựa cuốn nào đi, tui đọc ké với.', 'Pick one. I will read over your shoulder.'],
    ['Ba cuốn này tui đọc hết rồi đó, hỏi thử đi.', 'I have read all three. Go on, quiz me.'],
  ],
  clock: [
    ['Bấm giờ đi, tui ngồi im cho bạn làm.', 'Start the timer. I will sit quietly while you work.'],
    ['Làm một hiệp rồi nghỉ nha, đừng ráng quá.', 'One round, then a break. Do not overdo it.'],
  ],
  compute_node: [
    ['Xoay nó coi đi bạn: trước lấy CV, sau cắm dây liên hệ đó.', 'Spin it round: SD card in front for the CV, cables in back.'],
    ['Nút nguồn ở sau: bấm bật màn hình, giữ 2 giây ngủ cả phòng.', 'Power button in back: tap for the screen, hold 2s to sleep the room.'],
  ],
  speakers: [
    ['Mở to lên xíu đi, tui muốn lắc.', 'Turn it up a little. I feel like dancing.'],
    ['Khuya thì nhỏ nhỏ thôi, hàng xóm ngủ.', 'Keep it low at night. The neighbours are asleep.'],
  ],
  turntable: [
    ['Đĩa quay kìa, nhìn hoài hổng chán.', 'Look at it spin. I could watch this all day.'],
    ['Bài nào vui vui đi, tui nhún theo.', 'Put on something cheerful and I will bob along.'],
  ],
  coffee: [
    ['Thơm ghê. Mà tui uống vô là chập mạch.', 'Smells great. One sip and I short out.'],
    ['Ly thứ mấy rồi đó? Tui đếm nha.', 'Which cup is this? I am counting.'],
  ],
  'porsche-911': [
    ['Xe này vừa cỡ tui lái luôn á.', 'That car is exactly my size.'],
    ['Tháo ra rồi nhớ ráp lại nha, tui còn đi.', 'If you take it apart, put it back. I need a ride.'],
  ],
  'robot-arm': [
    ['Bà con xa của tui đó, nói ít mà làm nhiều.', 'A distant cousin of mine. Says little, does a lot.'],
    ['Tháo nhẹ tay thôi, tui nhìn mà nhột.', 'Gently now. Watching this tickles.'],
  ],
  'snake-plant': [
    ['Cây này lì lắm, quên tưới nó vẫn sống.', 'Tough plant. Forget to water it and it lives on.'],
    ['Bạn cùng phòng ít nói nhất của tui.', 'The quietest roommate I have ever had.'],
  ],
  whiteboard: [
    ['Bảng của tui đó. Chữ hơi xấu, ý thì đẹp.', 'My board. Messy writing, lovely ideas.'],
    ['Hiểu hết bảng này là khỏi hỏi tui nữa.', 'Understand all of this and you will not need me.'],
  ],
  'electric-guitar': [
    ['Gảy đi, tui làm khán giả cho.', 'Go on, strum it. I will be the crowd.'],
    ['Đàn này tui chỉnh dây rồi đó, chơi thử đi.', 'I tuned that one myself. Give it a try.'],
  ],
  notebook: TASKS,
  'bench-notebook': TASKS,
  lighting_lamp: LIGHTS,
  lighting_bar: LIGHTS,
  'bench-lamp': LIGHTS,
}

/** PIP's words for one visit: never the same twice, and none at all when it is out of sorts. */
export function createPopupRemarks(random: () => number = Math.random) {
  const used = new Set<Say>()
  return (object: InteractiveId, lang: Lang, tone: VoiceTone['tone']): string | null => {
    if (tone === 'huffy' || tone === 'hurt') return null
    const left = (POPUP_REMARKS[object] ?? []).filter(way => !used.has(way))
    if (!left.length) return null
    const line = left[Math.min(left.length - 1, Math.floor(random() * left.length))]
    used.add(line)
    return line[lang === 'vi' ? 0 : 1]
  }
}
