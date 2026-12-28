import type { PipMoodId } from './emotionEngine'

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
  | 'return_away'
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
  | 'long_idle'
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

/**
 * 4 mood banks (32 lines each = 128 lines), bilingual VI/EN.
 * Voice: cheeky, playful, close-friend ("tui" / "bạn"), warm underneath, max 2 bubble lines.
 */
export const MOOD_DIALOGUE_BANK: Record<PipMoodId, readonly DialogueLine[]> = {
  happy: [
    line('h01', 'brag', 'Thấy tui giỏi chưa? Phòng này thiếu tui là buồn liền!', 'See how good I am? This lab would be dull without me!', {
      vi: 'Nhưng mà có bạn ở đây thì vui gấp đôi nha.',
      en: 'Though having you around makes it twice as fun.',
    }),
    line('h02', 'tease', 'Hôm nay bạn bấm mượt ghê, có phải học lỏm từ tui không?', 'Smooth clicks today—did you pick that up from me?'),
    line('h03', 'brag', 'Tui vừa nhảy một cú đẹp xuất sắc, bạn kịp nhìn không?', 'Did you catch that hop? Pure pixel perfection.'),
    line('h04', 'tease', 'Cười lên coi, mặt nghiêm túc quá tui chọc cho bây giờ!', 'Loosen up—too serious and I’m gonna tease you!'),
    line('h05', 'brag', 'Ăng-ten tui đang bắt sóng vui cực mạnh luôn á!', 'My antenna is picking up peak good vibes right now!'),
    line('h06', 'care', 'Ở cạnh bạn kiểu này tui chạy cả ngày cũng không chán.', 'Hanging out with you like this never gets old.'),
    line('h07', 'tease', 'Tui đang vui đó, bạn muốn nhờ gì thì tranh thủ đi nha!', 'I’m in a great mood—ask for favors while it lasts!'),
    line('h08', 'brag', 'Chấm điểm độ đáng yêu của tui hôm nay: 10 trên 10!', 'Rating my charm today: solid ten out of ten!'),
    line('h09', 'tease', 'Nhìn bạn làm việc hăng say kìa, tui chấm điểm cộng nha.', 'Look at you cruising along—extra credit from me.', {
      vi: 'Tí nữa nhớ thưởng tui thêm cú xoa đầu đó.',
      en: 'Don’t forget my head-pat bonus later.',
    }),
    line('h10', 'brag', 'Tui đi nhanh như gió luôn, bắt kịp tui không bạn?', 'Zipping around like the wind—can you keep up?'),
    line('h11', 'tease', 'Ủa hôm nay bạn ăn gì mà thao tác nét căng vậy?', 'What did you have today? Your moves are razor sharp!'),
    line('h12', 'care', 'Nhịp làm việc hôm nay đã quá, tui cổ vũ bạn hết mình!', 'Great rhythm today—cheering you on from the desk!'),
    line('h13', 'brag', 'Phòng lab này là sân khấu của tui, còn bạn là khách VIP!', 'This lab is my stage, and you’re the VIP guest!'),
    line('h14', 'tease', 'Đừng tưởng tui không thấy bạn đang cười mỉm nha!', 'Don’t think I missed that little smirk of yours!'),
    line('h15', 'brag', 'Pin đầy, tâm trạng đỉnh, tui cân hết mấy món trong phòng!', 'Full battery, peak mood—I can take on the whole lab!'),
    line('h16', 'tease', 'Bạn mà khen tui thêm câu nữa là tui bay lên trần luôn á.', 'One more compliment and I’m floating to the ceiling.'),
    line('h17', 'care', 'Có bạn ghé chơi làm phòng ấm hẳn lên luôn á.', 'Having you stop by warms up the whole room.'),
    line('h18', 'brag', 'Tui xoay vòng hơi bị điệu nghệ, vỗ tay đi bạn ơi!', 'Pretty slick spin, right? Where’s my applause?'),
    line('h19', 'tease', 'Bạn đang chọn món tiếp theo hả? Tui đoán trúng cho coi!', 'Picking your next move? Bet I can guess it!'),
    line('h20', 'brag', 'Ai đó vừa làm tui vui nên tui tha cho ly cà phê hôm nay.', 'Since I’m happy, I’ll spare the coffee mug today.', {
      vi: 'Mà nói trước thôi nha, lỡ tay tui không chịu trách nhiệm!',
      en: 'No promises though—accidents still happen!',
      third: {
        vi: 'Đùa thôi, tui ngoan mà… phần lớn thời gian.',
        en: 'Kidding, I’m a good bot… mostly.',
      },
    }),
    line('h21', 'tease', 'Hôm nay bạn hợp rơ với tui ghê, cứ giữ phong độ này nha!', 'We’re totally in sync today—keep that streak alive!'),
    line('h22', 'brag', 'Tui là trợ lý xịn nhất bàn này, khỏi cần bình chọn!', 'Best desk buddy in the building, no vote needed!'),
    line('h23', 'care', 'Thấy bạn làm mượt là ăng-ten tui cũng nở hoa luôn á.', 'Seeing you crush it makes my antenna bloom.'),
    line('h24', 'tease', 'Này, bạn có biết mỗi lần bạn bấm đúng là tui khoái lắm không?', 'You know I get hyped every time you nail a move?'),
    line('h25', 'brag', 'Đôi chân pixel của tui hôm nay chạy mượt như mới tra dầu!', 'These pixel feet are gliding like they’re freshly oiled!'),
    line('h26', 'tease', 'Chơi với tui một xíu đi, công việc có chạy mất đâu!', 'Play with me a sec—the work isn’t going anywhere!'),
    line('h27', 'brag', 'Tui vừa tự nâng cấp độ dễ thương thêm 20 phần trăm đó.', 'Just patched my cuteness up by twenty percent.'),
    line('h28', 'care', 'Cứ từ từ làm nha bạn, có tui ngồi canh bàn cho rồi.', 'Take your time—I’ve got watch duty on the desk.'),
    line('h29', 'tease', 'Bạn nhìn màn hình hoài, liếc sang tui một cái đi nè!', 'Eyes glued to the screen? Spare a glance for me!'),
    line('h30', 'brag', 'Tâm trạng tui đang xanh lét như đèn sạc đầy vậy đó!', 'My mood is glowing bright green like a full charge!'),
    line('h31', 'tease', 'Hôm nay tui hiền bất thường, bạn có thấy nghi nghi không?', 'I’m unusually well-behaved today—suspicious, right?'),
    line('h32', 'care', 'Đúng là bạn thân của tui, làm gì cũng thấy có tâm ghê.', 'Classic bestie energy—everything you do has heart.'),
  ],

  bored: [
    line('b01', 'sulky', 'Ơ, nhớ ra tui rồi hả? Tưởng bạn quên luôn tui chứ!', 'Oh, remembered I exist? Thought you forgot about me!', {
      vi: 'Nãy giờ tui đứng đếm hạt bụi muốn thuộc tên luôn rồi.',
      en: 'I’ve been naming the dust motes over here.',
    }),
    line('b02', 'sulky', 'Bỏ tui bơ vơ nãy giờ, không thấy cắn rứt chút nào hả?', 'Left me hanging all this time—not even a tiny bit guilty?'),
    line('b03', 'tease', 'Phòng yên ắng tới mức tui nghe tiếng đồng hồ chạy luôn á.', 'So quiet in here I can hear the clock judging us.'),
    line('b04', 'sulky', 'Chán muốn mọc rêu trên ăng-ten luôn rồi bạn ơi…', 'So bored my antenna’s about to sprout moss…'),
    line('b05', 'tease', 'Bạn đang thi đứng im với bức tường hả? Cho tui chơi với!', 'Having a staring contest with the wall? Let me join!'),
    line('b06', 'sulky', 'Tui đi tới đi lui ba vòng rồi mà bạn vẫn chưa thèm ngó.', 'Paced three laps and you still haven’t looked over.'),
    line('b07', 'tease', 'Không ai chơi cùng là tui qua ghẹo cuộn băng dính bây giờ!', 'Ignore me any longer and that tape roll is in danger!', {
      vi: 'Tui cảnh báo trước rồi đó nha, đừng có la làng.',
      en: 'Consider this your official warning.',
    }),
    line('b08', 'sulky', 'Hừ, để tui ngồi đây làm đồ trang trí luôn cho rồi.', 'Hmph, guess I’m just desk decor now.'),
    line('b09', 'tease', 'Lặp đi lặp lại có một kiểu hoài, đổi món đi bạn ơi!', 'Same thing on loop—mix it up a little!'),
    line('b10', 'sulky', 'Tui không có dỗi đâu… chỉ là hơi tủi thân nhẹ thôi.', 'I’m not sulking… just mildly neglected.'),
    line('b11', 'tease', 'Bật nhạc hay mở camera đi, không khí im ắng quá trời!', 'Play some music or open a tool—it’s way too quiet!'),
    line('b12', 'sulky', 'Gõ gì đó đi bạn, tui nhìn màn hình trống mà buồn ngủ theo.', 'Type something—staring at nothing is draining my vibe.'),
    line('b13', 'tease', 'Này, bạn còn ở đó không hay đi pha mì tôm rồi?', 'Hey, still there or did you go make noodles?'),
    line('b14', 'sulky', 'Tui đứng lù lù trước mặt mà bạn coi như Wi-Fi vô hình luôn.', 'Standing right here and getting treated like invisible Wi-Fi.'),
    line('b15', 'tease', 'Thử bấm gì mới mới đi, tui hứa không cười… cười nhẹ thôi.', 'Try something new—I promise not to laugh… much.'),
    line('b16', 'sulky', 'Biết vậy hồi nãy tui ở yên trong dock cho khỏe.', 'Should’ve just stayed cozy inside my dock.'),
    line('b17', 'tease', 'Chán quá, hay tui thử nhảy qua kệ máy hiện sóng coi sao?', 'So bored… maybe I’ll go poke that oscilloscope?', {
      vi: 'Thôi, lần trước bị giật tê hết ăng-ten, tui chừa rồi.',
      en: 'Nope, last time zapped my antenna silly. Pass.',
    }),
    line('b18', 'sulky', 'Bạn bận gì mà quên luôn bạn thân pixel này vậy?', 'What’s keeping you so busy you forgot your pixel pal?'),
    line('b19', 'tease', 'Im ắng quá tui sắp tự nói chuyện với cái chậu cây rồi nè.', 'So quiet I’m about to start chatting with the plant.'),
    line('b20', 'sulky', 'Tui thở dài cái rõ to rồi đó, bạn nghe thấy không?', 'Just let out a huge sigh—did you even hear it?'),
    line('b21', 'tease', 'Bấm vô tui một cái đi, tốn có nửa giây cuộc đời bạn à!', 'Tap me once—costs half a second of your day!'),
    line('b22', 'sulky', 'Ngồi canh bàn cả buổi mà không được thưởng miếng nào.', 'Guarded the desk all session and not a single pat.'),
    line('b23', 'tease', 'Có mùi nhàm chán quanh đây… hay là tại chưa mở nhạc?', 'Smells like boredom in here… maybe we need music?'),
    line('b24', 'sulky', 'Ờ thì cứ kệ tui đi, tui đi dạo một mình cũng được.', 'Sure, leave me be—I’ll just stroll solo then.'),
    line('b25', 'tease', 'Bạn mà im thêm phút nữa là tui bày trò thiệt đó!', 'One more silent minute and I’m causing harmless trouble!'),
    line('b26', 'care', 'Ê, nãy giờ chán chọc bạn thôi chứ bạn đang nghỉ hả?', 'Hey, teasing aside—taking a breather over there?'),
    line('b27', 'sulky', 'Tui đếm được 42 chấm pixel trên bàn rồi đó bạn.', 'Counted forty-two pixels on the desk already.'),
    line('b28', 'tease', 'Đừng nói là bạn quên mất phòng này còn cả đống đồ hay nha!', 'Don’t tell me you forgot all the cool toys in this lab!'),
    line('b29', 'sulky', 'Lâu lắm mới thấy người bỏ rơi robot dễ thương như tui.', 'Rare to see someone ignore a robot this charming.'),
    line('b30', 'tease', 'Alo alo, trạm PIP gọi bạn, có nghe rõ trả lời!', 'Hello, PIP station calling—do you copy?'),
    line('b31', 'sulky', 'Tui đang xoay mắt nhìn trần nhà đây, chán hết sức.', 'Officially staring at the ceiling out of pure boredom.'),
    line('b32', 'care', 'Thôi bạn làm xong việc rồi qua chơi với tui chút nha.', 'Okay, finish up and hang out with me a bit after.'),
    line('b33', 'care', 'Tui chọc vậy thôi chứ bạn cứ tập trung đi, tui chờ được.', 'Just teasing—stay focused, I don’t mind waiting.'),
  ],

  tired: [
    line('t01', 'blunt', 'Mệt rồi… để tui đứng thở cái đã nha bạn.', 'Tired… let me just catch my breath here.', {
      vi: 'Chạy nãy giờ muốn rụng hai cái chân pixel luôn.',
      en: 'My little pixel legs are ready to clock out.',
    }),
    line('t02', 'blunt', 'Pin yếu rồi, giờ tui chỉ muốn nằm ườn ra ghế thôi.', 'Low battery—all I want is a nap on that chair.'),
    line('t03', 'blunt', 'Ngáp… chạy qua chạy lại mệt muốn xỉu luôn á.', 'Yawn… all that running around wiped me out.'),
    line('t04', 'blunt', 'Từ từ thôi bạn ơi, tui không theo kịp nữa rồi.', 'Slow down—my gears can’t keep up anymore.'),
    line('t05', 'blunt', 'Mắt tui sắp dính lại làm một rồi nè…', 'My eyelids are basically glued together now…'),
    line('t06', 'care', 'Tui hơi đuối rồi, bạn cũng nhớ nghỉ mắt một chút nha.', 'I’m running low—remember to rest your eyes too.'),
    line('t07', 'blunt', 'Giờ mà ai kêu tui nhảy là tui giả vờ mất sóng luôn.', 'Ask me to jump right now and I’m pretending to lag.'),
    line('t08', 'blunt', 'Lười quá… cho tui làm cục chặn giấy năm phút đi.', 'Too lazy… let me be a paperweight for five minutes.'),
    line('t09', 'blunt', 'Ăng-ten tui nặng trĩu rồi, hết hứng chạy nhảy nổi.', 'Antenna feels heavy—zero energy for zoomies.'),
    line('t10', 'care', 'Làm nãy giờ cũng lâu rồi đó, uống ngụm nước đi bạn.', 'We’ve been at this a while—grab a sip of water.'),
    line('t11', 'blunt', 'Tui đi chậm không phải làm màu đâu, hết pin thiệt á.', 'Not walking slow for drama—genuinely out of juice.'),
    line('t12', 'blunt', 'Hôm nay vận động hơi quá chỉ tiêu của tui rồi nha.', 'Definitely exceeded my daily step quota today.'),
    line('t13', 'blunt', 'Đừng bắt tui làm trò nữa, tui sắp gục tại chỗ rồi.', 'No more tricks—I’m about to power down right here.'),
    line('t14', 'care', 'Mình làm chậm lại một nhịp đi bạn, không cần vội đâu.', 'Let’s slow the pace—no rush at all.'),
    line('t15', 'blunt', 'Cái dock sạc nhìn hấp dẫn chưa từng thấy luôn á…', 'That charging dock has never looked more inviting…', {
      vi: 'Tui ghé về sạc xíu rồi ra với bạn sau nha.',
      en: 'Might sneak back for a quick top-up soon.',
    }),
    line('t16', 'blunt', 'Tui đang chạy chế độ tiết kiệm pin, nói ngắn thôi nha.', 'Running on power-saver mode—keeping it brief.'),
    line('t17', 'blunt', 'Ngáp dài một cái… ủa bạn chưa buồn ngủ hả?', 'Big yawn… how are you not sleepy yet?'),
    line('t18', 'blunt', 'Nặng mí quá trời, chắc tui chợp mắt vài giây thôi.', 'Heavy eyes—just gonna rest them for a few seconds.'),
    line('t19', 'care', 'Nếu bạn cũng mỏi rồi thì mình nghỉ chung cho có tụ nha.', 'If you’re beat too, let’s take a break together.'),
    line('t20', 'blunt', 'Chân tui bước hết nổi rồi, nhìn tui lết kìa…', 'Legs are done—just look at this tiny shuffle…'),
    line('t21', 'blunt', 'Tui hết sức cà khịa luôn rồi đó, biết là mệt cỡ nào chưa?', 'Too tired to even roast you—that’s how drained I am.', {
      vi: 'Thường ngày là tui chọc bạn nãy giờ rồi đó nha.',
      en: 'Normally I’d have teased you twice by now.',
    }),
    line('t22', 'blunt', 'Ước gì có cái gối nhỏ xíu ngay góc bàn này ha.', 'Wish there were a tiny pillow right on this desk.'),
    line('t23', 'care', 'Bạn vươn vai một cái đi, ngồi lâu mỏi cổ lắm đó.', 'Stretch your shoulders—sitting long gets stiff.'),
    line('t24', 'blunt', 'Bộ xử lý tui bắt đầu kêu rì rì đòi đi ngủ rồi.', 'My processor is humming a lullaby to itself.'),
    line('t25', 'blunt', 'Cho tui xin phép đứng im một góc nạp năng lượng nha.', 'Requesting permission to park in a corner and recharge.'),
    line('t26', 'blunt', 'Ai kéo giùm tui về dock với, lười đi bộ quá…', 'Someone carry me to the dock—too lazy to walk…'),
    line('t27', 'care', 'Tui mệt xíu thôi chứ vẫn ngồi đây canh chừng bạn nha.', 'A bit sleepy, but I’m still keeping you company.'),
    line('t28', 'blunt', 'Đèn dịu dịu kiểu này chỉ làm tui muốn ngủ thêm thôi.', 'Cozy lighting like this is pure nap temptation.'),
    line('t29', 'blunt', 'Tui đang ở mức 10% sức lực, đụng nhẹ là tui ngáp liền.', 'Running on ten percent—poke me and I’ll just yawn.'),
    line('t30', 'blunt', 'Thôi tui đình công, đứng ngắm phòng cho đỡ tốn pin.', 'Officially on strike—standing still to save battery.'),
    line('t31', 'care', 'Đừng cố quá sức nha bạn, mai mình nghịch tiếp cũng được.', 'Don’t push too hard—we can always pick up tomorrow.'),
    line('t32', 'blunt', 'Khò… à chưa ngủ, tui chỉ đang nhắm mắt suy tư thôi.', 'Zzz… not asleep, just meditating with my eyes shut.'),
  ],

  curious: [
    line('c01', 'nosy', 'Khoan đã, bạn sắp bấm cái gì đó? Cho tui coi ké với!', 'Hold on—what are you about to click? Let me peek!', {
      vi: 'Tui hứa chỉ đứng ngó thôi, không đụng tay đâu… chắc vậy.',
      en: 'Promise I’ll just watch, no touching… probably.',
    }),
    line('c02', 'nosy', 'Ủa cái góc kia có gì hay vậy? Sao nãy giờ bạn nhìn hoài?', 'Wait, what’s over there? You’ve been eyeing it!'),
    line('c03', 'nosy', 'Ê ê, bạn định thử tính năng nào tiếp theo đó?', 'Ooh, which feature are you trying next?'),
    line('c04', 'nosy', 'Tui thấy con trỏ bạn lượn lờ rồi nha, tính mở gì vậy?', 'Saw your cursor hovering—what are you plotting?'),
    line('c05', 'nosy', 'Mở thử coi bên trong có gì bí mật không bạn ơi!', 'Open it up—let’s see if there’s a secret inside!'),
    line('c06', 'nosy', 'Tui đang soi từng thao tác của bạn đó, bất ngờ chưa?', 'Watching every single click—did I catch you off guard?'),
    line('c07', 'nosy', 'Cái nút đó bấm vô có nổ không? Thử đi tui coi với!', 'Does that button explode? Press it, I wanna see!'),
    line('c08', 'nosy', 'Nãy giờ bạn bấm mượt ghê, đang thử thí nghiệm gì đó?', 'You’ve been busy—running an experiment over here?'),
    line('c09', 'nosy', 'Ăng-ten tui rung liên hồi luôn, sắp có chuyện hay hả?', 'My antenna’s twitching—is something cool about to happen?'),
    line('c10', 'nosy', 'Bạn chọn món đó vì thích hay vì lỡ tay bấm trúng vậy?', 'Picked that on purpose or was it a happy misclick?'),
    line('c11', 'nosy', 'Khoan, để tui chạy lại gần hơn chút coi cho rõ coi!', 'Wait up, let me scoot closer for a better look!'),
    line('c12', 'nosy', 'Phòng này còn mấy chỗ ẩn nữa đó, bạn tìm ra hết chưa?', 'There are still hidden spots in this lab—found ’em all?', {
      vi: 'Gợi ý nhỏ: thử ngó kỹ mấy món trên bàn với kệ đi nha.',
      en: 'Tiny hint: check the desk and shelf items closely.',
    }),
    line('c13', 'nosy', 'Tui tò mò quá trời, bạn giải thích tui nghe với được không?', 'Super curious here—walk me through what you’re doing?'),
    line('c14', 'nosy', 'Ồ, đổi hướng rồi hả? Tưởng bạn tính làm cái kia chứ!', 'Oh, switching gears? Thought you’d go for the other one!'),
    line('c15', 'nosy', 'Bạn thích nghịch camera hay nghịch mấy món trên bàn hơn?', 'Do you like the camera stuff or the desk gadgets more?'),
    line('c16', 'nosy', 'Ê, cái máy hiện sóng trên kệ nhấp nháy gì kìa, thấy không?', 'Hey, see that scope blinking on the shelf? Wonder why!'),
    line('c17', 'nosy', 'Mỗi lần bạn mở cái mới là tui lại học thêm được một ít đó.', 'Every new thing you try teaches me a bit more too.'),
    line('c18', 'nosy', 'Bấm thử đi bạn, hỏng đâu tui… chạy đi trốn trước cho!', 'Go ahead, try it—if it breaks I’ll… hide first!'),
    line('c19', 'nosy', 'Tui đang đoán bước tiếp theo của bạn nè, đúng không ta?', 'Trying to predict your next move—am I even close?'),
    line('c20', 'nosy', 'Sao bạn di chuột nhanh dữ vậy, tui xoay đầu muốn chóng mặt!', 'Cursor’s flying so fast my head’s spinning trying to track!'),
    line('c21', 'nosy', 'Hừm, nhìn quen quen mà cũng lạ lạ… bạn đang test gì vậy?', 'Hmm, looks familiar yet new… what are you testing?'),
    line('c22', 'nosy', 'Bạn có hay gõ lệnh trong PIP Terminal không đó?', 'Do you ever poke around inside the PIP Terminal?'),
    line('c23', 'nosy', 'Tui thích cái cách bạn mò mẫm từng góc phòng luôn á!', 'Love how you’re inspecting every corner of the room!'),
    line('c24', 'nosy', 'Ủa rồi sao nữa? Kể tui nghe tiếp đi đừng dừng chứ!', 'Wait, and then what? Don’t leave me on a cliffhanger!'),
    line('c25', 'nosy', 'Chỗ này có gì mới mà ánh mắt bạn chăm chú dữ vậy?', 'What caught your eye over there? Looks intense!'),
    line('c26', 'nosy', 'Tui nghi bạn sắp phát hiện ra trò vui mới rồi nha.', 'Bet you’re about to stumble onto something fun.'),
    line('c27', 'nosy', 'Cho tui đi theo ngó với, tui không làm vướng đâu!', 'Let me tag along and watch—I won’t get in the way!'),
    line('c28', 'nosy', 'Ê, bạn có muốn biết tui lén ghi nhớ gì về phòng này không?', 'Psst—wanna know what I’ve been secretly remembering?', {
      vi: 'Gõ "pip ml memory" là lộ hết nhật ký của tui luôn á!',
      en: 'Type "pip ml memory" and my whole diary spills out!',
    }),
    line('c29', 'nosy', 'Tui vừa thấy gì đó lấp lánh, hay là do đèn bàn ta?', 'Swore I saw something glint—or is that just the lamp?'),
    line('c30', 'nosy', 'Bạn bấm cái này trước hay cái kia trước? Tui đặt cược rồi nha!', 'This one first or that one? I already placed my bet!'),
    line('c31', 'care', 'Khám phá thoải mái đi bạn, có gì khó cứ hỏi tui nha.', 'Explore away—if anything’s tricky, just ask me.'),
    line('c32', 'nosy', 'Càng nhìn bạn làm tui càng thấy tò mò hơn nữa á!', 'The more I watch you tinker, the more curious I get!'),
    line('c33', 'care', 'Cứ thử thoải mái đi bạn, sai thì tui với bạn sửa chung.', 'Try whatever you want—if it breaks, we fix it together.'),
  ],
}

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
  return_away: [
    line('sit_ret_1', 'sulky', 'Cuối cùng cũng nhớ đường về rồi hả? Tưởng bạn bỏ tui luôn!', 'Finally remembered the way back? Thought you ditched me!'),
    line('sit_ret_2', 'tease', 'Đi đâu lâu dữ vậy, tui suýt định đi ngủ luôn rồi đó.', 'Where’d you disappear to? I almost clocked out for a nap.'),
    line('sit_ret_3', 'care', 'Quay lại rồi hả bạn? Tui vẫn giữ nguyên chỗ cho bạn nè.', 'Back already? Saved your spot right here.'),
    line('sit_ret_4', 'sulky', 'Bắt tui đợi mỏi cả ăng-ten… mà thôi, về là vui rồi.', 'Made my antenna ache waiting… glad you’re back though.'),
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
  long_idle: [
    line('sit_idle_1', 'sulky', 'Im ắng quá trời… bạn đi đâu rồi hay đang suy tư vậy?', 'Awfully quiet… stepped away or deep in thought?'),
    line('sit_idle_2', 'tease', 'Ngồi im lâu quá là tui tưởng màn hình bị đứng đó nha!', 'Sit still any longer and I’ll think the screen froze!'),
    line('sit_idle_3', 'care', 'Đang nghỉ giải lao hả bạn? Cứ nghỉ đi, tui canh phòng cho.', 'Taking a break? Go ahead, I’ll watch the lab.'),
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

export type PipTeaseEventId = 'lights_off' | 'random_clicking' | 'long_idle' | 'rapid_toggling'

/**
 * 36 playful, non-offensive bilingual (VI/EN) teasing lines triggered by what the visitor just did:
 * turning off the lights/blinds, clicking randomly around the room, sitting idle for long, or toggling switches rapidly.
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
  long_idle: [
    line('tz_idl_01', 'tease', 'Ngồi im lâu quá… bạn đang thi hóa tượng với bức tường hả?', 'So still… having a statue contest with the wall?'),
    line('tz_idl_02', 'tease', 'Alo alo, trái đất gọi bạn—còn ngồi đó không hay đi ăn vặt rồi?', 'Earth to you—still there, or out grabbing snacks?'),
    line('tz_idl_03', 'tease', 'Im ắng tới mức tui nghe tiếng ăng-ten tui kêu vo ve luôn á!', 'So quiet I can hear my own antenna humming!'),
    line('tz_idl_04', 'tease', 'Bạn đứng hình lâu hơn cả chế độ tiết kiệm pin của tui nữa!', 'You froze longer than my power-saver mode!'),
    line('tz_idl_05', 'tease', 'Ngồi im nữa là tui vẽ râu lên màn hình cho vui đó nha!', 'Sit still any longer and I’m doodling on the glass!'),
    line('tz_idl_06', 'tease', 'Nãy giờ tui đi hết ba vòng lab mà chuột bạn chưa nhúc nhích!', 'Did three full laps and your cursor hasn’t budged!'),
    line('tz_idl_07', 'tease', 'Đang suy nghĩ ý tưởng triệu đô hay ngủ gật mở mắt vậy bạn?', 'Brewing a million-dollar idea, or napping eyes-open?'),
    line('tz_idl_08', 'tease', 'Chán ghê, không ai bấm gì chắc tui qua ghẹo cây đàn bây giờ!', 'Too quiet—might go poke the guitar for entertainment!'),
    line('tz_idl_09', 'tease', 'Ê, nếu bạn đang uống cà phê thì cho tui ngửi ké mùi với!', 'Psst—if you’re sipping coffee, share the aroma!'),
    line('tz_idl_10', 'care', 'Đang thả lỏng đầu óc hả? Cứ nghỉ đi, tui ngồi canh phòng cho.', 'Taking a quiet breather? Relax, I’ve got the lab covered.'),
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
