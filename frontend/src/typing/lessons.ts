import type { Lesson } from './contract'

/**
 * Row-drill rule (verified by tests under Telex for Vietnamese and literally for English):
 * - `home`: only home-row letter keys (asdfghjkl) plus Space/Enter.
 *   In Telex, this naturally includes `đ` (dd), `â` (aa), and tones sắc/huyền/nặng (s/f/j).
 * - `top`: only home + top-row letter keys (asdfghjkl + qwertyuiop) plus Space/Enter.
 *   In Telex, this adds `ă/ơ/ư/ươ` (w), `ê/ô`, and tone hỏi (r).
 * - `bottom`: only home + bottom-row letter keys (asdfghjkl + zxcvbnm) plus Space/Enter.
 *   In Telex, this adds tone ngã (x) and bottom-row consonants/finals.
 */
export const LESSONS: readonly Lesson[] = [
  // English — home row
  {
    id: 'en-home-1',
    lang: 'en',
    group: 'home',
    title: { en: 'Index and middle keys', vi: 'Ngón trỏ và ngón giữa' },
    lines: [
      'fff jjj ddd kkk fjd kjf dfj kfd',
      'fj dk jf kd ff jj dd kk fjdk kdfj',
      'df jk fd kj fdf jkj dkf jfd fkj',
      'dkfj jfdk fjdk kdfj dfkj jfkd',
    ],
  },
  {
    id: 'en-home-2',
    lang: 'en',
    group: 'home',
    title: { en: 'Ring and pinky keys', vi: 'Ngón áp út và ngón út' },
    lines: [
      'sss lll aaa fjs dkl asd jkl sla',
      'sad lad dad ask all fall lass flask',
      'salad asks lads all sad dads fall',
      'a lass asks a lad a sad flask falls',
    ],
  },
  {
    id: 'en-home-3',
    lang: 'en',
    group: 'home',
    title: { en: 'Full home row', vi: 'Trọn hàng phím cơ sở' },
    lines: [
      'ggh hhg fgh jhg glad half dash flash',
      'shall a glad lad dash half a hall',
      'a glass flask falls as flags flash',
      'dad had a salad half a glass a flag',
    ],
  },

  // English — top row
  {
    id: 'en-top-1',
    lang: 'en',
    group: 'top',
    title: { en: 'Reach up for e i r u', vi: 'Vươn lên phím e i r u' },
    lines: [
      'fer jui der kui fire ride sure fair',
      'her red rug hid four dark furs here',
      'a fair rider led four eager deer far',
      'fresh air dried a dark red dress',
    ],
  },
  {
    id: 'en-top-2',
    lang: 'en',
    group: 'top',
    title: { en: 'Add w o t y', vi: 'Thêm phím w o t y' },
    lines: [
      'tow row two low wood slow glow flow',
      'we saw yellow water flow fast today',
      'stay still as a soft gust hits a roof',
      'they will work late to sort old tools',
    ],
  },
  {
    id: 'en-top-3',
    lang: 'en',
    group: 'top',
    title: { en: 'Full top row with q and p', vi: 'Trọn hàng trên với q và p' },
    lines: [
      'quip quit quiet quilt equip equal',
      'pale paper piled up atop a wide desk',
      'a quiet piper kept a sharp red harp',
      'pour hot tea quite slowly for people',
    ],
  },

  // English — bottom row
  {
    id: 'en-bottom-1',
    lang: 'en',
    group: 'bottom',
    title: { en: 'Reach down for v m c n', vi: 'Vươn xuống phím v m c n' },
    lines: [
      'fvf jmj dcd jnj van man can fan sand',
      'calm clams mask a small sand canal',
      'a man scans a calm land and a shack',
      'a glad man can scan a small sand dam',
    ],
  },
  {
    id: 'en-bottom-2',
    lang: 'en',
    group: 'bottom',
    title: { en: 'Add b x z', vi: 'Thêm phím b x z' },
    lines: [
      'fbb jnn sxx azz back bank jazz sax',
      'a black cab backs a max jazz band',
      'a bad fax can lag a calm lab class',
      'madam has a lax sax and a small bag',
    ],
  },
  {
    id: 'en-bottom-3',
    lang: 'en',
    group: 'bottom',
    title: { en: 'Full bottom row flow', vi: 'Luyện đều hàng phím dưới' },
    lines: [
      'black sandals dash as jazz bands jam',
      'a calm lad can smash a glass flask',
      'small vans scan a lava dam and a lab',
      'a jazz fan hangs a black sax and a bag',
    ],
  },

  // English — words
  {
    id: 'en-words-1',
    lang: 'en',
    group: 'words',
    title: { en: 'Everyday words', vi: 'Từ vựng hằng ngày' },
    lines: [
      'morning window coffee table notebook pen',
      'garden breeze shadow clouds river bridge',
      'pencil drawer folder lamp shelf blanket',
      'kitchen kettle bread honey apple basket',
    ],
  },
  {
    id: 'en-words-2',
    lang: 'en',
    group: 'words',
    title: { en: 'Work and craft', vi: 'Công việc và sáng tạo' },
    lines: [
      'keyboard switch spring keycap frame desk',
      'sketch design layout draft model review',
      'steady rhythm balance focus detail habit',
      'module signal buffer clock filter stream',
    ],
  },
  {
    id: 'en-words-3',
    lang: 'en',
    group: 'words',
    title: { en: 'Nature and travel', vi: 'Thiên nhiên và hành trình' },
    lines: [
      'harbor ferry ticket compass valley trail',
      'meadow lantern campfire summit quiet dusk',
      'orchard harvest cedar pebble creek mist',
      'voyage beacon island breeze horizon dawn',
    ],
  },

  // English — sentences
  {
    id: 'en-sentences-1',
    lang: 'en',
    group: 'sentences',
    title: { en: 'Short notes', vi: 'Ghi chú ngắn' },
    lines: [
      'Keep your wrists light and your eyes ahead.',
      'Slow, steady keys build real speed in time.',
      'Do you feel each finger return to its home?',
      'Breathe calmly, relax, and type the next line.',
    ],
  },
  {
    id: 'en-sentences-2',
    lang: 'en',
    group: 'sentences',
    title: { en: 'Around the desk', vi: 'Quanh bàn làm việc' },
    lines: [
      'Rain taps on the glass while the kettle hums.',
      'A small lamp lights the worn wooden desk.',
      'Where did I leave my pencil and blank pad?',
      'Clear space, warm tea, and a quiet afternoon.',
    ],
  },
  {
    id: 'en-sentences-3',
    lang: 'en',
    group: 'sentences',
    title: { en: 'Evening walk', vi: 'Dạo bước buổi chiều' },
    lines: [
      'Late sun paints the narrow street in gold.',
      'Neighbors chat by the gate, smiling warmly.',
      'Will the breeze stay cool after sunset?',
      'We stroll past the park and head back home.',
    ],
  },

  // Vietnamese — home row (Telex keys strictly in asdfghjkl + space)
  {
    id: 'vi-home-1',
    lang: 'vi',
    group: 'home',
    title: { en: 'Home row basics', vi: 'Làm quen hàng phím cơ sở' },
    lines: [
      'ff jj dd kk fd jk df kj',
      'da đa đà dạ da dạ đa đà',
      'dạ đà da đa dạ da đà đa',
      'kdf jfd da đa đà dạ đa da',
    ],
  },
  {
    id: 'vi-home-2',
    lang: 'vi',
    group: 'home',
    title: { en: 'Add s and l with acute tone', vi: 'Thêm s, l và dấu sắc' },
    lines: [
      'ss ll aa sl ls as la sa',
      'la là lá lạ sa sà đá đà',
      'lá đa đà đá là lá lạ dạ',
      'đá lạ là đá đa sà lá đa',
    ],
  },
  {
    id: 'vi-home-3',
    lang: 'vi',
    group: 'home',
    title: { en: 'Full home row syllables', vi: 'Trọn hàng phím cơ sở' },
    lines: [
      'ga gà ha hà há hạ khá lạ',
      'lá đa là lá lạ đá đà hạ',
      'gà sà hạ lá đa khá lạ dạ',
      'hà la gà đá là lá đa lạ',
    ],
  },

  // Vietnamese — top row (Telex keys strictly in home + top rows + space)
  {
    id: 'vi-top-1',
    lang: 'vi',
    group: 'top',
    title: { en: 'Top row vowels and horn', vi: 'Nguyên âm hàng trên và dấu móc' },
    lines: [
      'tơ tờ tớ tỏ tư từ tứ tự',
      'thơ thờ thở thợ thư thứ thử thưa',
      'trà trả trái trời trưa trở trôi',
      'gió giờ gửi gọi giỏi giấy giày',
    ],
  },
  {
    id: 'vi-top-2',
    lang: 'vi',
    group: 'top',
    title: { en: 'Pairs with uo and hook tone', vi: 'Vần ươ và dấu hỏi' },
    lines: [
      'tươi tưới lười lưới dưới lướt',
      'đời đợi đổi đội đất đặt đẹp đều',
      'hỏi hội hợp hoa hòa hóa hát hạt',
      'phở phố phơi phút phát phép phù',
    ],
  },
  {
    id: 'vi-top-3',
    lang: 'vi',
    group: 'top',
    title: { en: 'Full top row phrases', vi: 'Cụm từ trọn hàng trên' },
    lines: [
      'quà quê quý quá quạt quầy quyết',
      'trời đẹp gió thổi lá rơi rào rạt',
      'tôi tới phố hỏi phở gà rất hợp',
      'hoa tươi rộ đẹp dưới trời trưa hè',
    ],
  },

  // Vietnamese — bottom row (Telex keys strictly in home + bottom rows + space)
  {
    id: 'vi-bottom-1',
    lang: 'vi',
    group: 'bottom',
    title: { en: 'Bottom row consonants', vi: 'Phụ âm hàng phím dưới' },
    lines: [
      'ba bà bá bạn ban bàn bán bận',
      'ca cà cá cam cầm cấm cân cần',
      'ma mà má mâm mầm mận manh mạnh',
      'na nam nấm nâng nhành nhanh nhấm',
    ],
  },
  {
    id: 'vi-bottom-2',
    lang: 'vi',
    group: 'bottom',
    title: { en: 'Tilde tone and nasal finals', vi: 'Dấu ngã và vần cuối hàng dưới' },
    lines: [
      'đã xã ngã lã mã xa xanh xám xầm',
      'vàng vang vâng vân vần vận vách',
      'chân chậm chấm chanh chàm chạm',
      'nhà nhàn nhạc nhầm nhánh nhanh',
    ],
  },
  {
    id: 'vi-bottom-3',
    lang: 'vi',
    group: 'bottom',
    title: { en: 'Full bottom row phrases', vi: 'Cụm từ trọn hàng dưới' },
    lines: [
      'bạn nam làm bánh cam khá nhanh',
      'nhà bác lan bán cam và chanh xanh',
      'cành đa xanh đậm và lá vàng sẫm',
      'anh nam bàn bạc và làm bánh cam',
    ],
  },

  // Vietnamese — words
  {
    id: 'vi-words-1',
    lang: 'vi',
    group: 'words',
    title: { en: 'Everyday Vietnamese words', vi: 'Từ vựng tiếng Việt hằng ngày' },
    lines: [
      'buổi sáng nắng ấm gió nhẹ cửa sổ',
      'cà phê sữa đá bánh mì trà nóng',
      'quyển sách cây bút bàn gỗ đèn bàn',
      'con đường hàng cây góc phố chiều tà',
    ],
  },
  {
    id: 'vi-words-2',
    lang: 'vi',
    group: 'words',
    title: { en: 'Nature and seasons', vi: 'Thiên nhiên và bốn mùa' },
    lines: [
      'mùa xuân hoa đào mưa phùn sương sớm',
      'mùa hạ phượng đỏ ve kêu biển xanh',
      'mùa thu lá vàng cốm mới trăng tròn',
      'mùa đông gió bấc khăn ấm bếp lửa',
    ],
  },
  {
    id: 'vi-words-3',
    lang: 'vi',
    group: 'words',
    title: { en: 'Craft and learning', vi: 'Học tập và rèn luyện' },
    lines: [
      'bàn phím tiếng Việt dấu thanh nhịp gõ',
      'kiên nhẫn cẩn thận đều tay chính xác',
      'thủy tinh họa tiết mỹ thuật sáng tạo',
      'suy nghĩ ý tưởng hướng đi tương lai',
    ],
  },

  // Vietnamese — sentences
  {
    id: 'vi-sentences-1',
    lang: 'vi',
    group: 'sentences',
    title: { en: 'Typing practice', vi: 'Luyện gõ mỗi ngày' },
    lines: [
      'Đặt nhẹ mười ngón tay lên hàng phím cơ sở.',
      'Gõ chậm, đều nhịp rồi tốc độ sẽ tự tăng.',
      'Bạn có thấy tiếng gõ trở nên rõ hơn không?',
      'Hít thở đều, thả lỏng vai và tiếp tục nhé.',
    ],
  },
  {
    id: 'vi-sentences-2',
    lang: 'vi',
    group: 'sentences',
    title: { en: 'Morning coffee', vi: 'Buổi sáng bình yên' },
    lines: [
      'Sáng sớm, ánh nắng nhẹ chiếu qua khung cửa.',
      'Ngoài hiên, vài chú chim nhỏ hót vang rộn rã.',
      'Hôm nay bạn chọn trà nóng hay cà phê sữa?',
      'Mọi việc bắt đầu thật êm dịu và gọn gàng.',
    ],
  },
  {
    id: 'vi-sentences-3',
    lang: 'vi',
    group: 'sentences',
    title: { en: 'Evening stroll', vi: 'Dạo phố cuối chiều' },
    lines: [
      'Chiều xuống, gió mát thổi qua con đường nhỏ.',
      'Ánh đèn vàng dần bật sáng dọc theo bờ hồ.',
      'Chúng ta đi bộ thêm một vòng nữa được không?',
      'Ở góc phố quen, mùi bánh nướng thơm lừng.',
    ],
  },
]
