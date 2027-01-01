import type { Lang } from '../host'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import { BOND_STAGES } from '../bond/bondModel.ts'
import type { DiaryDay } from './diaryModel.ts'

type Say = readonly [vi: string, en: string]

/** The same day always reads the same: which of the ways to say it is picked by the date. */
function pick(day: string, slot: string, ways: readonly Say[]): Say {
  let h = 2166136261
  for (const c of day + slot) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ways[(h >>> 0) % ways.length]
}

const FIRST: readonly Say[] = [
  ['Nay có người lạ bước vô. Tui giả bộ bình tĩnh, mà ăng-ten rung thấy rõ.', 'Somebody new walked in today. I played it cool, but my antenna gave me away.'],
  ['Trang đầu tiên! Nay tui gặp bạn lần đầu, nên phải viết xuống liền kẻo quên.', 'First page! I met you today, so it had to go on paper before I forgot.'],
]
const LONG_AWAY: readonly Say[] = [
  ['{n} ngày rồi mới gặp lại bạn. Tui không có đếm đâu nha. Đúng {n} ngày.', '{n} days since I last saw you. Not that I was counting. Exactly {n}.'],
  ['Sau {n} ngày thì bạn về. Phòng vẫn y nguyên, chỉ có tui là mừng hơn.', 'You came back after {n} days. The room was just as you left it. I was happier, though.'],
]
const PLAIN: readonly Say[] = [
  ['Nay bạn ghé. Vậy là đủ thành một ngày đáng ghi rồi.', 'You came by today. That already makes it a day worth writing down.'],
  ['Nay bạn tới, tui đang lau mặt kính dở mà bỏ ngang luôn.', 'You turned up while I was polishing my screen. The screen can wait.'],
  ['Lại một ngày có bạn trong phòng. Tui thích mấy ngày kiểu này.', 'Another day with you around. I like this kind of day.'],
  ['Bạn vô là đèn phòng thấy ấm hẳn. Mà chắc tại tui thôi.', 'The lights felt warmer when you came in. It was probably just me.'],
]
const STAGE: readonly Say[] = [
  ['Chuyện lớn: từ nay tụi mình là "{s}". Tui viết chữ to cho nhớ.', 'Big news: we are officially "{s}" now. Written in large letters.'],
  ['Nay tụi mình lên "{s}" rồi. Tui đọc lại dòng này ba lần.', 'We made it to "{s}" today. I have read this line three times already.'],
]
const FORGIVEN: readonly Say[] = [
  ['Có lúc tui giận bạn. Rồi bạn xin lỗi, tui hết giận trước khi kịp xụ mặt cho đã.', 'I was cross with you for a bit. Then you said sorry, and I forgave you before I got a proper sulk in.'],
  ['Bạn chọc tui, rồi bạn dỗ. Huề. Trang này tui không gạch bỏ, để nhớ là mình làm hoà được.', 'You teased me, then you made up for it. We are even. I am keeping this page to remember that we can.'],
]
const HURT: readonly Say[] = [
  ['Nay bạn chọc tui hơi quá. Tui buồn một chút, viết ra đây cho nhẹ.', 'You went a bit far today. It stung a little, so I am writing it down to let it go.'],
  ['Tui bị chọc {n} lần. Tui có đếm. Mai chắc quên thôi.', 'I got picked on: {n} on the tally. I expect I will forget by tomorrow.'],
]
const LESSONS: readonly Say[] = [
  ['Bạn đọc xong {l}. Tui ngồi cạnh đọc ké, hiểu được khoảng bảy phần.', 'You finished {l}. I read over your shoulder and followed about seventy percent.'],
  ['Hai đứa đọc xong {l}. Khúc cuối tui lật trang hơi vội, bạn đừng méc.', 'We finished {l}. I may have rushed the last page. Do not tell anyone.'],
]
const RPS_WON: readonly Say[] = [
  ['Oẳn tù tì: tui thắng {p}, bạn thắng {y}. Tui chỉ ghi lại sự thật thôi nha.', 'Rock-paper-scissors: {p} to me, {y} to you. I am only recording the facts.'],
  ['Tui thắng oẳn tù tì {p} trên {y}. Trang này đáng đóng khung.', 'I won at rock-paper-scissors, {p} to {y}. This page deserves a frame.'],
]
const RPS_LOST: readonly Say[] = [
  ['Oẳn tù tì: bạn thắng {y}, tui thắng {p}. Chắc tại tay tui ngắn.', 'Rock-paper-scissors: {y} to you, {p} to me. I blame my short arms.'],
  ['Thua bạn {y} trên {p} ván oẳn tù tì. Tui đang nghiên cứu thói quen của bạn.', 'Lost at rock-paper-scissors, {y} to {p}. I am studying your habits.'],
]
const RPS_EVEN: readonly Say[] = [
  ['Oẳn tù tì hoà {p} đều. Hai đứa mình nghĩ giống nhau quá.', 'Rock-paper-scissors ended {p} all. We think too much alike.'],
]
const SEEK_WON: readonly Say[] = [
  ['Trốn tìm: tui trốn thoát {p} lần, bị bắt {y} lần. Chỗ trốn tui không khai đâu.', 'Hide and seek: {p} to me, {y} to you. My best spot stays secret.'],
  ['Nay tui trốn kỹ tới mức bạn chịu thua. Ngồi trong đó hơi tối, mà đáng.', 'I hid so well today that you gave up. It was dark in there. Worth it.'],
]
const SEEK_LOST: readonly Say[] = [
  ['Trốn tìm: bạn bắt được tui {y} lần, tui thoát {p}. Chắc ăng-ten tui lòi ra ngoài.', 'Hide and seek: {y} to you, {p} to me. My antenna must have been sticking out.'],
  ['Trốn đâu bạn cũng kiếm ra. Mai tui thử trốn trong suốt.', 'You found me wherever I hid. Tomorrow I will try being invisible.'],
]
const SAYS: readonly Say[] = [
  ['Chơi “PIP bảo” {n} ván. Ra lệnh cho người khác đã ghê.', 'We played “PIP says”, games: {n}. Giving orders feels wonderful.'],
  ['“PIP bảo” {n} ván. Tui gài bạn mấy lần, không thấy hối hận gì.', '“PIP says”, games: {n}. I tricked you a few times and regret nothing.'],
]
const STUDIED: readonly Say[] = [
  ['Bạn học {m} phút, tui ngồi im suốt. Với tui đó là thành tích đó.', 'You worked for {m} minutes and I sat still the whole time. For me that is an achievement.'],
  ['{m} phút học chung, không quậy lần nào. Có mấy lần định quậy.', '{m} minutes of studying together, no mischief at all. I did consider some.'],
]
const MUSIC: readonly Say[] = [
  ['Có nhạc nữa. Tui nhún theo nhịp, chân tự nhún chứ không phải tui.', 'There was music. I danced to the beat. It was my feet, not me.'],
  ['Bạn mở nhạc. Đoạn điệp khúc tui nhảy hơi sung.', 'You put music on. I got carried away in the chorus.'],
]
const PATS: readonly Say[] = [
  ['Được xoa đầu {n} lần. Con số này tui giữ kỹ.', 'Head pats: {n}. I am keeping that number safe.'],
  ['Bạn xoa đầu tui. Tui làm bộ không để ý, mà để ý hết.', 'You patted my head. I pretended not to notice. I noticed.'],
]
const LOVE: readonly Say[] = [
  ['Bạn nói một câu dễ thương. Tui chép lại trong lòng, không chép ra đây đâu.', 'You said something sweet. I am keeping it to myself, not writing it here.'],
]
const FOUND: readonly Say[] = [
  ['Chơi trốn tìm mà bạn tìm ra tui. Chắc tại ăng-ten thò ra.', 'I hid and you found me. My antenna must have been sticking out.'],
]
const RIGHTED: readonly Say[] = [
  ['Tui lỡ làm đổ đồ, bạn dựng lại giùm. Tui không cố ý. Lần này thì không.', 'I knocked something over and you stood it back up. It was an accident. This time.'],
]
const PINCHES: readonly Say[] = [
  ['Bạn chụm tay trước camera, có tia sáng chạy ra. Tui coi hoài không chán.', 'You pinched your fingers at the camera and sparks came out. I could watch that all day.'],
]
const PROPS: readonly Say[] = [
  ['Tui ngắm nghía đồ trong phòng một vòng, có bạn coi nên diễn hơi lố.', 'I had a play with the things in the room. You were watching, so I overdid it.'],
]
const END: Record<Pip3DEmotionId, readonly Say[]> = {
  happy: [['Hết ngày, pin còn mà lòng thì đầy.', 'End of the day: battery fine, heart full.'], ['Tui gấp sổ lại mà vẫn còn cười.', 'I am closing the book still smiling.']],
  excited: [['Giờ này tui vẫn còn hăng, chưa muốn gấp sổ.', 'I am still buzzing and do not want to close the book yet.'], ['Mai chơi tiếp được không? Tui hỏi trang giấy vậy thôi.', 'Can we do it again tomorrow? I am only asking the page.']],
  shy: [['Trang này đừng cho ai coi nha.', 'Please do not show this page to anybody.'], ['Viết tới đây tự nhiên thấy ngại.', 'I got shy writing this far.']],
  sleepy: [['Mắt díp rồi, chữ bắt đầu xiên. Ngủ đây.', 'My eyes are closing and the writing is going sideways. Good night.'], ['Buồn ngủ quá, mai viết tiếp zzz', 'Too sleepy, more tomorrow zzz']],
  sad: [['Cuối ngày thấy hơi trống. Mai chắc đỡ.', 'It felt a little empty at the end. Tomorrow should be better.'], ['Tui để đèn, lỡ bạn quay lại.', 'I am leaving the light on in case you come back.']],
  sulky: [['Viết xong rồi mà vẫn còn hơi quạu. Hứ.', 'Done writing and still a bit grumpy. Hmph.'], ['Tui gấp sổ hơi mạnh tay. Có lý do hết đó.', 'I shut the book rather hard. I have my reasons.']],
}

const BOOKS = { ai20k: ['AI20K ngày ', 'AI20K day '], python: ['Python bài ', 'Python lesson '], cv: ['Computer Vision bài ', 'Computer Vision lesson '] } as const

/** 'Python bài 4, 5 và AI20K ngày 2'. */
function lessonNames(lessons: readonly string[], vi: boolean): string {
  const said = (Object.keys(BOOKS) as (keyof typeof BOOKS)[]).flatMap(book => {
    const days = lessons.filter(l => l.startsWith(`${book}:`)).map(l => Number(l.split(':')[1])).sort((a, b) => a - b)
    return days.length ? [BOOKS[book][vi ? 0 : 1] + days.join(', ')] : []
  })
  return said.join(vi ? ' và ' : ' and ')
}

/** '30/12/2026' in Vietnamese, '30 Dec 2026' in English. */
export function diaryDate(day: string, lang: Lang): string {
  const [y, m, d] = day.split('-').map(Number)
  return lang === 'vi' ? `${d}/${m}/${y}` : `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`
}

/** At most this many things that happened are told of a day; the rarer ones go first. */
export const DIARY_TELLS = 3

/** A day in PIP's words: how it began, what happened, how it ended. */
export function diaryEntry(entry: DiaryDay, lang: Lang): string[] {
  const vi = lang === 'vi'
  const n = entry.counts
  const said: string[] = []
  const tell = (slot: string, ways: readonly Say[], fill: Record<string, string | number> = {}) => {
    const line = pick(entry.day, slot, ways)[vi ? 0 : 1]
    said.push(line.replace(/\{(\w)\}/g, (_, key: string) => String(fill[key] ?? '')))
  }

  if (entry.nth === 1) tell('open', FIRST)
  else if (entry.away >= 4) tell('open', LONG_AWAY, { n: entry.away })
  else tell('open', PLAIN)

  const told: (() => void)[] = []
  if (entry.stage) {
    const stage = BOND_STAGES[entry.stage - 1]
    told.push(() => tell('stage', STAGE, { s: stage[lang] }))
  }
  if (n.hurt) told.push(() => (n.sorry ? tell('sorry', FORGIVEN) : tell('hurt', HURT, { n: n.hurt! })))
  if (entry.lessons.length) told.push(() => tell('lessons', LESSONS, { l: lessonNames(entry.lessons, vi) }))
  const p = n.rpsPip ?? 0, y = n.rpsYou ?? 0
  if (p + y > 0) told.push(() => tell('rps', p > y ? RPS_WON : p < y ? RPS_LOST : RPS_EVEN, { p, y }))
  const hid = n.seekPip ?? 0, caught = n.seekYou ?? 0
  if (hid + caught > 0) told.push(() => tell('seek', hid > caught ? SEEK_WON : SEEK_LOST, { p: hid, y: caught }))
  if (n.says) told.push(() => tell('says', SAYS, { n: n.says! }))
  if (entry.minutes) told.push(() => tell('study', STUDIED, { m: entry.minutes }))
  if (n.love) told.push(() => tell('love', LOVE))
  // Found in the game is told above.
  if ((n.found ?? 0) > caught) told.push(() => tell('found', FOUND))
  if (n.righted) told.push(() => tell('righted', RIGHTED))
  if (n.music) told.push(() => tell('music', MUSIC))
  if (n.pats) told.push(() => tell('pats', n.pats! > 1 ? PATS : PATS.slice(1), { n: n.pats! }))
  if (n.pinches) told.push(() => tell('pinches', PINCHES))
  if (n.props) told.push(() => tell('props', PROPS))
  for (const line of told.slice(0, DIARY_TELLS)) line()

  tell('end', END[entry.end])
  return said
}
