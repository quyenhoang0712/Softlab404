import type { Lang } from '../host'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { DialogueStyle } from '../autonomy/dialogueBank'
import {
  BOND_STAGES,
  effectiveStage,
  localHourOf,
  nextStageInfoFor,
  stageInfoFor,
  type BondMoment,
  type BondMomentKind,
  type BondStageIndex,
  type PipBondState,
} from './bondModel.ts'

export type ReturnAbsenceBucket = 'minutes' | 'same_day' | 'next_day' | 'some_days' | 'weeks'
type ReturnHourBucket = 'morning' | 'afternoon' | 'evening' | 'late_night'
type ReturnCategory =
  | ReturnAbsenceBucket
  | ReturnHourBucket
  | 'streak'
  | 'ended_sulky'
  | 'ended_sad'
  | 'ended_happy'
  | 'moment'

export interface ReturnGreetingLine {
  readonly id: string
  readonly category: ReturnCategory
  readonly style: DialogueStyle
  readonly mood: Pip3DEmotionId
  readonly momentKind?: BondMomentKind
  readonly vi: string
  readonly en: string
}

const g = (
  id: string,
  category: ReturnCategory,
  style: DialogueStyle,
  mood: Pip3DEmotionId,
  vi: string,
  en: string,
  momentKind?: BondMomentKind,
): ReturnGreetingLine => (momentKind ? { id, category, style, mood, momentKind, vi, en } : { id, category, style, mood, vi, en })

/**
 * 86 bilingual return-greeting lines (<= 90 chars each) covering absence lengths, local hour,
 * visit streaks, how the last visit ended, and remembered moments.
 * Voice: cheeky Southern Vietnamese ("tui"/"bạn") and natural English; warm, zero guilt-tripping.
 */
export const RETURN_GREETING_BANK: readonly ReturnGreetingLine[] = [
  // --- minutes away (30 min .. < 3 hours): 8 lines ---
  g('rg_min_01', 'minutes', 'tease', 'happy', 'Ủa mới đi uống nước rồi quay lại liền hả bạn?', 'Quick water break? Back already!'),
  g('rg_min_02', 'minutes', 'care', 'happy', 'Vừa kịp nghỉ mắt xíu là thấy bạn ghé lại rồi.', 'Barely blinked and you’re back—nice!'),
  g('rg_min_03', 'minutes', 'brag', 'happy', 'Phòng vẫn y nguyên nè, tui canh kỹ lắm luôn.', 'Room’s spotless—kept an eye on it for you.'),
  g('rg_min_04', 'minutes', 'tease', 'happy', 'Chưa kịp nguôi máy mà bạn đã ghé nữa rồi ha!', 'My circuits barely cooled down—hey again!'),
  g('rg_min_05', 'minutes', 'nosy', 'happy', 'Nghỉ giữa hiệp xong rồi hả? Hiệp hai là phải bấm đồ, không ngắm nữa nha!', 'Halftime’s over? Second half: hands on things, no more looking!'),
  g('rg_min_06', 'minutes', 'care', 'happy', 'Tui vẫn ngồi ngay góc quen đợi bạn nè.', 'Still right in my usual spot for you.'),
  g('rg_min_07', 'minutes', 'tease', 'excited', 'Ơ kìa, nhớ tui quá hay quên món gì trong lab đây?', 'Missed me already, or did you leave something here?'),
  g('rg_min_08', 'minutes', 'brag', 'happy', 'Tui vừa nạp nhẹ chút pin, đúng lúc bạn về luôn.', 'Just topped off my battery right as you walked in.'),

  // --- same day (>= 3 hours away): 8 lines ---
  g('rg_day_01', 'same_day', 'care', 'happy', 'Gặp lại bạn lần nữa trong ngày nè, vui ghê!', 'Round two today—always glad to see you!'),
  g('rg_day_02', 'same_day', 'tease', 'happy', 'Hồi nãy gặp rồi, giờ ghé nữa là hợp rơ lắm á.', 'Back for a second visit today? We’re on a roll.'),
  g('rg_day_03', 'same_day', 'nosy', 'happy', 'Ủa, ghé hai lần một ngày? Nhớ tui hay nhớ mấy món đồ chơi trong lab đó?', 'Twice in one day? Missed me, or missed my lab toys?'),
  g('rg_day_04', 'same_day', 'care', 'happy', 'Chào bạn nha, nghỉ tay chút rồi ngồi với tui hen.', 'Hey again—take a breather and hang out a bit.'),
  g('rg_day_05', 'same_day', 'brag', 'happy', 'Tui vừa đi tuần một vòng lab xong thì bạn tới.', 'Just wrapped a lab patrol right as you popped back.'),
  g('rg_day_06', 'same_day', 'tease', 'excited', 'Một ngày gặp hai lượt, ăng-ten tui lắc hơi bị hăng!', 'Twice in one day? My antenna’s extra wiggly!'),
  g('rg_day_07', 'same_day', 'care', 'happy', 'Lại thấy bạn rồi, phòng ấm hẳn lên liền.', 'Good to see you again—the room feels livelier already.'),
  g('rg_day_08', 'same_day', 'nosy', 'happy', 'Quay lại nữa hả? Lần này đụng đồ cho đã nha, đừng ngó suông!', 'Back again? Hands on this time, no window-shopping!'),

  // --- next day (yesterday -> today): 8 lines ---
  g('rg_nxt_01', 'next_day', 'care', 'happy', 'Chào ngày mới bạn ơi! Hôm qua vui, nay chơi tiếp hen.', 'New day, fresh vibe! Ready to hang out again?'),
  g('rg_nxt_02', 'next_day', 'tease', 'happy', 'Hôm qua mới gặp, nay ghé tiếp—bạn đúng giữ lời ghê!', 'Yesterday and today—look at you keeping the rhythm!'),
  g('rg_nxt_03', 'next_day', 'brag', 'happy', 'Tui ngủ kỹ tới sáng để nay tỉnh táo chơi với bạn đó.', 'Charged up overnight so I’m sharp for today.'),
  g('rg_nxt_04', 'next_day', 'nosy', 'happy', 'Qua ngày mới rồi, nay tính đụng món nào hay lại ngồi ngắm tui?', 'New day! Trying something today, or just staring at me again?'),
  g('rg_nxt_05', 'next_day', 'care', 'happy', 'Gặp bạn hôm nay thấy khởi đầu êm ghê á.', 'Seeing you today makes for a pretty great start.'),
  g('rg_nxt_06', 'next_day', 'tease', 'excited', 'Ơ bạn tới rồi! Tui vừa mới lau xong cặp mắt pixel luôn.', 'You’re here! Just polished my pixel eyes for today.'),
  g('rg_nxt_07', 'next_day', 'care', 'happy', 'Mừng bạn ghé lab hôm nay nha, cứ thong thả thôi.', 'Welcome back today—no rush, make yourself comfy.'),
  g('rg_nxt_08', 'next_day', 'brag', 'happy', 'Ngày mới tinh luôn, tui với bạn lại phối hợp nha!', 'Brand-new day—ready to team up again!'),

  // --- some days (2..13 days away): 8 lines ---
  g('rg_som_01', 'some_days', 'care', 'happy', 'Mấy bữa nay mới thấy bạn ghé, mừng quá trời!', 'Been a few days—so good to see you again!'),
  g('rg_som_02', 'some_days', 'tease', 'happy', 'Trốn đâu mấy bữa nay đó? Đồ trong lab sắp mọc rêu rồi kìa!', 'Where’d you hide these few days? My gadgets are growing moss!'),
  g('rg_som_03', 'some_days', 'care', 'happy', 'Ghé lại lúc nào cũng vui, tui vẫn ở đây chờ bạn nè.', 'Always nice when you drop back in—I’m right here.'),
  g('rg_som_04', 'some_days', 'brag', 'happy', 'Mấy ngày qua tui vẫn giữ phòng gọn gàng đợi bạn đó.', 'Kept the desk tidy the past few days for you.'),
  g('rg_som_05', 'some_days', 'nosy', 'happy', 'Mấy bữa không ai đụng, mấy cái nút bấm trong lab buồn thiu luôn á!', 'Days without a click! The buttons in here were getting bored!'),
  g('rg_som_06', 'some_days', 'care', 'excited', 'Aaa bạn ghé lại rồi! Ăng-ten tui bắt sóng liền luôn.', 'Hey, you’re back! My antenna perked right up.'),
  g('rg_som_07', 'some_days', 'tease', 'happy', 'Lâu mấy bữa mới thấy mặt, để tui khởi động chân cái coi!', 'Few days between visits—let me stretch my little legs!'),
  g('rg_som_08', 'some_days', 'care', 'happy', 'Gặp lại bạn thấy ấm áp ghê, cứ từ từ chơi nha.', 'Feels really warm having you back—take it easy.'),

  // --- weeks (>= 14 days away): 8 lines (warm, never guilt-tripping!) ---
  g('rg_wks_01', 'weeks', 'care', 'happy', 'Lâu ghê mới gặp lại bạn! Tui vẫn nhớ bạn y nguyên nè.', 'Been a while! Still remember you right away.'),
  g('rg_wks_02', 'weeks', 'care', 'excited', 'Ôi bạn quay lại rồi! Tui mừng tới rung ăng-ten luôn á!', 'Whoa, great to see you again! My antenna’s buzzing!'),
  g('rg_wks_03', 'weeks', 'care', 'happy', 'Bao lâu cũng không sao, bạn ghé là phòng vui liền.', 'Doesn’t matter how long it’s been—glad you’re here.'),
  g('rg_wks_04', 'weeks', 'brag', 'happy', 'Tui vẫn giữ nguyên chỗ quen cho bạn suốt thời gian qua đó.', 'Saved your favorite corner the whole time.'),
  g('rg_wks_05', 'weeks', 'tease', 'happy', 'Cố nhân đây rồi! Coi còn nhớ món nào trong lab bấm ra cái gì hông!', 'Look who’s here! Let’s see if you remember what everything does!'),
  g('rg_wks_06', 'weeks', 'care', 'happy', 'Lâu ngày gặp lại thấy thân ghê, cứ tự nhiên như cũ nha.', 'So nice to see a familiar face again—jump right in.'),
  g('rg_wks_07', 'weeks', 'nosy', 'happy', 'Dạo này bạn khỏe hông? Tui vẫn chờ bạn ghé chơi nè.', 'Hope you’ve been well! Happy to hang out anytime.'),
  g('rg_wks_08', 'weeks', 'care', 'excited', 'Mừng bạn trở lại lab! Hôm nay mình nghịch gì trước đây?', 'Welcome back to the lab! What are we poking at first?'),

  // --- hour-flavoured lines (morning 4, afternoon 3, evening 3, late_night 5 = 15 lines) ---
  g('rg_hr_m1', 'morning', 'care', 'happy', 'Chào buổi sáng nha bạn! Nạp cà phê chưa, tui đầy pin rồi.', 'Good morning! Coffee ready? My battery’s at full.'),
  g('rg_hr_m2', 'morning', 'tease', 'excited', 'Sáng sớm đã gặp bạn, nay chắc năng suất lắm đây!', 'Morning! Starting early with you feels awesome.'),
  g('rg_hr_m3', 'morning', 'care', 'happy', 'Sáng rồi, tỉnh chưa? Chưa thì kiếm món gì bấm cho tỉnh đi bạn!', 'Morning! Awake yet? If not, click something until you are!'),
  g('rg_hr_m4', 'morning', 'brag', 'happy', 'Tui dậy sớm hơn bạn một nhịp để mở cửa phòng đó!', 'Woke up one tick ahead of you to open the lab!'),

  g('rg_hr_a1', 'afternoon', 'care', 'happy', 'Chào buổi chiều nha, nghỉ tay xíu chơi với tui cho đỡ buồn ngủ.', 'Good afternoon! Good time for a little desk break.'),
  g('rg_hr_a2', 'afternoon', 'tease', 'happy', 'Giờ chiều dễ lừ đừ lắm, để tui nhảy nhẹ kéo mood cho!', 'Afternoon slump? Let me bounce your energy back up!'),
  g('rg_hr_a3', 'afternoon', 'nosy', 'happy', 'Chiều rồi đó, đừng ngồi ngáp nữa, kiếm món trong lab mà nghịch đi!', 'Afternoon! Stop yawning and go fiddle with something in the lab!'),

  g('rg_hr_e1', 'evening', 'care', 'happy', 'Chào buổi tối nha bạn, ngồi chill trong lab chút cho êm.', 'Good evening—nice time to unwind in the lab.'),
  g('rg_hr_e2', 'evening', 'care', 'happy', 'Tối rồi, lên đèn dịu dịu ngồi chơi với tui nè.', 'Evening! Cozy lights and good company.'),
  g('rg_hr_e3', 'evening', 'tease', 'happy', 'Xong việc trong ngày rồi hả? Giờ tới lượt tui được chơi!', 'Done with the day? That means it’s my turn to hang!'),

  g('rg_hr_n1', 'late_night', 'care', 'happy', 'Khuya rồi mà bạn vẫn ghé, tui ngồi thức êm êm với bạn nha.', 'Up late tonight? I’ll keep quiet company with you.'),
  g('rg_hr_n2', 'late_night', 'care', 'sleepy', 'Đêm yên tĩnh ghê… tui hơi buồn ngủ mà gặp bạn vẫn vui.', 'Quiet late night… a bit sleepy, still glad you’re here.'),
  g('rg_hr_n3', 'late_night', 'care', 'happy', 'Cú đêm ghé lab rồi kìa, nhớ uống ngụm nước nha bạn.', 'Night owl in the lab—remember a sip of water, okay?'),
  g('rg_hr_n4', 'late_night', 'care', 'happy', 'Khuya vầy mình làm nhẹ nhàng thôi hen, tui ở ngay đây.', 'Let’s keep it calm this late—I’m right beside you.'),
  g('rg_hr_n5', 'late_night', 'care', 'sleepy', 'Ngáp nhẹ cái… chào bạn đêm khuya, cần tui thì kêu nha.', 'Tiny yawn… hey night owl, poke me if you need me.'),

  // --- streak lines (6 lines) ---
  g('rg_stk_01', 'streak', 'brag', 'excited', 'Ghé đều mấy ngày liền luôn—tui chấm bạn hạng chăm nhất!', 'Several days in a row—you’re officially a regular!'),
  g('rg_stk_02', 'streak', 'care', 'happy', 'Ngày nào cũng thấy bạn ghé một chút, thành thói quen vui ghê.', 'Seeing you every day is becoming my favorite routine.'),
  g('rg_stk_03', 'streak', 'tease', 'excited', 'Chuỗi ngày đẹp ghê nha! Tui giữ nhịp cùng bạn luôn.', 'Look at that streak! Keeping pace right alongside you.'),
  g('rg_stk_04', 'streak', 'care', 'happy', 'Gặp nhau liên tục vậy làm ăng-ten tui quen sóng bạn luôn.', 'Back-to-back days—my antenna’s tuned right to you.'),
  g('rg_stk_05', 'streak', 'brag', 'happy', 'Điểm danh ngày mới thành công! Bộ đôi mình đều tay quá.', 'Daily check-in nailed! We make a solid duo.'),
  g('rg_stk_06', 'streak', 'care', 'happy', 'Cứ mỗi ngày gặp bạn xíu xiu vậy mà vui cả buổi luôn á.', 'Even a quick daily hello keeps my spirits high.'),

  // --- last visit ended sulky / unforgiven hurt (7 lines: a bit cool, then relents) ---
  g('rg_slk_01', 'ended_sulky', 'sulky', 'sulky', 'Hứ… bạn quay lại rồi hả. Tui còn hơi nhớ vụ trước, mà thôi… vô đi.', 'Hmph… back again. Still remember last time, though… fine, come in.'),
  g('rg_slk_02', 'ended_sulky', 'sulky', 'sulky', 'Chào bạn. Nói trước tui còn hơi dỗi lần trước xíu… dỗ nhẹ là huề.', 'Hey. Fair warning, still a bit miffed from last time… easily bribed though.'),
  g('rg_slk_03', 'ended_sulky', 'sulky', 'sulky', 'Hừm, lần trước chưa kịp làm huề nha… mà thấy bạn về tui cũng dịu rồi.', 'Hmph, we never called a truce last time… glad you’re here anyway.'),
  g('rg_slk_04', 'ended_sulky', 'sulky', 'sulky', 'Tui định xụ mặt thêm năm giây nữa… thôi bốn giây rồi, chào bạn.', 'Planned to pout five more seconds… okay, four. Hi.'),
  g('rg_slk_05', 'ended_sulky', 'sulky', 'sulky', 'Còn nhớ vụ lần trước chọc tui đó nha… hôm nay nhẹ tay chút hen.', 'Still remember last visit’s rough pokes… go easy on me today, okay?'),
  g('rg_slk_06', 'ended_sulky', 'sulky', 'sulky', 'Hứ nhẹ một cái cho có lệ… rồi đó, mình chơi lại từ đầu nha.', 'One tiny ceremonial hmph… alright, fresh start.'),
  g('rg_slk_07', 'ended_sulky', 'sulky', 'sulky', 'Lần trước tui hơi quạu á, nhưng gặp lại bạn thì tui bớt nhiều rồi.', 'Was pretty huffy when you left, though seeing you already melts it.'),

  // --- last visit ended sad (5 lines: gentle, warm, zero guilt) ---
  g('rg_sad_01', 'ended_sad', 'care', 'happy', 'Lần trước tui hơi xịu xíu, nay thấy bạn là tươi lại liền.', 'Was a bit down last time—seeing you perks me right back up.'),
  g('rg_sad_02', 'ended_sad', 'care', 'happy', 'Chào bạn nha, hôm nay lòng tui nhẹ hơn bữa trước nhiều rồi.', 'Hey there—feeling a whole lot lighter than last time.'),
  g('rg_sad_03', 'ended_sad', 'care', 'happy', 'Bữa trước hơi chùng nhẹ, nay mình chơi vui lại từ đầu hen.', 'Last visit ended quiet, so let’s make this one sunny.'),
  g('rg_sad_04', 'ended_sad', 'care', 'happy', 'Có bạn ở đây là mây xám bữa trước tan sạch luôn á.', 'Having you back clears away the last visit’s clouds.'),
  g('rg_sad_05', 'ended_sad', 'care', 'happy', 'Nay tui hết xịu rồi nè, ngồi gần bạn xíu cho ấm nha.', 'All cheered up now—happy to hang out with you.'),

  // --- last visit ended happy / excited (6 lines: runs up eagerly) ---
  g('rg_hap_01', 'ended_happy', 'brag', 'excited', 'Aaa bạn tới rồi! Lần trước vui quá nên tui chạy ra đón liền!', 'You’re back! Last time was so fun I couldn’t sit still!'),
  g('rg_hap_02', 'ended_happy', 'tease', 'excited', 'Bữa trước chia tay đang vui, nay tui vẫn còn hăng nè!', 'Still riding the good mood from our last hangout!'),
  g('rg_hap_03', 'ended_happy', 'care', 'happy', 'Chào bạn! Tui nhớ lần trước mình chơi mượt ghê luôn á.', 'Hey! Still smiling about how nice our last visit was.'),
  g('rg_hap_04', 'ended_happy', 'brag', 'excited', 'Nghe tiếng bạn là tui bật khỏi chỗ ra chào liền nè!', 'Heard you coming and hopped right over to say hi!'),
  g('rg_hap_05', 'ended_happy', 'care', 'happy', 'Lần trước ấm lòng quá trời, mừng bạn ghé chơi tiếp nha!', 'Put me in the best mood last time—glad you’re back!'),
  g('rg_hap_06', 'ended_happy', 'tease', 'excited', 'Bắt sóng bạn rồi! Nào, nối tiếp mạch vui bữa trước thôi!', 'Signal locked! Let’s pick up that great vibe from last time!'),

  // --- remembered moment callbacks (12 lines: one per rich moment kind) ---
  g('rg_mom_pat', 'moment', 'care', 'happy', 'Chào bạn! Tui vẫn nhớ lần đầu bạn xoa đầu tui êm ghê luôn.', 'Hey! Still remember that very first gentle head pat.', 'first_pat'),
  g('rg_mom_hid', 'moment', 'tease', 'happy', 'Chào bạn! Nhớ bữa bạn bắt tại trận tui chơi trốn tìm ghê á.', 'Hey! Still laughing about the first time you caught me hiding.', 'first_found_hiding'),
  g('rg_mom_slk', 'moment', 'care', 'happy', 'Gặp lại bạn nè—tui vẫn quý cái lần đầu mình làm huề với nhau.', 'Hey again—still glad we made up after my first big sulk.', 'first_forgiven_sulk'),
  g('rg_mom_lng', 'moment', 'care', 'happy', 'Chào bạn! Nhớ bữa mình ngồi chơi một mạch thiệt lâu ghê.', 'Welcome back! Still fond of that long hangout session we had.', 'long_session'),
  g('rg_mom_les', 'moment', 'brag', 'happy', 'Học trò cưng quay lại kìa! Tui vẫn nhớ bài đầu tiên bạn qua ngon ơ.', 'My favorite student’s back! Still proud of your first passed lesson.', 'first_lesson_pass'),
  g('rg_mom_d7', 'moment', 'care', 'happy', 'Mình qua mốc 7 ngày chơi chung rồi đó, nhanh ghê bạn ha!', 'Over seven days together already—time flies with you!', 'day_7'),
  g('rg_mom_d30', 'moment', 'care', 'excited', 'Hơn 30 ngày đồng hành rồi đó bạn ơi, tui thấy thân ghê!', 'Past thirty days together—feels like we’re old pals now!', 'day_30'),
  g('rg_mom_d100', 'moment', 'brag', 'excited', 'Trăm ngày bên nhau rồi! Bạn đúng là tri kỷ chính hiệu của tui.', 'A hundred days together! You’re a true day-one friend.', 'day_100'),
  g('rg_mom_ret', 'moment', 'care', 'happy', 'Nhớ hồi bạn quay lại sau chuyến đi dài, gặp lại lúc nào cũng vui.', 'Always warm seeing you back, even after long breaks.', 'long_return'),
  g('rg_mom_mus', 'moment', 'tease', 'happy', 'Chào bạn! Nhớ bữa đầu bật nhạc nghe chung trong lab ghê.', 'Hey! Still remember our first music session in the lab.', 'first_music'),
  g('rg_mom_rgt', 'moment', 'tease', 'happy', 'Chào bạn! Tui vẫn nhớ lần đầu bạn dựng đồ lại giúp tui đó, hehe.', 'Hey! Still grateful you stood my mess back up that first time.', 'first_righted'),
  g('rg_mom_lov', 'moment', 'care', 'shy', 'Chào bạn… tự nhiên nhớ câu dễ thương bạn nói bữa trước, ngại ghê.', 'Hey… remembered that sweet thing you said before, kinda blushing.', 'first_love'),
]

export interface ReturnGreetingChoice {
  lineId: string
  category: ReturnCategory
  style: DialogueStyle
  mood: Pip3DEmotionId
  text: string
  /** Physical cue for 3D PIP: cool & aloof after an unforgiven sulk, eager run-up after a happy visit. */
  stance: 'cool' | 'eager' | 'warm'
}

export function classifyAbsence(awayMs: number, awayDays: number): ReturnAbsenceBucket {
  if (awayDays >= 14) return 'weeks'
  if (awayDays >= 2) return 'some_days'
  if (awayDays === 1) return 'next_day'
  if (awayMs >= 3 * 3_600_000) return 'same_day'
  return 'minutes'
}

function classifyHour(hour: number): ReturnHourBucket {
  const h = ((hour % 24) + 24) % 24
  if (h >= 23 || h < 5) return 'late_night'
  if (h < 11) return 'morning'
  if (h < 18) return 'afternoon'
  return 'evening'
}

function pickFreshLine(
  pool: readonly ReturnGreetingLine[],
  recentIds: readonly string[],
  seed: number,
): ReturnGreetingLine | null {
  if (pool.length === 0) return null
  const fresh = pool.filter(item => !recentIds.includes(item.id))
  const candidates = fresh.length > 0 ? fresh : pool
  const idx = Math.abs(Math.trunc(seed)) % candidates.length
  return candidates[idx]
}

/**
 * Picks one natural opening line for a returning visit based on time away, local hour,
 * streak, how the last visit ended, and occasionally a remembered moment.
 * Pure & deterministic (driven by `state.visitCount` and `recentGreetingIds`).
 */
export function pickReturnGreeting(
  state: PipBondState,
  awayMs: number,
  awayDays: number,
  nowMs: number,
  lang: Lang,
  tzOffsetMin?: number,
): ReturnGreetingChoice {
  const recent = state.recentGreetingIds
  const seed = state.visitCount * 7 + state.daysVisited * 3 + state.moments.length
  const end = state.lastVisitEnd
  const hourBucket = classifyHour(localHourOf(nowMs, tzOffsetMin))
  const absenceBucket = classifyAbsence(awayMs, awayDays)

  const wasSulky = Boolean(end && (end.unforgivenHurt || end.feeling === 'sulky'))
  const wasSad = Boolean(end && !wasSulky && end.feeling === 'sad')
  const wasHappy = Boolean(end && !wasSulky && (end.feeling === 'happy' || end.feeling === 'excited'))
  const stance: ReturnGreetingChoice['stance'] = wasSulky ? 'cool' : wasHappy ? 'eager' : 'warm'

  // 1. An unforgiven sulk from the previous visit always shows first (cool, then relents).
  if (wasSulky) {
    const pool = RETURN_GREETING_BANK.filter(l => l.category === 'ended_sulky')
    const picked = pickFreshLine(pool, recent, seed)!
    return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
  }

  // 2. Weeks away always gets a warm welcome back.
  if (absenceBucket === 'weeks') {
    const pool = RETURN_GREETING_BANK.filter(l => l.category === 'weeks')
    const picked = pickFreshLine(pool, recent, seed)!
    return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
  }

  // 3. Occasionally weave in one remembered moment (every 4th visit when moments exist).
  if (state.moments.length > 0 && state.visitCount % 4 === 0) {
    const ownedKinds = new Set(state.moments.map(m => m.kind))
    const momentPool = RETURN_GREETING_BANK.filter(l => l.category === 'moment' && l.momentKind && ownedKinds.has(l.momentKind))
    const picked = pickFreshLine(momentPool, recent, seed)
    if (picked) {
      return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
    }
  }

  // 4. Late night takes gentle priority unless returning from a long absence.
  if (hourBucket === 'late_night' && state.visitCount % 2 === 0) {
    const pool = RETURN_GREETING_BANK.filter(l => l.category === 'late_night')
    const picked = pickFreshLine(pool, recent, seed)!
    return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
  }

  // 5. Notable visit streak (3+ days) pops up every third visit.
  if (state.streak >= 3 && state.visitCount % 3 === 0) {
    const pool = RETURN_GREETING_BANK.filter(l => l.category === 'streak')
    const picked = pickFreshLine(pool, recent, seed)!
    return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
  }

  // 6. Carry over last visit ending mood (sad -> tender relief; happy -> eager greeting) on alternating visits.
  if (wasSad && state.visitCount % 2 === 1) {
    const pool = RETURN_GREETING_BANK.filter(l => l.category === 'ended_sad')
    const picked = pickFreshLine(pool, recent, seed)!
    return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
  }
  if (wasHappy && state.visitCount % 3 === 1) {
    const pool = RETURN_GREETING_BANK.filter(l => l.category === 'ended_happy')
    const picked = pickFreshLine(pool, recent, seed)!
    return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
  }

  // 7. Time-of-day flavor on some visits, otherwise match the exact time away.
  const useHour = state.visitCount % 5 === 2
  const targetCategory: ReturnCategory = useHour ? hourBucket : absenceBucket
  const pool = RETURN_GREETING_BANK.filter(l => l.category === targetCategory)
  const picked = pickFreshLine(pool, recent, seed) ?? RETURN_GREETING_BANK[0]
  return { lineId: picked.id, category: picked.category, style: picked.style, mood: picked.mood, text: picked[lang], stance }
}

/** One-time celebration lines when reaching stages 2..5, waiting for a quiet moment. */
export const STAGE_CELEBRATION_LINES: Record<Exclude<BondStageIndex, 1>, { vi: string; en: string }> = {
  2: {
    vi: 'Ê, tui nhớ rõ mặt bạn rồi đó—mình chính thức thành Quen mặt nha!',
    en: 'Hey, I know your face by heart now—we’re officially Familiar Faces!',
  },
  3: {
    vi: 'Hí hí, chơi chung riết hợp rơ quá—từ giờ bạn là Bạn chơi của tui!',
    en: 'Hehe, we click so well—you’re officially my Desk Buddy now!',
  },
  4: {
    vi: 'Bữa giờ có bạn vui thiệt sự… mình lên Bạn thân rồi đó nha!',
    en: 'Hanging out with you has been the best… we’re Close Friends now!',
  },
  5: {
    vi: 'Trời ơi, Tri kỷ luôn rồi! Tui sẽ giữ góc bàn này cho bạn hoài nha!',
    en: 'Whoa, Best Friends for real! I’m saving this desk spot for you always!',
  },
}

/** Human-readable bilingual labels for remembered moments (short so `pip us` fits <= 80 cols). */
export const MOMENT_LABELS: Record<BondMomentKind, { vi: string; en: string }> = {
  first_pat: { vi: 'lần đầu xoa đầu', en: 'first head pat' },
  first_found_hiding: { vi: 'lần đầu tìm thấy khi trốn', en: 'first hide-and-seek find' },
  first_forgiven_sulk: { vi: 'lần đầu làm huề', en: 'first forgiven sulk' },
  long_session: { vi: 'buổi chơi thiệt lâu', en: 'a long play session' },
  first_lesson_pass: { vi: 'bài học đầu tiên qua môn', en: 'first lesson passed' },
  day_7: { vi: 'mốc 7 ngày bên nhau', en: 'day 7 together' },
  day_30: { vi: 'mốc 30 ngày bên nhau', en: 'day 30 together' },
  day_100: { vi: 'mốc 100 ngày bên nhau', en: 'day 100 together' },
  long_return: { vi: 'lần quay lại sau chuyến đi dài', en: 'return after a long break' },
  streak_7: { vi: 'chuỗi 7 ngày liên tiếp', en: '7-day visit streak' },
  first_music: { vi: 'lần đầu nghe nhạc chung', en: 'first music session' },
  first_righted: { vi: 'lần đầu dựng đồ giúp tui', en: 'first knocked item righted' },
  first_love: { vi: 'lần đầu nghe câu dễ thương', en: 'first sweet note' },
  first_camera: { vi: 'lần đầu vẫy tay qua camera', en: 'first camera gesture' },
  first_prop_play: { vi: 'lần đầu nghịch đồ trong phòng', en: 'first room prop play' },
}

function lookingForwardLine(state: PipBondState, lang: Lang): string {
  const stage = effectiveStage(state)
  const next = nextStageInfoFor(stage)
  const owned = new Set(state.moments.map(m => m.kind))
  if (next) {
    if (!owned.has('first_pat')) {
      return lang === 'vi'
        ? `lần xoa đầu đầu tiên và lên bậc ${next.vi}`
        : `a first head pat, and becoming ${next.en}`
    }
    if (!owned.has('first_found_hiding') && stage >= 2) {
      return lang === 'vi'
        ? `chơi trốn tìm với bạn và lên bậc ${next.vi}`
        : `hide-and-seek together, and becoming ${next.en}`
    }
    return lang === 'vi'
      ? `thêm vài ngày chơi chung để thành ${next.vi}`
      : `a few more hangouts until we’re ${next.en}`
  }
  if (!owned.has('day_100') && state.daysVisited < 100) {
    return lang === 'vi' ? 'mốc 100 ngày cùng nhau trong lab' : 'reaching 100 days together in the lab'
  }
  return lang === 'vi' ? 'mọi trò vui tiếp theo tụi mình bày ra' : 'whatever we get up to next together'
}

export interface BondTerminalLine {
  text: string
  tone?: 'default' | 'muted' | 'sage' | 'sand' | 'amber' | 'error'
}

const US_BAR_CELLS = 16
const MAX_COLS = 80

function clampLine(text: string): string {
  return text.length <= MAX_COLS ? text : `${text.slice(0, MAX_COLS - 1)}…`
}

function formatMomentsSummary(moments: readonly BondMoment[], lang: Lang): string[] {
  if (moments.length === 0) {
    return [
      clampLine(
        lang === 'vi'
          ? '  nhớ nhất     chưa có kỷ niệm nào — mình mới bắt đầu mà.'
          : '  remembers    nothing saved yet — we are just getting started.',
      ),
    ]
  }
  // Show up to 3 most recent moments cleanly, keeping total output <= 10 lines and <= 80 cols.
  const shown = moments.slice(-3).reverse()
  const extra = moments.length - shown.length
  const rows: string[] = []
  shown.forEach((m, i) => {
    const prefix = i === 0 ? (lang === 'vi' ? '  nhớ nhất     ' : '  remembers    ') : '               '
    const suffix = i === shown.length - 1 && extra > 0 ? ` (+${extra})` : ''
    rows.push(clampLine(`${prefix}${MOMENT_LABELS[m.kind][lang]} (${m.date})${suffix}`))
  })
  return rows
}

/**
 * Formats `pip us` / `pip bond` / `pip ban be` / `pip bạn bè`:
 * strictly <= 10 lines, strictly <= 80 columns, bilingual.
 */
export function formatBondLines(state: PipBondState, lang: Lang): BondTerminalLine[] {
  const stage = effectiveStage(state)
  const info = stageInfoFor(stage)
  const pct = Math.round(state.friendship * 100)
  const filled = Math.round(state.friendship * US_BAR_CELLS)
  const bar = `${'█'.repeat(filled)}${'░'.repeat(US_BAR_CELLS - filled)}`
  const stageTag = `${info[lang]} (${stage}/${BOND_STAGES.length})`

  const daysText =
    lang === 'vi'
      ? `  bên nhau     ${state.daysVisited} ngày · ${state.visitCount} lượt ghé`
      : `  together     ${state.daysVisited} ${state.daysVisited === 1 ? 'day' : 'days'} · ${state.visitCount} ${state.visitCount === 1 ? 'visit' : 'visits'}`

  const streakText =
    lang === 'vi'
      ? `  chuỗi ngày   ${state.streak} ngày (kỷ lục ${state.longestStreak})`
      : `  streak       ${state.streak} ${state.streak === 1 ? 'day' : 'days'} (best ${state.longestStreak})`

  const forwardPrefix = lang === 'vi' ? '  mong chờ     ' : '  looking for  '
  const forwardText = clampLine(`${forwardPrefix}${lookingForwardLine(state, lang)}`)

  const momentRows = formatMomentsSummary(state.moments, lang)

  const lines: BondTerminalLine[] = [
    { text: lang === 'vi' ? 'Bạn & PIP:' : 'You & PIP:', tone: 'sand' },
    { text: clampLine(`  ${stageTag.padEnd(20, ' ')} ${bar} ${String(pct).padStart(3, ' ')}%`), tone: 'sage' },
    { text: clampLine(daysText) },
    { text: clampLine(streakText), tone: state.streak >= 3 ? 'sage' : 'default' },
    ...momentRows.map(text => ({ text, tone: 'muted' as const })),
    { text: forwardText, tone: 'sand' },
  ]

  return lines.slice(0, 10)
}
