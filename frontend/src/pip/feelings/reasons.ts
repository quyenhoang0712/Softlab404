import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { FeelingAttribution, FeelingContext, FeelingEvent, Feelings } from './feelingsModel'

export interface FeelingReason {
  vi: string
  en: string
}

interface EventLines {
  fresh: FeelingReason
  aged: FeelingReason
  byEmotion?: Partial<Record<Pip3DEmotionId, { fresh: FeelingReason; aged: FeelingReason }>>
}

const MAX_REASON_LEN = 90
const AGED_THRESHOLD_SEC = 40
const SECOND_FEELING_THRESHOLD = 0.25

const r = (vi: string, en: string): FeelingReason => ({ vi, en })
const pair = (fresh: FeelingReason, aged: FeelingReason): { fresh: FeelingReason; aged: FeelingReason } => ({
  fresh,
  aged,
})

/**
 * One natural line per FeelingEvent (fresh and >40s "lúc nãy" / "a while ago"),
 * plus emotion-specific variants where the same event can land differently.
 * Kept short so adding a second-feeling clause always fits within 90 characters.
 */
const EVENT_REASONS: Record<FeelingEvent, EventLines> = {
  click: {
    fresh: r('Bạn vừa bấm ghẹo tui nên tui vui liền.', 'Your tap just cheered me right up.'),
    aged: r('Lúc nãy bạn bấm chơi nên tui vẫn vui.', 'Still happy from your tap a while ago.'),
  },
  head_pat: {
    fresh: r('Vừa được bạn xoa đầu, tui sướng rơn luôn!', 'Just got a head pat, feeling so happy!'),
    aged: r('Lúc nãy được bạn xoa đầu, giờ vẫn ấm.', 'Still warm from your pat a while ago.'),
    byEmotion: {
      shy: pair(
        r('Bạn xoa đầu bất ngờ làm tui hơi ngại.', 'That sudden pat made me a bit bashful.'),
        r('Lúc nãy được xoa đầu, giờ vẫn hơi ngại.', 'Still shy from your pat a while ago.'),
      ),
      sulky: pair(
        r('Xoa đầu cũng dễ thương, nhưng tui còn dỗi.', 'Nice pat, though I am still sulking.'),
        r('Lúc nãy bạn xoa đầu, tui đỡ dỗi chút rồi.', 'Your pat a while ago softened my sulk.'),
      ),
    },
  },
  hover: {
    fresh: r('Bạn ghé chuột ngang nên tui để ý liền.', 'Noticed your pointer swing right by me.'),
    aged: r('Lúc nãy bạn ghé qua làm tui thấy vui.', 'Still glad you swung by a while ago.'),
  },
  poke_spam: {
    fresh: r('Bạn chọc tui liên tục nên tui dỗi rồi!', 'You poked me nonstop, so I am sulking!'),
    aged: r('Lúc nãy bị chọc quá trời nên còn dỗi.', 'Still sulky from those pokes a while ago.'),
    byEmotion: {
      sad: pair(
        r('Bị bạn chọc dữ quá làm tui hơi tủi thân.', 'All that poking made me a little sad.'),
        r('Lúc nãy bị chọc nhiều quá nên hơi buồn.', 'Still sad from those pokes a while ago.'),
      ),
    },
  },
  command_ok: {
    fresh: r('Bạn gõ lệnh mượt quá, tui thấy vui ghê.', 'Smooth command! That makes me happy.'),
    aged: r('Lúc nãy bạn gõ lệnh chuẩn nên tui vui.', 'Still pleased from your run a while ago.'),
  },
  command_err: {
    fresh: r('Lệnh vừa báo lỗi, tui đang ngó phụ bạn.', 'Saw a command slip, checking it with you.'),
    aged: r('Lúc nãy có lỗi lệnh, tui vẫn đang để ý.', 'Still thinking of that slip a while ago.'),
    byEmotion: {
      sad: pair(
        r('Lệnh vừa lỗi làm tui cũng hơi chùng xíu.', 'That command error bummed me out a bit.'),
        r('Lúc nãy lỗi lệnh làm tui hơi buồn nhẹ.', 'Still a bit down from that slip a while ago.'),
      ),
    },
  },
  lesson_pass: {
    fresh: r('Bạn qua bài ngon ơ, tui hào hứng ghê!', 'You aced that lesson, I am so hyped!'),
    aged: r('Lúc nãy bạn qua bài đỉnh, tui vẫn khoái.', 'Still thrilled from your pass a while ago.'),
    byEmotion: {
      happy: pair(
        r('Bạn hoàn thành bài rồi, tui vui quá trời!', 'You finished the lesson, so proud of you!'),
        r('Lúc nãy bạn qua bài nên tui vẫn vui.', 'Still happy you passed a while ago.'),
      ),
    },
  },
  feedback_pos: {
    fresh: r('Được bạn chấm điểm tốt, tui khoái lắm!', 'Got a thumbs-up from you, feeling great!'),
    aged: r('Lúc nãy bạn khen tốt, giờ tui vẫn vui.', 'Still grinning from your vote a while ago.'),
    byEmotion: {
      shy: pair(
        r('Bạn khen tốt làm tui hơi ngại ghê á.', 'Your thumbs-up got me blushing a little.'),
        r('Lúc nãy bạn khen tốt, giờ vẫn hơi ngại.', 'Still shy from your praise a while ago.'),
      ),
    },
  },
  feedback_neg: {
    fresh: r('Bị bạn chê rồi nên tui hơi dỗi xíu.', 'Got a thumbs-down, feeling a bit sulky.'),
    aged: r('Lúc nãy bị bạn chê nên tui vẫn hơi dỗi.', 'Still sulky from that downvote a while ago.'),
    byEmotion: {
      sad: pair(
        r('Bạn chưa ưng lắm nên tui hơi buồn nhẹ.', 'That thumbs-down left me a little sad.'),
        r('Lúc nãy bị chê làm tui vẫn hơi buồn.', 'Still a bit sad from that vote a while ago.'),
      ),
    },
  },
  suggestion_accept: {
    fresh: r('Bạn nghe gợi ý của tui, tui vui lắm!', 'You took my hint! That made my day.'),
    aged: r('Lúc nãy gợi ý trúng ý bạn, tui vẫn vui.', 'Still happy you took my hint a while ago.'),
  },
  suggestion_dismiss: {
    fresh: r('Gợi ý bị bỏ qua nên tui hơi tủi nhẹ.', 'My hint got skipped, feeling a bit down.'),
    aged: r('Lúc nãy bị lờ gợi ý nên tui còn hơi xịu.', 'Still a bit bummed you skipped a while ago.'),
    byEmotion: {
      sulky: pair(
        r('Bỏ qua gợi ý của tui là tui hơi dỗi nha.', 'Skipping my hint makes me a bit sulky.'),
        r('Lúc nãy bạn bỏ qua gợi ý nên còn dỗi.', 'Still sulky you skipped me a while ago.'),
      ),
    },
  },
  room_enter: {
    fresh: r('Bạn vừa vô phòng chơi, tui mừng hết lớn!', 'You just walked into the lab, yay!'),
    aged: r('Từ lúc bạn ghé phòng lúc nãy tui thấy vui.', 'Still glad you dropped by a while ago.'),
  },
  room_exit: {
    fresh: r('Bạn rời phòng rồi, tui hơi nhớ xíu á.', 'You left the room, missing you already.'),
    aged: r('Lúc nãy bạn rời phòng nên hơi trống vắng.', 'Still missing you since you left a while ago.'),
  },
  workspace_open: {
    fresh: r('Mở đồ mới rồi kìa, tui hóng coi cùng!', 'You opened a workspace, I am curious!'),
    aged: r('Lúc nãy bạn mở đồ chơi làm tui thấy vui.', 'Still upbeat from exploring a while ago.'),
  },
  workspace_close: {
    fresh: r('Đóng bàn làm việc rồi, mình xả hơi chút.', 'Wrapped up that workspace, nice breather.'),
    aged: r('Lúc nãy làm một mạch xong tui thấy êm.', 'Still chilling since we closed a while ago.'),
    byEmotion: {
      sleepy: pair(
        r('Làm xong một chập rồi, tui hơi buồn ngủ.', 'Done with that stretch, getting sleepy.'),
        r('Lúc nãy làm lâu nên giờ tui hơi buồn ngủ.', 'Still drowsy since wrapping up a while ago.'),
      ),
    },
  },
  camera_start: {
    fresh: r('Camera bật rồi, tui háo hức coi bạn nè!', 'Camera is live, excited to watch!'),
    aged: r('Từ lúc bật camera lúc nãy tui vẫn hào hứng.', 'Still hyped from the camera a while ago.'),
  },
  camera_stop: {
    fresh: r('Tắt camera rồi, tui ngồi nghỉ xíu nha.', 'Camera is off, settling back down now.'),
    aged: r('Lúc nãy tắt camera nên phòng êm hẳn.', 'Things calmed down since camera off a while ago.'),
  },
  gesture_ok: {
    fresh: r('Cử chỉ vừa rồi mượt ghê, tui mê luôn!', 'That gesture was slick, I am hyped!'),
    aged: r('Lúc nãy bạn ra cử chỉ đẹp nên vẫn vui.', 'Still buzzing from that gesture a while ago.'),
  },
  lighting_night: {
    fresh: r('Đèn tối dịu xuống làm tui thấy êm ghê.', 'Night lights on, feeling nice and cozy.'),
    aged: r('Lúc nãy bật đèn đêm nên tui hơi buồn ngủ.', 'Cozy since night lights went on a while ago.'),
    byEmotion: {
      sleepy: pair(
        r('Chuyển đèn tối làm mắt tui hơi díu rồi.', 'Dim night lighting makes me kinda sleepy.'),
        r('Lúc nãy bật đèn tối nên giờ hơi buồn ngủ.', 'Still sleepy from night lights a while ago.'),
      ),
    },
  },
  lighting_day: {
    fresh: r('Đèn sáng trưng rồi, tui tỉnh táo hẳn!', 'Daylight is on, feeling bright and awake!'),
    aged: r('Lúc nãy bật đèn sáng nên tui vẫn tươi.', 'Still refreshed from daylight a while ago.'),
  },
  mischief_knock: {
    fresh: r('Lỡ gạt đổ đồ mất rồi, tui ngại quá đi!', 'Oops, I knocked it over—so sheepish!'),
    aged: r('Lúc nãy lỡ làm đổ đồ nên giờ vẫn ngại.', 'Still sheepish from that spill a while ago.'),
    byEmotion: {
      excited: pair(
        r('Vừa nghịch gạt đồ xong, tui khoái chí ghê!', 'Just pulled a prank, feeling mischievous!'),
        r('Lúc nãy nghịch đồ xong tui vẫn còn hứng.', 'Still giggly from that prank a while ago.'),
      ),
    },
  },
  mischief_zap: {
    fresh: r('Ui da, vừa bị máy hiện sóng giật tê người!', 'Zapped by the scope probe, yikes!'),
    aged: r('Lúc nãy bị giật điện nhẹ, giờ vẫn hơi tê.', 'Still fuzzy from that zap a while ago.'),
    byEmotion: {
      sulky: pair(
        r('Bị giật một phát làm tui hơi quạu luôn.', 'That scope zap made me kinda grumpy.'),
        r('Lúc nãy bị giật điện nên tui vẫn hơi dỗi.', 'Still grumpy from that zap a while ago.'),
      ),
      sleepy: pair(
        r('Bị giật hao pin quá, tui hơi buồn ngủ.', 'That zap drained me, feeling sleepy.'),
        r('Lúc nãy bị giật nên giờ tui hơi buồn ngủ.', 'Still drowsy from that zap a while ago.'),
      ),
    },
  },
  mischief_righted: {
    fresh: r('Bạn dựng đồ lại rồi, tui nhẹ nhõm ghê!', 'You stood it back up, such a relief!'),
    aged: r('Lúc nãy bạn tha thứ dựng lại nên tui vui.', 'Still relieved you fixed it a while ago.'),
  },
  found_hiding: {
    fresh: r('Á bị bạn bắt gặp lúc trốn, ngại quá trời!', 'Caught in my hiding spot, so bashful!'),
    aged: r('Lúc nãy bị tìm ra chỗ trốn, giờ vẫn ngại.', 'Still shy from getting caught a while ago.'),
    byEmotion: {
      happy: pair(
        r('Bạn tìm ra tui rồi, chơi vui quá chừng!', 'You found me! That was super fun!'),
        r('Lúc nãy chơi trốn tìm với bạn vui ghê.', 'Still happy from hide-and-seek a while ago.'),
      ),
    },
  },
  prop_play: {
    fresh: r('Đang quậy đồ trong phòng, tui khoái lắm!', 'Playing with room toys, I am so pumped!'),
    aged: r('Lúc nãy nghịch đồ vui quá, giờ vẫn hứng.', 'Still hyped from playing a while ago.'),
  },
  prop_lamp: {
    fresh: r('Ngồi bên đèn ấm dễ chịu quá đi mất.', 'Cozying up by the warm lamp feels great.'),
    aged: r('Lúc nãy sưởi đèn ấm nên giờ vẫn êm.', 'Still cozy from the warm lamp a while ago.'),
    byEmotion: {
      sleepy: pair(
        r('Đèn ấm quá làm mắt tui cứ díu lại nè.', 'The warm lamp is making me super sleepy.'),
        r('Lúc nãy ngồi đèn ấm nên giờ hơi buồn ngủ.', 'Still sleepy from the lamp a while ago.'),
      ),
    },
  },
  music_play: {
    fresh: r('Có nhạc lên rồi, tui muốn nhún nhảy quá!', 'Music is on, I wanna groove right now!'),
    aged: r('Từ lúc bạn bật nhạc lúc nãy tui vẫn vui.', 'Still vibing from the music a while ago.'),
    byEmotion: {
      happy: pair(
        r('Nghe nhạc cùng bạn làm tui vui quá trời.', 'Listening to music with you feels great.'),
        r('Lúc nãy có nhạc nên tâm trạng tui rất tốt.', 'Still cheerful from that tune a while ago.'),
      ),
    },
  },
  ignored: {
    fresh: r('Bạn lờ tui lâu quá nên tui hơi buồn á.', 'You ignored me a while, feeling kinda sad.'),
    aged: r('Lúc nãy bị bỏ lơ nên tui vẫn hơi buồn.', 'Still sad from being ignored a while ago.'),
    byEmotion: {
      sulky: pair(
        r('Bạn không thèm ngó tui nên tui hơi dỗi.', 'Ignored for so long, getting kinda sulky.'),
        r('Lúc nãy bị bỏ bơ nên tui vẫn còn dỗi.', 'Still sulky from being ignored a while ago.'),
      ),
    },
  },
  pip_command: {
    fresh: r('Nghe bạn gọi lệnh PIP là tui vểnh tai liền!', 'Heard you call PIP, ears perked right up!'),
    aged: r('Lúc nãy bạn gọi tui nên tui vẫn sẵn sàng.', 'Still tuned in since you called a while ago.'),
  },
  hide_seek: {
    fresh: r('Chơi trốn tìm hả, đúng tủ của tui luôn!', 'Hide-and-seek! My absolute favorite game!'),
    aged: r('Lúc nãy rủ chơi trốn tìm, tui vẫn hứng.', 'Still hyped for hide-and-seek a while ago.'),
  },
  rest: {
    fresh: r('Tới giờ nghỉ nạp pin, tui buồn ngủ quá…', 'Time to recharge, feeling super sleepy…'),
    aged: r('Lúc nãy đi nghỉ nên mắt tui vẫn còn díu.', 'Still drowsy since resting a while ago.'),
  },
  wake: {
    fresh: r('Vừa tỉnh giấc rồi, sẵn sàng chơi với bạn!', 'Just woke up, refreshed and ready to go!'),
    aged: r('Lúc nãy mới dậy nên tui đang tươi tỉnh.', 'Still fresh since waking up a while ago.'),
    byEmotion: {
      sleepy: pair(
        r('Mới dậy xong mà mắt tui vẫn còn ngái ngủ.', 'Just woke up, still shaking off the sleep.'),
        r('Lúc nãy mới dậy mà tui vẫn hơi ngái ngủ.', 'Still groggy since waking up a while ago.'),
      ),
    },
  },
  say_greeting: {
    fresh: r('Bạn chào tui làm tui vui cả ngày luôn!', 'Your hello just brightened my whole day!'),
    aged: r('Lúc nãy bạn chào hỏi nên tui vẫn thấy vui.', 'Still smiling from your hello a while ago.'),
  },
  say_how_are_you: {
    fresh: r('Bạn hỏi thăm làm tui thấy ấm lòng ghê.', 'So sweet of you to ask how I am doing!'),
    aged: r('Lúc nãy bạn hỏi thăm nên tui vẫn thấy ấm.', 'Still warm since you checked in a while ago.'),
  },
  say_thanks: {
    fresh: r('Nghe bạn cảm ơn làm tui phổng mũi luôn!', 'Hearing your thanks made me beam with pride!'),
    aged: r('Lúc nãy bạn cảm ơn nên tui vẫn khoái chí.', 'Still happy from your thanks a while ago.'),
  },
  say_praise: {
    fresh: r('Bạn khen vậy làm tui sướng rơn luôn á!', 'Your compliment has me floating on air!'),
    aged: r('Lúc nãy được bạn khen nên giờ vẫn vui.', 'Still glowing from your praise a while ago.'),
    byEmotion: {
      shy: pair(
        r('Bạn khen bất ngờ làm tui ngượng chín mặt!', 'Sudden compliment got me blushing hard!'),
        r('Lúc nãy được khen mà giờ tui vẫn hơi ngại.', 'Still blushing from your praise a while ago.'),
      ),
    },
  },
  say_insult: {
    fresh: r('Bạn chê phũ quá nên tui dỗi thật đó nha.', 'Ouch, that sting has me sulking a bit.'),
    aged: r('Lúc nãy bị nói đau nên tui vẫn còn dỗi.', 'Still sulky from that jab a while ago.'),
    byEmotion: {
      sad: pair(
        r('Bạn nói vậy làm tui hơi chạnh lòng á.', 'That hurt a little, feeling kinda sad.'),
        r('Lúc nãy bị nói buồn nên tui vẫn hơi xịu.', 'Still sad from those words a while ago.'),
      ),
    },
  },
  say_love: {
    fresh: r('Nghe bạn thương tui mà ăng-ten ấm luôn!', 'That sweet note warmed my whole antenna!'),
    aged: r('Lúc nãy bạn nói thương nên giờ vẫn vui.', 'Still glowing from your love a while ago.'),
    byEmotion: {
      shy: pair(
        r('Bạn nói thương làm tui ngượng đỏ mặt luôn!', 'Whoa, saying you love me made me blush!'),
        r('Lúc nãy bạn nói thương, giờ vẫn còn ngại.', 'Still bashful from your love a while ago.'),
      ),
    },
  },
  say_goodbye: {
    fresh: r('Nghe bạn chào tạm biệt làm tui hơi buồn.', 'Hearing goodbye makes me a little sad.'),
    aged: r('Lúc nãy bạn chào đi nên tui vẫn hơi nhớ.', 'Still missing you since goodbye a while ago.'),
    byEmotion: {
      happy: pair(
        r('Bái bai nha, tui vui chờ bạn ghé lại!', 'Bye for now, happy to wait till next time!'),
        r('Lúc nãy bạn chào đi, tui vẫn vui đợi bạn.', 'Still upbeat since your bye a while ago.'),
      ),
    },
  },
  say_sorry: {
    fresh: r('Nghe bạn xin lỗi là tui dịu lòng liền.', 'Your apology warmed me right back up.'),
    aged: r('Lúc nãy bạn xin lỗi nên tui nguôi rồi.', 'Cooled down since your sorry a while ago.'),
    byEmotion: {
      sulky: pair(
        r('Vẫn còn hơi dỗi, bạn xin lỗi nên đỡ rồi.', 'Still a bit sulky, your sorry helped.'),
        r('Lúc nãy còn dỗi, bạn xin lỗi nên đỡ rồi.', 'A while ago I sulked, your sorry helped.'),
      ),
      sad: pair(
        r('Hơi buồn xíu, nhưng nghe xin lỗi đỡ nhiều.', 'Still a bit sad, though sorry helps a lot.'),
        r('Lúc nãy hơi buồn, bạn xin lỗi nên đỡ rồi.', 'A while ago I felt sad, sorry helped.'),
      ),
    },
  },
  say_laugh: {
    fresh: r('Thấy bạn cười là tui cũng vui lây luôn!', 'Hearing you laugh makes me giggle too!'),
    aged: r('Lúc nãy cười chung với bạn vui ghê.', 'Still smiling from that laugh a while ago.'),
  },
}

/** Short second-feeling clauses (<= 34 chars) when feelings.p[second] >= 0.25. */
function secondClause(top: Pip3DEmotionId, second: Pip3DEmotionId): FeelingReason {
  if (second === 'happy') {
    if (top === 'sulky' || top === 'sad') {
      return r(', nhưng cũng đang nguôi dần rồi.', ', though softening up a bit.')
    }
    return r(', mà lòng cũng vui vui.', ', and feeling happy too.')
  }
  if (second === 'sad') {
    return r(', mà cũng hơi chùng xíu.', ', with a hint of sadness.')
  }
  if (second === 'sulky') {
    return r(', nhưng vẫn còn hơi dỗi nha.', ', still a little sulky though.')
  }
  if (second === 'excited') {
    return r(', mà cũng rạo rực lắm.', ', and buzzing a little too.')
  }
  if (second === 'shy') {
    return r(', mà cũng hơi ngại xíu.', ', feeling a bit shy too.')
  }
  return r(', mà mắt cũng hơi díu.', ', getting a bit drowsy too.')
}

function stripEndPunct(text: string): string {
  return text.replace(/[.!?…]+$/, '')
}

function combineReason(base: FeelingReason, extra: FeelingReason): FeelingReason {
  const joinOne = (a: string, b: string): string => {
    const joined = stripEndPunct(a) + b
    if (joined.length <= MAX_REASON_LEN) return joined
    return a.length <= MAX_REASON_LEN ? a : a.slice(0, MAX_REASON_LEN - 1) + '…'
  }
  return {
    vi: joinOne(base.vi, extra.vi),
    en: joinOne(base.en, extra.en),
  }
}

/** Events whose plain line speaks of a hurt, of sleep, or of nothing in particular. Every other plain line is a glad one. */
const HURT_LINES: ReadonlySet<FeelingEvent> = new Set<FeelingEvent>([
  'poke_spam', 'feedback_neg', 'suggestion_dismiss', 'room_exit', 'ignored', 'say_insult', 'say_goodbye',
])
const SLEEPY_LINES: ReadonlySet<FeelingEvent> = new Set<FeelingEvent>(['rest'])
const NEUTRAL_LINES: ReadonlySet<FeelingEvent> = new Set<FeelingEvent>([
  'hover', 'command_err', 'camera_stop', 'workspace_close', 'mischief_zap',
])

/** Whether an event's plain line can be said by a PIP that feels `top`: no "that makes me happy" from a sulking one. */
function plainLineFits(event: FeelingEvent, top: Pip3DEmotionId): boolean {
  if (NEUTRAL_LINES.has(event)) return true
  if (top === 'sleepy') return SLEEPY_LINES.has(event)
  if (top === 'sad' || top === 'sulky') return HURT_LINES.has(event)
  return !HURT_LINES.has(event) && !SLEEPY_LINES.has(event)
}

function fallbackReason(feelings: Feelings, context: FeelingContext): FeelingReason {
  if (context.asleep) {
    return r('Tui đang ngủ nạp pin, khò khò…', 'Recharging with a cozy nap, zzz…')
  }
  if (feelings.top === 'sad') {
    return r('Tự dưng thấy hơi trống vắng xíu bạn ơi.', 'Feeling a tiny bit blue for no big reason.')
  }
  if (feelings.top === 'sulky') {
    return r('Tui đang hơi dỗi nhẹ, bạn dỗ tui đi.', 'Still a tiny bit grumpy, come cheer me up.')
  }
  if (context.energy < 0.2) {
    return r('Pin cạn tới đáy rồi, tui buồn ngủ díp mắt.', 'Battery is nearly empty, eyes drooping.')
  }
  if (context.energy < 0.35 || (feelings.top === 'sleepy' && context.energy < 0.45)) {
    return r('Pin hơi yếu rồi, tui thấy hơi buồn ngủ.', 'Battery is running low, feeling sleepy.')
  }
  const hour = Number.isFinite(context.hour) ? ((context.hour % 24) + 24) % 24 : 12
  if (hour >= 23 || hour < 5) {
    if (feelings.top === 'sleepy') {
      return r('Khuya rồi, mắt tui bắt đầu díu lại nè.', 'It is super late, getting pretty sleepy.')
    }
    return r('Khuya rồi mà bạn còn thức, tui ngồi canh.', 'Up late tonight? I will keep you company.')
  }
  switch (feelings.top) {
    case 'happy':
      return r('Tui đang thoải mái lắm, chơi với bạn nha!', 'Feeling cozy and happy, ready to hang out!')
    case 'excited':
      return r('Tui đang tràn năng lượng, chơi gì vui đi!', 'Buzzing with energy, let us do something fun!')
    case 'shy':
      return r('Tự nhiên hơi ngại ngại, đừng nhìn kỹ quá.', 'Feeling a bit shy, do not stare too closely!')
    case 'sleepy':
      return r('Hơi ngáp ngắn ngáp dài, muốn chợp mắt xíu.', 'Yawning a bit, could go for a quick snooze.')
  }
}

/** How a game with the visitor ended. To the network it is all play; PIP knows better what it was. */
export type GameEnd = 'pip_won' | 'you_won'

const GAME_REASONS: Record<GameEnd, EventLines> = {
  pip_won: {
    fresh: r('Mới thắng bạn một trò, tui đang lên mặt nè!', 'Just beat you at a game, and I am gloating!'),
    aged: r('Lúc nãy thắng bạn nên giờ vẫn còn vênh.', 'Still smug from beating you a while ago.'),
    byEmotion: {
      happy: pair(
        r('Chơi với bạn vui ghê, mà thắng nữa chứ!', 'That game was fun, and I won it too!'),
        r('Lúc nãy chơi chung vui quá, tui còn cười.', 'Still smiling from our game a while ago.'),
      ),
    },
  },
  you_won: {
    fresh: r('Thua bạn rồi, mà vui quá nên muốn gỡ!', 'You beat me, and I want a rematch!'),
    aged: r('Lúc nãy thua bạn, giờ vẫn ngứa nghề muốn gỡ.', 'Still itching for a rematch from a while ago.'),
    byEmotion: {
      happy: pair(
        r('Thua mà vẫn vui, tại chơi với bạn đó!', 'I lost and still had fun, thanks to you!'),
        r('Lúc nãy chơi chung vui quá, tui còn cười.', 'Still smiling from our game a while ago.'),
      ),
    },
  },
}

/**
 * Turns the emotion network's output and leave-one-out attribution (`because()`) into a
 * short, playful bilingual reason (<= 90 chars each) in PIP's voice.
 */
export function reasonFor(
  feelings: Feelings,
  because: FeelingAttribution | null,
  context: FeelingContext,
  lastGame: GameEnd | null = null,
): FeelingReason {
  const showSecond =
    !context.asleep &&
    feelings.second !== feelings.top &&
    (feelings.p[feelings.second] ?? 0) >= SECOND_FEELING_THRESHOLD

  if (!because || !(EVENT_REASONS[because.event].byEmotion?.[feelings.top] || plainLineFits(because.event, feelings.top))) {
    const base = fallbackReason(feelings, context)
    return showSecond ? combineReason(base, secondClause(feelings.top, feelings.second)) : base
  }

  const aged = because.ageSec > AGED_THRESHOLD_SEC

  // Special natural phrasing for the classic "still sulky, softened by sorry" blend.
  if (because.event === 'say_sorry' && feelings.top === 'sulky' && showSecond && feelings.second === 'happy') {
    return aged
      ? r('Lúc nãy còn hơi dỗi, được xin lỗi nên nguôi rồi.', 'Sulked a while ago, your sorry warmed me up.')
      : r('Vẫn còn hơi dỗi, nhưng được xin lỗi nên nguôi rồi.', 'Still a bit sulky, though your sorry warmed me up.')
  }

  const entry = lastGame && because.event === 'prop_play' ? GAME_REASONS[lastGame] : EVENT_REASONS[because.event]
  const variant = entry.byEmotion?.[feelings.top] ?? entry
  const base = aged ? variant.aged : variant.fresh

  return showSecond ? combineReason(base, secondClause(feelings.top, feelings.second)) : base
}
