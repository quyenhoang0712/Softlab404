import type { InteractiveId } from '../host'
import type { HowTo } from './howTo'

/**
 * Everything PIP teaches visitors about the objects in 01 / lab, except hidden_archive (kept secret).
 * Every line fits in a speech bubble (<= 80 chars in both languages) and matches what the UI really does.
 */
export const HOW_TO: Readonly<Partial<Record<InteractiveId, HowTo>>> = {
  compute_node: {
    what: [
      'Trong Mac Studio có profile của casablanca., người làm ra web này. Bấm coi đi!',
      'casablanca. built this site. The profile is in the Mac Studio: click and see!',
    ],
    steps: [
      [
        'Mặt trước có thẻ SD: đẩy vô khe hoặc bấm CV để tải CV của casablanca. nè.',
        'Front has an SD card: push it in or click CV to download casablanca.’s CV.',
      ],
      [
        'Xoay ra sau, cắm dây HDMI (nút GitHub) để mở GitHub ở tab mới nha.',
        'Turn to the back: plug HDMI (or click GitHub) to open GitHub in a new tab.',
      ],
      [
        'Cắm dây mạng (nút LinkedIn) sau lưng để mở trang LinkedIn ở tab mới.',
        'Plug the network cable (or LinkedIn) at the back to open LinkedIn in a tab.',
      ],
      [
        'Cắm đầu USB (nút Email) sau lưng để mở tab mới gửi mail tới casablanca. nè.',
        'Plug USB (or click Email) at the back to email casablanca. in a new tab.',
      ],
      [
        'Cắm dây nguồn trước, rồi bấm nút Bật máy để bật hoặc tắt màn hình chính.',
        'Plug the power cord in first, then press Power to toggle the main screen.',
      ],
      [
        'Giữ nút Bật máy 2 giây là cả phòng đi ngủ, bấm lại một cái là dậy nha.',
        'Hold Power for 2 s to put the room to sleep; press it again to wake up.',
      ],
    ],
  },

  keyboard: {
    what: [
      'Luyện gõ 10 ngón tiếng Anh ở đây. Nhớ tắt Unikey, Vietkey trước khi gõ nha!',
      'Learn ten-finger typing in English here. Turn Unikey or Vietkey off first!',
    ],
    steps: [
      [
        'Đặt hai ngón trỏ lên phím F và J có gờ nổi, rồi gõ theo dòng chữ nha.',
        'Rest your index fingers on the bumps on F and J, then type the line.',
      ],
      [
        'Phím kế tiếp sẽ sáng lên kèm hình ngón tay, bấm nhầm thì phím báo đỏ.',
        'The next key lights up with its finger guide; a wrong key flashes red.',
      ],
      [
        'Bấm tên bài ở trên để chọn trong 21 bài, cuối danh sách có mấy bài văn ngắn.',
        'Click the lesson’s name up top for all 21 lessons, short essays at the end.',
      ],
      [
        'Cột Switch bên trái cho bạn đổi tiếng phím cơ và bấm nghe thử từng loại.',
        'Pick a Switch on the left to swap key sounds and hear each one click.',
      ],
      [
        'Xong bài thì bấm Enter sang bài kế tiếp, hoặc bấm Gõ lại để làm lại.',
        'Press Enter for the next lesson when done, or click Start over to retry.',
      ],
      [
        'Đang gõ thì mọi phím thuộc về bài tập, bấm Esc hoặc Đóng để thoát ra.',
        'While open, all keys go to the lesson; press Esc or Close to leave.',
      ],
    ],
  },

  macbook: {
    what: [
      'MacBook là góc của tui: vô đây nhắn tin, hỏi bài và bấm lệnh cho tui nha.',
      'The MacBook is my corner: chat with me, ask questions, and run my commands.',
    ],
    steps: [
      [
        'Gõ câu hỏi vào ô nhắn rồi bấm Enter, hoặc chọn gợi ý có sẵn bên dưới.',
        'Type a message and press Enter, or pick one of the starter prompts.',
      ],
      [
        'Cột Lệnh bên trái có Oẳn tù tì và “PIP bảo” để chơi với tui nè.',
        'The Commands list on the left has Rock-paper-scissors and “PIP says” to play.',
      ],
      [
        'Mục Học cùng PIP giúp Mở sách nhanh hoặc bật Học chung 25 phút đó.',
        'Study with PIP opens any book fast or starts Study together for 25 minutes.',
      ],
      [
        'Mở Hỏi thăm PIP để coi cảm xúc, nhật ký, hay Bảo PIP diễn trò cho vui.',
        'Check Get to know PIP for mood and diary, or Have PIP do a move.',
      ],
      [
        'Mục Cài đặt cho bật tắt tui nói, tự đi dạo, đi ngủ hoặc trốn đi nha.',
        'Use Settings to toggle my voice, strolling, sleep, or hiding in the room.',
      ],
    ],
  },

  bookshelf: {
    what: [
      'Kệ sách chứa ba cuốn AI20K, Python và Computer Vision để đọc ngay trong lab.',
      'The bookshelf holds three books: AI20K, Python, and Computer Vision.',
    ],
    steps: [
      [
        'Rê chuột rồi bấm vào một cuốn sách trên kệ để rút ra mở đọc nha.',
        'Click any book on the shelf to pull it off and open its pages.',
      ],
      [
        'Lật trang bằng mũi tên trái phải, bấm góc trang, hay vuốt trên màn hình.',
        'Turn pages with the arrow keys, page corners, buttons, or a swipe.',
      ],
      [
        'Bấm Mục lục để nhảy tới bài bất kỳ, có nút Đọc tiếp nhớ chỗ đang đọc đó.',
        'Click Contents to jump to any lesson; Continue picks up where you left off.',
      ],
      [
        'Đọc xong thì bấm Cất sách hoặc Esc để cất sách lại kệ, bấm Esc nữa để đóng.',
        'Click Put the book back or press Esc to shelve it, then Esc again to close.',
      ],
      [
        'Muốn xem nguồn các mô hình 3D trong phòng thì bấm Ghi công mô hình 3D nha.',
        'Click 3D model credits at the bottom to see who made the room’s 3D models.',
      ],
    ],
  },

  clock: {
    what: [
      'Đồng hồ bàn xem giờ và đếm Pomodoro giúp bạn tập trung học hay làm việc.',
      'The flip clock tells time and runs a Pomodoro timer for focused work.',
    ],
    steps: [
      [
        'Chọn 15 phút, 25 phút hoặc 50 phút làm việc; hết giờ tự qua nghỉ 5 phút.',
        'Pick 15 min, 25 min, or 50 min of work; a 5-minute break follows.',
      ],
      [
        'Bấm Bắt đầu để chạy, Tạm dừng khi cần nghỉ ngang, hoặc Đặt lại từ đầu.',
        'Click Start to run, Pause to hold, or Reset to clear the timer.',
      ],
      [
        'Lúc đếm giờ, đèn bàn tự dịu lại để tập trung và tui sẽ ngồi im nha.',
        'While it runs, desk lights shift to focus mode and I sit quietly.',
      ],
      [
        'Kéo chuột trực tiếp lên đồng hồ để xoay ngắm đủ mọi góc nha.',
        'Drag right on the clock to spin it round and look from any side.',
      ],
      [
        'Bấm Tách rời để bung vỏ xem linh kiện bên trong, rê chuột coi tên từng món.',
        'Click Take apart to see inside, point at pieces for names, then Put together.',
      ],
    ],
  },

  turntable: {
    what: [
      'Mâm đĩa than phát nhạc MP3 từ máy bạn và mở được cả Spotify nữa đó.',
      'The turntable plays your own MP3 files and also has a Spotify player.',
    ],
    steps: [
      [
        'Mở Playlist rồi bấm Thêm nhạc để chọn file MP3 từ máy; trình duyệt tự lưu.',
        'Open Playlist and click Add music to pick local MP3s; the browser saves them.',
      ],
      [
        'Dùng nút Phát, Tạm dừng, Bài trước và Bài sau để điều khiển đĩa quay nha.',
        'Use Play, Pause, Previous, and Next to control the spinning record.',
      ],
      [
        'Bấm Phát tất cả trong Playlist để nghe xen kẽ từng nghệ sĩ cho đỡ ngán.',
        'Click Play all inside Playlist to alternate through all your artists.',
      ],
      [
        'Bấm cây bút cạnh tên bài để sửa tên, nghệ sĩ, hoặc thùng rác để xoá bài.',
        'Click the pencil beside a track to edit title or artist, or trash to remove.',
      ],
      [
        'Bấm Mở Spotify bên cạnh (hay nút tai nghe) để nghe Toshiki Soejima nha.',
        'Click Open Spotify (or the headphone button) to listen to Toshiki Soejima.',
      ],
      [
        'Chỉnh nhạc to nhỏ ở cặp loa bàn. Nút loa trên góc tắt hết tiếng trong phòng.',
        'Set the volume on the desk speakers. The top bar button silences the room.',
      ],
    ],
  },

  notebook: {
    what: [
      'Sổ học: trang đầu là việc cần làm, lật sang là điều học được mỗi ngày.',
      'The study notebook: first your tasks, then a page for what each day taught.',
    ],
    steps: [
      [
        'Viết thẳng vô dòng trống dưới cùng rồi bấm Enter để thêm một việc mới nha.',
        'Write on the empty line at the bottom and press Enter to add a task.',
      ],
      [
        'Làm xong món nào thì tick ô vuông kế bên để gạch tên nó đi cho đã mắt.',
        'Tick the box beside any task once you finish it to cross it off.',
      ],
      [
        'Bấm dấu x để bỏ một việc, hoặc Dọn việc đã xong để bỏ hết việc đã tick.',
        'Press x to drop one task, or Clear finished to drop all you ticked.',
      ],
      [
        'Bấm góc trang để lật. Trang hôm nay để ghi coi bữa nay học được gì.',
        'Click a page corner to turn it. Today’s page is for what you learned.',
      ],
      [
        'Viết tới đâu lưu tới đó, chỉ trên trình duyệt này thôi. Xoá cache là mất nha.',
        'It saves as you write, in this browser only. Clearing its data erases it.',
      ],
    ],
  },

  speakers: {
    what: [
      'Cặp loa bàn để chỉnh âm lượng nhạc và đàn guitar trong phòng lab nha.',
      'The desk speakers control the volume for the room’s music and guitar.',
    ],
    steps: [
      [
        'Kéo thanh Âm lượng từ 0% tới 100% để chỉnh nhạc to hay nhỏ vừa tai.',
        'Drag the Volume slider from 0% to 100% to set how loud music plays.',
      ],
      [
        'Mức âm lượng tự lưu lại, và loa sẽ rung theo nhịp khi mâm đĩa phát nhạc.',
        'Your level is saved, and the speakers thump to the beat while music plays.',
      ],
      [
        'Bạn cũng kéo chuột lên loa để xoay ngắm đủ góc, bấm Esc hay Đóng để thoát.',
        'Drag the speaker to turn it round, and press Esc or Close when done.',
      ],
    ],
  },

  lighting_lamp: {
    what: [
      'Đèn bàn mở bảng Đèn để bật tắt và chỉnh độ sáng cho ba cây đèn trong lab.',
      'The desk lamp opens the Lights panel to switch and dim all three lab lamps.',
    ],
    steps: [
      [
        'Gạt công tắc cạnh Đèn bàn để bật hoặc tắt nhanh ánh sáng góc bàn nha.',
        'Flip the switch beside Desk Lamp to turn the desk light on or off.',
      ],
      [
        'Kéo thanh độ sáng từ 0% tới 100%; kéo khi đèn tắt thì đèn tự bật luôn.',
        'Drag the brightness slider from 0% to 100%; dragging it turns the lamp on.',
      ],
      [
        'Cùng một bảng đó bạn chỉnh luôn được Đèn thanh và Đèn bàn lab nữa.',
        'From the same panel you can also adjust the Light Bar and Bench Lamp.',
      ],
    ],
  },

  lighting_bar: {
    what: [
      'Đèn thanh gắn trên màn hình chính, bấm vô để mở bảng chỉnh Đèn nha.',
      'The light bar sits over the main display and opens the Lights panel.',
    ],
    steps: [
      [
        'Gạt công tắc cạnh Đèn thanh để bật hoặc tắt ánh sáng chiếu bàn làm việc.',
        'Flip the switch beside Light Bar to turn the monitor light on or off.',
      ],
      [
        'Kéo thanh trượt để chỉnh độ sáng từ 0% tới 100% theo ý mắt bạn.',
        'Slide brightness from 0% to 100% to set how bright the desk feels.',
      ],
      [
        'Đèn bàn và Đèn bàn lab cũng chỉnh chung ngay trong bảng Đèn này luôn.',
        'Desk Lamp and Bench Lamp sit right there in the same Lights panel too.',
      ],
    ],
  },

  'bench-lamp': {
    what: [
      'Đèn bàn lab soi sáng khu lắp mạch và mở chung bảng chỉnh Đèn của phòng.',
      'The bench lamp lights the electronics bench and opens the Lights panel.',
    ],
    steps: [
      [
        'Gạt công tắc cạnh Đèn bàn lab để bật hoặc tắt đèn trên khu bàn mạch.',
        'Flip the switch beside Bench Lamp to turn the lab bench light on or off.',
      ],
      [
        'Kéo thanh độ sáng từ 0% tới 100% để chỉnh sáng vừa mắt khi soi mạch.',
        'Drag the brightness slider from 0% to 100% to set the bench glow.',
      ],
      [
        'Bảng Đèn này chỉnh luôn được Đèn bàn và Đèn thanh bên bàn máy tính.',
        'You can adjust Desk Lamp and Light Bar right in the same panel too.',
      ],
    ],
  },

  'bench-notebook': {
    what: [
      'Sổ lưu bút: khách ghé lab ký tên với để lại một câu cho tụi tui.',
      'The guestbook: visitors sign their name and leave a line for the lab.',
    ],
    steps: [
      [
        'Viết tên với một câu lên trang bên phải rồi bấm con dấu Ký sổ nha.',
        'Write your name and a line on the right page, then press the Sign stamp.',
      ],
      [
        'Ký cho vui nên sổ không lưu lại. Chửi, đòi nợ, móc mỉa là tui đóng sổ!',
        'Just for fun, nothing is saved. Swear, mock or demand money and I shut it!',
      ],
      [
        'Trang bên trái là mấy câu mới nhất. Bấm góc trang để lật coi tiếp.',
        'The newest lines are on the left. Click a page corner to read on.',
      ],
    ],
  },

  'pip-dock': {
    what: [
      'Dock sạc là ổ nghỉ và nạp pin của tui, bấm vô cũng mở luôn góc chat PIP.',
      'My charging dock is where I recharge, and clicking it also opens my chat.',
    ],
    steps: [
      [
        'Bấm vào dock để gọi tui về sạc hoặc thả tui ra đi dạo quanh phòng lab.',
        'Click the dock to call me back to charge or send me out patrolling.',
      ],
      [
        'Bấm dock cũng mở bảng trò chuyện và lệnh của tui giống như MacBook vậy.',
        'Clicking the dock also opens my chat and commands, just like the MacBook.',
      ],
      [
        'Khi pin tui dưới 10%, tui tự lết về dock sạc đầy 100% rồi mới ra lại nha.',
        'Below 10% battery I roll back here on my own until I hit 100%.',
      ],
    ],
  },

  coffee: {
    what: [
      'Ly cà phê nóng trên bàn: bấm lấy ra xoay ngắm chơi cho tỉnh táo nha.',
      'A hot mug of coffee on the desk: pick it up to spin and inspect.',
    ],
    steps: [
      [
        'Kéo chuột lên ly để xoay coi đủ góc, xong bấm Esc hoặc Đóng để đặt lại.',
        'Drag on the mug to turn it round, then press Esc or Close to put it back.',
      ],
      [
        'Lỡ tui có lỡ tay gạt đổ ly thì bấm thẳng vô nó để dựng đứng lại nha.',
        'If I happen to knock it over, click the mug to stand it back up.',
      ],
    ],
  },

  'porsche-911': {
    what: [
      'Mô hình Porsche 911 trên kệ sách: lấy ra xoay ngắm và tháo rời từng mảnh.',
      'The Porsche 911 scale model on the shelf: spin it and take it apart.',
    ],
    steps: [
      [
        'Kéo chuột lên xe để xoay ngắm đủ mọi góc từ mũi tới cánh gió sau.',
        'Drag right on the car to spin it and inspect every angle.',
      ],
      [
        'Bấm Tách rời để bung xe ra từng bộ phận, rồi rê chuột coi tên từng mảnh.',
        'Click Take apart to explode the car, then point at pieces to see their names.',
      ],
      [
        'Ngắm đã rồi thì bấm Ráp lại để ghép xe lại nguyên vẹn, Esc để đóng nha.',
        'Click Put together to reassemble the car, and press Esc or Close to leave.',
      ],
    ],
  },

  'robot-arm': {
    what: [
      'Tay máy robot 4 khớp trên bàn lab: lấy ra xoay ngắm và tháo xem cấu tạo.',
      'The four-joint robotic arm on the bench: inspect it and take it apart.',
    ],
    steps: [
      [
        'Kéo chuột để xoay tay máy coi các khớp servo từ đế lên tới đầu kẹp.',
        'Drag to turn the arm and look over its servos from base to gripper.',
      ],
      [
        'Bấm Tách rời để bung các khớp và servo ra, rê chuột lên mảnh để xem tên.',
        'Click Take apart to separate the joints, then point at pieces for names.',
      ],
      [
        'Bấm Ráp lại để ghép tay máy lại như cũ, rồi Esc hoặc Đóng để về phòng.',
        'Click Put together to reassemble it, then press Esc or Close to return.',
      ],
    ],
  },

  'snake-plant': {
    what: [
      'Chậu cây lưỡi hổ đứng cạnh cửa: bấm để tưới nước và lấy ra xoay ngắm.',
      'The floor snake plant by the door: click to water it and inspect it.',
    ],
    steps: [
      [
        'Mỗi lần bấm vào cây là tưới cho nó một chút rồi nhấc ra ngắm gần nha.',
        'Clicking gives the plant a quick watering and pulls it out to view.',
      ],
      [
        'Kéo chuột để xoay chậu cây quanh vòng, xong bấm Esc hoặc Đóng để cất.',
        'Drag to turn the pot around, then press Esc or Close to put it back.',
      ],
    ],
  },

  whiteboard: {
    what: [
      'Bảng kính trên tường ghi mục tiêu, huy hiệu và tiến độ của SoftLab.',
      'The glass board on the wall shows SoftLab’s goal, badges and progress.',
    ],
    steps: [
      [
        'Bấm vào bảng để đưa thẳng ra trước mặt cho dễ đọc rõ từng dòng ghi chú.',
        'Click the board to bring it straight in front of you for easy reading.',
      ],
      [
        'Bảng đứng yên để bạn đọc cho rõ, xong rồi thì bấm Esc hoặc Đóng nha.',
        'It stays still so you can read cleanly; press Esc or Close when done.',
      ],
    ],
  },

  'electric-guitar': {
    what: [
      'Cây đàn guitar điện dựng cạnh kệ đĩa: bấm vào là nghe gảy hợp âm liền.',
      'The electric guitar by the record shelf: click it to hear a chord ring.',
    ],
    steps: [
      [
        'Bấm vào đàn để camera tiến lại gần và gảy một hợp âm Mi thứ 7 nha.',
        'Click the guitar to zoom in and strum an open E minor 7 chord.',
      ],
      [
        'Tiếng đàn ăn theo âm lượng phòng, muốn nghe to hơn thì chỉnh ở cặp loa.',
        'Its volume follows the room; turn up the speakers if it sounds quiet.',
      ],
      [
        'Nghe xong bấm Esc hoặc Đóng để lùi camera lại nhìn cả phòng lab.',
        'Press Esc or Close when done to pull the camera back to the room.',
      ],
    ],
  },

  'lab-door': {
    what: [
      'Cửa 01 / lab là lối ra khỏi phòng 3D để quay về màn hình Terminal nha.',
      'The lab door is the way out of the 3D room back to the Terminal.',
    ],
    steps: [
      [
        'Bấm vào cánh cửa để mở cửa bước ra ngoài và trở lại Terminal liền.',
        'Click the door to swing it open and head straight back to the Terminal.',
      ],
      [
        'Từ Terminal muốn quay lại chơi thì gõ lệnh join lab là vào lại được.',
        'From the Terminal, type join lab whenever you want to come back in.',
      ],
    ],
  },

  'window-blind': {
    what: [
      'Rèm cửa sổ điều chỉnh ánh nắng vào phòng qua ba nấc mở, nửa và đóng.',
      'The window blind controls daylight in three stops: open, half, and closed.',
    ],
    steps: [
      [
        'Bấm trực tiếp vào rèm để kéo qua từng nấc: mở hết, nửa chừng 50%, đóng 95%.',
        'Click the blind to cycle through open, half (50%), and closed (95%).',
      ],
      [
        'Rèm chuyển động ngay tại chỗ, không mở bảng phụ nào che màn hình hết.',
        'It moves right on the window without opening a separate popup.',
      ],
    ],
  },

  'desk-drawer': {
    what: [
      'Ngăn kéo trên của bàn máy tính: bấm để kéo ra xem bút, giấy nhớ và dây cáp.',
      'The desk’s top drawer: click to slide it open and peek at what is inside.',
    ],
    steps: [
      [
        'Bấm một cái để kéo ngăn kéo mở ra, bấm thêm cái nữa để đẩy đóng lại nha.',
        'Click once to slide the drawer open, and click again to close it.',
      ],
      [
        'Mọi thứ diễn ra ngay tại bàn luôn, không mở thêm cửa sổ nào cả.',
        'It opens right on the desk with no extra popup getting in the way.',
      ],
    ],
  },

  'my-robot': {
    what: [
      'Chế robot của riêng bạn: lắp vỏ, xịt sơn, làm não rồi gắn não sau cùng nha.',
      'Build your own robot: fit the shell, spray it, make its brain, fit that last.',
    ],
    steps: [
      [
        'Mở bốn ngăn kéo có nhãn ở bàn máy tính, mỗi ngăn bấm chọn một món.',
        'Open the four labelled drawers in the work desk and click one part in each.',
      ],
      [
        'Bấm Lắp robot để dựng vỏ, rồi vào buồng sơn: tách rời ra xịt mảnh nào cũng được.',
        'Press Build it, then the spray booth: take it apart and paint any piece.',
      ],
      [
        'Xong năm mạch thì gắn não sau cùng: lúc đó mắt nó mới sáng, tỉnh dậy nha.',
        'Pass five circuits, then fit its brain last: that is when it wakes up.',
      ],
      [
        'Muốn con khác thì bấm vô robot rồi Chế lại, mà con cũ sẽ bị tháo ra nha.',
        'For another one click the robot, then Rebuild; the old one comes apart.',
      ],
    ],
  },

  'pcb-bench': {
    what: [
      'Bàn lắp mạch để nối não cho robot của bạn: năm mạch thật trên breadboard.',
      'The circuit bench wires your robot’s brain: five circuits on a breadboard.',
    ],
    steps: [
      [
        'Tắt nguồn rồi chọn linh kiện, bấm hai điểm để nối dây hoặc cắm vào lỗ nha.',
        'With power off, pick parts below and click two points to place or wire.',
      ],
      [
        'Bật nguồn để chạy thử rồi đọc nhật ký ở dưới; linh kiện cháy thì bấm thay.',
        'Flip Power ON to test and read the log below; swap any part that burns.',
      ],
      [
        'Chọn Que đỏ và Que đen để đo áp lúc bật nguồn, hoặc đo thông mạch lúc tắt.',
        'Use the Red and Black probes for volts when live, or continuity when off.',
      ],
      [
        'Bí thì bấm Gợi ý bên phải từng nấc một; qua mỗi mạch sẽ mở khoá mạch kế.',
        'Stuck? Ask for a Hint on the right one by one; circuits unlock in order.',
      ],
      [
        'Qua hết cả năm mạch rồi quay lại robot gắn não, nó sẽ tỉnh dậy khoe đủ trò.',
        'Pass all five circuits, then fit the brain in your robot to wake every move.',
      ],
    ],
  },

  'robot-head-drawer': {
    what: [
      'Ngăn đựng đầu robot: hai mắt ống nhòm, mặt màn hình giống tui, với đầu tai nghe.',
      'Robot heads: twin eyes, a screen face like mine, and one with headphones.',
    ],
    steps: [
      [
        'Bấm thẳng vô cái đầu trong ngăn, hay bấm tên nó ở bảng bên dưới.',
        'Click a head right in the drawer, or its name in the panel below.',
      ],
      [
        'Đổi ý thì bấm cái khác, chọn xong bấm Ngăn tiếp để lấy món kế.',
        'Changed your mind? Click another one. Then press Next drawer to go on.',
      ],
    ],
  },

  'robot-body-drawer': {
    what: [
      'Ngăn đựng thân robot: thân hộp có nắp, thân vali với thùng đồ nghề.',
      'The drawer of robot bodies: a hatch box, a suitcase and a tool chest.',
    ],
    steps: [
      [
        'Bấm cái thân bạn ưng, nó nhô lên là đã chọn rồi đó.',
        'Click the body you fancy; it pops up once it is chosen.',
      ],
      [
        'Đầu nào cũng gắn vừa thân nào, nên cứ trộn thoải mái.',
        'Every head fits every body, so mix them as you please.',
      ],
    ],
  },

  'robot-wheels-drawer': {
    what: [
      'Ngăn đựng bánh xe robot: bánh xích, hai bánh lớn với sáu bánh nhỏ.',
      'The drawer of wheels: tracks, two big ones and a rover’s six.',
    ],
    steps: [
      [
        'Bấm chọn một bộ bánh, robot của bạn sẽ đứng trên bộ đó.',
        'Click one set of wheels; your robot will stand on it.',
      ],
      [
        'Bấm bộ đang chọn thêm lần nữa là trả nó về chỗ.',
        'Click the chosen set once more to put it back.',
      ],
    ],
  },

  'robot-arms-drawer': {
    what: [
      'Ngăn đựng tay robot: tay kẹp, bàn tay ngón với tay ba ngón.',
      'The drawer of arms: grippers, fingered hands and three thin fingers.',
    ],
    steps: [
      [
        'Bấm chọn một cặp tay; gắn não xong robot sẽ vẫy chào bạn bằng cặp đó.',
        'Click a pair of arms; once its brain is in, your robot waves with them.',
      ],
      [
        'Còn thiếu món nào thì bấm tên ngăn ở hàng dưới để nhảy qua lấy.',
        'Something missing? Click a drawer’s name in the bottom row to jump to it.',
      ],
    ],
  },

  'office-chair': {
    what: [
      'Ghế xoay giữa phòng quay được về ba hướng khác nhau, cũng là chỗ tui ngủ ké.',
      'The swivel chair turns to three angles—and doubles as my favourite nap spot.',
    ],
    steps: [
      [
        'Bấm vào ghế để xoay lần lượt về Màn hình chính, MacBook & sổ tay và Bàn lab.',
        'Click the chair to turn to Main Display, MacBook & notebook, or Lab bench.',
      ],
      [
        'Ghế xoay ngay tại chỗ luôn, lâu lâu bạn sẽ thấy tui leo lên đó khò đó.',
        'It spins right in place—and now and then you will catch me napping on it.',
      ],
    ],
  },

  // Still being made by casablanca. (isUnfinished === true)
  main_computer: {
    what: [
      'Màn hình chính hiện vẫn đang được casablanca. làm thêm, chưa có tính năng.',
      'The main display is still being built by casablanca. and is not ready yet.',
    ],
    steps: [
      [
        'Muốn bật sáng màn hình thử thì cắm nguồn rồi bấm nút Bật máy sau Mac Studio.',
        'You can still light the screen up using Power on the back of the Mac Studio.',
      ],
    ],
  },

  'soldering-station': {
    what: [
      'Trạm hàn trên bàn lab vẫn đang được casablanca. làm tiếp, chờ thêm xíu nha.',
      'The soldering station is still being made by casablanca. and is not done.',
    ],
    steps: [
      [
        'Bấm vô để bật tắt cho mỏ hàn nóng lên hoặc nguội đi trên bàn lab đó.',
        'Click it to switch the iron on to heat up or off to cool down.',
      ],
    ],
  },

  multimeter: {
    what: [
      'Đồng hồ vạn năng đang được casablanca. làm thêm, chưa đo điện được đâu nha.',
      'The multimeter is still being made by casablanca., so it cannot measure yet.',
    ],
    steps: [],
  },

  oscilloscope: {
    what: [
      'Máy hiện sóng trên kệ tường vẫn đang được casablanca. làm tiếp, chưa mở sâu.',
      'The oscilloscope on the shelf is still being built by casablanca. for now.',
    ],
    steps: [],
  },

  pegboard: {
    what: [
      'Bảng dụng cụ trên tường vẫn đang được casablanca. làm tiếp, chưa lấy đồ được.',
      'The tool pegboard is still being made by casablanca., so tools stay put.',
    ],
    steps: [],
  },
}
