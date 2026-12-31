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

  // Essays
  {
    id: 'en-essays-1',
    group: 'essays',
    title: { en: 'A rainy morning at home', vi: 'Buổi sáng mưa ở nhà' },
    lines: [
      'Rain begins before dawn, tapping softly on the',
      'bedroom window. Inside, the house stays dim and',
      'cool while gray clouds drift past the roof.',
      'Downstairs, the kettle hums on the stove and',
      'fills the kitchen with warm steam. A mug of tea',
      'waits beside a slice of crisp toast on the',
      'table. Outside, wet leaves bend under steady',
      'drops as thin streams trace the brick path.',
      'Nobody hurries to open the front door. With a',
      'wool blanket over one chair, the quiet room',
      'feels calm and safe.',
    ],
  },
  {
    id: 'en-essays-2',
    group: 'essays',
    title: { en: 'Learning to ride a bicycle', vi: 'Tập đi xe đạp' },
    lines: [
      'My first bicycle had chipped blue paint and',
      'brakes that squeaked in the cool air. For a',
      'week, every push of the pedals ended in a sharp',
      'wobble and a soft fall onto the grass. One',
      'Saturday, my brother held the back of the seat',
      'and jogged beside me down the quiet lane. He',
      'told me to look ahead, never at the front wheel.',
      'Suddenly his hand was gone, yet the bike stayed',
      'upright on its own. Wind brushed my face as I',
      'coasted to the corner, amazed at how much wider',
      'the street felt on two wheels.',
    ],
  },
  {
    id: 'en-essays-3',
    group: 'essays',
    title: { en: "Grandmother's kitchen", vi: 'Gian bếp của bà' },
    lines: [
      "My grandmother's kitchen was small, bright, and",
      'always smelled of toasted garlic and simmering',
      'broth. Glass jars of dried herbs lined the shelf',
      'above her stove, each lid worn smooth by years',
      'of daily use. She never opened a cookbook or',
      'searched for a measuring spoon. Instead, she',
      'judged heat by the hiss of oil and tasted every',
      'pot from a wooden ladle. Years later, I still',
      'pause whenever ginger hits a warm pan. Cooking',
      'was her quiet way of turning any ordinary',
      'evening into a place to belong.',
    ],
  },
  {
    id: 'en-essays-4',
    group: 'essays',
    title: { en: 'How a camera sees', vi: 'Cách máy ảnh nhìn thế giới' },
    lines: [
      'A camera never captures solid objects directly.',
      'Instead, it gathers light bouncing off every',
      'surface in a scene. That light passes through a',
      'curved glass lens, which bends the rays into a',
      'sharp image. An adjustable opening widens in dim',
      'rooms and narrows in bright sun. Behind the',
      'shutter sits a flat digital sensor covered with',
      'millions of tiny pixels. Each pixel measures',
      'brightness and color, turning light into',
      'electrical signals. A small chip converts them',
      'into numbers and saves the photo.',
    ],
  },
  {
    id: 'en-essays-5',
    group: 'essays',
    title: { en: 'Why small libraries still matter', vi: 'Vì sao thư viện nhỏ vẫn quan trọng' },
    lines: [
      'With a search bar in every pocket, some people',
      'assume small neighborhood libraries belong to',
      'the past. That view misses what makes a public',
      'room full of books rare today. A library asks',
      'for no ticket, no password, and no purchase at',
      'the door. Students study beside retired readers,',
      'and children discover stories no algorithm would',
      'ever suggest. Walking along wooden shelves',
      'invites slow curiosity, letting one title lead',
      'quietly to the next. In a fast and crowded',
      'world, a shared place built on trust and calm',
      'matters more than ever.',
    ],
  },
  {
    id: 'en-essays-6',
    group: 'essays',
    title: { en: 'A city at night', vi: 'Thành phố về đêm' },
    lines: [
      'At 11:45, the avenues trade daytime rush for a',
      'slower, deeper hum. Wet asphalt shines under',
      'streetlamps; the Route 9 bus hisses past empty',
      'stops while a diner glows behind a sign reading',
      '"Open 24 Hours." Across the block, 14 loaves of',
      "dark rye cool inside a baker's window. Midnight",
      "reveals a city's hidden crew: road sweepers,",
      'ward nurses, and cooks catching the 12:10 train.',
      'Who truly owns these streets at such an hour?',
      'Perhaps the quiet few who stay awake to hear the',
      'city breathe.',
    ],
  },
]
