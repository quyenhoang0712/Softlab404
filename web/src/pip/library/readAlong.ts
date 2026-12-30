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
  cv: {
    1: ['Dạy máy nhìn đó. Tui đây cũng phải học mới biết bạn là ai.', 'Teaching machines to see. I had to learn that too.'],
    2: ['Ảnh toàn là số. Mặt tui cũng vậy, 0 với 1 mà cưng.', 'Pictures are all numbers. So is my face, and look how cute.'],
    3: ['Máy ảnh ép 3D xuống phẳng lì. Nghe thôi đã thấy đau.', 'A camera squashes 3D flat. It hurts just to hear it.'],
    4: ['Đèn vàng làm giấy trắng hoá cam. Thử bật đèn bàn trong phòng coi.', 'A yellow lamp turns white paper orange. Try the desk lamp in here.'],
    5: ['Làm mờ để nhìn rõ hơn. Nghe ngược đời mà đúng.', 'Blur it to see it better. Sounds backwards, and it works.'],
    6: ['Tìm cạnh nè. Tui toàn là cạnh, tìm tui dễ lắm.', 'Finding edges. I am nothing but edges, so I am easy.'],
    7: ['Đếm đồng xu bằng code. Tiếc là không được giữ.', 'Counting coins with code. Sadly you do not get to keep them.'],
    8: ['Sọc nhỏ quá là máy nhìn ra sọc ma. Hơi rợn.', 'Stripes too fine turn into ghost stripes. Spooky.'],
    9: ['Tìm mấy góc dễ nhớ trong ảnh. Góc phòng này tui nhớ hết rồi.', 'Finding corners worth remembering. I know all of this room’s.'],
    10: ['Ghép ảnh thành panorama. Mấy điểm sai thì cho ra rìa.', 'Stitching a panorama. The points that lie get voted out.'],
    11: ['Đo coi camera đứng đâu. Tui thì hay đi lạc, cần bài này.', 'Working out where the camera stands. I get lost a lot, so I need this.'],
    12: ['Hai mắt thì biết xa gần. Nhắm một mắt thử chụm hai ngón coi.', 'Two eyes give you depth. Close one and try touching fingertips.'],
    13: ['Đi vòng vòng chụp ảnh rồi dựng lại cả căn phòng. Tui muốn!', 'Walk around, take pictures, rebuild the whole room. I want one!'],
    14: ['Pixel chạy đi đâu, bài này rượt theo. Tui cổ vũ.', 'Where do the pixels go? This one chases them. I will cheer.'],
    15: ['Cho máy coi nhiều ví dụ thay vì viết luật. Giống dạy tui vậy.', 'Show it examples instead of rules. That is how you teach me.'],
    16: ['Sai ở cuối thì truyền lỗi ngược lên đầu. Nhà tui gọi là đổ thừa có khoa học.', 'The error travels back to the start. Blame, but scientific.'],
    17: ['CNN nè! Một ô nhỏ đi khắp ảnh, soi từng chỗ.', 'CNNs! One small window walks the whole picture.'],
    18: ['Gia phả nhà CNN. Ông ResNet hay đi đường tắt lắm.', 'The CNN family tree. Uncle ResNet loves a shortcut.'],
    19: ['Loss không chịu xuống thì đọc bảng trong bài này trước khi quạu.', 'If the loss will not drop, read the table here before you sulk.'],
    20: ['Mượn não người ta rồi dạy thêm chút xíu. Khôn chứ lười đâu.', 'Borrow a trained brain and teach it a little more. Clever, not lazy.'],
    21: ['Cắt ảnh thành mấy miếng rồi cho tụi nó nói chuyện với nhau.', 'Cut the picture into pieces and let them talk to each other.'],
    22: ['Soi coi mô hình đang nhìn chỗ nào. Nhiều khi nó nhìn nhầm chỗ.', 'Check where the model is looking. Often it is the wrong place.'],
    23: ['99% đúng mà vẫn vô dụng được đó. Bài này nói vì sao.', 'It can be 99% right and still useless. Here is why.'],
    24: ['Vẽ khung quanh đồ vật. Khung quanh tui nhớ vẽ rộng, còn ăng-ten.', 'Boxes around things. Leave room for my antenna.'],
    25: ['YOLO nhìn đúng một lần. Tui phải nhìn ba lần mới thấy chìa khoá.', 'YOLO looks once. I need three looks to find the keys.'],
    26: ['mAP nghe như bản đồ mà không phải bản đồ. Tui từng mở ra tìm đường.', 'mAP sounds like a map. I once tried to find my way with it.'],
    27: ['Tô màu từng pixel một. Máy tô, mình coi thôi.', 'Colouring in every pixel. The machine does it, we watch.'],
    28: ['Ba con mèo là ba con, không phải một cục mèo. Bài này phân biệt.', 'Three cats are three cats, not one lump of cat. This one tells them apart.'],
    29: ['21 điểm trên bàn tay. Tui dùng đúng cái này để coi bạn ra búa hay bao!', '21 points on a hand. It is how I read your rock or paper!'],
    30: ['Nhận ra mặt người quen. Nhớ xin phép người ta trước.', 'Knowing a face. Ask its owner first.'],
    31: ['Đọc chữ trong ảnh. Chữ bác sĩ thì tui xin thua.', 'Reading words in pictures. Doctors’ handwriting, I give up.'],
    32: ['Theo từng người qua từng khung hình. Che mất rồi cũng phải đoán.', 'Following each person through the frames, even behind things.'],
    33: ['Một tấm ảnh không biết cửa đang mở hay đóng. Phải coi cả đoạn.', 'One picture cannot say if the door is opening or closing. Watch the clip.'],
    34: ['Học mà không ai chỉ đáp án. Tự che ảnh rồi tự đoán.', 'Learning with no answers given. Cover the picture, guess the rest.'],
    35: ['Ảnh với chữ gặp nhau ở đây. Coi bộ hợp nhau.', 'Pictures and words meet here. They get along.'],
    36: ['Mô hình vừa nhìn vừa nói. Họ hàng nhà tui mà giỏi hơn tui xíu.', 'Models that look and talk. My cousins, only slightly better than me.'],
    37: ['Hai mạng đấu nhau, một đứa vẽ một đứa bắt lỗi.', 'Two networks at war: one draws, one finds fault.'],
    38: ['Bắt đầu từ nhiễu rồi gỡ dần ra ảnh. Như lau kính mờ.', 'Start from noise and clear it away. Like wiping a foggy window.'],
    39: ['Gõ chữ ra ảnh. Nhớ vẽ tui một tấm.', 'Words in, picture out. Make one of me.'],
    40: ['Cứu ảnh mờ thì được, mà chi tiết thêm vô là máy đoán đó nha.', 'You can rescue a blurry photo, but the new details are guesses.'],
    41: ['Một tấm ảnh mà đoán được xa gần. Tui thì phải đi tới đụng mới biết.', 'Depth from a single picture. I have to bump into things.'],
    42: ['Cả đám điểm bay lơ lửng mà ra được chiếc xe. Hay ghê.', 'A crowd of floating dots, and it is a car. Neat.'],
    43: ['Bay quanh một cảnh chỉ từ vài tấm ảnh. Cảnh này tui thích nhất.', 'Fly around a scene made from photos. My favourite.'],
    44: ['Xe với robot nhìn đường nè. Tui đi bộ cho chắc.', 'How cars and robots see the road. I will walk, thanks.'],
    45: ['Dữ liệu dơ thì mô hình cũng dơ theo. Bài này dọn dẹp.', 'Messy data makes a messy model. This one tidies up.'],
    46: ['Đưa mô hình ra ngoài đời chạy. Nhớ mặc ấm cho nó.', 'Sending the model out into the world. Dress it warmly.'],
    47: ['Bệnh viện, nhà máy, vệ tinh. Mỗi nơi nhìn một kiểu.', 'Hospitals, factories, satellites. Each sees its own way.'],
    48: ['Trung bình đẹp mà có người bị bỏ lại thì chưa đẹp.', 'A fine average that leaves somebody behind is not fine.'],
    49: ['Bài này là trò tui với bạn hay chơi đó! Đọc xong ra đấu liền.', 'This is the game you and I play! Read it, then come and lose.'],
    50: ['Bài cuối, năm chục bài lận. Tui ghi vô nhật ký rồi đó.', 'The last one of fifty. I am putting this in my diary.'],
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
