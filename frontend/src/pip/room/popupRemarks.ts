import type { InteractiveId, Lang } from '../host'
import type { VoiceTone } from '../feelings/voice'
import type { Say } from './howTo'
import { HOW_TO } from './howToData'

/** What PIP says from the corner of an open popup: how the thing is used (howToData.ts), with a joke now and then. */

const LIGHTS: readonly Say[] = [
  ['Tối thì tui sợ, sáng quá thì tui chói. Khó chiều ghê ha.', 'Too dark scares me, too bright blinds me. I am hard to please.'],
  ['Chỉnh vừa vừa thôi nha, mắt tui là màn hình đó.', 'Easy on the brightness. My eyes are a screen.'],
]
const TASKS: readonly Say[] = [
  ['Ghi ra đi cho nhẹ đầu. Để tui nhìn chừng cho.', 'Write it down and clear your head. I will keep watch.'],
  ['Việc nhỏ làm trước đi, tick một cái là đã liền.', 'Start with a small one. That first tick feels great.'],
]

/** The jokes. The MacBook and PIP's dock are not here: PIP itself is what they open. What is still being made has craftingLines.ts. */
const JOKES: Partial<Record<InteractiveId, readonly Say[]>> = {
  bookshelf: [
    ['Lựa cuốn nào đi, tui đọc ké với.', 'Pick one. I will read over your shoulder.'],
    ['Ba cuốn này tui đọc hết rồi đó, hỏi thử đi.', 'I have read all three. Go on, quiz me.'],
  ],
  clock: [
    ['Bấm giờ đi, tui ngồi im cho bạn làm.', 'Start the timer. I will sit quietly while you work.'],
    ['Làm một hiệp rồi nghỉ nha, đừng ráng quá.', 'One round, then a break. Do not overdo it.'],
  ],
  compute_node: [
    ['Cái hộp này có dây điện, nên tui kính nể nó lắm.', 'This box has a power cord of its own. I respect that.'],
    ['Coi profile xong nhớ nói casablanca. là PIP dắt vô nha.', 'When you write to casablanca., say PIP sent you.'],
  ],
  keyboard: [
    ['Tui gõ mười ngón ngon lành. Khổ cái tui hổng có ngón.', 'I touch-type perfectly. If only I had fingers.'],
    ['Đừng nhìn tay nha, nhìn tui nè. À không, nhìn chữ.', 'Eyes off your hands. Look at me. No wait, at the text.'],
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

/** What it is, then how to use it, a joke after every second thing to know. */
function wordsFor(object: InteractiveId): readonly Say[] {
  const know = HOW_TO[object]
  const jokes = [...(JOKES[object] ?? [])]
  if (!know) return jokes
  const words = [know.what, ...know.steps].flatMap((say, i) => {
    const joke = i % 2 === 1 ? jokes.shift() : undefined
    return joke ? [say, joke] : [say]
  })
  return [...words, ...jokes]
}

/**
 * PIP's words for one visit, the next of them each time, wherever it left off. By itself it says none twice, and nothing
 * at all when it is out of sorts; `asked`, it always has something to say, from the start again if need be.
 */
export function createPopupTalk() {
  const said = new Map<InteractiveId, number>()
  return (object: InteractiveId, lang: Lang, tone: VoiceTone['tone'], asked = false): string | null => {
    if (!asked && (tone === 'huffy' || tone === 'hurt')) return null
    const words = wordsFor(object)
    const at = said.get(object) ?? 0
    if (!words.length || (!asked && at >= words.length)) return null
    said.set(object, at + 1)
    return words[at % words.length][lang === 'vi' ? 0 : 1]
  }
}
