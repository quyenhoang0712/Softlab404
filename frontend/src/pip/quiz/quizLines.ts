import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { Lang } from '../host'
import { dayName } from '../host/notes'
import type { PipAnimationId } from '../types'
import { calendarDayDiff } from './quizDeck'

type Words = Readonly<Record<Lang, string>>

export type QuizMoment = 'right' | 'wrong' | 'allRight' | 'end' | 'nothingYet' | 'nothingDue' | 'writeDown'

/** PIP's teasing-but-kind quiz lines: >= 4 per moment, <= 80 chars, no emoji, "tui"/"bạn" in vi. */
export const QUIZ_LINES: Readonly<Record<QuizMoment, readonly Words[]>> = {
  right: [
    { vi: 'Chuẩn luôn! Não bạn chạy mượt hơn tui tưởng.', en: 'Spot on! Your brain runs smoother than I thought.' },
    { vi: 'Đúng rồi nè! Đọc kỹ có khác ha.', en: 'Right on! Careful reading actually pays off.' },
    { vi: 'Ồ, nhớ thiệt luôn! Để tui thử câu khó hơn coi.', en: 'Oh, you really remembered! Let me try a harder one.' },
    { vi: 'Gọn ghẽ! Ăng-ten tui chấm bạn điểm cộng nha.', en: 'Clean! My antenna awards you bonus points.' },
    { vi: 'Hay dữ! Chắc tui hết đường gài bạn rồi.', en: 'Nice one! Looks like I cannot stump you today.' },
  ],
  wrong: [
    { vi: 'Suýt trúng thôi! Mai tui hỏi lại cho bạn gỡ nha.', en: 'Close, not quite! I will ask again tomorrow.' },
    { vi: 'Ối, trật nhịp rồi! Đọc dòng giải thích rồi nhớ liền ha.', en: 'Oops, missed that beat! Read the note and lock it in.' },
    { vi: 'Hụt chút xíu à. Tui ghi sổ mai ôn lại câu này cho bạn.', en: 'Just missed it. I will bring this one back tomorrow.' },
    { vi: 'Chưa chuẩn lắm nha! Không sao, sai một lần nhớ lâu hơn.', en: 'Not quite there! One miss helps it stick longer.' },
    { vi: 'Bị câu này gài rồi ha? Mai gặp lại bạn trả đũa nó.', en: 'That one tripped you up? You will beat it tomorrow.' },
  ],
  allRight: [
    { vi: 'Trọn điểm luôn! Tui cúi đầu bái phục bạn thiệt đó.', en: 'Clean sweep! I genuinely bow to your memory.' },
    { vi: 'Không trượt câu nào! Bộ nhớ bạn xịn hơn RAM của tui.', en: 'Not a single miss! Your memory beats my RAM.' },
    { vi: 'Đúng sạch bách! Hôm nay bạn thắng tui áp đảo luôn.', en: 'Every single one right! You crushed my quiz today.' },
    { vi: 'Đỉnh ghê! Tui tưởng gài được bạn ít nhất một câu chứ.', en: 'Impressive! I thought I would catch you at least once.' },
  ],
  end: [
    { vi: 'Xong lượt ôn rồi! Mấy câu hụt tui hẹn mai hỏi lại nha.', en: 'Session done! I will bring back any misses tomorrow.' },
    { vi: 'Ổn áp đó bạn! Ôn đều vầy là kiến thức khó bay lắm.', en: 'Solid session! Keep this up and it will really stick.' },
    { vi: 'Tạm nghỉ nha! Tui đã xếp lịch nhắc bạn đúng lúc.', en: 'Good work! I have scheduled the next round for you.' },
    { vi: 'Xong gọn một vòng! Bữa sau tui hỏi tiếp cho chắc bài.', en: 'Round complete! I will check back in soon to keep it sharp.' },
  ],
  writeDown: [
    { vi: 'Ghi một câu vô sổ không? Viết lại bằng lời mình là nhớ dai nhất.', en: 'Jot one line in the notebook? Your own words stick best.' },
    { vi: 'Còn nóng thì chép một ý vô sổ đi, mai tui lấy ra hỏi lại.', en: 'Write one idea down while it is fresh. I may ask about it later.' },
    { vi: 'Câu nào thấy hay thì cất vô sổ nha, tui giữ trang cho.', en: 'Keep the best bit in your notebook. I will mind the page.' },
    { vi: 'Viết thử một câu: hôm nay học được gì? Sổ ngay trên bàn đó.', en: 'Try one sentence: what did you learn? The notebook is on the desk.' },
  ],
  nothingYet: [
    { vi: 'Bạn chưa mở bài nào hay ghi sổ hết. Đọc thử một bài đi!', en: 'No lessons read or notes yet. Pick a book and dive in!' },
    { vi: 'Tui muốn hỏi lắm mà chưa có bài để ra đề. Mở sách trước nha!', en: 'I want to quiz you, but we need material. Open a book first!' },
    { vi: 'Kệ sách còn mới tinh kìa! Đọc vài trang rồi quay lại gặp tui.', en: 'The shelf is waiting! Read a lesson and come right back.' },
    { vi: 'Chưa có bài đọc lẫn ghi chú nào. Tui mời bạn mở một cuốn nè!', en: 'Nothing read or noted yet. Let me hand you a book!' },
  ],
  nothingDue: [
    { vi: 'Hôm nay sạch bài tới hạn rồi! Muốn ôn sớm 5 câu không?', en: 'All caught up for today! Want 5 extra questions anyway?' },
    { vi: 'Chưa tới lịch ôn lại đâu bạn. Hay làm thêm 5 câu cho vui?', en: 'Nothing is due yet. Care for 5 early review cards anyway?' },
    { vi: 'Bạn ôn ngoan quá nên hôm nay rảnh rang. Thử 5 câu luôn hông?', en: 'You stayed on top of it, nothing due. Try 5 anyway?' },
    { vi: 'Tạm hết bài tới hạn rồi nè! Nếu sung sức thì làm 5 câu nha.', en: 'No reviews due right now! Feeling keen for 5 anyway?' },
  ],
}

const QUIZ_LOOKS: Readonly<Record<QuizMoment, { face: Pip3DEmotionId; animation: PipAnimationId }>> = {
  right: { face: 'happy', animation: 'happy' },
  wrong: { face: 'shy', animation: 'head_tilt' },
  allRight: { face: 'excited', animation: 'celebration' },
  end: { face: 'happy', animation: 'happy' },
  writeDown: { face: 'happy', animation: 'happy' },
  nothingYet: { face: 'happy', animation: 'head_tilt' },
  nothingDue: { face: 'happy', animation: 'happy' },
}

export interface QuizTalkLine {
  readonly text: string
  readonly face: Pip3DEmotionId
  readonly animation: PipAnimationId
}

/** Picks a line for each quiz moment, never repeating the same line twice in a row. */
export function createQuizTalk(random: () => number = Math.random) {
  const last = new Map<QuizMoment, Words>()
  return (moment: QuizMoment, lang: Lang): QuizTalkLine => {
    const pool = QUIZ_LINES[moment]
    const fresh = pool.filter(words => words !== last.get(moment))
    const picked = fresh[Math.floor(random() * fresh.length)] ?? pool[0]
    last.set(moment, picked)
    return { text: picked[lang], ...QUIZ_LOOKS[moment] }
  }
}

/** Formats when the next review falls in plain Vietnamese or English. */
export function formatNextDue(today: string, nextDueDay: string | null, remainingDue: number, lang: Lang): string {
  const vi = lang === 'vi'
  if (remainingDue > 0) {
    return vi
      ? `Còn ${remainingDue} câu đến hạn hôm nay.`
      : `${remainingDue} more due today.`
  }
  if (!nextDueDay) {
    return vi ? 'Chưa có lịch ôn tiếp theo.' : 'No upcoming review scheduled yet.'
  }
  const diff = calendarDayDiff(today, nextDueDay)
  const label = dayName(nextDueDay, lang)
  if (diff <= 0) {
    return vi ? 'Có câu đến hạn hôm nay.' : 'Next review is due today.'
  }
  if (diff === 1) {
    return vi ? `Lượt tới: ngày mai (${label}).` : `Next due: tomorrow (${label}).`
  }
  return vi
    ? `Lượt tới: sau ${diff} ngày (${label}).`
    : `Next due: in ${diff} days (${label}).`
}
