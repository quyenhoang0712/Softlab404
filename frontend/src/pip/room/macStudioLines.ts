import type { Lang } from '../host'
import type { MacPort, MacStudioEvent } from '../host/macStudio'
import type { VoiceTone } from '../feelings/voice'

/**
 * What PIP says as the visitor plays with the Mac Studio: how-to hints, teasing, honest notes when
 * casablanca. has not filled a link or CV yet, and sleepy/groggy lines when the room sleeps or wakes.
 * Pure functions, no React, every line <= 80 characters in both languages.
 */

type Say = readonly [vi: string, en: string]

const PORT_LABEL: Record<MacPort, Say> = {
  hdmi: ['link GitHub', 'the GitHub link'],
  ethernet: ['link LinkedIn', 'the LinkedIn link'],
  usb: ['địa chỉ email', 'the email address'],
}

const OUT: readonly Say[] = [
  ['Profile của casablanca. nằm đây: trước lấy CV, sau mở GitHub, LinkedIn, mail.', 'casablanca.’s profile lives here: CV up front, GitHub, LinkedIn, email back.'],
  ['Hộp này giữ profile của casablanca. đó: đẩy thẻ SD lấy CV, lật sau coi link!', 'This box holds casablanca.’s profile: push SD for CV, flip back for links!'],
  ['Muốn biết casablanca. là ai thì xoay coi nha: trước có CV, sau có đủ dây!', 'See casablanca.’s profile here: SD card in front for CV, contact cables back!'],
  ['Profile chủ web casablanca. nè! Trước tải CV, sau cắm GitHub, LinkedIn, mail.', 'Site maker casablanca.’s profile! Front gets CV, back plugs into links & mail.'],
]

const TURNED_BACK: readonly Say[] = [
  ['Cổng profile của casablanca.: HDMI GitHub, dây mạng LinkedIn, USB gửi mail!', 'casablanca.’s profile ports: HDMI GitHub, network LinkedIn, USB for email!'],
  ['Sau lưng có GitHub (HDMI), LinkedIn (mạng), mail (USB) và nút nguồn nha bạn.', 'Back has GitHub (HDMI), LinkedIn (Ethernet), email (USB), and the power key.'],
  ['Cắm dây nguồn rồi bấm nút bật màn hình, giữ 2 giây là cả phòng đi ngủ á!', 'Plug power cord in, tap for the screen, or hold 2 s to put the room to sleep!'],
  ['Cắm thử HDMI, dây mạng hay USB để mở profile casablanca. trên tab mới nha!', 'Try HDMI, Ethernet, or USB to open casablanca.’s profile links in a new tab!'],
]

const TURNED_FRONT: readonly Say[] = [
  ['Mặt trước giữ CV của casablanca. nè: đẩy thẻ SD vô khe để tải về máy nha.', 'Front holds casablanca.’s CV: push the SD card in to download it right away.'],
  ['Quay lại mặt trước rồi! Đẩy thẻ SD lấy CV casablanca., lật sau xem link nha.', 'Back to the front! Push the SD card for casablanca.’s CV, flip back for links.'],
  ['Khe thẻ SD mặt trước để tải CV của casablanca.; sau lưng có GitHub, LinkedIn.', 'Front SD slot downloads casablanca.’s CV; GitHub, LinkedIn & email are back.'],
]

const PLUGGED_READY: Record<MacPort, readonly Say[]> = {
  hdmi: [
    ['Cắm HDMI xong! Mở GitHub của casablanca. rồi đó, soi code vui nha.', 'HDMI plugged! Opening casablanca.’s GitHub—have fun poking at the code.'],
    ['Tách! Dây HDMI dẫn thẳng qua GitHub, coi mấy repo xịn xò đi bạn.', 'Click! HDMI goes straight to GitHub. Go peek at the repos.'],
    ['HDMI khớp cái rụp! Qua GitHub coi casablanca. code gì trong đó nha.', 'HDMI snapped right in! Off to GitHub to see what casablanca. builds.'],
  ],
  ethernet: [
    ['Cắm dây mạng rồi! Qua LinkedIn của casablanca. ngó thử đi bạn.', 'Network cable in! Sending you over to casablanca.’s LinkedIn.'],
    ['Tách! Dây mạng là LinkedIn đó, kết nối cho xôm tụ nha.', 'Click! Ethernet opens LinkedIn—go say hi!'],
    ['Dây mạng vô khớp luôn! LinkedIn mở rồi, nhớ thả cái connect nha.', 'Ethernet locked in! LinkedIn’s up—don’t be shy.'],
  ],
  usb: [
    ['Cắm USB rồi! Mở hộp thư gửi mail cho casablanca. liền nè.', 'USB plugged in! Opening an email straight to casablanca.'],
    ['Tách! Đầu USB là gửi mail đó, nhắn gì hay hay cho casablanca. nha.', 'Click! USB is for email—send casablanca. a nice note!'],
    ['USB ăn khớp liền! Soạn thư gửi casablanca. đi, nhớ khen tui nữa nha.', 'USB connected! Drop casablanca. an email—put in a good word for me.'],
  ],
}

const PLUGGED_EMPTY: readonly Say[] = [
  ['Cắm đẹp lắm, mà casablanca. chưa gắn {what} vô đây đâu bạn ơi.', 'Nice plug, though casablanca. hasn’t put {what} here yet.'],
  ['Trống trơn à! casablanca. chưa điền {what} ở cổng này nha.', 'Nothing on the other end—casablanca. hasn’t added {what} yet.'],
  ['Chưa mở gì đâu, casablanca. còn để trống {what} chỗ này đó.', 'Nothing opened—casablanca. left {what} empty for now.'],
]

const CV_READY: readonly Say[] = [
  ['Cạch! Thẻ SD vô rồi, đang tải CV của casablanca. về cho bạn đó.', 'Click! SD card’s in—downloading casablanca.’s CV for you now.'],
  ['Tải CV xong liền! Tui có góp mặt trong đó hông ta? Chắc có á.', 'CV on its way! Bet I get a mention in there… surely I do.'],
  ['Nhét thẻ gọn gàng ghê! CV của casablanca. xuống máy bạn rồi nha.', 'Smooth card push! casablanca.’s CV is heading to your downloads.'],
]

const CV_EMPTY: readonly Say[] = [
  ['Thẻ trống trơn à! casablanca. chưa bỏ file CV vô đây đâu bạn.', 'Blank card! casablanca. hasn’t put a CV file in here yet.'],
  ['Chưa có gì tải xuống hết, casablanca. chưa chép CV vô thẻ này.', 'Nothing downloaded—casablanca. hasn’t loaded the CV onto this card yet.'],
  ['Đẩy thẻ kêu đã tai thôi chứ casablanca. chưa gắn CV vô đây nha.', 'Satisfying click, empty slot—casablanca. hasn’t added the CV yet.'],
]

const POWER_IN: readonly Say[] = [
  ['Có điện rồi! Giờ bấm nút nguồn coi, giữ 2 giây là cả phòng ngủ luôn.', 'We have power! Try the button now—hold it 2s and the whole room sleeps.'],
  ['Cắm cái rụp, đèn nút sáng rồi kìa. Bấm thử đi bạn!', 'Plugged in, and the button’s lit. Go on, press it!'],
  ['Ngon, máy có cơm ăn rồi. Bấm nút nguồn bật màn hình bự đi!', 'Lunch is served to the Mac. Press power for the big screen!'],
]

const POWER_OUT: readonly Say[] = [
  ['Ê rút điện ngang vậy hả! Lỡ nó đang nghĩ dở thì sao?', 'Hey, pulling the plug just like that? What if it was mid-thought?'],
  ['Rút nguồn rồi, máy tắt ngúm. Đừng có rút dây dock của tui nha!', 'Power’s out, all dark. Don’t you dare touch my dock’s cable!'],
  ['Cúp điện! Muốn bật lại thì cắm dây nguồn vô nha.', 'Blackout! Plug the power cord back in to bring it back.'],
]

const NO_POWER: readonly Say[] = [
  ['Chưa cắm nguồn thì sao bật máy, trời ơi! Cắm dây nguồn vô đã.', 'It’s not even plugged in! Power cord first, then the button.'],
  ['Bấm muốn lún nút luôn mà có điện đâu! Cắm dây tròn màu đen đi.', 'Press all you like, there’s no power! Try the round black plug.'],
  ['Tui học IT câu đầu tiên là: bạn cắm điện chưa? Bạn chưa cắm!', 'Rule one of tech support: is it plugged in? It is not!'],
]

const SCREEN_ON: readonly Say[] = [
  ['Màn hình bự sáng lên rồi kìa! Bấm nhẹ thêm phát là tắt nha.', 'Big screen’s on! Another quick press turns it back off.'],
  ['Lên hình rồi! Màn hình trên bàn mới sáng trưng đó bạn.', 'Display’s awake! The big monitor on the desk just lit up.'],
  ['Bật màn hình cái rụp! Giữ nút 2 giây mới là cho cả phòng ngủ nha.', 'Screen on! Remember, hold the button 2s to put the whole room to sleep.'],
]

const SCREEN_OFF: readonly Say[] = [
  ['Tắt màn hình cho đỡ chói ha. Muốn cả phòng ngủ thì giữ nút 2 giây.', 'Screen off for a breather. Hold the button 2s to put the whole room to sleep.'],
  ['Màn hình tối thui rồi. Tiết kiệm điện cho lab dữ ha!', 'Monitor’s dark. Saving on the lab’s power bill, nice!'],
  ['Tắt màn hình cái rụp! Bấm nhẹ lần nữa là nó sáng lại liền.', 'Screen’s off! One quick tap brings it right back.'],
]

const ROOM_SLEEP: readonly Say[] = [
  ['Oáp… tắt hết đèn nhạc rồi, tui lết về dock ngủ đây. Ngủ ngon nha…', 'Yawn… lights and music out, heading to my dock. Goodnight…'],
  ['Ngáp dài cái… cả phòng ngủ hết rồi, tui cũng về dock khò đây.', 'Big yawn… whole room’s off to sleep, back to my dock I go.'],
  ['Oáp… tối thui êm quá, tui về dock sạc ngủ một giấc nha bạn.', 'Yawn… nice and dark. Rolling back to my dock for a nap…'],
]

const ROOM_WAKE: readonly Say[] = [
  ['Ưm… sáng rồi hả? Chờ tui vươn vai cái, mắt còn dính ghèn nè…', 'Mmm… lights back on? Give me a sec to stretch, still groggy…'],
  ['Oáp… tỉnh rồi tỉnh rồi! Đang mơ thấy con Porsche mà bạn gọi dậy.', 'Yawn… I’m up, I’m up! I was dreaming about that Porsche…'],
  ['Ủa mấy giờ rồi… để tui duỗi tay chân cái rồi đi quậy tiếp nha.', 'Ugh, what time is it… let me stretch a bit, then I’m back.'],
]

interface PoolChoice {
  bucket: string
  lines: readonly Say[]
  what?: Say
  /** Honest notices and sleep/wake yawns still speak when PIP is huffy or hurt. */
  alwaysWhenUnmuted?: boolean
}

function poolFor(event: MacStudioEvent): PoolChoice | null {
  switch (event.kind) {
    case 'out':
      return { bucket: 'out', lines: OUT }
    case 'turned':
      return event.side === 'back'
        ? { bucket: 'turned:back', lines: TURNED_BACK }
        : { bucket: 'turned:front', lines: TURNED_FRONT }
    case 'plugged':
      return event.ready
        ? { bucket: `plugged:${event.port}:ready`, lines: PLUGGED_READY[event.port] }
        : { bucket: `plugged:${event.port}:empty`, lines: PLUGGED_EMPTY, what: PORT_LABEL[event.port], alwaysWhenUnmuted: true }
    case 'cv':
      return event.ready
        ? { bucket: 'cv:ready', lines: CV_READY }
        : { bucket: 'cv:empty', lines: CV_EMPTY, alwaysWhenUnmuted: true }
    case 'power':
      return event.on
        ? { bucket: 'power:in', lines: POWER_IN }
        : { bucket: 'power:out', lines: POWER_OUT }
    case 'noPower':
      return { bucket: 'noPower', lines: NO_POWER, alwaysWhenUnmuted: true }
    case 'screen':
      return event.on
        ? { bucket: 'screen:on', lines: SCREEN_ON }
        : { bucket: 'screen:off', lines: SCREEN_OFF }
    case 'room':
      return event.asleep
        ? { bucket: 'room:sleep', lines: ROOM_SLEEP, alwaysWhenUnmuted: true }
        : { bucket: 'room:wake', lines: ROOM_WAKE, alwaysWhenUnmuted: true }
    case 'back':
      return null
  }
}

function formatLine(say: Say, lang: Lang, what?: Say): string {
  const idx = lang === 'vi' ? 0 : 1
  const raw = say[idx]
  return what ? raw.replace('{what}', what[idx]) : raw
}

/** Stateless single-event line picker; returns null when muted/studying, on 'back', or when grumpy on playful hints. */
export function macStudioLine(
  event: MacStudioEvent,
  lang: Lang,
  tone: VoiceTone['tone'] | null,
  random: () => number = Math.random,
): string | null {
  if (!tone) return null
  const pool = poolFor(event)
  if (!pool) return null
  if (!pool.alwaysWhenUnmuted && (tone === 'huffy' || tone === 'hurt')) return null
  const idx = Math.min(pool.lines.length - 1, Math.max(0, Math.floor(random() * pool.lines.length)))
  return formatLine(pool.lines[idx], lang, pool.what)
}

/**
 * Stateful line picker for one session: cycles through every wording for each Mac Studio event
 * before repeating any, and avoids saying the same line twice in a row on a cycle wrap.
 */
export function createMacStudioLines(random: () => number = Math.random) {
  const bags = new Map<string, Say[]>()
  const lastPicked = new Map<string, Say>()
  return (event: MacStudioEvent, lang: Lang, tone: VoiceTone['tone'] | null): string | null => {
    if (!tone) return null
    const pool = poolFor(event)
    if (!pool) return null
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
    return formatLine(chosen, lang, pool.what)
  }
}
