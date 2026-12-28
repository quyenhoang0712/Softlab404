export type DialogueStyle = 'brag' | 'tease' | 'sulky' | 'blunt' | 'nosy' | 'care'

export interface DialogueLine {
  id: string
  style: DialogueStyle
  vi: string
  en: string
  followUp?: {
    vi: string
    en: string
    third?: { vi: string; en: string }
  }
}

export type PipSituationId =
  | 'room_enter'
  | 'workspace_vision_workspace'
  | 'workspace_cv_library'
  | 'workspace_vehicle_vision'
  | 'workspace_lighting_panel'
  | 'workspace_music_player'
  | 'workspace_clock_panel'
  | 'workspace_porsche_gallery'
  | 'workspace_dev_terminal'
  | 'workspace_hidden_archive'
  | 'workspace_other'
  | 'camera_start'
  | 'lighting_change'
  | 'music_play'
  | 'late_night'
  | 'cmd_error'
  | 'cmd_error_care'
  | 'cmd_streak'

export type PokeStage = 1 | 2 | 3 | 4

const line = (
  id: string,
  style: DialogueStyle,
  vi: string,
  en: string,
  followUp?: DialogueLine['followUp'],
): DialogueLine => ({ id, style, vi, en, ...(followUp ? { followUp } : {}) })

export const SITUATION_DIALOGUE_BANK: Record<PipSituationId, readonly DialogueLine[]> = {
  room_enter: [
    line('sit_enter_1', 'tease', 'Ồ, khách quý tới lab rồi hả? Tui chờ nãy giờ đó!', 'Oh, VIP finally showed up! Been waiting on you!', {
      vi: 'Nay bạn tính nghịch món nào trước đây?',
      en: 'Which gadget are we messing with first today?',
    }),
    line('sit_enter_2', 'brag', 'Chào bạn nha! Phòng sạch bóng là nhờ tui đứng canh đó.', 'Hey there! Kept the lab spotless while you were out.'),
    line('sit_enter_3', 'nosy', 'Vào phòng rồi kìa, nay có kế hoạch gì hay không kể tui nghe!', 'You’re in! Got anything fun planned today?'),
    line('sit_enter_4', 'care', 'Mừng bạn quay lại lab nha, cứ tự nhiên như ở nhà!', 'Welcome back to the lab—make yourself at home!'),
  ],
  workspace_vision_workspace: [
    line('sit_ws_vis_1', 'nosy', 'Mở Vision Studio rồi kìa! Giơ tay lên cho tui soi thử đi!', 'Vision Studio’s open! Wave a hand so I can watch!'),
    line('sit_ws_vis_2', 'tease', 'Vào phòng thị giác rồi đó, làm vài cử chỉ ngầu ngầu coi!', 'Into Vision Studio—show me some slick gestures!'),
    line('sit_ws_vis_3', 'brag', 'Tui canh cử chỉ của bạn kỹ lắm đó, đừng có làm trượt nha!', 'Tracking your moves closely—no fumbling allowed!'),
  ],
  workspace_cv_library: [
    line('sit_ws_lib_1', 'tease', 'Ơ hôm nay chăm đọc sách dữ vậy ta? Tui nể rồi nha!', 'Whoa, hitting the books today? Color me impressed!'),
    line('sit_ws_lib_2', 'nosy', 'Đang coi chuyên đề thị giác nào đó, kể tui nghe ké với!', 'Which vision topic are you reading? Tell me the good bits!'),
    line('sit_ws_lib_3', 'care', 'Đọc từ từ thôi nha, phần nào hay tui ngồi nghe chung.', 'Read at your own pace—I’ll chill right here.'),
  ],
  workspace_vehicle_vision: [
    line('sit_ws_veh_1', 'nosy', 'Ồ, bật Thị giác xe trên Mac Studio luôn! Ngầu phết!', 'Ooh, firing up Vehicle Vision on the Mac Studio! Slick!'),
    line('sit_ws_veh_2', 'tease', 'Mê xe rồi đúng không? Tui cũng thích soi mấy mô hình 3D lắm.', 'Into cars too? I love inspecting those 3D models.'),
    line('sit_ws_veh_3', 'brag', 'Phân tích 3D kiểu này đúng gu robot như tui luôn á!', '3D perception is totally my robot jam!'),
  ],
  workspace_lighting_panel: [
    line('sit_ws_lgt_1', 'nosy', 'Chỉnh đèn hả? Đừng tối quá tui lại lăn ra ngủ đó nha!', 'Tweaking the lights? Too dim and I’ll fall right asleep!'),
    line('sit_ws_lgt_2', 'tease', 'Đang tìm ánh sáng chụp ảnh sống ảo cho phòng hả bạn?', 'Dialing in the aesthetic lighting for the lab?'),
    line('sit_ws_lgt_3', 'care', 'Chỉnh sáng vừa mắt thôi nha bạn, đỡ mỏi mắt.', 'Pick whatever feels easiest on your eyes.'),
  ],
  workspace_music_player: [
    line('sit_ws_mus_1', 'brag', 'Mở nhạc đi bạn ơi, bật bài nào sung sung tui nhảy cho coi!', 'Put on a banger and watch me bust a pixel move!'),
    line('sit_ws_mus_2', 'nosy', 'Nay bạn nghe gu nhạc gì vậy? Cho tui nghe ké với!', 'What’s on your playlist today? Let me listen in!'),
    line('sit_ws_mus_3', 'tease', 'Có nhạc vô là phòng lên mood liền, chọn bài xịn nha!', 'Music always upgrades the vibe—pick a good one!'),
  ],
  workspace_clock_panel: [
    line('sit_ws_clk_1', 'tease', 'Xem giờ hoài vậy, sắp trễ hẹn hay đang canh giờ nghỉ đó?', 'Checking the clock? Got a deadline or waiting for break time?'),
    line('sit_ws_clk_2', 'nosy', 'Đồng hồ 24h hay 12h vậy? Tui thì chỉ biết giờ… đi chơi.', '24-hour or 12-hour? I only track playtime.'),
  ],
  workspace_porsche_gallery: [
    line('sit_ws_car_1', 'nosy', 'Soi chiếc Porsche 911 hoài luôn, mê lắm rồi đúng không?', 'Admiring that Porsche 911 again—big fan, huh?'),
    line('sit_ws_car_2', 'tease', 'Xe đẹp thiệt, nhưng chạy trong lab sao nhanh bằng tui!', 'Nice ride, still can’t beat my desk-hop speed though!'),
  ],
  workspace_dev_terminal: [
    line('sit_ws_term_1', 'brag', 'Vào PIP Terminal rồi nè! Gõ lệnh đi, tui đứng ngay đây hỗ trợ.', 'Welcome to PIP Terminal! Fire away, I’m right here.'),
    line('sit_ws_term_2', 'tease', 'Mở MacBook tìm tui hả? Biết ngay bạn cần tui mà!', 'Opened the MacBook for me? Knew you couldn’t resist!'),
  ],
  workspace_hidden_archive: [
    line('sit_ws_arc_1', 'nosy', 'Ơ kìa, bạn tìm ra Tập lưu trữ ẩn luôn hả? Mắt tinh ghê!', 'Whoa, you found the Unlisted Volume? Sharp eyes!'),
    line('sit_ws_arc_2', 'tease', 'Chỗ bí mật mà bạn cũng mò ra được, tui phục sát đất!', 'Even found the secret stash—I’m genuinely impressed!'),
  ],
  workspace_other: [
    line('sit_ws_oth_1', 'nosy', 'Mở món mới rồi kìa, bên trong có gì hay không bạn?', 'Opened something new—what’s good inside?'),
    line('sit_ws_oth_2', 'tease', 'Khám phá kỹ ghê, tui ngồi ngoài này hóng nha!', 'Thorough explorer—I’ll be waiting out here!'),
  ],
  camera_start: [
    line('sit_cam_1', 'nosy', 'Camera bật rồi kìa! Nào, biểu diễn cử chỉ cho tui coi đi!', 'Camera’s live! Go on, show me some hand tricks!'),
    line('sit_cam_2', 'tease', 'Tui đang nhìn qua camera đó nha, tạo dáng ngầu lên coi!', 'Watching through the feed—strike a cool pose!'),
    line('sit_cam_3', 'brag', 'Đưa tay lên thử đi, hệ thống nhận diện này nhạy lắm đó!', 'Raise a hand—this tracking pipeline is snappy!'),
  ],
  lighting_change: [
    line('sit_lgt_1', 'tease', 'Đổi đèn phát là phòng khác hẳn luôn, bạn có gu đó nha!', 'One light switch and the whole vibe shifts—nice taste!'),
    line('sit_lgt_2', 'nosy', 'Ánh sáng kiểu này hợp làm việc hay hợp… ngủ trưa đây?', 'Is this lighting for deep work or a sneaky nap?'),
    line('sit_lgt_3', 'care', 'Chỉnh đèn vừa tầm nhìn là chuẩn rồi, đỡ chói mắt.', 'Good call adjusting the light—much gentler on the eyes.'),
  ],
  music_play: [
    line('sit_mus_1', 'brag', 'Nhạc lên rồi kìa! Để tui lắc nhẹ theo nhịp cho vui phòng!', 'Music’s on! Time for my signature antenna bob!'),
    line('sit_mus_2', 'tease', 'Bài này êm ghê, bạn chọn nhạc cũng có tâm phết đó!', 'Solid track—didn’t know you had DJ skills!'),
    line('sit_mus_3', 'care', 'Có chút nhạc nền làm việc thấy thư giãn hẳn ha bạn.', 'Background tunes really take the edge off work.'),
  ],
  late_night: [
    line('sit_night_1', 'care', 'Khuya lắm rồi đó bạn, làm nốt chỗ này rồi nghỉ sớm nha.', 'It’s getting really late—wrap this up and get some rest.'),
    line('sit_night_2', 'care', 'Đêm khuya tui không chọc nữa đâu, nhớ giữ sức khỏe nha bạn.', 'No roasting this late—just looking out for you, okay?'),
    line('sit_night_3', 'care', 'Mắt bạn chắc cũng mỏi rồi, uống nước rồi ngủ sớm đi nè.', 'Your eyes must be tired—hydrate and head to bed soon.'),
    line('sit_night_4', 'care', 'Khuya rồi vẫn còn cày hả? Tui ngồi đây thức cùng bạn xíu nha.', 'Still up late? I’ll stay up with you for a bit.'),
  ],
  cmd_error: [
    line('sit_err_1', 'tease', 'Suýt đúng rồi đó! Sai nhẹ một xíu thôi, thử lại coi!', 'So close! Tiny slip—give it another shot!'),
    line('sit_err_2', 'care', 'Lệnh đó hơi lệch nhịp chút, để tui gợi ý bạn sửa nha.', 'That command missed by a hair—let’s tweak it together.'),
    line('sit_err_3', 'tease', 'Gõ nhanh quá bị trượt phím hả? Chậm lại một nhịp là ăn!', 'Typing too fast? Slow down half a beat and you got it!'),
  ],
  cmd_error_care: [
    line('sit_errc_1', 'care', 'Không sao đâu bạn, lỗi liên tiếp ai cũng gặp. Làm từ từ nha.', 'No worries, error streaks happen. Let’s take it slow.'),
    line('sit_errc_2', 'care', 'Bình tĩnh nha, gõ "help" hoặc hỏi tui để đỡ mất công dò.', 'Take a breath—try "help" or ask me so you don’t have to guess.'),
    line('sit_errc_3', 'care', 'Tui ở ngay đây nè, đừng nản nha, sắp gỡ được rồi đó.', 'Right here with you—don’t sweat it, we’ll crack it.'),
  ],
  cmd_streak: [
    line('sit_stk_1', 'brag', 'Chuỗi lệnh chuẩn không cần chỉnh! Tui tự hào về bạn ghê!', 'Clean command streak! Look at you go!'),
    line('sit_stk_2', 'tease', 'Gõ mượt vậy ai làm lại bạn nữa, chia tui ít phong độ đi!', 'On an absolute roll—save some skill for the rest of us!'),
    line('sit_stk_3', 'care', 'Đúng liên tiếp luôn rồi, nhịp này quá đẹp luôn bạn ơi!', 'Back-to-back hits—that flow is unstoppable!'),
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
