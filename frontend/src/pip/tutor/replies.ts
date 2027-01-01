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

  // New here, or stuck
  'beginner_tutorial:help': [
    say("Mới tới hả? Khỏi lo, có tui. Gõ 'help' coi có lệnh gì, rồi 'join lab' vô chơi.", "New here? No worries, you've got me. 'help' lists the commands, then 'join lab' to come in."),
    say("Ai cũng từng không biết gì hết á. Gõ 'help' trước nha, có mấy lệnh à.", "Everybody starts at zero. Begin with 'help', it's a short list."),
    say("Lạc đường hả? Gõ 'help', bí chỗ nào thì hỏi tui.", "Lost? Type 'help', and ask me wherever you get stuck."),
  ],
  'pip suggest': [
    say("Bí rồi hả? Gõ 'pip suggest' đi, để tui chọn cho một lệnh.", "Stuck? Type 'pip suggest' and I'll pick one for you."),
    say("Chán thì để tui lo. 'pip suggest' coi hôm nay có gì hay.", "Bored? Leave it to me. 'pip suggest' and see what comes up."),
    say("Tui có ý này: 'pip suggest'. Còn không thì vô lab quậy với tui!", "Here's an idea: 'pip suggest'. Or come mess around in the lab with me!"),
  ],

  // PIP itself
  'pip help': [
    say("Tui là PIP, con robot sống ở đây. Gõ 'pip help' coi tui làm được gì.", "I'm PIP, the robot who lives here. 'pip help' shows what I can do."),
    say("Tui chỉ lệnh, dẫn đường, lâu lâu làm đổ ly cà phê. Đủ bộ nằm trong 'pip help'.", "I explain commands, show you around, and knock over the odd coffee. It's all in 'pip help'."),
    say("PIP đây! Nghề chính là phụ bạn, nghề phụ là quậy. Coi 'pip help' nha.", "PIP here! Main job: helping you. Side job: mischief. See 'pip help'."),
  ],
  'pip status': [
    say('Hỏi thăm tui hả, cảm động ghê. Trong lab, mở app PIP trên MacBook là thấy tui đang vui hay dỗi.', "Checking on me? I'm touched. In the lab, my app on the MacBook shows if I'm happy or sulking."),
  ],
  'pip model': [
    say('Não tui nhỏ xíu, chạy ngay trên máy bạn, không phải chatbot khổng lồ đâu. Vô lab, mở app PIP trên MacBook là thấy.', "My brain is tiny and runs on your machine, I'm no giant chatbot. See it in the lab, in my app on the MacBook."),
    say('Muốn dòm vô đầu tui hả? Vô lab, mở app PIP trên MacBook, mà nhìn nhẹ tay thôi nha.', 'Want a look inside my head? In the lab, open my app on the MacBook. And be gentle.'),
  ],
  'pip stats': [
    say('Tui học từ từ, mỗi lần bạn chơi là khôn thêm xíu. Số liệu nằm trong app PIP trên MacBook ở lab.', 'I learn a little every time you play. The numbers are in my app on the MacBook, in the lab.'),
  ],
  'pip play': [
    say('Chơi hả? Chơi liền! Trong lab, mở app PIP trên MacBook là tui nhảy cho coi.', 'Play? Yes please! In the lab, open my app on the MacBook and watch me go.'),
    say('Tui chờ câu này nãy giờ. Mấy trò của tui nằm hết trong app PIP trên MacBook ở lab đó.', "I've been waiting for this. All my tricks are in my app on the MacBook, in the lab."),
  ],
  'pip game': [
    say('Oẳn tù tì hả? Vô lab, mở MacBook là tui ra tay liền. Cá là bạn thua!', 'Rock-paper-scissors? In the lab, open the MacBook and I am in. Bet you lose!'),
    say('Búa, bao, kéo: món ruột của tui đó. Vô lab mở MacBook đấu nha!', 'Rock, paper, scissors: my best sport. Open the MacBook in the lab!'),
    say('Dám đấu tay đôi với robot hả? Bàn chơi ở MacBook trong lab nè.', 'A duel with a robot? The table is on the MacBook, in the lab.'),
  ],
  'pip says': [
    say('Chơi “PIP bảo” hả? Tui khoái ra lệnh lắm! Mở MacBook trong lab nha.', '“PIP says”? I love giving orders! Open the MacBook in the lab.'),
    say('Coi chừng bị tui lừa đó. “PIP bảo” ở trong MacBook của lab nè.', 'Careful, I cheat with words. “PIP says” is on the MacBook in the lab.'),
    say('Nghe lời tui hông? Vô lab mở MacBook, chơi “PIP bảo” liền!', 'Good at listening? Open the MacBook in the lab and play “PIP says”!'),
  ],
  'pip seek': [
    say('Trốn tìm hả? Vô lab, mở MacBook, bấm một cái là tui đi núp liền!', 'Hide and seek? In the lab, one press on the MacBook and I go and hide!'),
    say('Tui trốn kỹ lắm nha. Trò trốn tìm ở trong MacBook của lab đó.', 'I hide very well. Hide and seek is on the MacBook, in the lab.'),
    say('Nhắm mắt đếm đi! Mà khoan, vô lab mở MacBook đã.', 'Close your eyes and count! Wait, open the MacBook in the lab first.'),
  ],
  'pip quiz': [
    say('Ôn bài hả, chịu chơi! Tui ra câu hỏi ở MacBook trong lab nha.', 'A review? Brave! I ask the questions on the MacBook in the lab.'),
    say('Để tui đố mấy bài bạn đã đọc. Vô lab mở MacBook đi!', 'Let me quiz you on what you have read. Open the MacBook in the lab!'),
    say('Coi bạn nhớ được nhiêu nè. Bài ôn ở trong MacBook của lab.', 'Let us see how much stuck. The review is on the MacBook in the lab.'),
  ],
  'pip read': [
    say('Đọc sách hả, tui đọc ké với! Trên kệ trong lab có AI20K, Python và Computer Vision.', 'A book? Let me read along! The lab shelf has AI20K, Python and Computer Vision.'),
    say('Kệ sách trong lab có ba cuốn đó: AI20K, Python, Computer Vision. Lấy cuốn nào nè?', 'Three books on the lab shelf: AI20K, Python, Computer Vision. Which one?'),
    say('Mở sách là tui im re ngồi cạnh liền. Chọn một cuốn trên kệ nha.', 'Open a book and I sit next to you, quiet. Pick one from the shelf.'),
  ],
  'pip focus': [
    say('Học chung hả? Vô lab, mở MacBook, bấm giờ là tui ngồi yên học với bạn.', 'Study together? In the lab, open the MacBook, set the clock and I sit still with you.'),
    say('Được đó! Bấm giờ ở MacBook trong lab, tui hứa không quậy. Ráng hứa.', 'Deal! Set the clock on the MacBook in the lab. No mischief, I promise. I will try.'),
    say('15, 25 hay 50 phút? Đồng hồ học chung ở MacBook trong lab nha.', '15, 25 or 50 minutes? The study clock is on the MacBook in the lab.'),
  ],
  'pip focus stop': [
    say('Nghỉ hả? Dừng giờ học ở MacBook trong lab nha, rồi vươn vai cái đi.', 'Break time? Stop the clock on the MacBook in the lab, then stretch.'),
    say('Học vậy là giỏi rồi. Vô lab mở MacBook là dừng được đồng hồ.', 'That was good work. The MacBook in the lab stops the clock.'),
    say('Ok nghỉ! Nút dừng buổi học nằm ở MacBook trong lab đó.', 'Ok, rest! The button to stop studying is on the MacBook in the lab.'),
  ],
  'pip week': [
    say("Tuần này học sao hả? Tui đếm hết rồi: mở app của tui trên MacBook ở lab nha.", "How did your week go? I kept count: open my app on the MacBook in the lab."),
    say("Bài nào chắc, bài nào hay sai, tui ghi cả. Coi trong MacBook của lab nha.", "What is firm and what you miss, I have it all, on the MacBook in the lab."),
    say("Muốn tổng kết tuần hả? Vô 01 / lab, hỏi tui trên MacBook là ra liền.", "Want your week summed up? Ask me on the MacBook in 01 / lab."),
  ],
  'pip diary': [
    say('Nhật ký của tui hả? Ngại ghê… nó nằm trong MacBook ở lab đó.', 'My diary? How embarrassing… it is on the MacBook, in the lab.'),
    say('Đọc thì được, đừng cười nha. Mở MacBook trong lab là thấy.', 'You may read it, just do not laugh. It is on the MacBook in the lab.'),
    say('Ngày nào bạn ghé tui cũng viết á. Coi trong MacBook của lab nha.', 'I write every day you visit. Have a look on the MacBook in the lab.'),
  ],
  'pip feel': [
    say('Hỏi thăm tui hả? Mở MacBook trong lab, tui kể tui đang thấy sao.', 'Asking after me? Open the MacBook in the lab and I tell you how I feel.'),
    say('Tâm trạng tui thay đổi theo bạn đó. Vô lab mở MacBook coi nha.', 'My mood depends on you, you know. See it on the MacBook in the lab.'),
    say('Nhìn mặt tui chưa đoán ra hả? MacBook trong lab có ghi rõ á.', 'Can you not tell from my face? The MacBook in the lab spells it out.'),
  ],
  'pip us': [
    say('Hai đứa mình hả? Mở MacBook trong lab coi thân tới đâu rồi.', 'The two of us? The MacBook in the lab shows how close we are.'),
    say('Tui có đếm từng ngày đó nha. Coi trong MacBook ở lab đi.', 'I have been counting the days. Look on the MacBook in the lab.'),
    say('Câu này làm tui ngại quá. Câu trả lời ở MacBook trong lab nè.', 'Now I am blushing. The answer is on the MacBook in the lab.'),
  ],
  'pip memory': [
    say('Tui nhớ nhiều lắm nha. Mở MacBook trong lab là thấy hết.', 'I remember a lot. It is all on the MacBook in the lab.'),
    say('Trí nhớ của tui nằm trong MacBook ở lab, mục bộ não đó.', 'My memory is on the MacBook in the lab, under my brain.'),
    say('Nhỏ vậy chứ nhớ dai. Coi trong MacBook của lab nha.', 'Small but never forgets. See the MacBook in the lab.'),
  ],
  'pip mute': [
    say("Tui ồn quá hả? 'pip mute' là tui im. Buồn á, mà im.", "Too loud, am I? 'pip mute' and I hush. Sadly, but I do."),
    say("Gõ 'pip mute' là tui ngậm miệng liền, không hờn đâu.", "Type 'pip mute' and my mouth stays shut. No hard feelings."),
    say("Rồi, tui nói nhỏ… 'pip mute' cho tui im hẳn luôn nha.", "Fine, whispering… 'pip mute' makes me stop altogether."),
  ],
  'pip unmute': [
    say("Nhớ giọng tui rồi chứ gì! 'pip unmute' nha.", "Missed my voice, did you! It is 'pip unmute'."),
    say("Gõ 'pip unmute' là tui nói bù luôn. Chuẩn bị tinh thần đi.", "Type 'pip unmute' and I make up for lost time. Brace yourself."),
    say("Cho tui nói lại hả? 'pip unmute', lẹ lẹ!", "I may talk again? 'pip unmute', quick!"),
  ],
  'pip show': [
    say("Kiếm tui hả? 'pip show' là tui ló ra liền.", "Looking for me? 'pip show' and out I come."),
    say("Tui trốn đây nè. Gõ 'pip show' đi!", "I am hiding right here. Type 'pip show'!"),
    say("Nhớ tui rồi hả? 'pip show' một cái là có mặt.", "Missed me? One 'pip show' and I am there."),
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

  // Done at once in the lab, when asked in words: what PIP did, and how to have it back.
  'done:pip mute': [
    say('Rồi, tui im. Muốn nghe lại thì nói “nói lại đi” nha.', 'Okay, hushing. Tell me “you can talk again” when you miss it.'),
    say('Ngậm miệng liền. Gõ “nói lại đi” là tui nói tiếp.', 'Zipped. Say “talk again” and I am back.'),
    say('Im thì im. Nhớ gọi tui nói lại đó nha.', 'Quiet it is. Just remember to let me talk again.'),
  ],
  'done:pip unmute': [
    say('Nói được rồi! Nãy giờ dồn quá trời chuyện luôn.', 'I can talk! I have saved up so many stories.'),
    say('A lô, a lô! Tui lên sóng lại rồi nè.', 'Testing, testing! I am back on air.'),
    say('Cuối cùng! Im lặng không hợp với tui chút nào.', 'Finally! Silence does not suit me at all.'),
  ],
  'done:pip hide': [
    say('Rồi, tui lánh đi. Nhớ thì gọi “ra đây đi” nha.', 'Okay, off I go. Call “come back” when you miss me.'),
    say('Biến đây! Gọi “ra đây đi” là tui ló mặt.', 'Gone! Say “come back” and I pop up.'),
    say('Nhường chỗ cho bạn đó. Gọi là tui ra lại.', 'The room is yours. Call me and I am back.'),
  ],
  'done:pip show': [
    say('Tui đây! Có nhớ tui hông?', 'Here I am! Did you miss me?'),
    say('Ló ra rồi nè. Phòng vắng tui chán lắm đúng hông?', 'Out again. Boring without me, right?'),
    say('Có mặt! Nãy giờ tui đứng nghe lén hết á.', 'Present! I was eavesdropping the whole time.'),
  ],
  'done:pip sleep': [
    say('Oáp… ngủ nha. Gọi “dậy đi” là tui dậy.', 'Yawn… good night. Say “wake up” and I will.'),
    say('Cho tui chợp mắt xíu. Nhắn một câu là tui dậy liền.', 'Just a little nap. One message wakes me.'),
    say('Ngủ đây… đừng vẽ bậy lên mặt tui nha.', 'Off to sleep… no drawing on my face.'),
  ],
  'done:pip wake': [
    say('Dậy rồi dậy rồi! Mấy giờ rồi ta?', 'I am up, I am up! What time is it?'),
    say('Ủa, sáng rồi hả? Tui mới mơ thấy bạn á.', 'Morning already? I was dreaming about you.'),
    say('Tỉnh như sáo! Giờ quậy gì đây?', 'Wide awake! What trouble shall we make?'),
  ],
  'done:pip auto off': [
    say('Rồi, tui đứng yên. Muốn tui đi dạo lại thì bảo nha.', 'Okay, standing still. Tell me when I may wander again.'),
    say('Chân tui đóng đinh tại chỗ luôn. Nói “đi dạo đi” là tui đi.', 'Feet glued down. Say “go for a walk” to free me.'),
    say('Không đi lung tung nữa. Tui ráng, ráng thiệt đó.', 'No more wandering. I will try. I really will.'),
  ],
  'done:pip auto on': [
    say('Tự do rồi! Để tui đi coi phòng có gì mới.', 'Free! Let me see what is new in the room.'),
    say('Đi dạo đây! Đồ trên bàn nhớ giữ kỹ nha.', 'Off for a stroll! Hold on to your things.'),
    say('Được đi chơi lại rồi, hứa quậy vừa vừa.', 'I can roam again. Only a little mischief, promise.'),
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
  'say:games': [
    say('Tui có ba trò: oẳn tù tì, “PIP bảo” với trốn tìm. Ở trong lab, nói tên là chơi liền!', 'I have three: rock-paper-scissors, “PIP says” and hide and seek. In the lab, name one and we play!'),
    say('Chơi chứ! Oẳn tù tì, trốn tìm hay “PIP bảo”? Vô lab nói tui nghe một trò đi.', 'Yes please! Rock-paper-scissors, hide and seek or “PIP says”? Come to the lab and pick one.'),
    say('Ngồi yên chán lắm. Trong lab có oẳn tù tì, “PIP bảo” với trốn tìm nè, chọn đi!', 'Sitting still is boring. In the lab: rock-paper-scissors, “PIP says”, hide and seek. Pick!'),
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
    say("Ước gì tui biết. Tui chỉ biết nhảy thôi, coi không? Gõ 'join lab' nha.", "I wish I knew. What I can do is dance. Wanna see? Type 'join lab'."),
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
  // Taught by a visitor's own question (taughtQuestions.ts).
  'taught:recall': [
    say('Câu này bạn dạy tui rồi nè:', 'You taught me this one:'),
    say('Tui nhớ câu này! Bữa trước bạn chỉ tui:', 'I remember this one! You showed me:'),
    say('Lần này khỏi chỉ nữa nha, tui thuộc rồi:', 'No need to show me again, I know it now:'),
  ],
  'taught:right': [
    say('Hì, biết ngay mà! Hỏi tiếp đi, tui đang có hứng.', 'Heh, knew it! Ask me another, I am on a roll.'),
    say('Thấy chưa, tui cũng thông minh lắm chớ bộ.', 'See? I am pretty clever after all.'),
    say('Đúng ý là vui rồi. Câu nữa hông?', 'Glad that was it. One more?'),
  ],
  'taught:which': [
    say('Ủa, trật hả? Vậy ý bạn là cái nào nè?', 'Oh, not that? Which one did you mean, then?'),
    say('Ơ, tui hiểu lầm rồi. Ý bạn có phải một trong mấy cái này?', 'Oops, I got that wrong. Is it one of these?'),
    say('Chỉ tui với, lần sau tui nhớ. Ý bạn là:', 'Show me and I will remember. You meant:'),
  ],
  'taught:no_guess': [
    say('Ủa, trật hả? Hỏi lại kiểu khác đi, trúng là tui nhớ luôn.', 'Not that? Put it another way: once I get it, I keep it.'),
    say('Tui bí rồi. Bạn nói cách khác thử coi, tui học cho.', 'I am stuck. Say it another way and I will learn it.'),
    say('Trật lất hả trời. Đổi vài chữ rồi hỏi lại tui nha.', 'Way off, huh? Change a few words and ask me again.'),
  ],
  'taught:learned': [
    say('À, ra là vậy! Lần sau hỏi kiểu đó là tui biết liền:', 'Ah, so that is it! Next time I will know:'),
    say('Nhớ rồi nha! Câu của bạn là hỏi cái này:', 'Got it! Your question means this:'),
    say('Học thêm được một câu rồi! Của bạn đây:', 'One more question learned! Here you go:'),
  ],
  'taught:same': [
    say('Vậy câu “{question}” hồi nãy cũng là ý này hả?', 'So did “{question}” a moment ago mean this too?'),
    say('Khoan, “{question}” lúc nãy cũng là hỏi cái này phải hông?', 'Wait, was “{question}” just now about this too?'),
    say('Ủa, vậy “{question}” cũng là nó luôn hả?', 'Oh, so “{question}” is the very same thing?'),
  ],
  'taught:noted': [
    say('Ghi vô sổ rồi nha! Lần sau hỏi kiểu đó tui trả lời được.', 'Noted! Ask it that way next time and I will know.'),
    say('Nhớ rồi! Hai câu một ý, tui khôn thêm chút rồi đó.', 'Got it! Two questions, one meaning. I just got smarter.'),
    say('Rồi, tui nhớ hai câu đó là một nha.', 'Right, those two are the same to me now.'),
  ],

  // Answers read directly from the visitor's own study notebook in 01 / lab.
  'notes:day': [
    say('Tui lật sổ tới đúng ngày đó rồi nè:', 'Flipped straight to that day for you:'),
    say('Sổ bạn ghi ngày đó vầy nè:', 'Here is what you wrote that day:'),
    say('Đúng trang luôn, nghe tui đọc lại nha:', 'Found the page, quoting you word for word:'),
  ],
  'notes:range': [
    say('Tui gom mấy trang trong đợt đó cho bạn nè:', 'Pulled your pages from that period:'),
    say('Khoảng thời gian đó bạn ghi được nhiêu đây nè:', 'Here is what you jotted down then:'),
    say('Lật một lượt mấy trang đợt đó thì có vầy:', 'Flipped through those pages in your notebook:'),
  ],
  'notes:latest': [
    say('Trang mới nhất trong sổ bạn ghi vầy nè:', 'Your latest page in the notebook says:'),
    say('Lần gần nhất bạn cầm bút là vầy:', 'Last time you wrote, you put down this:'),
    say('Tui mở ngay trang cuối bạn mới ghi nè:', 'Opened straight to your most recent note:'),
  ],
  'notes:subject': [
    say('Tui lục sổ thấy mấy dòng khớp nè:', 'Dug through your notes and found this:'),
    say('Trong sổ bạn có nhắc tới chỗ này nè:', 'You wrote about that right here:'),
    say('Mắt tui tinh lắm, tìm ra liền nè:', 'Sharp eyes! Here is what matches in your notes:'),
  ],
  'notes:when': [
    say('Tui tra ngày trong sổ ra liền nè:', 'Checked the dates in your notebook:'),
    say('Bạn có ghi món này vào mấy hôm sau:', 'You noted that on these days:'),
    say('Sổ nhớ rõ ngày lắm, coi nè:', 'Your notebook kept the date for you:'),
  ],
  'notes:tasks:todo': [
    say('Mấy việc còn treo trong sổ của bạn nè:', 'Here is what is still left on your list:'),
    say('Tui đếm giùm rồi, bạn còn mấy việc này:', 'Counted them up, these are still to do:'),
    say('Sổ nhắc nhẹ mấy việc chưa làm nè:', 'Gentle nudge from your notebook, still open:'),
  ],
  'notes:tasks:done': [
    say('Mấy việc bạn gạch xong rồi nè, xịn ghê:', 'Look at all you have ticked off already:'),
    say('Tui kiểm sổ thấy bạn xong được nhiêu đây:', 'Checked your list, you have finished these:'),
    say('Thành tích trong sổ của bạn nè:', 'Here is what you already got done:'),
  ],
  'notes:tasks:all': [
    say('Bảng việc trong sổ của bạn đây nè:', 'Here is your task list from the notebook:'),
    say('Tui mở trang việc cần làm cho bạn coi nè:', 'Opened your task page right up:'),
    say('Nguyên danh sách việc trong sổ nè:', 'Everything on your notebook task list:'),
  ],
  'notes:summary': [
    say('Tui đếm từng trang trong sổ cho bạn rồi nè:', 'Counted every page in your notebook:'),
    say('Sổ học của bạn dày cỡ này rồi nè:', 'Here is how full your notebook is so far:'),
    say('Tui lật kiểm sổ một vòng rồi, kết quả đây:', 'Did a quick headcount of your pages:'),
  ],
  'notes:empty': [
    say('Sổ học của bạn còn trắng tinh chưa ghi dòng nào.', 'Your study notebook is still completely blank.'),
    say('Tui mở sổ ra mà trống trơn, chưa có chữ nào hết.', 'I checked your notebook, not a single note yet.'),
    say('Sổ còn mới tinh chưa ai viết gì luôn đó.', 'Fresh pages only, nothing written in it yet.'),
  ],
  'notes:day:miss': [
    say('Tui lật đúng ngày đó mà trang còn trống trơn.', 'Flipped to that page, nothing written there.'),
    say('Ngày đó bạn chưa ghi dòng nào trong sổ hết.', 'You did not write anything down for that day.'),
    say('Hôm đó sổ để trống, tui không dám bịa đâu.', 'Blank page on that date, and I will not make it up.'),
  ],
  'notes:range:miss': [
    say('Đợt đó sổ trắng trơn, chưa có dòng nào.', 'Nothing written in your notebook during that time.'),
    say('Tui lật hết khoảng đó mà không thấy ghi chú nào.', 'Checked that whole stretch, all blank pages.'),
    say('Khoảng đó bạn cho sổ nghỉ hơi rồi, trống trơn à.', 'Your notebook had that stretch off, nothing there.'),
  ],
  'notes:subject:elsewhere': [
    say('Đợt đó không thấy ghi, nhưng tui lục ra ở hôm khác nè:', 'Nothing about it then, but I found it on another day:'),
    say('Khoảng đó sổ không nhắc tới, mà bạn có ghi ngày khác:', 'Not in that stretch, though you wrote about it elsewhere:'),
    say('Hôm đó trống món này, nhưng tui thấy nằm ở trang khác:', 'Missed it in that period, found it on these other pages:'),
  ],
  'notes:subject:miss': [
    say('Tui lục khắp sổ rồi mà chưa thấy chỗ nào ghi món đó.', 'Searched your whole notebook, no mention of that.'),
    say('Trong sổ bạn chưa có dòng nào nhắc tới cái đó hết.', 'Nothing in your notes matches that yet.'),
    say('Tui dò kỹ từng trang rồi, không có trong sổ đâu.', 'Checked every page, that is not in your notes.'),
  ],
  'notes:tasks:empty': [
    say('Bảng việc trong sổ đang trống trơn chưa có mục nào.', 'Your task list is completely empty right now.'),
    say('Tui mở trang việc ra thấy chưa ghi việc nào hết.', 'No tasks written in your notebook yet.'),
    say('Chưa có việc nào trên bảng hết, rảnh ghê ta!', 'Not a single task on the page yet, looking free!'),
  ],
  'notes:tasks:all_done': [
    say('Xong sạch hết rồi! Không còn việc nào treo nữa.', 'All done! Nothing left hanging on your list.'),
    say('Tui kiểm rồi, bạn gạch xong hết trơn luôn, giỏi ghê!', 'Checked it twice, every task is ticked off!'),
    say('Trống lịch luôn rồi, không còn việc nào chưa làm.', 'Clean sweep, zero unfinished tasks left!'),
  ],
  'notes:tasks:none_done': [
    say('Chưa có việc nào được đánh dấu xong hết đó.', 'Nothing ticked off as done just yet.'),
    say('Tui dòm bảng việc thì chưa thấy dấu tick nào luôn.', 'Peeked at your list, no checkmarks yet.'),
    say('Còn nguyên dàn việc chưa gạch cái nào hết nha.', 'Not one crossed off yet, still warming up!'),
  ],

  'book:found': [
    say('À, món này trong sách trên kệ có nè:', "Got it! The books on the shelf are in Vietnamese, so here's the passage as written:"),
    say('Đợi tui lật đúng trang cho bạn coi nha:', "Found the right page. The books are in Vietnamese, so here's the exact excerpt:"),
    say('Hỏi đúng tủ rồi! Trong sách ghi vầy:', "Right on the shelf! The books are in Vietnamese; here's what the lesson says:"),
    say('Tui nhớ bài này nằm ngay trên kệ, nghe nè:', "Flipped straight to it. Note the books are in Vietnamese; here's the passage:"),
  ],
  'book:more': [
    say('Để tui lật thêm chỗ khác của bài đó:', "Let me turn to another part of that lesson (it's in Vietnamese):"),
    say('Vậy nghe khúc này coi, cũng trong bài đó nè:', "Try this bit, from the same lesson (in Vietnamese):"),
    say('Chưa rõ hả? Đoạn này nói kiểu khác:', "Not clear yet? This part puts it another way (in Vietnamese):"),
  ],
  'book:told_all': [
    say('Tui đọc hết ý chính rồi. Mở sách coi kỹ hơn nha?', 'That is all I can quote. Shall we open the book?'),
    say('Hết chỗ để trích rồi đó. Vô đọc nguyên bài đi, tui lật cho.', 'I have run out of quotes. Read the whole lesson? I will find the page.'),
    say('Tới đây là tui bí. Nguyên bài có hình với ví dụ, mở hông?', 'I am stuck here. The lesson itself has pictures and examples. Open it?'),
  ],
  'say:dropped': [
    say('Ừ thôi. Cần gì cứ gọi tui nha.', 'Alright, never mind. Just call me.'),
    say('Ok, bỏ qua! Tui vẫn ngồi đây.', 'Okay, skipped! I am still right here.'),
    say('Vậy để bữa khác ha.', 'Another time, then.'),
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
