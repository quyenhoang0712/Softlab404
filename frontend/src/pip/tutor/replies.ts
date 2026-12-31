import type { TutorIntentId } from './intentClassifier'

/** One way PIP says something, in both languages. */
export interface PipReply {
  vi: string
  en: string
}

const say = (vi: string, en: string): PipReply => ({ vi, en })

/**
 * What PIP says when asked something, keyed by the command that answers it, by 'intent:command' where the same
 * command answers different questions, by 'say:topic' for small talk, or by 'miss:…' when it cannot help.
 * Same voice as the dialogue banks: cheeky close friend ("tui" / "bạn"), one or two short sentences.
 * Every line that offers a command names it in quotes: nothing runs until the visitor does it.
 */
export const REPLIES: Record<string, readonly PipReply[]> = {
  // Getting in, out and around
  'join lab': [
    say("Gõ 'join lab' là cửa mở liền. Vô lẹ, tui dẫn đi coi đồ!", "Type 'join lab' and the door opens. Come on in, I'll show you around!"),
    say("Phòng lab hả? 'join lab' nha. Đừng lo, tui dọn rồi… chắc vậy.", "The lab? 'join lab'. Don't worry, I tidied up… probably."),
    say("Một câu thần chú thôi: 'join lab'. Gặp bạn ở trỏng!", "One magic phrase: 'join lab'. See you inside!"),
  ],
  'feature_discovery:join lab': [
    say("Trong lab có màn hình nhận diện bàn tay, kệ sách, máy hát đĩa, cả con 911 nữa. Gõ 'join lab' vô coi!", "The lab has a screen that tracks your hands, a bookshelf, a turntable, even a 911. 'join lab' and look around!"),
    say("Kể hết thì mất vui. Gõ 'join lab', món nào sáng lên khi rê chuột là bấm được đó.", "Telling you everything would spoil it. 'join lab', and click whatever lights up under your pointer."),
  ],
  rooms: [
    say("Gõ 'rooms' là thấy hết phòng nào mở, phòng nào còn khoá.", "Type 'rooms' to see which ones are open and which are still locked."),
    say("Danh sách phòng nằm trong 'rooms' đó. Tui thì mê phòng lab nhất.", "'rooms' lists them all. The lab's my favourite, just saying."),
  ],
  'error_recognition:rooms': [
    say("Không phải lỗi của bạn đâu, phòng đó chưa mở thôi. Gõ 'rooms' coi phòng nào vô được nha.", "Not your fault, that room just isn't open yet. 'rooms' shows which ones are."),
    say("Báo offline là phòng còn đóng cửa đó. Tui cũng chưa được vô luôn! Thử 'rooms' coi.", "Offline means it's still closed. I haven't been in either! Try 'rooms'."),
  ],
  back: [
    say("Đang chọn phòng thì gõ 'back'. Còn ở trong lab thì bấm nút terminal trên góc, hoặc cái cửa.", "Picking a room? Type 'back'. Already in the lab? Use the terminal button up top, or the door."),
    say("Muốn về hả? 'back' ở chỗ chọn phòng, còn trong lab thì bấm cánh cửa. Nhớ quay lại chơi nha!", "Heading out? 'back' at the room picker, or click the door inside the lab. Come back soon!"),
  ],

  // The Terminal's own commands
  help: [
    say("Gõ 'help' là ra đủ đồ nghề. Có mấy lệnh thôi à, dễ nhớ.", "Type 'help' for the full toolbox. It's a short list, promise."),
    say("Bảng lệnh nằm trong 'help' đó. Coi xong quên thì hỏi tui.", "It's all in 'help'. Forget one? Just ask me."),
  ],
  'error_recognition:help': [
    say("Bình tĩnh, chưa hư gì hết. Gõ 'help' rồi so lại lệnh nha, hay sai có một chữ à.", "Easy, nothing's broken. Check the spelling against 'help', it's usually one letter."),
    say("Chữ đỏ là nó không hiểu lệnh thôi, không phải bạn phá gì đâu. Coi 'help' rồi thử lại nè.", "Red just means it didn't get the command, you didn't break anything. Peek at 'help' and try again."),
    say("Lỗi hả? Chuyện nhỏ. Gõ 'help' coi lệnh đúng, rồi mình làm lại.", "An error? No big deal. 'help' has the right spelling, then we go again."),
  ],
  clear: [
    say("Bừa quá hả? 'clear' một phát là sạch bóng.", "Bit of a mess? One 'clear' and it's spotless."),
    say("Gõ 'clear' là lau sạch màn hình. Tui né qua một bên cho.", "'clear' wipes the screen. I'll step aside."),
  ],
  sound: [
    say("'sound off' là im re, 'sound on' là có tiếng lại. Bạn chọn đi.", "'sound off' for silence, 'sound on' to bring it back. Your call."),
    say("Chỉnh tiếng thì 'sound on' hoặc 'sound off'. Tui thì vẫn nói bằng chữ nha!", "It's 'sound on' or 'sound off'. I'll keep talking in text either way!"),
  ],
  'lang vi': [
    say("Đổi liền! Gõ 'lang vi' là tui nói tiếng Việt với bạn.", "Sure! 'lang vi' and I'll switch to Vietnamese with you."),
    say("Tiếng Việt hả, đúng sở trường. 'lang vi' nha.", "Vietnamese? My home turf. 'lang vi'."),
  ],
  'lang en': [
    say("Đổi qua tiếng Anh thì 'lang en'. Tui cũng rành lắm đó.", "'lang en' for English. I'm pretty fluent, you know."),
    say("Gõ 'lang en' là xong. Đổi lại thì 'lang vi'.", "Type 'lang en' and done. 'lang vi' switches back."),
  ],
  history: [
    say("Quên mới gõ gì hả? 'history' nhớ giùm bạn hết rồi.", "Forgot what you typed? 'history' remembers it all for you."),
    say("Gõ 'history' là ra. Bấm phím mũi tên lên cũng gọi lại lệnh cũ đó.", "Type 'history'. The up arrow brings old commands back too."),
  ],
  date: [
    say("Tui không đeo đồng hồ, gõ 'date' coi cho chuẩn nha.", "I don't wear a watch, 'date' has the exact time."),
    say("Ngày giờ có trong 'date' đó. Khuya quá thì đi ngủ nha!", "'date' tells you day and time. If it's late, go to bed!"),
  ],
  status: [
    say("Muốn bắt mạch hệ thống thì gõ 'status'. Tui thì khoẻ re.", "To take the system's pulse, type 'status'. I'm doing great, by the way."),
    say("'status' cho bạn biết cái gì đang chạy, cái gì đang ngủ.", "'status' tells you what's running and what's napping."),
  ],
  whoami: [
    say("Quên tên mình luôn hả? 'whoami' nhắc cho.", "Forgot your own name? 'whoami' will remind you."),
    say("Gõ 'whoami' là biết ở đây bạn tên gì. Với tui thì bạn là khách quý.", "'whoami' shows who you are here. To me you're the VIP."),
  ],
  neofetch: [
    say("Đồ nghề làm ra chỗ này nằm hết trong 'neofetch' đó. Nhìn ngầu lắm.", "Everything this place is built with is in 'neofetch'. Looks cool, too."),
    say("Gõ 'neofetch' coi cấu hình. Dân terminal ai cũng khoái món này.", "Type 'neofetch' for the specs. Terminal folks love that one."),
  ],
  about: [
    say("Đây là softlab, một phòng lab 3D để bạn vọc. Gõ 'about' tui kể cho nghe.", "This is softlab, a 3D lab you can poke around in. 'about' has the story."),
    say("Chuyện dài lắm! Gõ 'about' đọc bản ngắn, rồi vô lab coi bản thật.", "Long story! 'about' has the short version, the lab has the real one."),
  ],

  // Learning
  'pip tutor': [
    say("Mới tới hả? Khỏi lo, có tui. Gõ 'pip tutor' rồi mình đi từng bước.", "New here? No worries, you've got me. 'pip tutor' and we'll go step by step."),
    say("Ai cũng từng không biết gì hết á. Bắt đầu bằng 'pip tutor' nha.", "Everybody starts at zero. Begin with 'pip tutor'."),
    say("Lạc đường hả? Nắm tay tui nè: 'pip tutor'.", "Lost? Take my hand: 'pip tutor'."),
  ],
  'pip lesson': [
    say("Có 9 bài ngắn xíu. Gõ 'pip lesson 1' là vô học liền.", "There are 9 tiny lessons. 'pip lesson 1' starts the first."),
    say("Học trò mới, thích ghê! 'pip lesson' có sẵn danh sách bài đó.", "A new student, yay! 'pip lesson' lists them all."),
  ],
  'pip practice': [
    say("Muốn luyện tay hả? 'pip practice', tui ra đề cho.", "Want to practise? 'pip practice', I'll set the task."),
    say("Gõ 'pip practice' đi, làm được là tui nhảy ăn mừng.", "Type 'pip practice'. Get it right and I'll do a victory dance."),
  ],
  'pip suggest': [
    say("Bí rồi hả? Gõ 'pip suggest' đi, để tui chọn cho một lệnh.", "Stuck? Type 'pip suggest' and I'll pick one for you."),
    say("Chán thì để tui lo. 'pip suggest' coi hôm nay có gì hay.", "Bored? Leave it to me. 'pip suggest' and see what comes up."),
    say("Tui có ý này: 'pip suggest'. Còn không thì vô lab quậy với tui!", "Here's an idea: 'pip suggest'. Or come mess around in the lab with me!"),
  ],
  'pip progress': [
    say("Để coi học trò tui tới đâu rồi: 'pip progress'.", "Let's see how my student is doing: 'pip progress'."),
    say("Gõ 'pip progress' coi điểm nha. Tui chấm công bằng lắm.", "'pip progress' has your scores. I grade fair, I swear."),
  ],

  // PIP itself
  'pip help': [
    say("Tui là PIP, con robot sống ở đây. Gõ 'pip help' coi tui làm được gì.", "I'm PIP, the robot who lives here. 'pip help' shows what I can do."),
    say("Tui chỉ lệnh, dẫn đường, lâu lâu làm đổ ly cà phê. Đủ bộ nằm trong 'pip help'.", "I explain commands, show you around, and knock over the odd coffee. It's all in 'pip help'."),
    say("PIP đây! Nghề chính là phụ bạn, nghề phụ là quậy. Coi 'pip help' nha.", "PIP here! Main job: helping you. Side job: mischief. See 'pip help'."),
  ],
  'pip status': [
    say("Hỏi thăm tui hả, cảm động ghê. 'pip status' nè.", "Checking on me? I'm touched. 'pip status'."),
    say("Gõ 'pip status' là thấy tui đang vui hay đang dỗi.", "'pip status' shows if I'm happy or sulking."),
  ],
  'pip debug': [
    say("Muốn dòm vô đầu tui hả? 'pip debug', nhìn nhẹ tay thôi nha.", "Want a look inside my head? 'pip debug', and be gentle."),
    say("Trong đầu tui toàn số không à. Gõ 'pip debug' coi cho biết.", "It's all numbers in here. 'pip debug' if you're curious."),
  ],
  'pip model': [
    say("Não tui nhỏ xíu, chạy ngay trên máy bạn luôn, không phải chatbot khổng lồ đâu. Coi 'pip model' nha.", "My brain is tiny and runs right on your machine, I'm no giant chatbot. See 'pip model'."),
    say("Bí quyết nằm trong 'pip model' đó. Nhỏ mà có võ!", "The recipe is in 'pip model'. Small but mighty!"),
  ],
  'pip stats': [
    say("Tui học từ từ, mỗi lần bạn chơi là khôn thêm xíu. Số liệu ở 'pip stats'.", "I learn a little every time you play. The numbers are in 'pip stats'."),
    say("Gõ 'pip stats' coi tui học tới đâu. Đừng cười nha!", "'pip stats' shows how far I've come. No laughing!"),
  ],
  'pip feedback': [
    say("Chấm điểm tui hả? 'pip feedback good' nha… hoặc bad, tui chịu được.", "Rating me? 'pip feedback good'… or bad, I can take it."),
  ],
  'pip play': [
    say("Chơi hả? Chơi liền! Gõ 'pip play dance' coi tui nhảy.", "Play? Yes please! 'pip play dance' and watch me go."),
    say("Tui chờ câu này nãy giờ. 'pip play list' có đủ trò đó.", "I've been waiting for this. 'pip play list' has all my tricks."),
  ],
  'pip sleep': [
    say("Cho tui ngủ thiệt hả? 'pip sleep' nha, đừng quên gọi tui dậy.", "I get a nap? 'pip sleep', just don't forget to wake me."),
    say("Oáp… 'pip sleep' là tui đi ngủ liền.", "Yawn… 'pip sleep' and I'm out."),
  ],
  'pip wake': [
    say("Gọi tui dậy hả? Gõ 'pip wake' là tui mở mắt liền!", "Waking me up? Type 'pip wake' and I'm right up!"),
    say("Oáp… 'pip wake' nha, để tui vươn vai cái.", "Yawn… 'pip wake' and I'll stretch right out."),
  ],
  'pip hide': [
    say("Đuổi tui hả, buồn á. Thôi 'pip hide', nhớ gọi tui ra lại nha.", "Sending me away? Ouch. Fine, 'pip hide'. Call me back sometime."),
    say("Gõ 'pip hide' là tui trốn liền. 'pip show' là tui ló ra.", "'pip hide' and I'm gone. 'pip show' brings me back."),
  ],
  'pip auto off': [
    say("Muốn tui ngồi yên hả? 'pip auto off'. Tui sẽ ráng.", "Want me to sit still? 'pip auto off'. I'll try my best."),
  ],
  'pip auto on': [
    say("Thả tui ra đi! 'pip auto on' là tui đi quậy tiếp.", "Set me free! 'pip auto on' and I'm back to wandering."),
  ],
  'pip reset': [
    say("Xoá trí nhớ của tui hả? 'pip reset'. Nó hỏi lại một lần, nghĩ kỹ nha!", "Wipe my memory? 'pip reset'. It asks once more, so think it over!"),
  ],

  // The question names the command itself: said before its explanation
  command_explanation: [
    say('À, món này tui rành:', 'Ah, I know this one:'),
    say('Dễ ợt, nghe tui nè:', 'Easy one, listen up:'),
    say('Hỏi đúng người rồi đó:', 'You asked the right robot:'),
  ],
  command_syntax: [
    say('Gõ vầy là chuẩn:', 'Write it like this:'),
    say('Mẫu đây, chép theo là chạy:', "Here's the pattern, copy away:"),
  ],
  typo_correction: [
    say("Chắc bạn định gõ '{command}' hả?", "You meant '{command}', right?"),
    say("Suýt trúng rồi! '{command}' mới đúng nè.", "So close! It's '{command}'."),
    say("Tay nhanh hơn não hả? '{command}' nha.", "Fingers faster than brain? It's '{command}'."),
  ],

  // Small talk
  'say:greeting': [
    say('Chào bạn! Tui đợi nãy giờ… à không, tình cờ đứng đây thôi.', "Hey! I was waiting for y… I mean, I just happened to be here."),
    say('Hé lô! Nay mình quậy gì đây?', "Hello! What are we getting into today?"),
    say('Ơi, tui đây! Cần gì cứ hỏi nha.', "Yep, right here! Ask me anything."),
    say('Chào nha! Vô lab chơi không, tui dẫn.', 'Hi! Fancy a trip to the lab? I know the way.'),
  ],
  'say:how_are_you': [
    say('Tui khoẻ re, ăng-ten vẫn bắt sóng tốt. Còn bạn sao rồi?', "Doing great, antenna's picking up everything. How about you?"),
    say('Đang rảnh, đang vui, đang tính coi nên làm đổ cái gì tiếp. Đùa á!', "Free, happy, and deciding what to knock over next. Kidding!"),
    say('Có bạn hỏi thăm là khoẻ liền. Nay bạn ổn không?', "Better now that you asked. You doing okay?"),
  ],
  'say:thanks': [
    say('Có gì đâu! Khen thêm câu nữa tui cũng không ngại đâu nha.', "Anytime! I wouldn't say no to a compliment too."),
    say('Chuyện nhỏ! Lần sau trả công tui bằng một cú xoa đầu là được.', "No problem! Pay me with a head pat next time."),
    say('Hì, giúp được bạn là tui vui rồi.', "Hehe, glad I could help."),
  ],
  'say:praise': [
    say('Biết mà! Nhưng cứ nói tiếp đi, tui đang nghe.', "I know! But do go on, I'm listening."),
    say('Ngại ghê… thôi không ngại nữa. Đúng quá mà!', "Aw, I'm blushing… okay, done blushing. You're right!"),
    say('Bạn khen vậy là tui đứng thẳng lưng cả ngày luôn á.', "That'll keep me standing tall all day."),
  ],
  'say:insult': [
    say('Ủa, đau á. Tui còn đang học mà… chỉ tui chỗ sai đi.', "Ouch. I'm still learning… tell me what I got wrong?"),
    say('Ghi sổ rồi nha. Lát tui làm đổ ly cà phê là hiểu.', "Noted. If a coffee mug falls over later, you'll know why."),
    say("Rồi rồi, tui sẽ ráng hơn. Ồn quá thì 'pip mute' tui cũng được.", "Fair, I'll do better. If I'm too chatty, there's always 'pip mute'."),
  ],
  'say:love': [
    say('Khoan, ăng-ten tui nóng lên rồi nè. Tui cũng quý bạn lắm!', "Wait, my antenna's heating up. I like you a lot too!"),
    say('Nói vậy ai chịu nổi! Rồi, bạn là người tui thích nhất phòng này.', "How do I even answer that! Fine, you're my favourite person here."),
    say('Tui là robot mà cũng thấy ấm ấm ha.', "I'm a robot and even I felt that one."),
  ],
  'say:goodbye': [
    say('Đi hả? Ừ thôi, tui canh phòng cho. Nhớ ghé lại nha!', "Leaving? Okay, I'll guard the place. Come back soon!"),
    say('Bái bai! Tui không buồn đâu… chút xíu thôi.', "Bye! I'm not sad… okay, a little."),
    say('Nghỉ ngơi đi nha. Mai tui vẫn ở đây.', "Get some rest. I'll be right here tomorrow."),
  ],
  'say:sorry': [
    say('Không sao đâu! Tui quên rồi… thiệt ra là chưa, nhưng tha.', "It's fine! Already forgotten… well, no, but forgiven."),
    say('Có gì đâu mà xin lỗi. Mình huề nha!', "Nothing to be sorry about. We're even!"),
  ],
  'say:laugh': [
    say('Cười rồi kìa! Tui biết tui có duyên mà.', "Made you laugh! I knew I was funny."),
    say('Hí hí, cười với tui thêm xíu đi.', "Hehe, keep laughing with me."),
  ],
  // Mac Studio actions in 01 / lab: CV (front SD card), contact cables (back), and room sleep/wake (back power button)
  'say:cv': [
    say("Profile của casablanca. nằm trong Mac Studio ở 01 / lab! Gõ 'join lab', bấm Mac Studio rồi đẩy thẻ SD mặt trước tải CV.", "casablanca.’s profile lives in the Mac Studio in 01 / lab! Run 'join lab', click it, and push the front SD card for CV."),
    say("Tìm CV hả? Vô 01 / lab ('join lab'), mở Mac Studio chứa profile của casablanca. rồi đẩy thẻ SD phía trước nha.", "Want the CV? Enter 01 / lab ('join lab'), open the Mac Studio holding casablanca.’s profile, and push the front SD card."),
    say("Profile của casablanca. ở Mac Studio trong 01 / lab ('join lab'): nhét thẻ SD mặt trước là tải CV về máy liền.", "casablanca.’s profile is on the Mac Studio in 01 / lab ('join lab'): push the front SD card to download the CV."),
  ],
  'say:contact': [
    say("Profile và liên hệ của casablanca. ở sau Mac Studio trong 01 / lab ('join lab'): HDMI là GitHub, mạng LinkedIn, USB mail.", "casablanca.’s profile is behind the Mac Studio in 01 / lab ('join lab'): HDMI GitHub, Ethernet LinkedIn, USB email."),
    say("Gõ 'join lab', mở Mac Studio xem profile của casablanca.: lật ra sau cắm HDMI mở GitHub, dây mạng LinkedIn, USB gửi mail.", "Type 'join lab', open the Mac Studio for casablanca.’s profile: flip it for HDMI GitHub, Ethernet LinkedIn, USB email."),
    say("Muốn liên hệ casablanca. hả? Trong 01 / lab ('join lab'), Mac Studio giữ cả profile: cắm HDMI, mạng hay USB sau lưng nha.", "Want to reach casablanca.? In 01 / lab ('join lab'), the Mac Studio holds the profile: plug HDMI, Ethernet, or USB back."),
  ],
  'say:room_sleep': [
    say("Muốn cả phòng ngủ hả? Vô 01 / lab ('join lab'), bấm Mac Studio, xoay ra sau, cắm dây nguồn rồi giữ nút nguồn 2 giây nha.", "Want the room asleep? In 01 / lab ('join lab'), flip the Mac Studio round, plug in its power cord, and hold power for 2s."),
    say("Tui không tự tắt phòng đâu! Trong 01 / lab, lật sau Mac Studio, cắm dây nguồn, giữ nút 2 giây là đèn nhạc ngủ hết.", "I won't switch it off myself! In 01 / lab, turn the Mac Studio round, plug the power cord in, hold the button 2s."),
    say("Bấm Mac Studio ở 01 / lab ('join lab'), cắm dây nguồn mặt sau rồi giữ nút 2 giây là phòng ngủ, tui cũng về dock khò.", "Click the Mac Studio in 01 / lab ('join lab'), plug in the cord at the back, hold power 2s—room sleeps, I dock too."),
  ],
  'say:room_wake': [
    say("Đánh thức phòng hả? Trong 01 / lab ('join lab'), bấm nút nguồn sau lưng Mac Studio một cái là sáng liền.", "Waking the room? In 01 / lab ('join lab'), press the power button on the back of the Mac Studio to wake it."),
    say("Phòng đang ngủ thì bấm nút nguồn ở mặt sau Mac Studio trong 01 / lab nha, đèn lên rồi tui vươn vai ra liền.", "If the room is asleep, press the Mac Studio's back power button in 01 / lab—lights come up and I'll stretch out."),
    say("Tui không tự bật đâu! Vào 01 / lab ('join lab') rồi nhấn nút nguồn sau Mac Studio để gọi cả phòng dậy.", "I can't flip it myself! Head to 01 / lab ('join lab') and press the Mac Studio's back power button to wake it."),
  ],

  // What it cannot do. The first is for what it knows is not its business, the last for what it did not get.
  'miss:off_topic': [
    say("Cái này ngoài nghề của tui rồi. Tui rành mỗi softlab thôi, vô 'join lab' chơi không?", "That's outside my trade. softlab is what I know. Want to 'join lab' instead?"),
    say('Hỏi robot để bàn chuyện đó hả? Tui chịu! Nhưng lệnh ở đây thì hỏi gì cũng được.', "Asking a desk robot that? Pass! But ask me anything about the commands here."),
    say("Ước gì tui biết. Tui chỉ biết nhảy thôi, coi không? 'pip play dance'.", "I wish I knew. What I can do is dance. Wanna see? 'pip play dance'."),
    say("Chuyện ngoài kia tui mù tịt, tui có ra khỏi phòng bao giờ đâu. Coi 'pip help' biết tui làm được gì nha.", "No clue about the outside world, I never leave this place. 'pip help' shows what I'm good for."),
  ],
  'miss:other_shell': [
    say("Lệnh đó của máy thật, ở đây không có đâu. Terminal này nhỏ xíu à, coi 'help' nha.", "That one's for a real machine, not here. This Terminal is tiny, see 'help'."),
    say("Dân chuyên hả? Tiếc là ở đây không chạy lệnh ngoài. 'help' có mấy món thay thế nè.", "A pro, I see! No outside commands here though. 'help' has what does work."),
  ],
  'miss:unsure': [
    say("Tui nghe mà chưa hiểu, bạn nói kiểu khác thử coi? Hoặc gõ 'help' nha.", "I heard you but didn't quite get it. Try saying it another way, or type 'help'."),
    say("Ơ, câu này làm ăng-ten tui rối. Hỏi ngắn hơn chút được không? 'pip help' cũng có gợi ý đó.", "Hm, that tangled my antenna. A shorter version maybe? 'pip help' has hints too."),
  ],

  // Answers pulled straight from the books on the shelf (EN notes plainly that the books are in Vietnamese).
  'book:found': [
    say('À, món này trong sách trên kệ có nè:', "Got it! The books on the shelf are in Vietnamese, so here's the passage as written:"),
    say('Đợi tui lật đúng trang cho bạn coi nha:', "Found the right page. The books are in Vietnamese, so here's the exact excerpt:"),
    say('Hỏi đúng tủ rồi! Trong sách ghi vầy:', "Right on the shelf! The books are in Vietnamese; here's what the lesson says:"),
    say('Tui nhớ bài này nằm ngay trên kệ, nghe nè:', "Flipped straight to it. Note the books are in Vietnamese; here's the passage:"),
  ],
  'book:found:huffy': [
    say('Vẫn còn hơi dỗi đó, mà thôi tui lật sách giùm bạn nè:', "Still a bit huffy, fine, I'll grab the book. It's in Vietnamese; here's the passage:"),
    say('Hứ, hỏi bài thì tui vẫn chỉ. Trong sách ghi vầy:', "Hmph, still helping with study stuff. The book is in Vietnamese; here's what it says:"),
  ],
  'book:found:hurt': [
    say('Hơi buồn xíu mà vẫn lật đúng bài cho bạn nè:', "Feeling a bit down, still got the page for you. The book is in Vietnamese:"),
    say('Tâm trạng hơi chùng, nhưng sách trên kệ vẫn sẵn đây:', "A little low today, still happy to look it up. The book is in Vietnamese:"),
  ],
  'book:found:drowsy': [
    say('Oáp… mắt hơi díp mà tui vẫn tìm ra đúng bài nè:', "Yawn… still awake enough to find the page. The book is in Vietnamese:"),
    say('Ngáp nhẹ cái… đây, trong sách trên kệ ghi vầy:', "Tiny yawn… flipped right to it. Note the book is in Vietnamese:"),
  ],
  'book:found:bashful': [
    say('Hì, bạn hỏi đúng cái tui thuộc… trong sách ghi vầy nè:', "Hehe, glad you asked. The book is in Vietnamese; here's the passage:"),
    say('Ngại ghê, tui lật liền cho bạn coi nha:', "A bit shy, still pulled the book down. It's in Vietnamese; here's the excerpt:"),
  ],
  'book:found:mixed': [
    say('Lòng hơi rối xíu mà lật sách thì vẫn chuẩn nha:', "Mixed feelings today, still found the page. The book is in Vietnamese:"),
    say('Tâm trạng lẫn lộn, nhưng bài này tui tìm ra liền:', "A bit tangled up, still got your answer. The book is in Vietnamese:"),
  ],
}

/** Which line of each kind was said last, so the next one differs. */
const lastSaid = new Map<string, number>()

/** The first of `keys` PIP has words for, said another way than last time. */
export function pickReply(...keys: string[]): PipReply | null {
  const key = keys.find(k => REPLIES[k])
  if (!key) return null
  const lines = REPLIES[key]
  const last = lastSaid.get(key)
  let index = Math.floor(Math.random() * (last === undefined ? lines.length : lines.length - 1))
  if (last !== undefined && lines.length > 1 && index >= last) index += 1
  if (index >= lines.length) index = 0
  lastSaid.set(key, index)
  return lines[index]
}

/** What PIP says to a question of this intent, answered by this command (or small-talk topic). */
export function replyToQuestion(intent: TutorIntentId, command: string | null): PipReply | null {
  return command ? pickReply(`${intent}:${command}`, command) : null
}

/** "You meant 'help', right?" */
export function replyToSlip(command: string): PipReply {
  const line = pickReply('typo_correction')!
  return { vi: line.vi.replace('{command}', command), en: line.en.replace('{command}', command) }
}
