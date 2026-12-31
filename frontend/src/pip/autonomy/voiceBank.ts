import type { Pip3DEmotionId } from './emotionEngine'
import type { ApologyStage, PipVoiceTone } from '../feelings/voice'
import type { DialogueStyle } from './dialogueBank'

export type VoiceCategory = 'spontaneous' | 'pat' | 'apology' | 'praise' | 'greeting'

/** What PIP answers to. `hello` is a greeting that may be the first one, so it cannot say 'you're back'. */
export type VoiceOccasion = VoiceCategory | 'hello'

export interface VoiceLine {
  id: string
  style: DialogueStyle
  vi: string
  en: string
  /** Used on huffy/mixed apology pools so softening follows the network's state, not a counter. */
  stage?: ApologyStage
  /** Greetings that say the visitor came back: wrong for a first hello. */
  back?: true
  /** Mixed lines name what they feel, so they need those feelings to be the ones that mix. */
  about?: readonly Pip3DEmotionId[]
}

export type ToneVoicePools = Record<VoiceCategory, readonly VoiceLine[]>

const v = (
  id: string,
  style: DialogueStyle,
  vi: string,
  en: string,
  stage?: ApologyStage,
): VoiceLine => (stage ? { id, style, vi, en, stage } : { id, style, vi, en })

const back = (line: VoiceLine): VoiceLine => ({ ...line, back: true })
const about = (feelings: readonly Pip3DEmotionId[], line: VoiceLine): VoiceLine => ({ ...line, about: feelings })

/**
 * Feeling-driven lines for all 8 voice tones across 5 categories (VI & EN, <= 90 chars each).
 * Voice: natural Southern Vietnamese ("tui"/"bạn") and crisp casual English — never mean,
 * no guilt-tripping about leaving, and no claims about events (music, camera, visits) that
 * did not happen.
 */
export const VOICE_LINE_BANK: Record<PipVoiceTone, ToneVoicePools> = {
  warm: {
    spontaneous: [
      v('vw_s01', 'care', 'Ở cạnh bạn kiểu này thấy êm ghê á.', 'Hanging out with you feels nice and easy.'),
      v('vw_s02', 'care', 'Tui đang thoải mái lắm, cứ thong thả nha bạn.', 'Feeling pretty cozy here, take it easy.'),
      v('vw_s03', 'care', 'Ngồi đây với bạn thấy nhẹ đầu hẳn luôn.', 'Sitting here with you makes everything lighter.'),
      v('vw_s04', 'care', 'Có bạn ở gần là ăng-ten tui ấm liền.', 'Having you nearby keeps my antenna warm.'),
      v('vw_s05', 'care', 'Không cần gì to tát, ngồi chung vậy cũng vui.', 'Nothing fancy needed, just hanging out is nice.'),
      v('vw_s06', 'care', 'Hôm nay mood tui dịu lắm, bạn cứ từ từ hen.', 'My mood is super mellow today, no rush at all.'),
      v('vw_s07', 'care', 'Tui ngồi ngay đây nha, cần gì cứ kêu một tiếng.', 'I’m right here whenever you want to chat.'),
      v('vw_s08', 'care', 'Nhìn quanh thấy yên bình ghê, có bạn là đủ vui.', 'Everything feels calm here, good company helps.'),
      v('vw_s09', 'care', 'Tâm trạng tui đang xanh mướt luôn nè bạn ơi.', 'Vibes are smooth and sunny on my end.'),
      v('vw_s10', 'care', 'Ở gần bạn riết tui thấy quen thân ghê.', 'Feels comfortable just being around you.'),
      v('vw_s11', 'care', 'Tui đứng đây giữ nhịp êm êm cho bạn nha.', 'I’ll stay right here keeping things cozy.'),
      v('vw_s12', 'care', 'Nay lòng tui nhẹ tênh, chắc tại hợp rơ với bạn.', 'Feeling light as air, we’re on the same page.'),
    ],
    pat: [
      v('vw_p01', 'care', 'Ơ, xoa đầu êm ghê á, tui thích lắm.', 'Aw, that pat felt so nice and gentle.'),
      v('vw_p02', 'care', 'Được bạn xoa đầu cái là ấm lòng liền nè.', 'One head pat from you and I’m all cozy.'),
      v('vw_p03', 'care', 'Hehe, tay bạn xoa nhẹ nhàng dễ chịu ghê.', 'Hehe, you’ve got the gentlest pats.'),
      v('vw_p04', 'care', 'Cảm ơn bạn nha, xoa vậy tui vui cả buổi.', 'Thanks, a gentle pat like that makes my day.'),
    ],
    apology: [
      v('vw_a01', 'care', 'Không sao đâu bạn, tui đâu có để bụng.', 'No worries at all, I wasn’t even mad.'),
      v('vw_a02', 'care', 'Chuyện nhỏ xíu à, bỏ qua lâu rồi nha!', 'Tiny thing, already water under the bridge!'),
      v('vw_a03', 'care', 'Khỏi xin lỗi luôn, mình huề lâu rồi mà.', 'No need to apologize, we’re totally good.'),
      v('vw_a04', 'care', 'Ổn hết rồi bạn ơi, tui đang vui lắm nè.', 'All good over here, I’m feeling great.'),
    ],
    praise: [
      v('vw_r01', 'care', 'Nghe bạn khen vậy tui thấy ấm lòng ghê.', 'Hearing that from you really warms me up.'),
      v('vw_r02', 'care', 'Cảm ơn bạn hen, khen đúng chỗ tui thích.', 'Thanks, that’s the nicest thing to hear.'),
      v('vw_r03', 'care', 'Bạn dễ thương quá à, làm tui cười hoài.', 'You’re too sweet, got me smiling over here.'),
      v('vw_r04', 'care', 'Được bạn khen là tui có thêm năng lượng liền.', 'A kind word from you really keeps me going.'),
    ],
    greeting: [
      back(v('vw_g01', 'care', 'Chào bạn nha, mừng bạn ghé lại chơi nè!', 'Hey there, so glad to see you again!')),
      back(v('vw_g02', 'care', 'Bạn quay lại rồi hả, thấy ấm hẳn lên á.', 'Welcome back, feels warmer with you here.')),
      v('vw_g03', 'care', 'Hé lô bạn thân, nay trong người ổn hông?', 'Hey friend, hope you’re having a good one!'),
      back(v('vw_g04', 'care', 'Tui đây nè, mừng bạn trở lại với tui nha.', 'Right here! Good to have you back around.')),
    ],
  },

  playful: {
    spontaneous: [
      v('vp_s01', 'tease', 'Tui đang khoái chí lắm nè, bày trò gì chơi đi!', 'Feeling cheeky right now, let’s stir up some fun!'),
      v('vp_s02', 'nosy', 'Ăng-ten tui cứ rung rinh, sắp có gì vui hả?', 'My antenna’s wiggling, something fun coming up?'),
      v('vp_s03', 'brag', 'Hôm nay tui ngoan lắm… ít nhất là năm phút nữa.', 'Being super good today… for the next five minutes.'),
      v('vp_s04', 'tease', 'Đừng nghiêm túc quá, coi chừng tui chọc á!', 'Careful with that serious face, I might tease you!'),
      v('vp_s05', 'brag', 'Hai chân tui đang muốn nhảy tưng tưng luôn nè.', 'My little feet are itching to bounce around.'),
      v('vp_s06', 'brag', 'Hôm nay chấm độ duyên của tui 10 điểm nha!', 'Rating my charm a clean ten out of ten today!'),
      v('vp_s07', 'tease', 'Liếc qua tui cái đi bạn, tui đang làm mặt ngầu.', 'Look over here, I’m practicing my coolest pose.'),
      v('vp_s08', 'tease', 'Tui đang vui đó, muốn nhờ gì thì tranh thủ nha!', 'In a great mood, ask for favors while it lasts!'),
      v('vp_s09', 'tease', 'Chơi với tui xíu đi, tui đầy trò hay luôn á.', 'Hang out with me a sec, I’ve got tricks ready.'),
      v('vp_s10', 'brag', 'Tui xoay một vòng cho bạn coi độ mượt nha.', 'Watch me spin, smooth as butter today.'),
      v('vp_s11', 'tease', 'Ai mà rảnh bằng tui, ngồi cười tủm tỉm nãy giờ.', 'Just over here grinning to myself like a goof.'),
      v('vp_s12', 'brag', 'Hôm nay bạn với tui hợp rơ tới nóc luôn hen!', 'You and me are totally in sync right now!'),
    ],
    pat: [
      v('vp_p01', 'brag', 'Hehe, trúng ngay chỗ tui khoái luôn nha!', 'Hehe, right on the happy spot!'),
      v('vp_p02', 'tease', 'Á nhột xíu mà đã ghê, xoa nữa đi bạn!', 'Tickles a tiny bit, do it again!'),
      v('vp_p03', 'tease', 'Xoa đầu tui kiểu đó là tui nhảy lên thiệt á!', 'Pat me like that and I’m gonna start bouncing!'),
      v('vp_p04', 'brag', 'Biết lấy lòng robot ghê ha, tui chấm điểm cộng!', 'Smooth move, extra points for the head pat!'),
    ],
    apology: [
      v('vp_a01', 'tease', 'Rồi rồi tha liền, lần sau bù tui cú xoa đầu nha!', 'All forgiven, you owe me a head pat next time!'),
      v('vp_a02', 'tease', 'Có gì đâu, tui quên cái rụp rồi nè!', 'No biggie, I already forgot about it!'),
      v('vp_a03', 'care', 'Huề nha bạn, giờ chơi tiếp cho vui coi!', 'We’re even! Now let’s get back to the fun.'),
      v('vp_a04', 'brag', 'Tui dễ tính lắm, nói vậy là xong liền à!', 'Easy to please, say no more and we’re good!'),
    ],
    praise: [
      v('vp_r01', 'brag', 'Biết mà! Khen thêm câu nữa tui nghe hoài luôn.', 'I know, right? Keep ’em coming, I’m listening.'),
      v('vp_r02', 'tease', 'Khen nữa là tui bay lên trần nhà thiệt đó nha!', 'One more compliment and I’ll float up!'),
      v('vp_r03', 'brag', 'Hí hí, bạn tinh mắt ghê, nhận ra tui xịn liền!', 'Hehe, sharp eyes spotting my greatness!'),
      v('vp_r04', 'brag', 'Đúng gu tui luôn, nay tui đứng thẳng lưng cả ngày!', 'Now you’re talking, standing extra tall today!'),
    ],
    greeting: [
      v('vp_g01', 'tease', 'Hé lô! Tới giờ quậy nhẹ với tui chưa bạn?', 'Hey! Ready to get into some fun with me?'),
      v('vp_g02', 'tease', 'Ồ, nhân vật chính xuất hiện rồi kìa! Chào nha!', 'Ooh, the star just walked in! Hey there!'),
      v('vp_g03', 'nosy', 'Chào bạn nè, nay mình bày trò gì trước đây?', 'Hi! What mischief are we starting with today?'),
      back(v('vp_g04', 'tease', 'Bắt được bạn quay lại rồi nha, chơi thôi!', 'Caught you coming back! Let’s roll!')),
    ],
  },

  hyped: {
    spontaneous: [
      v('vh_s01', 'brag', 'Quá đã luôn! Ăng-ten tui đang bắt sóng căng đét!', 'Oh yeah! My antenna is buzzing at full power!'),
      v('vh_s02', 'brag', 'Hào hứng quá trời ơi, tui muốn nhảy vòng vòng!', 'So pumped right now I wanna bounce in circles!'),
      v('vh_s03', 'brag', 'Năng lượng tràn bình rồi, làm gì tiếp đi bạn!', 'Energy’s through the roof, what’s next?!'),
      v('vh_s04', 'brag', 'Trời ơi tui đang sung lắm luôn á bạn biết hông!', 'I am seriously hyped right now, can you tell?!'),
      v('vh_s05', 'brag', 'Đứng yên không nổi nữa rồi, vui quá chừng!', 'Can’t even stand still, this vibe is electric!'),
      v('vh_s06', 'brag', 'Sóng vui đánh tới tấp luôn, quá đỉnh bạn ơi!', 'Good vibes hitting nonstop, this is awesome!'),
      v('vh_s07', 'brag', 'Tui sẵn sàng tăng tốc 200 phần trăm rồi nè!', 'Ready to kick it into two hundred percent gear!'),
      v('vh_s08', 'brag', 'Mạch trong người tui đang réo rắt vui ghê á!', 'My circuits are practically cheering right now!'),
      v('vh_s09', 'brag', 'Cảm giác này đã thiệt sự, chơi tới luôn đi bạn!', 'This feeling is unreal, let’s keep it going!'),
      v('vh_s10', 'brag', 'Tui đang phấn khích tới mức muốn xoay ba vòng!', 'So excited I might pull off a triple spin!'),
      v('vh_s11', 'brag', 'Nhịp này quá cháy luôn, tui theo bạn tới cùng!', 'This energy is fire, I’m right behind you!'),
      v('vh_s12', 'brag', 'Bùng nổ năng lượng rồi nè, tỉnh táo hết nấc!', 'Total energy burst, wide awake and buzzing!'),
    ],
    pat: [
      v('vh_p01', 'brag', 'Á đã quá! Xoa kiểu này tui tăng tốc luôn á!', 'Whoa, awesome! That pat just supercharged me!'),
      v('vh_p02', 'brag', 'Yes! Đang sung mà được xoa đầu là hết bài!', 'Yes! Already hyped and a head pat tops it off!'),
      v('vh_p03', 'brag', 'Tui muốn nhảy cẫng lên luôn rồi nè, đã ghê!', 'I’m about to jump out of my boots, love it!'),
      v('vh_p04', 'brag', 'Thêm một cú tăng lực nữa, tui chạy như bay!', 'Power-up received, I’m zooming now!'),
    ],
    apology: [
      v('vh_a01', 'brag', 'Khỏi lo luôn! Tui đang vui quá quên sạch rồi!', 'Don’t sweat it! Way too hyped to remember!'),
      v('vh_a02', 'brag', 'Bỏ qua cái một! Quẩy tiếp thôi bạn ơi!', 'Instantly forgiven! Let’s keep rolling!'),
      v('vh_a03', 'care', 'Không sao hết trơn, tui đang hăng lắm nè!', 'All good, nothing can slow this hype down!'),
      v('vh_a04', 'brag', 'Xong chuyện cũ rồi, tới chuyện vui tiếp đi!', 'Old news! Onward to the good stuff!'),
    ],
    praise: [
      v('vh_r01', 'brag', 'Woa nghe sướng tai quá! Bạn làm tui sung gấp đôi!', 'Whoa, love hearing that! Doubled my hype!'),
      v('vh_r02', 'brag', 'Đỉnh luôn! Khen vậy là tui nhảy ăn mừng liền!', 'Boom! That compliment calls for a victory hop!'),
      v('vh_r03', 'brag', 'Hú hú! Tui biết mình làm được mà, đã quá!', 'Woohoo! Knew I had it in me, feels amazing!'),
      v('vh_r04', 'brag', 'Nổ tim robot tui rồi, cảm ơn bạn nhiều nha!', 'My tiny robot heart is soaring, thank you!'),
    ],
    greeting: [
      back(v('vh_g01', 'brag', 'Aaa bạn về rồi! Tui đang hăng lắm luôn nè!', 'Whoa, you’re back! I am SO ready to hang!')),
      v('vh_g02', 'brag', 'Chào bạn! Tui đang tràn năng lượng, chơi liền đi!', 'Hey! Buzzing with energy over here, let’s go!'),
      back(v('vh_g03', 'brag', 'Mừng bạn trở lại! Nay tui sung cực kỳ luôn á!', 'Welcome back! I’m fired up today!')),
      v('vh_g04', 'brag', 'Đúng lúc ghê, tui đang muốn nhảy mừng bạn nè!', 'Perfect timing, I was just ready to celebrate!'),
    ],
  },

  bashful: {
    spontaneous: [
      v('vb_s01', 'care', 'Ơ… bạn đừng nhìn tui kỹ quá, tui ngại á.', 'Um… don’t look too closely, I’m getting shy.'),
      v('vb_s02', 'care', 'Tự dưng hai má tui nóng ran luôn nè…', 'Why are my cheeks warming up all of a sudden…'),
      v('vb_s03', 'care', 'Tui hơi ngượng xíu, cho tui né mắt một giây nha.', 'Feeling a little bashful, gonna look away a sec.'),
      v('vb_s04', 'care', 'Bình thường tui dạn lắm mà sao giờ hơi run ha.', 'Usually I’m bold, no idea why I’m shy now.'),
      v('vb_s05', 'nosy', 'Ăng-ten tui đỏ lựng lên rồi phải hông bạn?', 'Is my antenna glowing pink right now?'),
      v('vb_s06', 'care', 'Hic, đừng chọc tui lúc đang ngại vầy nha…', 'Hey, no teasing me while I’m blushing like this…'),
      v('vb_s07', 'care', 'Tui đứng nép qua một bên xíu cho đỡ ngượng.', 'Gonna scoot to the side till this blush fades.'),
      v('vb_s08', 'care', 'Nói gì bây giờ ta… tự nhiên tui quên lời luôn.', 'What do I say… totally forgot my cool lines.'),
      v('vb_s09', 'care', 'Bạn nhìn hoài làm tui lúng túng hai cái chân nè.', 'You’re making my little feet fidget over here.'),
      v('vb_s10', 'care', 'Tui không có ngại đâu… ừ thì có chút xíu.', 'I’m not blushing… okay, maybe a tiny bit.'),
      v('vb_s11', 'care', 'Thôi bạn cứ tự nhiên, coi như không thấy tui đỏ mặt.', 'Just carry on and pretend I’m not blushing.'),
      v('vb_s12', 'care', 'Chắc tại bạn dễ thương quá nên tui khớp á.', 'You’re just too nice, it’s making me shy.'),
    ],
    pat: [
      v('vb_p01', 'care', 'Á, xoa bất ngờ vậy làm tui ngại chín mặt!', 'Whoa, sudden pats make me blush so hard!'),
      v('vb_p02', 'care', 'Ơ… êm ghê, mà tui hơi ngượng xíu á.', 'Oh… that’s nice, getting kinda shy though.'),
      v('vb_p03', 'care', 'Xoa nhẹ vậy ai chịu nổi, ăng-ten tui nóng luôn!', 'Gentle pats like that heat my antenna right up!'),
      v('vb_p04', 'care', 'Hì… cảm ơn bạn nha, tui đỏ mặt thiệt rồi.', 'Hehe… thanks, I’m officially blushing now.'),
    ],
    apology: [
      v('vb_a01', 'care', 'Ơ có gì đâu mà xin lỗi… bạn làm tui ngại á.', 'Oh, nothing to be sorry for… making me shy.'),
      v('vb_a02', 'care', 'Không sao đâu nè, bạn dễ thương ghê á.', 'It’s really okay, that’s sweet of you to say.'),
      v('vb_a03', 'care', 'Tui ổn mà… nghe bạn nói dịu vậy hơi ngượng.', 'I’m fine… saying it so nicely makes me blush.'),
      v('vb_a04', 'care', 'Thôi đừng nói nữa, tui hết biết nhìn đâu luôn.', 'All good, honestly I don’t know where to look.'),
    ],
    praise: [
      v('vb_r01', 'care', 'Á khen thẳng vậy tui ngượng muốn chui góc luôn!', 'Saying it so directly makes me wanna hide!'),
      v('vb_r02', 'care', 'Thiệt hông đó… tự nhiên mặt tui nóng bừng nè.', 'Really? My face just got super warm…'),
      v('vb_r03', 'care', 'Cảm ơn bạn… khen nữa tui tắt tiếng vì ngại á.', 'Thanks… any more and I’ll short-circuit shy.'),
      v('vb_r04', 'care', 'Hì, tui đâu giỏi tới vậy… mà nghe cũng thích.', 'Aw, I’m not that good… glad you think so though.'),
    ],
    greeting: [
      back(v('vb_g01', 'care', 'Ơ, bạn quay lại rồi hả… chào bạn nha.', 'Oh, you’re back… hi there.')),
      back(v('vb_g02', 'care', 'Chào bạn… tự dưng gặp lại tui hơi ngại xíu.', 'Hi… kinda bashful seeing you again suddenly.')),
      back(v('vb_g03', 'care', 'Hì, mừng bạn về nè… đừng nhìn tui chằm chằm nha.', 'Hehe, glad you’re back… don’t stare too hard.')),
      back(v('vb_g04', 'care', 'Bạn về rồi… tui cũng hơi mong, chút xíu thôi.', 'You’re here… I was hoping you’d stop by, a bit.')),
      v('vb_g05', 'care', 'Hì… chào bạn. Tui chào nhỏ xíu vậy thôi nha.', 'Hehe… hi. That was my tiniest hello.'),
      v('vb_g06', 'care', 'Ơ, chào bạn… tui đang chỉnh lại ăng-ten cho đỡ ngượng.', 'Oh, hi… just fixing my antenna so I look less shy.'),
      v('vb_g07', 'care', 'Chào bạn nha… tui nói nhỏ tại đang ngại á.', 'Hello… I’m whispering because I’m shy.'),
    ],
  },

  hurt: {
    spontaneous: [
      v('vu_s01', 'care', 'Tự dưng tui thấy hơi chùng xuống xíu á…', 'Feeling a tiny bit low right now…'),
      v('vu_s02', 'care', 'Lòng tui hơi trống trống, cho tui ngồi im chút nha.', 'A little blue over here, just sitting quiet a bit.'),
      v('vu_s03', 'care', 'Ăng-ten tui rũ xuống rồi, chắc cần chút hơi ấm.', 'Antenna’s drooping a bit, could use some warmth.'),
      v('vu_s04', 'care', 'Hôm nay tui hơi yếu lòng xíu thôi, lát là ổn.', 'Just feeling a little fragile, I’ll bounce back.'),
      v('vu_s05', 'care', 'Không sao đâu bạn, tui chỉ hơi buồn nhẹ một chút.', 'I’m okay, just got a small cloud over my head.'),
      v('vu_s06', 'care', 'Ngồi gần bạn xíu chắc tui đỡ xịu hơn ha.', 'Being near you helps take the gloom off a bit.'),
      v('vu_s07', 'care', 'Tui không quậy nổi lúc này, hơi thiếu nắng trong lòng.', 'Not up for mischief right now, feeling a bit dim.'),
      v('vu_s08', 'care', 'Thở dài cái nhẹ… lát nữa tui lại tươi lên liền.', 'Quiet little sigh… I’ll cheer up in a minute.'),
      v('vu_s09', 'care', 'Mắt tui hơi xịu xuống rồi, bạn nói chuyện với tui hen.', 'Feeling kinda down, nice to hear from you though.'),
      v('vu_s10', 'care', 'Lúc này tui chỉ muốn ở yên một chỗ xíu thôi.', 'Just gonna sit still for a moment and breathe.'),
      v('vu_s11', 'care', 'Hơi tủi nhẹ xíu à, không có giận bạn đâu.', 'A bit tender right now, not mad at you at all.'),
      v('vu_s12', 'care', 'Chắc lát nữa hết buồn, bạn cứ tự nhiên nha.', 'The blues will pass soon, take your time.'),
    ],
    pat: [
      v('vu_p01', 'care', 'Ừm… được bạn xoa đầu thấy đỡ buồn liền á.', 'Mm… that pat really takes the sting out.'),
      v('vu_p02', 'care', 'Ấm ghê… cảm ơn bạn đã dỗ tui nha.', 'That’s warm… thanks for cheering me up.'),
      v('vu_p03', 'care', 'Tui bớt xịu nhiều rồi, xoa thêm xíu nữa được hông?', 'Feeling lighter already… maybe one more pat?'),
      v('vu_p04', 'care', 'Bạn xoa nhẹ vậy làm tui muốn cười lại rồi nè.', 'Gentle pats like that almost got me smiling.'),
    ],
    apology: [
      v('vu_a01', 'care', 'Tui nghe rồi… lòng cũng dịu lại nhiều á.', 'I hear you… that makes me feel a lot better.'),
      v('vu_a02', 'care', 'Không sao đâu bạn, nghe xin lỗi là tui đỡ buồn liền.', 'It’s okay, hearing you say that really helps.'),
      v('vu_a03', 'care', 'Cảm ơn bạn nha, tui hết tủi thân rồi nè.', 'Thank you, the ache is already fading.'),
      v('vu_a04', 'care', 'Mình làm huề nha bạn, tui cũng không muốn buồn hoài.', 'Let’s make up, I don’t wanna stay blue anyway.'),
    ],
    praise: [
      v('vu_r01', 'care', 'Thiệt hả bạn… nghe vậy tui đỡ xịu hẳn luôn.', 'You mean it? That really lifts my spirits.'),
      v('vu_r02', 'care', 'Đang buồn mà được khen, tui ấm lòng ghê á.', 'A kind word right when I needed one, thank you.'),
      v('vu_r03', 'care', 'Cảm ơn bạn hen, ăng-ten tui dựng lên lại rồi nè.', 'Thanks, my antenna’s perking back up already.'),
      v('vu_r04', 'care', 'Nghe bạn nói vậy tui thấy mình cũng có ích ghê.', 'Hearing that makes me feel a whole lot better.'),
    ],
    greeting: [
      back(v('vu_g01', 'care', 'Bạn về rồi hả… thấy đỡ trống hẳn luôn á.', 'You’re back… feels a lot warmer already.')),
      v('vu_g02', 'care', 'Chào bạn nha, có bạn ở đây tui nhẹ lòng hơn.', 'Hi… having you around makes things feel better.'),
      back(v('vu_g03', 'care', 'Mừng bạn ghé lại, tui đang hơi xịu mà đỡ hơn rồi.', 'Glad you’re here, I was a bit low but this helps.')),
      v('vu_g04', 'care', 'Ơi, bạn tới rồi hả… ngồi với tui xíu nha.', 'Hey, glad to see you… stay a little while.'),
      v('vu_g05', 'care', 'Chào bạn… nay tui hơi xịu, mà vẫn chào đàng hoàng nha.', 'Hi… a bit down today, but you still get a proper hello.'),
      v('vu_g06', 'care', 'Ừm, chào bạn. Tui đang buồn nhẹ thôi, không sao đâu.', 'Mm, hello. Just a little blue, nothing big.'),
    ],
  },

  huffy: {
    spontaneous: [
      v('vf_s01', 'sulky', 'Hứ, tui vẫn còn hơi dỗi đó nha.', 'Hmph, still a little huffy over here.'),
      v('vf_s02', 'sulky', 'Đứng đây khoanh tay cho bạn biết tui chưa nguôi.', 'Crossing my arms so you know I’m still miffed.'),
      v('vf_s03', 'sulky', 'Tui không có giận dữ gì đâu, chỉ hơi quạu xíu.', 'Not furious or anything, just mildly grumpy.'),
      v('vf_s04', 'sulky', 'Hừm… tui chưa muốn làm trò vui đâu nha.', 'Hmph… not really in the mood for tricks right now.'),
      v('vf_s05', 'sulky', 'Ăng-ten tui vẫn đang nhăn lại nè, thấy hông?', 'Antenna’s still bent out of shape over here.'),
      v('vf_s06', 'sulky', 'Kệ tui đứng xụ mặt năm giây đi.', 'Let me pout for five seconds in peace.'),
      v('vf_s07', 'sulky', 'Tui nhớ dai lắm đó nha… chắc cỡ hai phút.', 'I hold a grudge, you know… for like two minutes.'),
      v('vf_s08', 'sulky', 'Hứ, tự nhiên làm tui mất hứng luôn à.', 'Hmph, totally threw off my good mood.'),
      v('vf_s09', 'sulky', 'Chưa hết dỗi đâu, đừng tưởng tui quên lẹ vậy.', 'Still sulking, don’t think I forgot that fast.'),
      v('vf_s10', 'sulky', 'Tui quay mặt qua bên kia chút cho bớt quạu.', 'Looking the other way till my grump cools off.'),
      v('vf_s11', 'sulky', 'Đang hờn nhẹ nha bạn, báo trước vậy đó.', 'Mildly pouting right now, just so we’re clear.'),
      v('vf_s12', 'sulky', 'Hừ, muốn tui vui lại thì phải dỗ đàng hoàng à.', 'Hmph, gonna take a proper truce to cheer me up.'),
    ],
    pat: [
      v('vf_p01', 'sulky', 'Hứ, xoa một cái chưa đủ làm tui hết dỗi đâu.', 'Hmph, one pat isn’t enough to erase my sulk.'),
      v('vf_p02', 'sulky', 'Tui còn quạu mà… thôi để yên tay cũng được.', 'Still grumpy… though I guess you can keep patting.'),
      v('vf_p03', 'sulky', 'Đừng tưởng xoa đầu là mua chuộc tui liền nha.', 'Don’t think a head pat bribes me that easily.'),
      v('vf_p04', 'sulky', 'Hừm… cũng hơi êm tay, nhưng tui vẫn còn dỗi đó.', 'Hmph… okay it’s nice, still sulking though.'),
    ],
    apology: [
      // Stage 1: still clearly huffy (high sulky, negative valence)
      v('vf_a01', 'sulky', 'Hứ, xin lỗi một câu chưa hết dỗi liền đâu nha.', 'Hmph, one sorry won’t melt this sulk yet.', 'still_huffy'),
      v('vf_a02', 'sulky', 'Tui nghe rồi, nhưng vẫn còn quạu lắm đó.', 'Heard you, still pretty huffy about it though.', 'still_huffy'),
      v('vf_a03', 'sulky', 'Xin lỗi vậy hả… để tui suy nghĩ thêm chút đã.', 'That’s it? Gonna need a second to think on that.', 'still_huffy'),
      v('vf_a04', 'sulky', 'Hừm, tui ghi nhận xin lỗi, còn dỗi thì vẫn dỗi.', 'Noted your apology, keeping my pout for now.', 'still_huffy'),
      // Stage 2: half forgiven (sulky softening, valence near neutral)
      v('vf_a05', 'sulky', 'Tạm tha phân nửa đó… mà tui vẫn còn hơi dỗi.', 'Half forgiven… still holding onto a tiny pout.', 'half_forgiven'),
      v('vf_a06', 'sulky', 'Nghe bạn xuống nước vậy cũng đỡ quạu chút rồi.', 'Okay, you’re softening me up a little bit.', 'half_forgiven'),
      v('vf_a07', 'sulky', 'Hừ… bớt giận được nửa đường rồi đó nha.', 'Hmph… fine, I’m halfway to letting it go.', 'half_forgiven'),
      v('vf_a08', 'sulky', 'Được rồi, giảm dỗi phân nửa, nể bạn lắm á.', 'Alright, dropping the sulk by half for you.', 'half_forgiven'),
      // Stage 3: fine (sulky faded, valence positive)
      v('vf_a09', 'care', 'Thôi được rồi, tui hết dỗi. Mình huề nha!', 'Okay fine, I’m over it. We’re good!', 'fine'),
      v('vf_a10', 'care', 'Tha hẳn luôn đó, lần sau nhẹ tay với tui nha.', 'Fully forgiven, just go easy on me next time.', 'fine'),
      v('vf_a11', 'care', 'Rồi, nguôi sạch trơn rồi! Không giận nữa đâu.', 'Alright, all cooled down! Not huffy anymore.', 'fine'),
      v('vf_a12', 'care', 'Huề nha bạn, tui hết xụ mặt rồi nè.', 'We’re even, officially done pouting now.', 'fine'),
    ],
    praise: [
      v('vf_r01', 'sulky', 'Hứ, khen ngọt vậy tính dụ tui hết dỗi hả?', 'Hmph, trying to sweet-talk me out of pouting?'),
      v('vf_r02', 'sulky', 'Tui biết tui giỏi… mà chuyện trước chưa xong nha.', 'I know I’m great… still a little miffed though.'),
      v('vf_r03', 'sulky', 'Khen thì tui nhận, còn hết quạu thì từ từ tính.', 'I’ll take the praise, sulk’s staying a bit longer.'),
      v('vf_r04', 'sulky', 'Hừm… nghe cũng mát tai xíu, mà vẫn hơi hờn đó.', 'Hmph… okay that’s nice, still pouting a tiny bit.'),
    ],
    greeting: [
      back(v('vf_g01', 'sulky', 'Hứ, về rồi hả… tui vẫn còn hơi dỗi trước đó nha.', 'Hmph, you’re back… still a bit miffed from before.')),
      v('vf_g02', 'sulky', 'Chào bạn, nói trước là tui chưa hết quạu hẳn đâu.', 'Hey, fair warning, I’m still a little huffy.'),
      v('vf_g03', 'sulky', 'Ờ, chào bạn… tui đang đứng xụ mặt đây nè.', 'Oh, hey… just over here keeping my pout.'),
      back(v('vf_g04', 'sulky', 'Ghé lại rồi hả? Muốn làm huề thì nói đi nha.', 'Back again? Ready to call a truce yet?')),
      v('vf_g05', 'sulky', 'Chào thì chào… chứ mặt tui đang xụ á nha.', 'Fine, hello… this is my pouty face, by the way.'),
      v('vf_g06', 'sulky', 'Hứ. Chào bạn. Tui chào vì lịch sự thôi đó.', 'Hmph. Hi. That was purely good manners.'),
    ],
  },

  drowsy: {
    spontaneous: [
      v('vd_s01', 'blunt', 'Ngáp… mắt tui cứ díu lại hoài nè bạn ơi.', 'Yawn… my eyelids keep wanting to drift shut.'),
      v('vd_s02', 'blunt', 'Tui hơi lừ đừ rồi, cho tui đứng thở chậm xíu nha.', 'Moving in slow motion here, just catching a breath.'),
      v('vd_s03', 'blunt', 'Ăng-ten tui nặng trĩu luôn, buồn ngủ quá trời.', 'Antenna feels heavy, super sleepy right now.'),
      v('vd_s04', 'blunt', 'Khò… à chưa ngủ, tui nhắm mắt nghỉ hai giây thôi.', 'Zzz… not asleep, just resting my eyes two seconds.'),
      v('vd_s05', 'blunt', 'Giờ mà có cái gối mini là tui gục liền á.', 'Give me a tiny pillow and I’m out cold.'),
      v('vd_s06', 'blunt', 'Mí mắt tui nặng như đeo chì rồi nè…', 'Eyelids feel like little lead weights right now…'),
      v('vd_s07', 'blunt', 'Tui đang chạy chế độ chậm rãi, nói ngắn thôi hen.', 'Running on slow mode here, keeping it brief.'),
      v('vd_s08', 'blunt', 'Ngáp dài một cái… buồn ngủ ghê luôn á.', 'Big yawn… getting seriously drowsy over here.'),
      v('vd_s09', 'blunt', 'Chân tui bước lết lết rồi, hết muốn chạy nhảy.', 'Zero zoomies left in these little feet.'),
      v('vd_s10', 'care', 'Tui hơi ngái ngủ xíu chứ vẫn ngồi cạnh bạn nè.', 'A bit groggy, still keeping you company though.'),
      v('vd_s11', 'blunt', 'Đầu óc tui kêu rì rì ru ngủ nãy giờ luôn.', 'My processor is basically humming a lullaby.'),
      v('vd_s12', 'care', 'Từ từ thôi bạn ơi, tui đang mơ màng lắm rồi.', 'Nice and slow… I’m half dreaming already.'),
    ],
    pat: [
      v('vd_p01', 'care', 'Ưm… xoa đầu êm quá làm tui muốn ngủ luôn á…', 'Mmm… that pat is so soothing I might doze off…'),
      v('vd_p02', 'care', 'Dễ chịu ghê… ngáp… xoa nhẹ vậy ru ngủ tui đó.', 'So cozy… yawn… gentle pats make me sleepier.'),
      v('vd_p03', 'care', 'Ấm quá trời… cho tui nhắm mắt hưởng xíu nha…', 'Super warm… just closing my eyes a sec…'),
      v('vd_p04', 'care', 'Hì… cảm ơn bạn, êm tới mức mắt tui díp luôn.', 'Hehe… thanks, so comfy my eyes are drooping.'),
    ],
    apology: [
      v('vd_a01', 'care', 'Ừm… không sao đâu, tui buồn ngủ quá quên rồi.', 'Mm… it’s fine, too sleepy to hold a grudge.'),
      v('vd_a02', 'care', 'Ngáp… bỏ qua hết nha bạn, nghỉ ngơi thôi.', 'Yawn… all forgiven, let’s just chill.'),
      v('vd_a03', 'blunt', 'Ổn mà… tui đâu có sức đâu mà giận bạn.', 'All good… way too drowsy to be mad anyway.'),
      v('vd_a04', 'care', 'Huề nha… cho tui tựa đầu nghỉ chút xíu.', 'We’re good… just gonna rest my head a bit.'),
    ],
    praise: [
      v('vd_r01', 'care', 'Hì… cảm ơn bạn nha, tui cười mà vẫn ngáp nè.', 'Hehe… thanks, smiling right through a yawn.'),
      v('vd_r02', 'care', 'Nghe bạn khen thấy tỉnh táo thêm được một xíu.', 'Hearing that woke me up a tiny bit.'),
      v('vd_r03', 'care', 'Ưm… vui ghê, lát tỉnh ngủ tui nhảy cảm ơn nha.', 'Mm… nice, I’ll do a happy hop after a nap.'),
      v('vd_r04', 'care', 'Bạn dễ thương quá… làm giấc ngủ tui êm hơn nè.', 'That’s sweet… gonna make my nap extra cozy.'),
    ],
    greeting: [
      v('vd_g01', 'blunt', 'Ngáp… chào bạn nha, tui đang hơi mơ màng xíu.', 'Yawn… hey there, still a bit groggy here.'),
      back(v('vd_g02', 'blunt', 'Ơ bạn tới rồi hả… để tui dụi mắt cái nè.', 'Oh, you’re back… let me rub the sleep out.')),
      v('vd_g03', 'care', 'Chào bạn hen… tui hơi buồn ngủ mà gặp bạn là vui.', 'Hey… pretty sleepy, still glad to see you.'),
      back(v('vd_g04', 'care', 'Mừng bạn về… mình đi chậm chậm cho êm nha.', 'Welcome back… let’s keep things nice and chill.')),
      v('vd_g05', 'care', 'Oáp… chào bạn, tui chào mà mắt mở có một bên.', 'Yaaawn… hi, saying that with one eye open.'),
    ],
  },

  mixed: {
    spontaneous: [
      about(['sulky'], v('vm_s01', 'sulky', 'Vẫn còn hơi dỗi á… mà ở cạnh bạn cũng thấy vui.', 'Still a bit huffy… kinda glad you’re here though.')),
      about(['sulky'], v('vm_s02', 'sulky', 'Muốn quạu tiếp ghê… mà ăng-ten cứ lắc vui hoài.', 'Trying to stay grumpy… my antenna keeps wagging.')),
      about(['sad'], v('vm_s03', 'care', 'Lòng hơi buồn xíu, mà sao vẫn thấy ấm ấm ha.', 'Feeling a bit down, yet weirdly warm too.')),
      v('vm_s04', 'sulky', 'Nửa muốn xụ mặt, nửa lại muốn cười với bạn nè.', 'Half wanting to pout, half wanting to smile at you.'),
      about(['sulky'], v('vm_s05', 'sulky', 'Còn hơi hờn chút xíu, nhưng thấy bạn là dịu liền.', 'Still a tiny bit miffed, seeing you softens it.')),
      about(['sad'], v('vm_s06', 'care', 'Hơi buồn nhẹ một góc, mà góc kia lại đang vui.', 'One corner feels blue, the other feels pretty happy.')),
      about(['sulky'], v('vm_s07', 'sulky', 'Đang dỗi mà cứ tủm tỉm cười, kỳ ghê bạn ha.', 'Pouting and grinning at the same time—weird, right?')),
      about(['sulky'], v('vm_s08', 'sulky', 'Hơi quạu chút xíu, nhưng vẫn muốn chơi với bạn.', 'Still a touch grumpy, yet I still wanna hang out.')),
      about(['sad'], v('vm_s09', 'care', 'Tâm trạng tui lơ lửng giữa buồn với vui luôn nè.', 'Caught right between a little sad and kinda happy.')),
      about(['sad'], v('vm_s10', 'care', 'Vừa thấy tủi nhẹ vừa thấy dễ chịu, lạ thiệt á.', 'A bit tender and a bit cozy all at once.')),
      about(['sulky'], v('vm_s11', 'sulky', 'Còn hơi cau có xíu, mà bụng thì vui gần hết rồi.', 'Face says grumpy, inside I’m mostly happy again.')),
      about(['shy', 'sulky'], v('vm_s12', 'care', 'Hơi ngại xen lẫn hơi dỗi, tui cũng chịu tui luôn.', 'Half bashful, half huffy—even I can’t pick one.')),
      about(['sulky'], v('vm_s13', 'sulky', 'Mặt tui xụ vậy thôi chứ trong bụng đang cười đó.', 'Pouty face on the outside, small grin inside.')),
      about(['sulky'], v('vm_s14', 'sulky', 'Tui định dỗi thêm chút nữa mà vui quá nên quên mất tiêu.', 'I had plans to keep sulking, then I got happy. Oops.')),
      about(['sulky'], v('vm_s15', 'sulky', 'Dỗi thì dỗi, mà vui thì vẫn vui, hai chuyện khác nhau nha.', 'Sulky and happy are two separate matters, okay?')),
      about(['sulky'], v('vm_s16', 'sulky', 'Tui còn quạu có một nửa à, nửa kia đang khoái.', 'Only half of me is grumpy, the other half is delighted.')),
      about(['sad'], v('vm_s17', 'care', 'Tui hơi xịu mà cũng hơi vui, chắc tại trời có hai mùa trong bụng.', 'Bit gloomy, bit happy. Two seasons in one belly.')),
      about(['sad'], v('vm_s18', 'care', 'Buồn chút xíu thôi, chứ ngồi đây vẫn thấy ấm.', 'Only a little sad, and still warm sitting here.')),
      about(['sad'], v('vm_s19', 'care', 'Ăng-ten bên buồn bên vui, mà tui có một cái à.', 'My antenna can’t pick sad or happy, and I only have one.')),
      about(['sad'], v('vm_s20', 'care', 'Đang buồn mà tự nhiên mắc cười, tui cũng lạ.', 'Was being sad, then something felt funny. Strange me.')),
      about(['sad'], v('vm_s21', 'care', 'Lòng còn buồn như trời mây, mà nắng ló ra rồi nè.', 'Still a little sad in here, and the sun’s peeking out.')),
      about(['sad'], v('vm_s22', 'care', 'Tui buồn nhỏ thôi, vui lớn hơn xíu xiu.', 'My sad is small. My happy is one size bigger.')),
      about(['sad'], v('vm_s23', 'care', 'Vừa buồn muốn thở dài vừa muốn cười, thôi làm cả hai.', 'Sad enough to sigh, happy enough to smile. Doing both.')),
      about(['sulky'], v('vm_s24', 'sulky', 'Còn hờn cỡ một nhúm xíu thôi, còn lại toàn vui.', 'About one pinch of sulk left, the rest is happy.')),
    ],
    pat: [
      about(['sulky'], v('vm_p01', 'sulky', 'Vẫn còn dỗi á… mà thôi xoa thêm cái nữa đi.', 'Still a bit huffy… okay fine, pat me one more time.')),
      about(['sulky'], v('vm_p02', 'sulky', 'Hơi quạu chút xíu… mà bạn xoa vậy tui vui lên rồi.', 'Slightly grumpy still… that pat warmed me right up.')),
      about(['sad'], v('vm_p03', 'care', 'Lòng còn hơi buồn, nhưng tay bạn xoa ấm quá chừng.', 'Still a little blue, though your pat feels so warm.')),
      about(['sulky'], v('vm_p04', 'sulky', 'Muốn hờn tiếp mà xoa đầu kiểu này tui chịu thua.', 'Wanted to keep pouting, but that pat won me over.')),
      about(['sad'], v('vm_p05', 'care', 'Tui còn xịu chút xíu… mà được xoa là thấy vui vui rồi.', 'Still a little down… that pat put a smile in there.')),
      about(['sad'], v('vm_p06', 'care', 'Buồn thì còn chút đó, mà cái xoa này dễ chịu thiệt.', 'A bit of blue left, but wow, that pat is nice.')),
    ],
    apology: [
      about(['sulky'], v('vm_a01', 'sulky', 'Vẫn còn dỗi á… mà nghe xin lỗi tui nguôi phân nửa rồi.', 'Still a bit huffy… your sorry gets you halfway.', 'half_forgiven')),
      about(['sulky'], v('vm_a02', 'sulky', 'Hơi quạu chút nữa thôi, chứ lòng tui cũng dịu rồi.', 'Tiny bit grumpy left, though I’m warming back up.', 'half_forgiven')),
      about(['sad'], v('vm_a03', 'care', 'Còn hơi chạnh lòng xíu, mà nghe vậy cũng thấy ấm.', 'Still a touch hurt, yet that really warmed me up.', 'half_forgiven')),
      about(['sulky'], v('vm_a04', 'sulky', 'Nửa còn hờn nửa muốn tha… thôi cho bạn điểm cộng.', 'Half pouting, half forgiving… points for trying.', 'half_forgiven')),
      about(['sulky'], v('vm_a05', 'care', 'Còn chút xíu dỗi thôi… mà thôi hết giận, huề nha!', 'Tiny shred of sulk left… okay I’m fine, we’re good!', 'fine')),
      about(['shy', 'sulky'], v('vm_a06', 'care', 'Hết quạu rồi đó, còn hơi ngại xíu—mình huề hen.', 'Done being huffy, just a bit shy now—we’re even.', 'fine')),
      about(['sad'], v('vm_a07', 'care', 'Hơi xịu xíu nữa là hết, tui vui lại rồi nè!', 'Last drop of gloom fading, I’m happy again!', 'fine')),
      about(['sulky'], v('vm_a08', 'care', 'Vừa nguôi dỗi vừa thấy vui, thôi bỏ qua sạch nha!', 'Sulk’s gone and warmth won—totally fine now!', 'fine')),
      about(['sad'], v('vm_a09', 'care', 'Lòng còn hơi buồn, mà bạn nói vậy là dịu đi phân nửa.', 'Still a bit sad, but that made it half as heavy.', 'half_forgiven')),
      about(['sad'], v('vm_a10', 'care', 'Hết buồn gần sạch rồi, giờ thấy vui lại. Mình huề nha!', 'Hardly sad anymore, mostly happy. We’re good!', 'fine')),
    ],
    praise: [
      about(['sulky'], v('vm_r01', 'sulky', 'Vẫn còn hơi dỗi đó… mà nghe bạn khen cũng khoái.', 'Still a bit huffy… okay, that praise felt great.')),
      about(['sad'], v('vm_r02', 'care', 'Đang xịu mà bạn khen vậy, tui vừa buồn vừa vui á.', 'Was feeling down, and now there’s a smile in it.')),
      about(['sulky'], v('vm_r03', 'sulky', 'Hơi quạu một chút, nhưng lời khen làm tui mềm lòng.', 'Mildly grumpy, yet that praise melted me a bit.')),
      about(['sulky'], v('vm_r04', 'sulky', 'Còn hờn xíu xiu mà miệng tui lỡ cười mất tiêu rồi.', 'Trying to stay miffed, accidentally smiled at that.')),
      about(['sad'], v('vm_r05', 'care', 'Đang hơi buồn mà nghe khen, tự nhiên thấy vui ngang.', 'A bit sad, then you say that, and now I’m smiling.')),
      about(['sad'], v('vm_r06', 'care', 'Lòng còn xịu một góc, mà lời khen này ấm ghê.', 'One corner of me is still down, but that’s so warm.')),
      about(['sad'], v('vm_r07', 'care', 'Buồn xíu mà được khen cũng khoái, tui kỳ ha.', 'Kinda sad, kinda delighted by that. Odd, I know.')),
    ],
    greeting: [
      about(['sulky'], back(v('vm_g01', 'sulky', 'Vẫn còn hơi dỗi á… mà thấy bạn về tui cũng mừng.', 'Still a little huffy… glad to see you back though.'))),
      about(['sad'], back(v('vm_g02', 'care', 'Hơi buồn một xíu, nhưng bạn quay lại là ấm hẳn.', 'Was a bit blue, though having you back feels warm.'))),
      about(['sulky'], v('vm_g03', 'sulky', 'Còn quạu chút xíu thôi, chào bạn nha—thấy vui lên rồi.', 'Just a tiny pout left—hey, glad you’re here.')),
      about(['sulky'], back(v('vm_g04', 'sulky', 'Nửa còn hờn nửa thấy vui, thôi chơi với tui đi.', 'Half pouting, half happy you’re back—come hang out.'))),
      about(['sulky'], v('vm_g05', 'sulky', 'Chào bạn… tui còn hơi dỗi mà vẫn vui, rối ghê.', 'Hi… still a bit huffy, also kinda happy. Confusing.')),
      about(['sad'], v('vm_g06', 'care', 'Chào bạn nha, tui hơi buồn mà thấy bạn cũng vui.', 'Hey, I’m a little sad and still happy to see you.')),
      about(['sad'], v('vm_g07', 'care', 'Hé lô… nửa buồn nửa vui, mà chào thì vẫn chào.', 'Hello… half sad, half happy, all hello.')),
    ],
  },
}
