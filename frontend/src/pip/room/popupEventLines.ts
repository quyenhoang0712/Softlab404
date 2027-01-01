import type { Lang } from '../host'
import type { PopupEvent } from '../host/popups'
import type { VoiceTone } from '../feelings/voice'
import type { Say } from './howTo'

/**
 * What PIP says from the corner as the visitor acts inside a popup: typing milestones,
 * timer clicks, tasks, music, lights, and exploding 3D props. Teaches or encourages first,
 * jokes second. Every rendered line <= 80 chars, no emoji.
 */

const MISTAKES: readonly Say[] = [
  ['Phím {key} hay trượt ha: thả lỏng tay rồi nhìn hình ngón phía dưới nha.', 'Key {key} keeps slipping: relax your hand and check the finger guide below.'],
  ['Chậm lại nửa nhịp ở phím {key} là trúng liền, đừng gồng ngón nha bạn.', 'Slow down half a beat on {key} and you will nail it—easy on the fingers.'],
  ['Phím {key} hơi lì á, đưa đúng ngón về F và J rồi vươn nhẹ tới nó nè.', '{key} is a tricky one: anchor on F and J, then reach cleanly for it.'],
]

const LESSON_SLOW: readonly Say[] = [
  ['{accuracy}% rồi, chậm lại xíu cho chắc tay nha; gõ đúng trước, nhanh tự tới!', '{accuracy}% accuracy—slow down a touch; clean keys first, speed follows!'],
  ['{wpm} WPM nhưng mới {accuracy}% nè: gõ đều nhịp hơn là điểm nhảy vọt liền.', '{wpm} WPM at {accuracy}%: aim for a steady rhythm and accuracy jumps fast.'],
  ['Mới {accuracy}% thôi, cứ bình tĩnh bấm đúng từng phím, tui đợi bạn được mà.', '{accuracy}% this round—take it easy on each key, speed comes on its own.'],
]

const LESSON_GOOD: readonly Say[] = [
  ['Ngon lành! {wpm} WPM với {accuracy}% chuẩn đó, bấm Enter làm tiếp nha.', 'Nice work! {wpm} WPM at {accuracy}% accuracy—press Enter to keep going.'],
  ['{wpm} WPM, {accuracy}%: tay bắt đầu quen phím rồi đó, giữ nhịp này nha!', '{wpm} WPM, {accuracy}%: your fingers are finding their groove, keep it up!'],
  ['Đều tay ghê, {accuracy}% chuẩn ở {wpm} WPM! Bấm Enter luyện tiếp đi bạn.', 'Steady hands: {accuracy}% clean at {wpm} WPM! Press Enter for another round.'],
]

const LESSON_FAST: readonly Say[] = [
  ['Trời ơi {wpm} WPM mà {accuracy}% luôn! Tay bạn bay trên phím hả?', 'Whoa, {wpm} WPM at {accuracy}%! Are your fingers even touching the keys?'],
  ['{wpm} WPM và {accuracy}% chuẩn đét! Tui không có ngón nhìn mà mê luôn.', '{wpm} WPM and {accuracy}% clean! Even with no fingers, I am impressed.'],
  ['Đỉnh quá bạn ơi: {wpm} WPM, {accuracy}%! Bấm Enter qua thử thách tiếp nè.', 'Speed and precision: {wpm} WPM, {accuracy}%! Press Enter to keep rolling.'],
]

const SWITCH_FEEL: Record<'linear' | 'tactile' | 'clicky', readonly Say[]> = {
  linear: [
    ['Switch trơn nhấn thẳng một mạch, êm tay và nhẹ cho lúc gõ nhanh nè.', 'Linear switches press straight down—smooth and light for fast typing.'],
    ['Dòng linear trơn mượt không khấc, gõ liên tục nghe rất đều tiếng nha.', 'Linear feel has no bump, so rapid keystrokes stay smooth and even.'],
    ['Êm ru luôn ha! Switch trơn hợp lúc bạn muốn gõ lâu mà đỡ mỏi ngón.', 'Silky smooth! Linear switches feel great for long typing stretches.'],
  ],
  tactile: [
    ['Switch có khấc cho bạn cảm giác phản hồi rõ ở từng nhịp bấm phím nè.', 'Tactile switches give a subtle bump so you feel each key register.'],
    ['Có khấc nhẹ đã tay ghê, dễ canh lực hơn mà vẫn hông quá ồn nha bạn.', 'Nice tactile bump—easy to feel each stroke without getting too loud.'],
    ['Dòng tactile có nấc nhấn rõ ràng, gõ chính xác cực thích luôn đó.', 'Tactile feedback helps keep your typing crisp and accurate.'],
  ],
  clicky: [
    ['Lách cách nghe sướng tai ghê! Switch clicky báo rõ từng phím đã ăn.', 'Crisp click! Clicky switches let you hear every single keystroke land.'],
    ['Tiếng tách tách vui tai quá, mà gõ khuya coi chừng hàng xóm nghe nha!', 'Love that snappy click—just watch the volume if it is late at night!'],
    ['Switch lách cách vừa có khấc vừa có tiếng, nghe là muốn gõ hoài luôn.', 'Clicky switches pair a tactile bump with a sharp click on every press.'],
  ],
}

const IME: readonly Say[] = [
  ['Ê, Unikey hay Vietkey đang bật kìa! Tắt nó đi rồi gõ tiếp nha.', 'Hey, Unikey or Vietkey is on! Turn it off, then go on typing.'],
  ['Hình như bạn chưa tắt Unikey, Vietkey đó. Để vậy là chữ nhảy lung tung à.', 'Looks like Unikey or Vietkey is still on. It will jumble your letters.'],
  ['Tắt Unikey, Vietkey giùm tui cái, bài này gõ tiếng Anh thôi mà.', 'Switch Unikey or Vietkey off for me. These lessons are in English only.'],
]

const TIMER_STARTED: readonly Say[] = [
  ['Chạy {minutes} phút rồi nha! Tui ngồi im canh giờ, bạn cứ tập trung làm.', '{minutes} minutes on the clock! I will sit quietly while you focus.'],
  ['Bắt đầu hiệp {minutes} phút nè, hết giờ sẽ có 5 phút nghỉ xả hơi nha.', '{minutes}-minute round started—a 5-minute break waits at the end.'],
  ['Đã bật {minutes} phút tập trung! Đèn dịu lại rồi, chiến thôi bạn ơi.', '{minutes} minutes of focus locked in! Lights dimmed—let’s do this.'],
]

const TIMER_PAUSED: readonly Say[] = [
  ['Tạm dừng rồi nha, uống ngụm nước xong bấm Bắt đầu chạy tiếp liền.', 'Paused! Grab a sip of water and hit Start whenever you are ready.'],
  ['Nghỉ ngang xíu hông sao, đồng hồ giữ nguyên số phút cho bạn đó.', 'Short pause is fine—the clock holds your remaining time right here.'],
  ['Đã giữ giờ lại cho bạn nè, quay lại bấm Bắt đầu là đi tiếp ngay.', 'Holding the clock for you. Click Start to pick up right where you stopped.'],
]

const TIMER_RESET: readonly Say[] = [
  ['Đặt lại từ đầu rồi nha, chọn 15, 25 hay 50 phút rồi chạy hiệp mới thôi.', 'Timer reset! Pick 15, 25, or 50 min and start a fresh round.'],
  ['Sạch giờ như mới! Muốn đổi thời lượng thì bấm chọn phút ngay trên nè.', 'Back to zero! You can pick a different length right above before starting.'],
  ['Đã đặt lại đồng hồ. Chuẩn bị xong thì bấm Bắt đầu tui canh giờ tiếp.', 'Clock is cleared. Hit Start when you are ready for another round.'],
]

const TASK_ADDED: readonly Say[] = [
  ['Ghi vô sổ rồi là nhẹ đầu liền! Làm xong nhớ quay lại tick nha bạn.', 'Written down, head cleared! Come back and tick it off once it is done.'],
  ['Thêm một việc mới rồi đó, chia nhỏ ra làm từng chút cho dễ xong nha.', 'Added to the list! Bite-sized tasks are much easier to knock out.'],
  ['Ghi vô trang việc rồi nè, đóng sổ mở lại vẫn còn nguyên đó.', 'It is on the page now, and stays there even if you close the notebook.'],
]

const TASK_DONE_LEFT: readonly Say[] = [
  ['Tick xong một món! Còn {left} việc nữa thôi, giữ đà này nha bạn.', 'One ticked off! Only {left} left to go—keep that momentum rolling.'],
  ['Gọn gàng! Còn {left} việc trên sổ, xong thì bấm Dọn việc đã xong nha.', 'Nice! {left} left on the list—use Clear finished anytime to tidy up.'],
  ['Đã mắt ghê! Còn {left} mục nữa là sạch trang việc rồi đó.', 'Satisfying tick! Just {left} more to clear today’s notebook.'],
]

const NOTE_WRITTEN: readonly Say[] = [
  ['Ghi lại là nhớ lâu hơn đó. Mai lật coi lại nha.', 'Writing it down makes it stick. Leaf back to it tomorrow.'],
  ['Học được vậy là ngon rồi! Kể thêm một ví dụ coi.', 'That is a good day of learning! Add an example, go on.'],
  ['Tui đọc ké được không? À thôi, sổ của bạn mà.', 'May I read along? No, never mind, it is your notebook.'],
]

const GUEST_SIGNED: readonly Say[] = [
  ['Cảm ơn bạn đã ghé lab! Tui đọc câu này rồi nha.', 'Thanks for dropping by! I read your line already.'],
  ['Chữ đẹp dữ! Nó nằm trên trang đầu luôn kìa, thấy chưa?', 'Lovely handwriting! It is right there on the first page, see?'],
  ['Có thêm một người bạn ký sổ, tui vui muốn rớt ốc luôn!', 'A new friend in the book! I am so happy I could pop a screw.'],
  ['Ký rồi là người quen nha. Lần sau ghé nhớ chào tui đó!', 'You signed, so we are friends now. Say hi next time!'],
]

const GUEST_RUDE: readonly Say[] = [
  ['Viết vậy là vô văn hoá đó! Tui đóng sổ liền nè.', 'That is just uncivilised! I am shutting the book.'],
  ['Người đâu mà vô văn hoá! Sổ này để nhắn lời tử tế thôi. Đóng nha.', 'How uncivilised! This book is for kind words only. I am closing it.'],
  ['Vô văn hoá quá trời! Viết vậy mà coi được hả? Tui cất sổ đây.', 'So uncivilised! Do you talk like that at home? I am putting the book away.'],
  ['Chửi, đòi nợ hay móc mỉa đều là vô văn hoá hết. Khỏi ký nha!', 'Swearing, debts, mockery: all uncivilised. No signing for you!'],
]

const GUEST_BLOCKED: readonly Say[] = [
  ['Hồi nãy bạn viết lời vô văn hoá, sổ này đóng với bạn rồi.', 'You were uncivilised in here just now. This book is shut for you.'],
  ['Sổ này chừa người vô văn hoá ra nha. Đi ngắm món khác trong phòng đi!', 'Uncivilised guests are not welcome in this book. Go look at something else!'],
  ['Tui nhớ bạn đó nha! Ai vô văn hoá là tui không cho đụng vô sổ nữa.', 'I remember you! Uncivilised guests do not get to touch this book again.'],
]

const TASK_DONE_ZERO: readonly Say[] = [
  ['Xong sạch trang việc luôn! Bấm Dọn việc đã xong rồi tự thưởng mình đi.', 'Every task done! Hit Clear finished and treat yourself to a break.'],
  ['Không còn việc nào luôn, đỉnh quá! Sổ sạch trơn nhìn mát con mắt ghê.', 'Zero tasks left—crushed it! A finished list is a lovely sight.'],
  ['Hoàn thành hết rồi nha! Bấm Dọn việc đã xong để sổ sẵn cho đợt sau nè.', 'All checked off! Click Clear finished to ready the notebook for next time.'],
]

const TRACKS_ADDED: readonly Say[] = [
  ['Thêm {count} bài vô Playlist rồi nha! Bấm Phát để đĩa quay lên thôi.', 'Added {count} track(s) to Playlist! Hit Play to spin the record.'],
  ['Đã lưu {count} bài MP3 trên trình duyệt nè, lần sau mở vẫn còn nguyên.', 'Saved {count} MP3(s) in your browser—they will still be here next visit.'],
  ['Có thêm {count} bài mới rồi! Bấm Phát tất cả để nghe xen kẽ các nghệ sĩ.', '{count} new track(s) in! Try Play all to alternate between your artists.'],
]

const MUSIC_ON: readonly Say[] = [
  ['Nhạc lên rồi! To nhỏ thì chỉnh cặp loa, nút loa trên góc là tắt hết tiếng.', 'Music is rolling! Speakers set the volume, the top bar button mutes it all.'],
  ['Đĩa quay đều rồi kìa, tui nghe là muốn nhún theo liền luôn á.', 'Record is spinning! Already makes me want to bob along to the beat.'],
  ['Có nhạc là phòng ấm hẳn lên ha, dùng nút tới lui để đổi bài bất cứ lúc nào.', 'Music warms the whole lab right up—use Next or Previous to skip anytime.'],
]

const MUSIC_OFF: readonly Say[] = [
  ['Tạm dừng nhạc rồi nha, bấm Phát lại là đĩa quay tiếp ngay chỗ cũ.', 'Music paused! Hit Play again and it picks up right where you stopped.'],
  ['Phòng yên ắng lại rồi, hợp lúc tập trung đọc sách hay luyện gõ nè.', 'Nice and quiet again—great for reading a book or typing practice.'],
  ['Đã tắt nhạc. Khi nào cần không khí lại thì bấm Phát trên mâm đĩa nha.', 'Tunes are off. Press Play on the turntable whenever you want them back.'],
]

const LIGHT_OFF: readonly Say[] = [
  ['Tắt bớt đèn cho dịu mắt ha, cần sáng lại thì gạt công tắc hay kéo thanh nha.', 'Light off for a softer room—flip the switch or drag the slider to relight.'],
  ['Tối xuống xíu nhìn ấm cúng ghê, mà đừng tắt hết để tui còn thấy đường nha.', 'Cozy dim glow! Just leave a little light so I do not bump into the desk.'],
  ['Đã tắt đèn rồi đó, kéo thanh độ sáng lên là đèn tự bật lại liền nha.', 'Lamp is off. Even dragging its brightness slider wakes it straight back up.'],
]

const LIGHT_ON: readonly Say[] = [
  ['Sáng trưng rồi nè! Kéo thanh phần trăm bên dưới để chỉnh sáng vừa mắt nha.', 'Lights up! Drag the percentage slider below to dial in the brightness.'],
  ['Bật đèn lên thấy rõ cả góc bàn, bạn chỉnh chung cả ba đèn ở đây được luôn.', 'Nice and bright! You can tweak all three lab lamps from this same panel.'],
  ['Có ánh sáng lại rồi! Chỉnh vừa mắt thôi nha, màn hình mặt tui hơi nhạy sáng.', 'Back in the light! Easy on the glare—my face is a screen, you know.'],
]

const APART: readonly Say[] = [
  ['Bung ra hết rồi kìa! Rê chuột lên từng mảnh để xem tên chi tiết nha bạn.', 'Exploded view! Point at any floating piece to see what it is called.'],
  ['Tách rời đã mắt ghê, kéo xoay để soi bên trong rồi nhớ bấm Ráp lại nha.', 'Look at all those parts—drag to inspect inside, then click Put together.'],
  ['Linh kiện lộ hết ra ngoài rồi! Rê từng món coi tên, xong bấm Ráp lại nè.', 'Every piece laid out! Hover parts for their names, and Put together after.'],
]

const TOGETHER: readonly Say[] = [
  ['Ráp lại khít rịt như mới luôn! Hông dư con ốc nào là giỏi lắm đó.', 'Snapped right back together! Not a single spare screw left over.'],
  ['Lành lặn như cũ rồi nè, bấm Tách rời lần nữa bất cứ lúc nào bạn muốn soi.', 'Good as new! Click Take apart again anytime you want another look inside.'],
  ['Ghép gọn gàng ghê! Giờ kéo xoay ngắm tổng thể hoặc bấm Esc để cất nha.', 'Cleanly reassembled! Drag to admire it whole, or press Esc to put it away.'],
]

interface PoolChoice {
  bucket: string
  lines: readonly Say[]
  /** Help with a key, or with Unikey, is welcome even when PIP is huffy or hurt. */
  alwaysWhenUnmuted?: boolean
  vars?: Readonly<Record<string, string>>
}

function poolFor(event: PopupEvent): PoolChoice {
  switch (event.kind) {
    case 'mistakes':
      return { bucket: 'mistakes', lines: MISTAKES, alwaysWhenUnmuted: true, vars: { key: event.key } }
    case 'lessonDone': {
      const vars = {
        wpm: String(Math.round(event.wpm)),
        accuracy: String(Math.round(event.accuracy * 100)),
      }
      if (event.accuracy < 0.9) return { bucket: 'lessonDone:slow', lines: LESSON_SLOW, vars }
      if (event.wpm >= 40 && event.accuracy >= 0.97) return { bucket: 'lessonDone:fast', lines: LESSON_FAST, vars }
      return { bucket: 'lessonDone:good', lines: LESSON_GOOD, vars }
    }
    case 'switch':
      return { bucket: `switch:${event.feel}`, lines: SWITCH_FEEL[event.feel] }
    case 'ime':
      return { bucket: 'ime', lines: IME, alwaysWhenUnmuted: true }
    case 'timerStarted':
      return { bucket: 'timerStarted', lines: TIMER_STARTED, vars: { minutes: String(Math.round(event.minutes)) } }
    case 'timerPaused':
      return { bucket: 'timerPaused', lines: TIMER_PAUSED }
    case 'timerReset':
      return { bucket: 'timerReset', lines: TIMER_RESET }
    case 'taskAdded':
      return { bucket: 'taskAdded', lines: TASK_ADDED }
    case 'taskDone':
      return event.left <= 0
        ? { bucket: 'taskDone:zero', lines: TASK_DONE_ZERO }
        : { bucket: 'taskDone:left', lines: TASK_DONE_LEFT, vars: { left: String(Math.round(event.left)) } }
    case 'noteWritten':
      return { bucket: 'noteWritten', lines: NOTE_WRITTEN }
    case 'guestSigned':
      return { bucket: 'guestSigned', lines: GUEST_SIGNED, alwaysWhenUnmuted: true }
    case 'guestRude':
      return { bucket: 'guestRude', lines: GUEST_RUDE, alwaysWhenUnmuted: true }
    case 'guestBlocked':
      return { bucket: 'guestBlocked', lines: GUEST_BLOCKED, alwaysWhenUnmuted: true }
    case 'tracksAdded':
      return { bucket: 'tracksAdded', lines: TRACKS_ADDED, vars: { count: String(Math.round(event.count)) } }
    case 'musicOn':
      return { bucket: 'musicOn', lines: MUSIC_ON }
    case 'musicOff':
      return { bucket: 'musicOff', lines: MUSIC_OFF }
    case 'lightOff':
      return { bucket: 'lightOff', lines: LIGHT_OFF }
    case 'lightOn':
      return { bucket: 'lightOn', lines: LIGHT_ON }
    case 'apart':
      return { bucket: 'apart', lines: APART }
    case 'together':
      return { bucket: 'together', lines: TOGETHER }
  }
}

function formatLine(say: Say, lang: Lang, vars?: Readonly<Record<string, string>>): string {
  let out = say[lang === 'vi' ? 0 : 1]
  if (!vars) return out
  for (const [name, value] of Object.entries(vars)) out = out.replaceAll(`{${name}}`, value)
  return out
}

/**
 * Stateful line picker for one session: cycles through every wording for each popup event
 * before repeating any, stays silent when tone is null, and keeps huffy/hurt silent except on mistakes and Unikey.
 */
export function createPopupEventLines(
  random: () => number = Math.random,
): (event: PopupEvent, lang: Lang, tone: VoiceTone['tone'] | null) => string | null {
  const bags = new Map<string, Say[]>()
  const lastPicked = new Map<string, Say>()
  return (event, lang, tone) => {
    if (!tone) return null
    const pool = poolFor(event)
    if (!pool.alwaysWhenUnmuted && (tone === 'huffy' || tone === 'hurt')) return null
    let left = bags.get(pool.bucket)
    if (!left || left.length === 0) {
      left = [...pool.lines]
      bags.set(pool.bucket, left)
    }
    const prev = lastPicked.get(pool.bucket)
    const candidates = left.length > 1 && prev ? left.filter(line => line !== prev) : left
    const chosen = candidates[Math.min(candidates.length - 1, Math.max(0, Math.floor(random() * candidates.length)))]
    left.splice(left.indexOf(chosen), 1)
    lastPicked.set(pool.bucket, chosen)
    return formatLine(chosen, lang, pool.vars)
  }
}
