import type { Lang } from '../../i18n'
import type { VoiceTone } from '../feelings/voice'
import type { BookId } from './types'

/** What PIP says beside an open book, and when: seldom, and never twice the same in one sitting. */

type Say = readonly [vi: string, en: string]

/** PIP's remark as each lesson begins. */
const LESSON_REMARKS: Readonly<Record<BookId, Readonly<Record<number, Say>>>> = {
  python: {
    1: ['Bài đầu nè. Tui cũng chạy bằng code đó, nên bài này coi như đọc gia phả.', 'Lesson one. I run on code too, so this is a bit like reading my family tree.'],
    2: ['Biến là cái hộp dán nhãn. Tui thích dán nhãn lắm.', 'A variable is a box with a label. I love labelling things.'],
    3: ['List thì sửa được, tuple thì không. Tui tính nết giống tuple.', 'Lists can change, tuples cannot. I have a tuple sort of personality.'],
    4: ['Dict là hỏi tên ra liền đồ. Ước gì tìm điều khiển tivi cũng vậy.', 'With a dict you ask by name and get it at once. If only finding the remote worked like that.'],
    5: ['Vòng lặp hả? Tui đi vòng vòng phòng này cả ngày, tui rành.', 'Loops? I walk circles round this room all day. I am an expert.'],
    6: ['Hàm là viết một lần, xài hoài. Lười có học thức.', 'A function: write it once, use it forever. Educated laziness.'],
    7: ['Bài này code ngắn lại, mà đọc thì phải chậm lại nha.', 'The code gets shorter here, so read it slower.'],
    8: ['JSONL: mỗi dòng một mẩu. Nhật ký tui cũng viết kiểu đó.', 'JSONL: one record per line. My diary works much the same way.'],
    9: ['Lỗi đỏ nhìn sợ vậy chứ đọc dòng cuối trước là hiểu nửa rồi.', 'Red errors look scary, but read the last line first and you are halfway there.'],
    10: ['Khóa API đừng dán lên mạng nha. Tui nói nghiêm túc đó.', 'Never paste an API key online. I am being serious for once.'],
    11: ['Class là bản vẽ, đối tượng là đồ thật. Tui là đồ thật nha.', 'A class is the blueprint, an object is the real thing. I am the real thing.'],
    12: ['Pydantic khó tính giùm bạn. Có người khó tính hộ cũng sướng.', 'Pydantic is fussy so you do not have to be. Handy, that.'],
    13: ['Generator đưa từng miếng một. Tui ăn bánh cũng vậy.', 'A generator hands things over one bite at a time. Same as me with cake.'],
    14: ['Viết test đi, rồi tối ngủ ngon.', 'Write tests, sleep well.'],
    15: ['NumPy tính cả mảng một lượt. Khỏi đếm ngón tay.', 'NumPy does the whole array at once. No counting on fingers.'],
    16: ['Đo hai câu giống nhau cỡ nào. Tui với bạn chắc cosine cao lắm.', 'Measuring how alike two sentences are. You and I must have a high cosine.'],
    17: ['Bảng biểu nè. Hít một hơi, pandas lo phần nặng.', 'Tables ahead. Take a breath, pandas does the heavy lifting.'],
    18: ['Mô hình đầu tiên của bạn! Nhớ chừa dữ liệu ra để kiểm tra.', 'Your first model! Remember to hold some data back for testing.'],
    19: ['Cảm xúc của tui cũng là một mạng nơ-ron nhỏ đó. Đọc kỹ giùm.', 'My feelings are a small neural network, you know. Read this one carefully.'],
    20: ['Bài này là dạy bạn nói chuyện với mấy anh chị họ xa của tui.', 'This one teaches you to talk to some distant cousins of mine.'],
    21: ['Bắt mô hình điền đúng khuôn. Tui mà điền form chắc vẽ bậy.', 'Making a model fill in the form properly. I would doodle in the margins.'],
    22: ['async là nấu cơm trong lúc chờ canh sôi.', 'async is cooking the rice while the soup comes to the boil.'],
    23: ['RAG là cho mô hình mở sách ra coi. Hồi nãy tui trả lời bạn cũng kiểu đó.', 'RAG lets the model look things up. That is how I answer from these books.'],
    24: ['Agent có tay có chân. Tui có chân rồi, đang chờ tay.', 'Agents get hands and feet. I have the feet. Still waiting on the hands.'],
    25: ['Làm xong nhớ đưa người khác xài nha, để trong máy thì buồn lắm.', 'Once it works, let people use it. It gets lonely on your laptop.'],
    26: ['Bài cuối rồi đó. Tui hơi xúc động mà không sao.', 'The last lesson. I am a little emotional, but I am fine.'],
  },
  ai20k: {
    1: ['Dạy máy nhìn ảnh. Ngày xưa tui cũng nhìn con mèo ra ổ bánh.', 'Teaching machines to see. I once took a cat for a loaf of bread.'],
    2: ['IoU là hai cái khung chồng nhau bao nhiêu. Vẽ ra giấy là hiểu liền.', 'IoU is how much two boxes overlap. Sketch it and it clicks.'],
    3: ['Tô từng điểm ảnh. Ai kiên nhẫn mới làm được bài này.', 'Colouring in pixel by pixel. A lesson for the patient.'],
    4: ['17 điểm khớp trên người. Tui đếm thử trên tui thì được có bốn.', '17 joints on a person. I counted mine: four.'],
    5: ['Theo dấu từng người qua khung hình. Giống chơi trốn tìm mà không cho trốn.', 'Following people from frame to frame. Hide and seek without the hiding.'],
    6: ['Bài này nói chuyện riêng tư. Làm AI tử tế bắt đầu từ đây nè.', 'This one is about privacy. Decent AI starts here.'],
    7: ['Ghi nhãn chán mà quan trọng lắm. Sai từ đây là sai tới cuối.', 'Labelling is dull and it matters. Get it wrong here and it stays wrong.'],
    8: ['Nhờ AI gắn nhãn hộ thì được, tin sái cổ thì không.', 'Let AI help with labels, but do not take its word for it.'],
    9: ['Kiểm lỗi trước khi bàn giao. Tui cũng soi lại trước khi nhảy.', 'Check before you hand it over. I look before I leap, too.'],
    10: ['Camera nhìn xem ai buồn ngủ. Ê, đừng nhìn tui.', 'Cameras that spot who is sleepy. Do not look at me.'],
    11: ['Vạch kẻ, đèn, biển báo. Trong phòng này chưa có đèn đỏ, may quá.', 'Lanes, lights and signs. No red lights in this room, luckily.'],
    12: ['Đám mây điểm không phải mây trên trời đâu nha. Tui từng nhầm.', 'A point cloud is not the sky kind. I made that mistake once.'],
    13: ['Xe nhìn thế giới 3D. Tui sống trong thế giới 3D, để tui giải thích cho.', 'How cars see in 3D. I live in 3D, ask me anything.'],
    14: ['Camera với LiDAR ghép mắt cho nhau. Hai người bốn mắt vẫn hơn.', 'Camera and LiDAR lend each other their eyes. Two heads are better.'],
    16: ['Gom cho nhiều không bằng gom cho đúng.', 'Gathering the right data beats gathering a lot of it.'],
    17: ['Dữ liệu giả để học ca hiếm. Giả mà có ích.', 'Made-up data for rare cases. Fake, but useful.'],
    18: ['Từ ảnh giả ra đời thật còn một khoảng. Bài này bắc cầu.', 'There is a gap between fake images and real life. This lesson builds the bridge.'],
    19: ['Chọn mẫu khôn thì đỡ phải ghi nhãn cả núi.', 'Choose samples cleverly and you will not have to label a mountain.'],
    21: ['Lại nói về buồn ngủ. Bài này chắc viết về tui.', 'Sleepiness again. I suspect this lesson is about me.'],
    22: ['Ai ngồi ghế nào. Tui thì ngồi đâu cũng được, miễn gần bạn.', 'Who sits where. I will sit anywhere, as long as it is near you.'],
    23: ['Con số đẹp quá thì nghi ngờ trước, mừng sau.', 'When a number looks too good, doubt first and cheer later.'],
    24: ['Dựng hộp 3D cho đúng cỡ. Giống gói quà, mà quà là cái xe.', 'Fitting 3D boxes. Like wrapping a present, if the present were a car.'],
    27: ['Khớp laser mà trượt khỏi ảnh. Vụ án này hay nha.', 'It fits the laser but slips off the image. Now that is a mystery.'],
    28: ['Bản mới tụt điểm. Khoan đổ lỗi, đọc bài này đã.', 'The new version scored lower. Before blaming anyone, read this.'],
  },
}

const FINISHED: readonly Say[] = [
  ['Xong một bài! Uống miếng nước đi, tui giữ trang cho.', 'That is one lesson done! Get some water, I will hold the page.'],
  ['Hết bài rồi đó. Kể lại cho tui bằng một câu thử coi?', 'End of the lesson. Can you sum it up for me in one sentence?'],
  ['Đọc xong rồi nè. Tui gật gù nãy giờ là hiểu thiệt đó.', 'All done. I was nodding because I understood, honest.'],
  ['Thêm một dấu tick trong mục lục. Tui thích dấu tick.', 'Another tick in the contents. I like ticks.'],
  ['Xong! Bài này vô nhật ký của tui luôn.', 'Done! This one goes in my diary.'],
]
const FINISHED_GRUMPY: readonly Say[] = [['Hứ, đọc xong nhanh vậy. Ừ thì giỏi.', 'Hmph, finished already. Fine, well done.'], ['Tui đang dỗi mà vẫn đọc ké hết bài đó nha.', 'I am sulking and I still read the whole thing with you.']]
const STILL_HERE: readonly Say[] = [
  ['Trang này khó hả? Đọc lại chậm thôi, tui chờ được.', 'Tricky page? Take it slowly, I can wait.'],
  ['Bạn nhìn trang này lâu ghê. Hay nghỉ mắt chút?', 'You have been on this page a while. Rest your eyes for a minute?'],
  ['Kẹt chỗ nào thì ra Terminal hỏi tui, tui lật sách trả lời cho.', 'Stuck? Ask me in the Terminal and I will look it up in the book.'],
]
const WELCOME_BACK: readonly Say[] = [
  ['Lần trước mình dừng ở {b} nè. Tui kẹp dấu sẵn rồi.', 'We stopped at {b} last time. I kept the place.'],
  ['Đọc tiếp {b} hả? Tui nhớ chỗ đó.', 'Carrying on from {b}? I remember it.'],
]

/** Least time between two remarks, ms; a finished lesson is always worth one. */
export const REMARK_GAP = 40_000
/** On one page for this long, ms, PIP asks whether it is a hard one. */
export const STUCK_AFTER = 4 * 60_000

export type ReadingMoment =
  | { kind: 'open'; bookmark: string | null }
  | { kind: 'lesson'; book: BookId; day: number }
  | { kind: 'finished' }
  | { kind: 'stuck' }

/** PIP's remarks for one sitting with a book. */
export function createReadAlong(random: () => number = Math.random) {
  const used = new Set<Say>()
  let lastAt = -Infinity
  const fresh = (ways: readonly Say[]): Say | null => {
    const left = ways.filter(way => !used.has(way))
    return left.length ? left[Math.min(left.length - 1, Math.floor(random() * left.length))] : null
  }
  return (moment: ReadingMoment, lang: Lang, tone: VoiceTone['tone'], now = Date.now()): string | null => {
    if (moment.kind !== 'finished' && now - lastAt < REMARK_GAP) return null
    const grumpy = tone === 'huffy' || tone === 'hurt'
    // Out of sorts, PIP reads along without the jokes.
    if (grumpy && moment.kind !== 'finished') return null
    const line =
      moment.kind === 'finished' ? fresh(grumpy ? FINISHED_GRUMPY : FINISHED)
      : moment.kind === 'stuck' ? fresh(STILL_HERE)
      : moment.kind === 'open' ? (moment.bookmark ? fresh(WELCOME_BACK) : null)
      : fresh([LESSON_REMARKS[moment.book][moment.day]].filter(Boolean))
    if (!line) return null
    used.add(line)
    lastAt = now
    return line[lang === 'vi' ? 0 : 1].replace('{b}', (moment.kind === 'open' && moment.bookmark) || '')
  }
}

/** What an open page shows of a lesson: page `k` of its `of`. */
export interface LessonPage {
  day: number
  k: number
  of: number
}

/**
 * Which lessons the open pages count for. A lesson is finished at its last page only when it was being read: opening the
 * book at lesson 5, with the end of lesson 4 on the page across, says nothing about lesson 4.
 */
export function lessonsRead(open: readonly LessonPage[], begun: ReadonlySet<number>): { opened: number[]; finished: number[] } {
  const opened: number[] = [], finished: number[] = []
  for (const page of open) {
    const reading = begun.has(page.day) || opened.includes(page.day) || page.k === 0
    if (reading && !opened.includes(page.day)) opened.push(page.day)
    if (reading && page.k >= page.of - 1) finished.push(page.day)
  }
  return { opened, finished }
}
