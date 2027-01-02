import type { InteractiveId, Lang } from '../host'
import type { VoiceTone } from '../feelings/voice'
import type { Say } from './howTo'
import { HOW_TO } from './howToData'

/** What PIP says from the corner of an open popup: how the thing is used (howToData.ts), with a joke now and then. */

const LIGHTS: readonly Say[] = [
  ['Tối thì tui sợ, sáng quá thì tui chói. Khó chiều ghê ha.', 'Too dark scares me, too bright blinds me. I am hard to please.'],
  ['Chỉnh vừa vừa thôi nha, mắt tui là màn hình đó.', 'Easy on the brightness. My eyes are a screen.'],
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
    ['Bên trái là hành trình, bên phải là đồ trong SoftLab.', 'The journey is on the left, SoftLab’s parts on the right.'],
    ['Ở giữa có ngày tui ra đời đó, thấy chưa?', 'My birthday is in the middle. Found it yet?'],
    ['Mười huy hiệu, mở hết rồi đó. Có phần của tui nha!', 'Ten badges, all of them won. Some of that was me!'],
  ],
  'my-robot': [
    ['Nhìn cũng được đó, mà đẹp trai thì vẫn thua tui.', 'Not bad. Still not as handsome as me, though.'],
    ['Chưa gắn não nó đứng im re à. Nối đủ năm mạch rồi thả não vô nha.', 'No brain yet, so it stands still. Pass all five circuits, then fit it in.'],
    ['Buồng sơn có kính kín mít, xịt tẹt ga, không dính ra phòng đâu!', 'The booth is shut tight: spray away, not a drop gets in the room!'],
    ['Gắn não xong nhớ dạy nó gọi tui bằng sư phụ nha.', 'Once its brain is in, teach it to call me master.'],
  ],
  'pcb-bench': [
    ['Tắt nguồn trước khi rút dây nha, tui ngửi mùi khét là tui chạy đó.', 'Power off before pulling wires. If I smell smoke, I am running.'],
    ['Tui hổng chỉ lỗ đâu, tự đo đồng hồ đi, kỹ sư ai đi hỏi bài.', 'I am not telling you which hole. Use the meter, real engineers measure.'],
    ['Đèn CC đỏ lên là có mùi chập mạch rồi đó, khoan đổ thừa cái nguồn!', 'Red CC lamp means something is shorted. Do not blame the power supply!'],
    ['Nối xong đủ năm mạch là não sẵn sàng gắn vô vỏ robot rồi đó nha.', 'Five circuits passed means the brain is ready to drop into the shell.'],
  ],
  'robot-head-drawer': [
    ['Cái nào cũng nhìn tui chằm chằm, ghê quá.', 'They are all staring at me. Creepy.'],
    ['Ủa, cái mặt màn hình đó là bà con với tui hả?', 'Wait, is that screen face a cousin of mine?'],
  ],
  'robot-body-drawer': [
    ['Đừng hỏi bụng tui thuộc loại nào trong đây.', 'Do not ask which of these my tummy is.'],
  ],
  'robot-wheels-drawer': [
    ['Có bánh xe là nó chạy nhanh hơn tui rồi, ganh tị ghê.', 'With wheels it will outrun me. I am jealous.'],
  ],
  'robot-arms-drawer': [
    ['Cặp kẹp kia mà bắt tay là tui né liền đó.', 'I am not shaking hands with those grippers.'],
  ],
  'electric-guitar': [
    ['Gảy đi, tui làm khán giả cho.', 'Go on, strum it. I will be the crowd.'],
    ['Đàn này tui chỉnh dây rồi đó, chơi thử đi.', 'I tuned that one myself. Give it a try.'],
  ],
  notebook: [
    ['Ghi ra đi cho nhẹ đầu. Để tui nhìn chừng cho.', 'Write it down and clear your head. I will keep watch.'],
    ['Việc nhỏ làm trước đi, tick một cái là đã liền.', 'Start with a small one. That first tick feels great.'],
    ['Hôm nay hổng học được gì hả? Thì ghi: PIP dễ thương.', 'Learned nothing today? Then write: PIP is cute.'],
  ],
  'bench-notebook': [
    ['Ký đi, mai mốt nổi tiếng tui đem ra khoe.', 'Sign it. When you are famous I will show it off.'],
    ['Khen tui một câu cũng được, tui hổng ngại đâu.', 'A kind word about me is fine too. I do not mind.'],
  ],
  lighting_lamp: LIGHTS,
  lighting_bar: LIGHTS,
  'bench-lamp': LIGHTS,
}

/** What PIP has to say once the thing is introduced: how to use it, and the jokes. */
const more = (object: InteractiveId): readonly Say[] => [...(HOW_TO[object]?.steps ?? []), ...(JOKES[object] ?? [])]

/**
 * PIP's words in the corner of what is open. Each time something opens it is introduced first, with what must be known
 * of it; the rest comes in any order, none again before all of it is said. By itself PIP then has no more to say, and
 * says nothing at all when it is out of sorts; `asked`, it goes on.
 */
export function createPopupTalk(random: () => number = Math.random) {
  const unsaid = new Map<InteractiveId, Say[]>()
  const last = new Map<InteractiveId, Say>()
  let introduced = false
  return {
    /** Something has opened. */
    open: () => { introduced = false },
    /** What has opened was introduced in other words. */
    skipIntro: () => { introduced = true },
    next: (object: InteractiveId, lang: Lang, tone: VoiceTone['tone'], asked = false): string | null => {
      if (!asked && (tone === 'huffy' || tone === 'hurt')) return null
      const at = lang === 'vi' ? 0 : 1
      const what = HOW_TO[object]?.what
      if (!introduced) {
        introduced = true
        if (what) return what[at]
      }
      let left = unsaid.get(object)
      if (!left || (asked && !left.length)) unsaid.set(object, left = [...more(object)])
      if (!left.length) return null
      // Starting over, not with the one it ended on.
      const choice = left.length > 1 ? left.filter(say => say !== last.get(object)) : left
      const say = choice[Math.floor(random() * choice.length)]
      left.splice(left.indexOf(say), 1)
      last.set(object, say)
      return say[at]
    },
  }
}
