import type { Lesson } from './contract'

/**
 * A row's lessons keep to its letters and the home row's (tests/typing-lessons): 'home' to asdfghjkl, 'top' adds
 * qwertyuiop, 'bottom' zxcvbnm. Words and sentences take the whole keyboard.
 */
export const LESSONS: readonly Lesson[] = [
  // Home row
  {
    id: 'en-home-1',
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
    group: 'home',
    title: { en: 'Full home row', vi: 'Trọn hàng phím cơ sở' },
    lines: [
      'ggh hhg fgh jhg glad half dash flash',
      'shall a glad lad dash half a hall',
      'a glass flask falls as flags flash',
      'dad had a salad half a glass a flag',
    ],
  },

  // Top row
  {
    id: 'en-top-1',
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
    group: 'top',
    title: { en: 'Full top row with q and p', vi: 'Trọn hàng trên với q và p' },
    lines: [
      'quip quit quiet quilt equip equal',
      'pale paper piled up atop a wide desk',
      'a quiet piper kept a sharp red harp',
      'pour hot tea quite slowly for people',
    ],
  },

  // Bottom row
  {
    id: 'en-bottom-1',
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
    group: 'bottom',
    title: { en: 'Full bottom row flow', vi: 'Luyện đều hàng phím dưới' },
    lines: [
      'black sandals dash as jazz bands jam',
      'a calm lad can smash a glass flask',
      'small vans scan a lava dam and a lab',
      'a jazz fan hangs a black sax and a bag',
    ],
  },

  // Words
  {
    id: 'en-words-1',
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
    group: 'words',
    title: { en: 'Nature and travel', vi: 'Thiên nhiên và hành trình' },
    lines: [
      'harbor ferry ticket compass valley trail',
      'meadow lantern campfire summit quiet dusk',
      'orchard harvest cedar pebble creek mist',
      'voyage beacon island breeze horizon dawn',
    ],
  },

  // Sentences
  {
    id: 'en-sentences-1',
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
    group: 'sentences',
    title: { en: 'Evening walk', vi: 'Dạo bước buổi chiều' },
    lines: [
      'Late sun paints the narrow street in gold.',
      'Neighbors chat by the gate, smiling warmly.',
      'Will the breeze stay cool after sunset?',
      'We stroll past the park and head back home.',
    ],
  },
]
