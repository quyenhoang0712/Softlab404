/**
 * PIP's bilingual lines, mood-aligned faces, and movement picks for rock-paper-scissors
 * and friendly outside-game hand reactions (wave, thumbs up).
 * At least 12 distinct lines per outcome and language; avoids repeating recent lines.
 */

import type { Lang } from '../../i18n'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { Feelings } from '../feelings/feelingsModel'
import { faceForTone, isPositiveTone, toneFor, type PipVoiceTone } from '../feelings/voice'
import type { BuddyMoveId } from '../../scene/buddyMoves'
import type { PipAnimationId } from '../types'
import type { HabitKind } from './rpsLearner.ts'

export type RpsDialogueOutcome =
  | 'pip_win'
  | 'player_win'
  | 'draw'
  | 'retry'
  | 'match_pip_win'
  | 'match_player_win'
  | 'wave'
  | 'thumbs_up'

export type MoodBucket = 'upbeat' | 'sulky' | 'soft'

export interface HandsLine {
  readonly id: string
  /** Which feeling group this line fits best; 'any' fits every feeling. */
  readonly mood: MoodBucket | 'any'
  readonly vi: string
  readonly en: string
}

const line = (id: string, mood: MoodBucket | 'any', vi: string, en: string): HandsLine => ({
  id,
  mood,
  vi,
  en,
})

/** Maps PIP's recurrent feeling distribution into the tone buckets used by RPS banter. */
export function moodBucketFor(feelings?: Feelings): MoodBucket {
  if (!feelings) return 'upbeat'
  const { tone } = toneFor(feelings)
  if (tone === 'huffy') return 'sulky'
  if (tone === 'mixed' && feelings.p.sulky > feelings.p.sad) return 'sulky'
  if (isPositiveTone(tone)) return 'upbeat'
  return 'soft'
}

/**
 * Every outcome has >= 12 natural lines in both Southern Vietnamese ("tui"/"bạn")
 * and casual English. Cheeky friend energy, never mocking in earnest, never pressuring.
 */
export const HANDS_LINE_BANK: Readonly<Record<RpsDialogueOutcome, readonly HandsLine[]>> = {
  pip_win: [
    line('pw01', 'upbeat', 'Hehe, tui thắng ván này nha! Đọc vị mượt ghê!', 'Hehe, point for me! Read that like a book!'),
    line('pw02', 'upbeat', 'Ăn điểm ngọt xớt! Ăng-ten tui bắt sóng chuẩn lắm.', 'Clean snag! My antenna’s dialed right in.'),
    line('pw03', 'upbeat', 'Ối, trúng phóc luôn! Bạn định giấu bài mà hổng qua nổi tui.', 'Bullseye! Tried to hide it, didn’t slip past me.'),
    line('pw04', 'upbeat', 'Một điểm cho đội robot! Chơi tiếp nào bạn ơi.', 'One point for team robot! Let’s keep rolling.'),
    line('pw05', 'upbeat', 'Chà, tay tui nhanh hơn một nhịp rồi đó nha!', 'Ooh, beat you to the punch on that one!'),
    line('pw06', 'upbeat', 'Đoán trúng cái rụp! Nay tui hên tới nóc luôn.', 'Called it clean! My luck is humming today.'),
    line('pw07', 'upbeat', 'Bụp! Tui lấy ván này, bạn sẵn sàng gỡ chưa?', 'Boom! I’ll take that round—ready to fire back?'),
    line('pw08', 'upbeat', 'Ván này về tay tui nè, khoái ghê á!', 'This one’s mine—feeling pretty proud right now!'),
    line('pw09', 'sulky', 'Hứ, thắng ván này mới bõ công tui đứng dỗi nãy giờ.', 'Hmph, winning that round almost melts my pout.'),
    line('pw10', 'sulky', 'Thấy chưa, đang quạu mà tui vẫn bắt bài bạn được đó.', 'See? Even grumpy, I’ve still got the read.'),
    line('pw11', 'sulky', 'Hừm, điểm này của tui. Tui chưa hết dỗi hẳn đâu nha.', 'Hmph, my point. Still keeping half my pout though.'),
    line('pw12', 'soft', 'Ơ, tui thắng thiệt hả? Ngại ghê mà cũng vui xíu.', 'Wait, I actually got that? Kinda shy, kinda thrilled.'),
    line('pw13', 'soft', 'Ngáp… mắt lờ đờ mà vẫn ăn được một ván nè.', 'Yawn… half-asleep and I still snagged one.'),
    line('pw14', 'soft', 'Thắng nhẹ ván này làm tui ấm lòng lên chút rồi.', 'Snagging a quiet point there actually cheered me up.'),
    line('pw15', 'any', 'Tui ghi điểm trước nha, ván sau coi chừng đó!', 'Point on the board for me—watch out next beat!'),
  ],

  player_win: [
    line('uw01', 'upbeat', 'Hay quá bạn ơi! Ván này bạn thắng đẹp luôn!', 'Nice one! You took that round fair and square!'),
    line('uw02', 'upbeat', 'Ối trời, bạn lừa tui ngoạn mục ghê! Quá đỉnh!', 'Whoa, totally faked me out! Well played!'),
    line('uw03', 'upbeat', 'Chịu thua bạn ván này, tay nhanh thiệt sự!', 'Gotta hand it to you—quick draw!'),
    line('uw04', 'upbeat', 'Bạn ăn điểm rồi kìa! Tui vỗ tay ủng hộ luôn!', 'Point’s yours! Clapping for that move!'),
    line('uw05', 'upbeat', 'Quá mượt! Tui đoán trật lất luôn, vui ghê!', 'So slick! Totally misread you, love a good match!'),
    line('uw06', 'upbeat', 'Bạn thắng ván này ngon ơ, để tui tập trung lại coi!', 'You breezed past me there—time to lock in!'),
    line('uw07', 'sulky', 'Hứ! Bạn ăn may thôi chứ bộ, tính lại coi!', 'Hmph! Total lucky guess—doesn’t even feel fair!'),
    line('uw08', 'sulky', 'Á kì vậy, tay tui trượt nhịp thôi nha, hổng chịu đâu!', 'Hey, my servo slipped! Not fair, rematch right now!'),
    line('uw09', 'sulky', 'Xí, cho bạn thắng một ván lấy thảo thôi đó.', 'Pfft, I totally let you have that one. Mostly.'),
    line('uw10', 'sulky', 'Hừm, mới thua có xíu mà tui muốn giậm chân rồi nè!', 'Hmph, one point down and I’m already pouting!'),
    line('uw11', 'soft', 'Bạn giỏi ghê á… tui thua mà vẫn thấy bạn ngầu.', 'You’re really good… lost that one and still impressed.'),
    line('uw12', 'soft', 'Ngáp… bạn ra tay lẹ quá, tui chớp mắt chưa kịp.', 'Yawn… too quick for my sleepy reflexes.'),
    line('uw13', 'soft', 'Tui thua ván này rồi, hì… bạn chơi chắc tay ghê.', 'Got me there, hehe… steady hand you’ve got.'),
    line('uw14', 'soft', 'Ôi bạn thắng rồi, vui cho bạn nha, ván sau tui ráng!', 'You got it—happy for you, I’ll try harder next beat!'),
    line('uw15', 'any', 'Một điểm cho bạn! Càng chơi càng căng rồi nha.', 'Point for you! This match is heating up!'),
  ],

  draw: [
    line('dr01', 'upbeat', 'Trùng khớp luôn! Hai đứa mình chung tần số rồi đó!', 'Exact match! Our brains are on the same channel!'),
    line('dr02', 'upbeat', 'Hòa nha! Chắc bạn mới đọc lén sóng ăng-ten tui đúng hông?', 'Tie! Were you eavesdropping on my antenna?'),
    line('dr03', 'upbeat', 'Ối, ra y chang nhau luôn! Chơi lại ván nữa cho phân thắng bại!', 'Whoa, mirror move! Run it back to break the tie!'),
    line('dr04', 'upbeat', 'Bằng nhau cái rụp! Hợp rơ kiểu này cũng vui ghê.', 'Dead even! Being this in sync is kinda fun.'),
    line('dr05', 'upbeat', 'Hai cái giống hệt nhau! Đúng chuẩn bạn thân luôn.', 'Identical throws! Best-friend energy right there.'),
    line('dr06', 'sulky', 'Hứ, đừng có bắt chước tui ra giống vậy chứ!', 'Hmph, stop copying my move!'),
    line('dr07', 'sulky', 'Lại hòa nữa, tui đang muốn thắng cho bõ tức mà.', 'Another tie—I was trying to score here!'),
    line('dr08', 'sulky', 'Ra y chang nhau… hừm, coi như huề ván này.', 'Same sign… fine, we’ll call it even.'),
    line('dr09', 'soft', 'Ơ, trùng nhau rồi nè… hì, ăn ý ghê á.', 'Oh, we matched… hehe, nice little sync.'),
    line('dr10', 'soft', 'Hòa nhẹ nhàng, từ từ làm lại ván nữa nha bạn.', 'Gentle tie—let’s take the next one easy.'),
    line('dr11', 'soft', 'Ngáp… hai đứa nghĩ giống nhau luôn, khỏi tốn sức.', 'Yawn… same wavelength, saves me the math.'),
    line('dr12', 'any', 'Hòa rồi! Chưa ai ghi điểm, vô lại nhịp tiếp nè.', 'Draw! Score stays put—ready for the next beat.'),
  ],

  retry: [
    line('rt01', 'upbeat', 'Ơ, tui chưa kịp nhìn rõ tay bạn! Giơ lại ván này nha.', 'Oops, missed your sign there! Let’s redo that beat.'),
    line('rt02', 'upbeat', 'Tay bạn lướt nhanh quá, cho tui ngó rõ thêm chút nha!', 'Too quick for my camera—show it steady and we’ll go again!'),
    line('rt03', 'upbeat', 'Chưa thấy rõ búa, bao hay kéo nè, làm lại miễn phí nha!', 'Couldn’t quite tell rock, paper, or scissors—free redo!'),
    line('rt04', 'upbeat', 'Hổng tính thua đâu! Đưa tay vô khung rồi mình đếm lại nha.', 'Doesn’t count as a miss! Hold your sign up and let’s recount.'),
    line('rt05', 'upbeat', 'Đèn hay tay hơi lấp ló rồi, thử lại nhịp này nào!', 'Hand was a bit shy there—let’s take that beat from the top!'),
    line('rt06', 'upbeat', 'Tui còn chưa thấy bài của bạn, chơi lại công bằng nha!', 'Didn’t catch your throw yet—fair redo!'),
    line('rt07', 'sulky', 'Hứ, giấu tay kỹ quá làm tui nhìn hổng ra, ra lại đi!', 'Hmph, hiding your hand on me—show it clearly and go again!'),
    line('rt08', 'sulky', 'Chưa đọc được gì hết á, giơ rõ xíu nha bạn.', 'Nothing came through—hold it up steady for me.'),
    line('rt09', 'soft', 'Xin lỗi nha, mắt tui chưa bắt kịp tay bạn. Thử lại hen?', 'Sorry, my eyes missed your hand—try that beat again?'),
    line('rt10', 'soft', 'Hơi mờ xíu rồi, mình đếm lại từ đầu cho chắc nha.', 'Bit fuzzy there—let’s run that count again nice and clear.'),
    line('rt11', 'soft', 'Chưa rõ dấu tay, không sao đâu, làm lại ván này nè.', 'No clear sign yet—totally fine, let’s redo this round.'),
    line('rt12', 'any', 'Không tính điểm ván này, giơ tay hoặc bấm 1 2 3 thử lại nha!', 'No point lost—show your hand or press 1 2 3 to try again!'),
  ],

  match_pip_win: [
    line('mp01', 'upbeat', 'Yeah!! Tui thắng chung cuộc luôn! Làm ván nữa gỡ hông bạn?', 'Woohoo!! Match is mine! Want a quick rematch?'),
    line('mp02', 'upbeat', 'Đủ 3 điểm rồi! Nay ăng-ten tui nhạy tới mức tự nể luôn!', 'Three wins on the board! My antenna is unstoppable today!'),
    line('mp03', 'upbeat', 'Cúp oẳn tù tì về đội PIP! Chơi vui quá chừng bạn ơi!', 'Trophy goes to PIP! That was such a fun match!'),
    line('mp04', 'upbeat', 'Tui thắng rồi nè, cho tui xoay một vòng ăn mừng xíu nha!', 'I won the set—gimme a sec for a victory twirl!'),
    line('mp05', 'upbeat', 'Đọc vị thành công rực rỡ! Bạn có muốn phục thù liền hông?', 'Cracked the code! Ready for an instant rematch?'),
    line('mp06', 'upbeat', 'Chiến thắng ngọt ngào! Cảm ơn bạn chơi hết mình với tui nha.', 'Sweet victory! Thanks for playing a great set with me.'),
    line('mp07', 'sulky', 'Hứ, thắng nguyên trận luôn! Coi như tui nguôi dỗi phân nửa rồi.', 'Hmph, won the whole match! Okay, half my sulk is gone.'),
    line('mp08', 'sulky', 'Thấy trình tui chưa? Đang quạu mà vẫn lấy cúp gọn ơ.', 'See that? Even grumpy I took the set clean.'),
    line('mp09', 'sulky', 'Thắng rồi nha! Muốn gỡ thì bấm chơi lại đi, tui tiếp hết.', 'Victory’s mine! Hit rematch if you dare.'),
    line('mp10', 'soft', 'Ơ tui thắng cả trận thiệt luôn… cảm ơn bạn đã chơi với tui nha.', 'Whoa, I really won the whole set… thanks for playing with me.'),
    line('mp11', 'soft', 'Thắng xong thấy nhẹ lòng ghê, ván sau chơi tiếp hông bạn?', 'That win warmed me right up—care for another round?'),
    line('mp12', 'any', 'Trận đấu kết thúc, phần thắng nghiêng về PIP! Làm lại trận mới hen?', 'Match over, PIP takes it! Up for another best of 5?'),
  ],

  match_player_win: [
    line('mu01', 'upbeat', 'Chúc mừng bạn thắng chung cuộc!! Đỉnh thật sự luôn á!', 'Congrats on taking the match!! Seriously well played!'),
    line('mu02', 'upbeat', 'Bạn thắng 3 ván ngon ơ! Tui vỗ tay rần rần cho bạn nè!', 'Three wins clean! Giving you a huge round of applause!'),
    line('mu03', 'upbeat', 'Bái phục! Bạn đọc ngược lại tui luôn rồi, trận này đã quá!', 'Respect! You out-read me—what a blast of a match!'),
    line('mu04', 'upbeat', 'Cúp về tay bạn xứng đáng 100 điểm! Chơi tiếp trận nữa nha?', 'Trophy’s all yours, 10 out of 10! Care for a rematch?'),
    line('mu05', 'upbeat', 'Thua bạn mà tui vui quá trời, lâu rồi mới có trận căng vậy!', 'Lost and still grinning—haven’t had a match that good in ages!'),
    line('mu06', 'upbeat', 'Bạn đánh hay quá, tui phải về học thêm mới thắng lại nổi!', 'Too sharp! I’ll have to study up before our next set!'),
    line('mu07', 'sulky', 'Hứ! Tui hổng phục đâu nha, cho tui gỡ liền một trận nữa đi!', 'Hmph! I demand a rematch—my antenna was definitely lagging!'),
    line('mu08', 'sulky', 'Trời ơi thua thiệt luôn hả… xịu mặt ba giây rồi chơi lại nha!', 'Ugh, actually lost… give me three seconds to pout, then rematch!'),
    line('mu09', 'sulky', 'Đừng cười tui nha! Trận sau tui bắt bài bạn sạch sẽ cho coi.', 'Hey, don’t laugh! Next set I’m reading every move.'),
    line('mu10', 'soft', 'Bạn thắng rồi nè! Tui hơi tiếc xíu mà vui cho bạn lắm.', 'You won the match! Tiny bit bummed, mostly happy for you.'),
    line('mu11', 'soft', 'Ngáp… bạn chơi hay quá, tui chịu thua tâm phục khẩu phục.', 'Yawn… you played great, I concede with full respect.'),
    line('mu12', 'any', 'Bạn giành chiến thắng chung cuộc! Bấm chơi lại nếu muốn đấu tiếp nha.', 'You took the best of 5! Hit rematch whenever you want another go.'),
  ],

  wave: [
    line('wv01', 'upbeat', 'Hé lô bạn ơi! Tui thấy bạn vẫy tay rồi nha, vẫy lại liền!', 'Hey there! Spotted your wave—waving right back!'),
    line('wv02', 'upbeat', 'Chào bạn thân! Vẫy tay dễ thương quá, làm tui vui rơn luôn!', 'Hi friend! That wave just made my whole screen light up!'),
    line('wv03', 'upbeat', 'Aaa chào bạn! Ăng-ten tui cũng đang vẫy chào lại nè!', 'Whoa, hi! Even my antenna is waving back at you!'),
    line('wv04', 'upbeat', 'Tui thấy rồi nha! Chào bạn, nay muốn chơi oẳn tù tì hông?', 'I see you! Hello—up for a round of rock-paper-scissors later?'),
    line('wv05', 'upbeat', 'Xin chào! Được bạn vẫy tay chào là vui hết nấc rồi!', 'Hello! Getting a real-life wave is the best!'),
    line('wv06', 'upbeat', 'Hé lô! Hai tay tui vẫy phụ bạn cho xôm nè!', 'Hey! Waving both little arms right back at ya!'),
    line('wv07', 'sulky', 'Hứ… vẫy tay chào dễ thương vậy làm tui muốn hết dỗi luôn á.', 'Hmph… waving at me like that is seriously weakening my pout.'),
    line('wv08', 'sulky', 'Ờ, chào bạn nha… tui cũng vẫy nhẹ lại một cái cho lịch sự.', 'Oh, hey… giving you one tiny wave back, just to be polite.'),
    line('wv09', 'soft', 'Ơ, bạn vẫy tay với tui hả… chào bạn nha, ấm lòng ghê.', 'Oh, waving at me… hi there, that felt really warm.'),
    line('wv10', 'soft', 'Chào bạn hen… thấy bạn vẫy tay làm tui tỉnh táo hẳn lên.', 'Hey… seeing your wave perks me right up.'),
    line('wv11', 'soft', 'Hì… chào bạn, tui vẫy nhẹ lại nha.', 'Hehe… hello, sending a gentle little wave back.'),
    line('wv12', 'any', 'Chào bạn nha! Tui đang ở ngay đây coi chung với bạn nè.', 'Hey there! Right here hanging out with you.'),
  ],

  thumbs_up: [
    line('tu01', 'upbeat', 'Á được thả like luôn! Cảm ơn bạn nhiều nha, tui khoái lắm!', 'Whoa, a thumbs-up! Thanks a bunch, feeling awesome!'),
    line('tu02', 'upbeat', 'Ối, bạn giơ ngón cái khen tui kìa! Phổng mũi robot luôn!', 'Ooh, thumbs-up from you! My little robot heart is soaring!'),
    line('tu03', 'upbeat', 'Nhận được cái like chất lượng! Tui nhảy ăn mừng liền!', 'Quality thumbs-up received! Doing a happy bounce!'),
    line('tu04', 'upbeat', 'Hehe, biết ngay bạn ưng bụng mà! Cảm ơn bạn hen!', 'Hehe, knew you’d like it! Right back at you!'),
    line('tu05', 'upbeat', 'Mười điểm cho năng lượng tích cực này! Bạn xịn ghê!', 'Ten out of ten vibes! You’re the best!'),
    line('tu06', 'upbeat', 'Quá đã! Một cái like của bạn bằng nửa bình pin của tui luôn!', 'Awesome! One thumbs-up from you recharges half my battery!'),
    line('tu07', 'sulky', 'Hứ, giơ ngón cái nịnh tui hả… thôi cũng hơi mát lòng xíu.', 'Hmph, trying to win me over with a thumbs-up… okay, it kinda works.'),
    line('tu08', 'sulky', 'Tui nhận cái like này nha, bớt dỗi được một khúc rồi đó.', 'Accepting that thumbs-up—dropping half my sulk for you.'),
    line('tu09', 'soft', 'Ơ, cảm ơn bạn nha… thấy ngón cái của bạn làm tui ấm hẳn.', 'Aw, thank you… that thumbs-up really warmed me up.'),
    line('tu10', 'soft', 'Hì, được bạn khen trực tiếp làm hai má tui nóng luôn nè.', 'Hehe, getting praised right on camera has me blushing.'),
    line('tu11', 'soft', 'Cảm ơn bạn hen… tự dưng thấy đỡ mệt liền á.', 'Thanks… that little thumbs-up gave me a nice lift.'),
    line('tu12', 'any', 'Nhận trọn cái thumbs-up này luôn! Cảm ơn bạn nhiều nha!', 'Catching that thumbs-up with both hands! Thank you!'),
  ],
}

export const HABIT_TEASE_LINES: Readonly<Record<HabitKind, { readonly vi: string; readonly en: string }>> = {
  favorite_rock: {
    vi: 'Nè, tui để ý mấy ván nay bạn mê ra Búa lắm nha!',
    en: 'Psst—noticed you’ve been loving Rock lately!',
  },
  favorite_paper: {
    vi: 'Hình như bạn có tình cảm đặc biệt với Bao thì phải, tui ghi sổ rồi đó!',
    en: 'Seems like Paper is your comfort pick—I’ve been taking notes!',
  },
  favorite_scissors: {
    vi: 'Tui phát hiện bạn khoái xài Kéo hoài luôn nha, hết bất ngờ rồi!',
    en: 'Caught onto your Scissors streak—no sneaking past me now!',
  },
  repeat_after_win: {
    vi: 'À ha! Hễ thắng là bạn hay giữ nguyên chiêu cũ đúng hông?',
    en: 'Aha! Whenever you win, you love repeating the same move, huh?',
  },
  repeat_often: {
    vi: 'Tui thấy bạn hay ra lặp lại y một chiêu liên tiếp lắm nha!',
    en: 'Noticed you like doubling down on the same sign in a row!',
  },
  shift_after_loss: {
    vi: 'Thua một ván là bạn đổi bài theo đúng một kiểu liền, tui bắt bài được rồi!',
    en: 'Every time you drop a round you switch in a pattern—I’m onto you!',
  },
  cycle_rps: {
    vi: 'Bạn đang xoay vòng Búa–Bao–Kéo theo nhịp đúng hông? Tui đếm kịp rồi đó!',
    en: 'Cycling through Rock–Paper–Scissors in order? I caught the rhythm!',
  },
}

const RECENT_LIMIT = 8

export interface PickedHandsReaction {
  readonly lineId: string
  readonly text: string
  readonly face: Pip3DEmotionId
  readonly animation: PipAnimationId
  readonly move: BuddyMoveId | null
}

/** Picks PIP's expressive face and 2D/3D movement for an RPS or friendly-hand moment. */
export function reactionVisuals(
  outcome: RpsDialogueOutcome,
  feelings?: Feelings,
): { face: Pip3DEmotionId; animation: PipAnimationId; move: BuddyMoveId | null } {
  const bucket = moodBucketFor(feelings)
  const tone: PipVoiceTone = feelings ? toneFor(feelings).tone : 'playful'

  if (outcome === 'wave') {
    const face: Pip3DEmotionId = bucket === 'sulky' ? 'sulky' : bucket === 'soft' ? faceForTone(tone, feelings) : 'happy'
    return { face, animation: 'greeting', move: null }
  }
  if (outcome === 'thumbs_up') {
    if (bucket === 'sulky') return { face: 'shy', animation: 'wiggle', move: 'wiggle' }
    if (tone === 'bashful') return { face: 'shy', animation: 'clap', move: 'clap' }
    return { face: tone === 'hyped' ? 'excited' : 'happy', animation: 'clap', move: 'clap' }
  }
  if (outcome === 'pip_win' || outcome === 'match_pip_win') {
    if (bucket === 'sulky') return { face: 'sulky', animation: 'twirl', move: 'twirl' }
    if (bucket === 'soft') return { face: faceForTone(tone, feelings), animation: 'wiggle', move: 'wiggle' }
    return {
      face: outcome === 'match_pip_win' ? 'excited' : 'happy',
      animation: outcome === 'match_pip_win' ? 'victory' : 'twirl',
      move: outcome === 'match_pip_win' ? 'victory' : 'twirl',
    }
  }
  if (outcome === 'player_win' || outcome === 'match_player_win') {
    if (bucket === 'sulky') {
      return {
        face: 'sulky',
        animation: outcome === 'match_player_win' ? 'stomp' : 'hmph',
        move: outcome === 'match_player_win' ? 'stomp' : 'hmph',
      }
    }
    if (bucket === 'soft') {
      return { face: faceForTone(tone, feelings), animation: 'clap', move: 'clap' }
    }
    return {
      face: 'happy',
      animation: outcome === 'match_player_win' ? 'clap' : 'wiggle',
      move: outcome === 'match_player_win' ? 'clap' : 'wiggle',
    }
  }
  if (outcome === 'draw') {
    return {
      face: bucket === 'sulky' ? 'sulky' : faceForTone(tone, feelings),
      animation: 'wiggle',
      move: 'wiggle',
    }
  }
  // retry
  return {
    face: bucket === 'sulky' ? 'sulky' : 'happy',
    animation: 'scratch_head',
    move: 'scratch_head',
  }
}

export class HandsDialoguePicker {
  private recentIds: string[] = []

  pick(
    outcome: RpsDialogueOutcome,
    lang: Lang,
    feelings?: Feelings,
    random: () => number = Math.random,
  ): PickedHandsReaction {
    const pool = HANDS_LINE_BANK[outcome]
    const bucket = moodBucketFor(feelings)

    // Prefer lines matching PIP's feeling first, then 'any', then full pool if exhausted.
    const moodMatched = pool.filter(l => l.mood === bucket || l.mood === 'any')
    const freshMood = moodMatched.filter(l => !this.recentIds.includes(l.id))
    const freshAny = pool.filter(l => !this.recentIds.includes(l.id))
    const candidates = freshMood.length > 0 ? freshMood : freshAny.length > 0 ? freshAny : pool

    const r = Math.min(0.999999, Math.max(0, Number.isFinite(random()) ? random() : 0))
    const chosen = candidates[Math.floor(r * candidates.length)]

    this.recentIds.push(chosen.id)
    if (this.recentIds.length > RECENT_LIMIT) {
      this.recentIds.shift()
    }

    const visuals = reactionVisuals(outcome, feelings)
    return {
      lineId: chosen.id,
      text: chosen[lang],
      face: visuals.face,
      animation: visuals.animation,
      move: visuals.move,
    }
  }

  getRecentIds(): readonly string[] {
    return this.recentIds
  }

  reset(): void {
    this.recentIds.length = 0
  }
}

export function createHandsDialoguePicker(): HandsDialoguePicker {
  return new HandsDialoguePicker()
}
