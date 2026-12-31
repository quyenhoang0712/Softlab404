export type DialogueStyle = 'brag' | 'tease' | 'sulky' | 'blunt' | 'nosy' | 'care'

export interface DialogueLine {
  id: string
  style: DialogueStyle
  vi: string
  en: string
}

export type PipSituationId = 'room_enter' | 'lighting_change' | 'music_play' | 'late_night'

export type PokeStage = 1 | 2 | 3 | 4

const line = (id: string, style: DialogueStyle, vi: string, en: string): DialogueLine => ({ id, style, vi, en })

/** What to try next comes after these, from room/nudges.ts. */
export const SITUATION_DIALOGUE_BANK: Record<PipSituationId, readonly DialogueLine[]> = {
  room_enter: [
    line('sit_enter_1', 'tease', 'Ồ, khách quý! Vô lab tui là phải đụng đồ nha, đứng ngắm là tui cười đó!', 'A VIP! In my lab you touch things. Just looking gets you laughed at!'),
    line('sit_enter_2', 'brag', 'Chào bạn! Cả phòng này bấm được, trừ mấy món casablanca. còn đang làm.', 'Hey! Nearly everything here is clickable. The rest is still in the works.'),
    line('sit_enter_3', 'nosy', 'Khách tới! Để coi bạn dám bấm món nào trước, hay chỉ biết xoay phòng.', 'A visitor! What will you click first, or will you just spin the room?'),
    line('sit_enter_4', 'care', 'Mừng bạn ghé lab! Cứ bấm thoải mái, hư gì cứ đổ thừa tui.', 'Welcome to the lab! Click anything you like. If it breaks, blame me.'),
  ],
  lighting_change: [
    line('sit_lgt_1', 'tease', 'Đèn đẹp rồi đó, giờ rút cuốn sách trên kệ ra đọc cho đáng tiền điện đi!', 'Nice light. Now make it worth the bill: pull a book off the shelf!'),
    line('sit_lgt_2', 'nosy', 'Chỉnh đèn để học hay để ngủ đó? Học thì bấm bàn phím luyện gõ kìa!', 'Is that light for work or a nap? If it’s work, click the keyboard!'),
    line('sit_lgt_3', 'care', 'Chói quá thì kéo thêm rèm cửa sổ, bấm một cái là xuống một nấc nha.', 'Still too bright? Click the window blind, one stop at a time.'),
  ],
  music_play: [
    line('sit_mus_1', 'nosy', 'Có nhạc rồi đó, qua bàn phím gõ theo nhịp coi được mấy WPM!', 'Music’s on! Go type to the beat. How many WPM can you do?'),
    line('sit_mus_2', 'tease', 'Nhạc lên rồi mà để nhỏ xíu vậy ai nghe? Bấm cặp loa chỉnh coi!', 'Music’s on, but is it loud enough? Click the speakers and set it!'),
    line('sit_mus_3', 'care', 'Có nhạc nền rồi, bấm đồng hồ lật đặt Pomodoro làm việc luôn đi bạn.', 'Got your background music. Click the flip clock and start a Pomodoro.'),
  ],
  late_night: [
    line('sit_night_1', 'care', 'Khuya lắm rồi đó bạn, làm nốt chỗ này rồi nghỉ sớm nha.', 'It’s getting really late. Wrap this up and get some rest.'),
    line('sit_night_3', 'care', 'Khuya rồi, uống miếng nước đi bạn. Đồ trong lab mai vẫn còn đó.', 'It’s late, have some water. The lab will still be here tomorrow.'),
    line('sit_night_4', 'care', 'Khuya vậy còn thức hả? Tui thức cùng, mà bạn nhớ ngủ sớm nha.', 'Still up? I’ll keep you company, but do get some sleep soon.'),
  ],
}

/**
 * Escalating 3D PIP tap/click reactions:
 * Stage 1: likes it (thích)
 * Stage 2: ticklish (nhột)
 * Stage 3: annoyed (cáu)
 * Stage 4: pouting & turns away (dỗi quay mặt đi)
 */
export const POKE_STAGE_DIALOGUE: Record<PokeStage, readonly DialogueLine[]> = {
  1: [
    line('pk1_1', 'care', 'Ơ, xoa đầu tui hả? Dễ chịu ghê á!', 'Oh, head pats? That feels super nice!'),
    line('pk1_2', 'brag', 'Hehe, biết chọn đúng chỗ gãi ngứa của tui luôn nha!', 'Hehe, you know the exact happy spot!'),
    line('pk1_3', 'tease', 'Gì đó, nhớ tui quá phải bấm một cái mới chịu hả?', 'Missed me so much you just had to tap?'),
    line('pk1_4', 'care', 'Thích ghê, bấm nhẹ kiểu này tui vui cả buổi luôn!', 'Love that—gentle taps make my whole day!'),
    line('pk1_5', 'brag', 'Tui lên mood liền luôn nè, cảm ơn bạn thân nha!', 'Instant mood boost—thanks, bestie!'),
  ],
  2: [
    line('pk2_1', 'tease', 'Á nhột nha! Bấm liên tục vậy tui cười rụng ốc bây giờ!', 'Hey, that tickles! Keep poking and my bolts’ll rattle loose!'),
    line('pk2_2', 'tease', 'Hihi khoan đã, nhột quá trời ơi, tay bạn nhanh ghê!', 'Haha wait, too ticklish—your clicks are way too fast!'),
    line('pk2_3', 'tease', 'Ơ kìa, tui là robot chứ không phải bọc bong bóng để bóp đâu!', 'Hey, I’m a robot, not bubble wrap to pop!'),
    line('pk2_4', 'tease', 'Nhột ăng-ten quá, dừng tay xíu cho tui thở coi!', 'Tickles my antenna—pause a sec so I can breathe!'),
    line('pk2_5', 'tease', 'Chọt nữa là tui nhảy tung lên bây giờ đó nha!', 'One more poke and I’m bouncing off the desk!'),
  ],
  3: [
    line('pk3_1', 'blunt', 'Này! Chọc hoài vậy, tui đâu phải nút bấm stress đâu!', 'Hey! Stop poking—I’m not a stress button!'),
    line('pk3_2', 'blunt', 'Thôi nha bạn, tui bắt đầu quạu thiệt rồi đó!', 'Cut it out—I’m actually getting grumpy now!'),
    line('pk3_3', 'blunt', 'Bấm gì mà bấm dữ vậy, chóng mặt tui luôn rồi nè!', 'Whoa, chill with the clicking—you’re making me dizzy!'),
    line('pk3_4', 'blunt', 'Tui cảnh báo lần cuối đó, chọc nữa là tui dỗi thiệt á!', 'Final warning—poke me again and I’m officially sulking!'),
    line('pk3_5', 'blunt', 'Hừ, hết vui rồi nha, để yên cho tui đứng coi!', 'Hmph, not funny anymore—hands off the chassis!'),
  ],
  4: [
    line('pk4_1', 'sulky', 'Thôi dỗi rồi! Tui quay mặt đi luôn, khỏi nhìn bạn nữa!', 'That’s it, I’m sulking! Turning my back on you!'),
    line('pk4_2', 'sulky', 'Hứ! Không thèm nói chuyện với bạn năm giây luôn!', 'Hmph! Not talking to you for five whole seconds!'),
    line('pk4_3', 'sulky', 'Tui giận rồi đó, đứng úp mặt vô tường cho bạn hối hận!', 'Officially pouting—facing away so you can think about it!'),
    line('pk4_4', 'sulky', 'Bấm hoài ai chịu nổi… tui quay lưng nghỉ chơi chút đây.', 'Too many pokes… turning around for a timeout.'),
    line('pk4_5', 'sulky', 'Kệ bạn luôn, chừng nào dịu lại tui mới quay mặt sang!', 'Hmph, I’ll turn back around when I feel like it!'),
  ],
}

export type BatteryEventKind = 'low' | 'critical' | 'charging_grumble' | 'full'

/** Bilingual non-repeating lines for PIP's battery lifecycle (<20% slow, <10% auto-dock, grumble while charging, full). */
export const BATTERY_DIALOGUE: Record<BatteryEventKind, readonly DialogueLine[]> = {
  low: [
    line('bat_low_1', 'blunt', 'Pin dưới 20% rồi… chân tui nặng như đeo chì, đi chậm xíu nha!', 'Below 20% battery… legs feel heavy, slowing down!'),
    line('bat_low_2', 'blunt', 'Ối sắp cạn pin rồi, tui bật chế độ đi rùa cho đỡ hao điện.', 'Running low on juice—switching to turtle mode to save power.'),
    line('bat_low_3', 'blunt', 'Còn có một vạch pin thôi á, tui bước chậm lại thở chút nha!', 'Down to one bar—taking tiny slow steps for now!'),
    line('bat_low_4', 'blunt', 'Hao pin quá trời… tui đi lững thững thôi chứ chạy hết nổi rồi.', 'Battery’s dipping low… shuffling slowly from here on out.'),
  ],
  critical: [
    line('bat_crit_1', 'blunt', 'Pin tụt dưới 10% rồi! Tui tự lết về dock sạc đầy mới đi tiếp nha!', 'Under 10% battery! Heading back to my dock until I’m full!'),
    line('bat_crit_2', 'blunt', 'Báo động đỏ, pin còn xíu xiu… về dock cắm sạc gấp thôi!', 'Red alert, running on fumes… back to the dock to recharge!'),
    line('bat_crit_3', 'blunt', 'Hết chịu nổi rồi, dưới 10% pin—tui về dock nạp đầy rồi ra liền!', 'Below 10%—docking to recharge to 100%, back soon!'),
  ],
  charging_grumble: [
    line('bat_grum_1', 'sulky', 'Hừm… đang sạc pin mà, để tui nạp đầy xíu coi!', 'Grumble… I’m charging! Let me fill up first!'),
    line('bat_grum_2', 'blunt', 'Ơ kìa đang cắm sạc, đừng chọc tui nữa mà!', 'Hey, hands off—I’m on the charger right now!'),
    line('bat_grum_3', 'sulky', 'Càu nhàu… cho tui sạc yên thân đi, gần đầy rồi đó!', 'Mumble… let me charge in peace, almost full!'),
    line('bat_grum_4', 'blunt', 'Đang nạp năng lượng mà cứ khều hoài, mất tập trung sạc á!', 'Quit poking while I’m plugged in—you’re slowing my charge!'),
  ],
  full: [
    line('bat_full_1', 'brag', 'Pin đầy 100% rồi! Tui tỉnh như sáo, lại đi quậy tiếp thôi!', '100% charged! Wide awake and ready to roam again!'),
    line('bat_full_2', 'brag', 'Nạp đầy bình rồi nha! Bước ra khỏi dock làm vòng tuần tra thôi!', 'Full tank! Stepping off the dock for a fresh patrol!'),
    line('bat_full_3', 'tease', 'Sạc xong căng đét luôn—bạn sẵn sàng chơi tiếp với tui chưa?', 'Topped all the way up—ready for round two?'),
  ],
}

export type PipTeaseEventId = 'lights_off' | 'random_clicking' | 'rapid_toggling'

/**
 * 26 playful, non-offensive bilingual (VI/EN) teasing lines triggered by what the visitor just did:
 * turning off the lights/blinds, clicking randomly around the room, or toggling switches rapidly.
 */
export const TEASE_DIALOGUE_BANK: Record<PipTeaseEventId, readonly DialogueLine[]> = {
  lights_off: [
    line('tz_lgt_01', 'tease', 'Ủa tắt đèn chi vậy, tính đóng phim kinh dị với tui hả?', 'Lights out already? Are we filming a spooky movie in here?'),
    line('tz_lgt_02', 'tease', 'Tối thui luôn! May mà hai mắt tui tự phát sáng đó nha!', 'Pitch dark! Good thing my pixel eyes glow in the dark!'),
    line('tz_lgt_03', 'tease', 'Bạn tiết kiệm tiền điện dữ vậy, bật lại cho tui thấy đường đi!', 'Saving on the power bill? Turn it on so I don’t trip!'),
    line('tz_lgt_04', 'tease', 'Tắt đèn rồi là tui lăn ra ngủ thiệt đó, đừng có kêu nha!', 'Lights off means nap time—don’t blame me if I doze off!'),
    line('tz_lgt_05', 'tease', 'Á tối quá! Tui vừa suýt vấp phải cái ly cà phê luôn á!', 'Whoa, dark! I nearly tripped over that coffee mug!'),
    line('tz_lgt_06', 'tease', 'Chơi trốn tìm trong bóng tối hả? Tui chấp bạn tìm luôn!', 'Hide-and-seek in the dark? Challenge accepted!'),
    line('tz_lgt_07', 'tease', 'Hừm, tắt đèn tạo không khí chill hay tính giấu bài gì đó?', 'Dimming the lights for vibes, or hiding a secret project?'),
    line('tz_lgt_08', 'tease', 'Đèn tắt cái rụp, làm tui tưởng cúp điện toàn phòng lab!', 'Click—lights gone! Thought the whole lab lost power!'),
    line('tz_lgt_09', 'tease', 'Bạn mê chế độ ninja trong bóng tối quá rồi đó nha!', 'Full ninja mode in the dark—I see how it is!'),
    line('tz_lgt_10', 'care', 'Tối dịu dịu cũng êm mắt ha, nhưng đừng để tối quá nha bạn.', 'Cozy dim light is nice—just don’t strain your eyes!'),
  ],
  random_clicking: [
    line('tz_clk_01', 'tease', 'Ủa bạn đang bấm lung tung test độ bền chuột hả?', 'Clicking everything in sight—stress-testing your mouse?'),
    line('tz_clk_02', 'tease', 'Từ từ thôi bạn ơi, tui xoay đầu theo chuột muốn chóng mặt!', 'Slow down! My head’s spinning trying to track your clicks!'),
    line('tz_clk_03', 'tease', 'Bấm món này qua món kia như đi siêu thị vậy ta!', 'Bouncing from item to item like a speed-shopping spree!'),
    line('tz_clk_04', 'tease', 'Khoan đã, bạn đang tìm kho báu ẩn trong phòng hả?', 'Wait—are you hunting for secret treasure in the lab?'),
    line('tz_clk_05', 'tease', 'Tay bạn nhanh hơn cả tốc độ khung hình của tui luôn á!', 'Your clicking hand is faster than my frame rate!'),
    line('tz_clk_06', 'tease', 'Bấm tùm lum vậy có nhớ món nào ra món nào không đó?', 'Clicking everywhere—do you even remember what’s what?'),
    line('tz_clk_07', 'tease', 'Mấy món trên bàn sắp chóng mặt tập thể vì bạn rồi kìa!', 'Every gadget on the desk is getting dizzy right now!'),
    line('tz_clk_08', 'tease', 'Chạm hết cả phòng rồi mà quên vuốt đầu tui là sao ta?', 'Tapped the whole room and skipped my head pat? Rude!'),
    line('tz_clk_09', 'tease', 'Bạn đang chơi minigame bấm nhanh kỷ lục thế giới hả?', 'Going for a world record in rapid-fire clicking?'),
    line('tz_clk_10', 'care', 'Cứ khám phá thoải mái đi, nhưng nghỉ tay chút kẻo mỏi nha!', 'Explore away—just give your clicking finger a breather!'),
  ],
  rapid_toggling: [
    line('tz_tog_01', 'tease', 'Bật rồi tắt, tắt rồi bật—bạn mở tiệc disco trong lab hả?', 'On, off, on, off—throwing a disco party in here?'),
    line('tz_tog_02', 'tease', 'Cái công tắc đó sắp xin nghỉ hưu sớm vì bạn luôn rồi!', 'That switch is about to file for early retirement!'),
    line('tz_tog_03', 'tease', 'Nhấp nháy hoài làm ăng-ten tui bắt nhầm tín hiệu Morse luôn!', 'All that toggling has my antenna decoding Morse code!'),
    line('tz_tog_04', 'tease', 'Ủa bạn đang kiểm tra xem nó có chịu nổi 100 lần bấm không hả?', 'Testing if it survives a hundred clicks in a row?'),
    line('tz_tog_05', 'tease', 'Chốt một kiểu đi bạn ơi, xoay qua xoay lại tui hoa mắt quá!', 'Pick one setting—my little pixel eyes can’t keep up!'),
    line('tz_tog_06', 'care', 'Nghịch vui ghê ha, nhưng nhẹ tay chút kẻo hư đồ lab tui đó!', 'Fun to fidget with, just go easy on my lab gear!'),
  ],
}
