import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/room/howToData'
      export * from './src/pip/room/howToRouting'
      export * from './src/pip/room/popupEventLines'
      export { INTERACTIVE_LIST, isUnfinished } from './src/room3d/lab/interactions'
      export { PIP_VOICE_TONES } from './src/pip/feelings/voice'
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
})

const mod = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const { HOW_TO, findHowTo, createPopupEventLines, INTERACTIVE_LIST, isUnfinished, PIP_VOICE_TONES } = mod

const EMOJI = /\p{Extended_Pictographic}/u
const DEEP_OBJECTS = new Set(['compute_node', 'keyboard', 'macbook', 'bookshelf', 'clock', 'turntable', 'notebook', 'pcb-bench'])

test('HOW_TO covers every interactive object except hidden_archive with proper step counts and bubble limits', () => {
  const expectedIds = INTERACTIVE_LIST.map(meta => meta.id).filter(id => id !== 'hidden_archive').sort()
  assert.equal(HOW_TO.hidden_archive, undefined)
  assert.deepEqual(Object.keys(HOW_TO).sort(), expectedIds)

  const seenVi = new Set()
  const seenEn = new Set()

  for (const id of expectedIds) {
    const entry = HOW_TO[id]
    assert.ok(entry, id)

    if (isUnfinished(id)) {
      assert.ok(entry.steps.length <= 1, `${id} is unfinished and should have 0 or 1 step`)
      assert.match(entry.what[0], /casablanca\./, `${id} vi what should mention casablanca.`)
      assert.match(entry.what[1], /casablanca\./, `${id} en what should mention casablanca.`)
    } else if (DEEP_OBJECTS.has(id)) {
      assert.ok(entry.steps.length >= 4 && entry.steps.length <= 6, `${id} expected 4-6 steps, got ${entry.steps.length}`)
    } else {
      assert.ok(entry.steps.length >= 2 && entry.steps.length <= 4, `${id} expected 2-4 steps, got ${entry.steps.length}`)
    }

    for (const [vi, en] of [entry.what, ...entry.steps]) {
      assert.ok(vi.length > 0 && vi.length <= 80, `${id} vi (${vi.length}): ${vi}`)
      assert.ok(en.length > 0 && en.length <= 80, `${id} en (${en.length}): ${en}`)
      assert.notEqual(vi, en, `${id} vi equals en: ${vi}`)
      assert.ok(!EMOJI.test(vi) && !EMOJI.test(en), `${id} contains emoji`)
      assert.ok(!seenVi.has(vi), `duplicate vi line: ${vi}`)
      assert.ok(!seenEn.has(en), `duplicate en line: ${en}`)
      seenVi.add(vi)
      seenEn.add(en)
    }
  }

  // compute_node specifically identifies casablanca.'s profile.
  assert.match(HOW_TO.compute_node.what[0], /profile.*casablanca\.|casablanca\..*profile/i)
  assert.match(HOW_TO.compute_node.what[1], /profile.*casablanca\.|casablanca\..*profile/i)
})

// Questions PIP must know the object of, as visitors type them: with and without Vietnamese accents, and in English.
const POSITIVES = [
  // Vietnamese with accents
  ['cái đồng hồ dùng sao', 'clock', null],
  ['muốn luyện gõ thì vô đâu', 'keyboard', null],
  ['xem CV ở đâu', 'compute_node', 0],
  ['casablanca là ai', 'compute_node', null],
  ['profile của casablanca', 'compute_node', null],
  ['github của chủ web', 'compute_node', 1],
  ['chọn bài luyện gõ khác ở đâu', 'keyboard', 2],
  ['ai làm ra trang này', 'compute_node', null],
  ['gõ tiếng việt được không', 'keyboard', null],
  ['luyện gõ có cần tắt unikey không', 'keyboard', null],
  ['tắt vietkey sao', 'keyboard', null],
  ['đổi tiếng switch kiểu gì', 'keyboard', 3],
  ['hẹn giờ học bằng cái nào', 'clock', null],
  ['cây guitar bấm vô có gì', 'electric-guitar', null],
  ['macbook có gì trong đó', 'macbook', null],
  ['mâm đĩa than thêm nhạc MP3 sao', 'turntable', 0],
  ['sổ tay dùng để làm gì', 'notebook', null],
  ['kệ sách có những sách gì và mở sao', 'bookshelf', null],
  ['chỉnh độ sáng đèn bàn ở đâu', 'lighting_lamp', 1],
  ['rèm cửa sổ kéo sao vậy', 'window-blind', 0],

  // Vietnamese without accents & everyday spelling
  ['cai dong ho dung sao', 'clock', null],
  ['muon luyen go thi vo dau', 'keyboard', null],
  ['xem cv o dau', 'compute_node', 0],
  ['tai cv cua casablanca o dau', 'compute_node', 0],
  ['github cua chu web o dau', 'compute_node', 1],
  ['linkedin cua casablanca xem dau', 'compute_node', 2],
  ['gui mail cho casablanca sao vay', 'compute_node', 3],
  ['mac studio dung dc gi vay', 'compute_node', null],
  ['mac studio sai sao', 'compute_node', null],
  ['bat man hinh chinh tren mac studio sao', 'compute_node', 4],
  ['ban phim xai sao', 'keyboard', null],
  ['doi switch ban phim o dau', 'keyboard', 3],
  ['luyen go co bao nhieu bai', 'keyboard', 2],
  ['thoat bai luyen go ban phim sao', 'keyboard', 5],
  ['them nhac cua tui vo mam dia than sao', 'turntable', 0],
  ['mo spotify trong lab o dau', 'turntable', 4],
  ['xoa bai trong playlist mam dia sao', 'turntable', 3],
  ['chinh am luong nhac to nho o dau', 'speakers', 0],
  ['cap loa ban dung sao', 'speakers', null],
  ['ke sach xai sao', 'bookshelf', null],
  ['lat trang sach kieu gi', 'bookshelf', 1],
  ['xem ghi cong mo hinh 3d o dau', 'bookshelf', 4],
  ['dong ho pomodoro chon 25 phut sao', 'clock', 0],
  ['tach roi dong ho xem linh kien dc ko', 'clock', 4],
  ['so tay ghi viec can lam sao', 'notebook', 0],
  ['don viec da xong trong so tay sao', 'notebook', 2],
  ['so ghi chep lab dung dc k', 'bench-notebook', null],
  ['ky so luu but sao', 'bench-notebook', 0],
  ['ky so luu but roi ma chua hien len la sao', 'bench-notebook', 1],
  ['trang hom nay trong so hoc lat sao', 'notebook', 3],
  ['choi oan tu ti voi pip o dau', 'macbook', 1],
  ['macbook trong phong dung lam gi', 'macbook', null],
  ['dock sac pip bam vo lam gi', 'pip-dock', null],
  ['den thanh chinh sang toi sao', 'lighting_bar', 1],
  ['den ban lab tat sao', 'bench-lamp', 0],
  ['porsche 911 thao roi ra dc ko', 'porsche-911', 1],
  ['tay may robot co tach roi dc k', 'robot-arm', 1],
  ['bang kinh ai dung de lam gi', 'whiteboard', null],
  ['dan guitar bam vo choi dc ko', 'electric-guitar', 0],
  ['ly ca phe bi do dung lai sao', 'coffee', 1],
  ['cay luoi ho tuoi nuoc sao', 'snake-plant', 0],
  ['ngan keo ban mo dc ko', 'desk-drawer', null],
  ['ghe xoay bam vo lam gi', 'office-chair', null],
  ['ra khoi phong ve terminal o dau', 'lab-door', null],
  ['man hinh chinh dung dc ko', 'main_computer', null],
  ['tram han tren ban lab dung sao', 'soldering-station', null],
  ['bo mach pcb tren ban lab dung sao', 'pcb-bench', null],
  ['ban lap mach dung sao', 'pcb-bench', null],
  ['goi y tren breadboard o dau', 'pcb-bench', 3],
  ['dong ho van nang trong lab dung sao', 'multimeter', null],
  ['may hien song trong lab dung sao', 'oscilloscope', null],
  ['bang dung cu tren tuong dung lam gi', 'pegboard', null],

  // English
  ['how do I add my own music', 'turntable', 0],
  ['where can I practise typing', 'keyboard', null],
  ['who is casablanca', 'compute_node', null],
  ['where is casablanca profile', 'compute_node', null],
  ['how do I download the CV', 'compute_node', 0],
  ['where can I find the owner github', 'compute_node', 1],
  ['where is casablanca linkedin', 'compute_node', 2],
  ['how can I email the site owner', 'compute_node', 3],
  ['how does the mac studio work', 'compute_node', null],
  ['how do I change keyboard switches', 'keyboard', 3],
  ['how do I go to the next lesson on the keyboard', 'keyboard', 4],
  ['how do I open Spotify on the turntable', 'turntable', 4],
  ['where do I change the music volume', 'speakers', 0],
  ['which books are on the shelf', 'bookshelf', null],
  ['how do I turn pages in the bookshelf', 'bookshelf', 1],
  ['where are the 3d model credits', 'bookshelf', 4],
  ['how do I use the Pomodoro timer', 'clock', null],
  ['can I take apart the flip clock', 'clock', 4],
  ['how do I add a task in the notebook', 'notebook', 0],
  ['how do I sign the guestbook', 'bench-notebook', 0],
  ['where can I play rock paper scissors with pip', 'macbook', 1],
  ['what is the pip charging dock for', 'pip-dock', null],
  ['how do I adjust the desk lamp brightness', 'lighting_lamp', 1],
  ['can I take apart the porsche 911', 'porsche-911', 1],
  ['how do I leave the lab back to terminal', 'lab-door', null],
  ['what does the window blind do', 'window-blind', null],
  ['how do I use the desk drawer', 'desk-drawer', null],
  ['what does the office chair do', 'office-chair', null],
  ['how do I play the electric guitar', 'electric-guitar', 0],
  ['how do I water the snake plant', 'snake-plant', 0],
  ['how do i learn to type here', 'keyboard', null],
  ["where's the bookshelf", 'bookshelf', null],
  ['đếm ngược 25 phút sao', 'clock', 0],
  ['cái bảng trên tường có gì', 'whiteboard', null],
  ['ra ngoài terminal lại bằng cách nào', 'lab-door', null],
  ['what is the whiteboard for', 'whiteboard', null],
  ['can I take apart the robotic arm', 'robot-arm', 1],
  ['how do I use the circuit bench', 'pcb-bench', null],
  ['how do I use the probes on the breadboard', 'pcb-bench', 2],
]

// Not for this: small talk, book lessons, Terminal commands, room sleep/wake, casual mentions, hidden archive.
const NEGATIVES = [
  'computer vision là gì',
  'python là gì',
  'embedding là gì',
  'giao thức USB là gì',
  'clear là gì',
  'làm sao vào phòng 01',
  'lệnh sound làm gì',
  'tui mệt quá, uống cà phê hoài',
  'đồng hồ mấy giờ rồi',
  'bạn thích nhạc gì',

  // Room sleep / wake (handled by replies.ts)
  'làm sao cho phòng ngủ',
  'cho cả phòng đi ngủ sao',
  'tắt phòng sao vậy',
  'đánh thức phòng sao',
  'gọi phòng dậy kiểu gì',
  'how do I put the room to sleep',
  'how to wake the room up',
  'put the lab to sleep',

  // Book concepts & general tech definitions
  'what is computer vision',
  'what is python',
  'what is an embedding',
  'what is USB protocol',
  'what is an agent',
  'agent là gì?',
  'embedding là gì?',
  'machine learning là gì',
  'deep learning là gì',
  'transformer là gì',
  'overfitting là gì',
  'neural network là gì',
  'hdmi là gì',
  'ethernet là gì',
  'pomodoro là gì',
  'what is pomodoro',
  'what is a pcb',
  'what is an oscilloscope',
  'what is a multimeter',
  'đọc file csv trong python sao',
  'notebook jupyter là gì',
  'switch trong mạng là gì',
  'ai tạo ra bạn',
  'how do i read a file in python',
  'nhận diện đèn đỏ giao thông sao',
  'github là gì',
  'cv là gì',
  'api key là gì',

  // Terminal commands & navigation into lab
  'help là gì',
  'lệnh rooms dùng sao',
  'neofetch là gì',
  'whoami là gì',
  'history làm gì',
  'lệnh pip status là gì',
  'pip play dance làm gì',
  'how do I enter room 01',
  'how to join lab',
  'what does clear do',
  'sudo rm -rf /',
  'how do i write lang',

  // Small talk & PIP chat starters
  'chào pip',
  'hello pip',
  'cảm ơn bạn nhiều nha',
  'hôm nay bạn thế nào?',
  'how are you today?',
  'bạn làm được gì?',
  'what can you do?',
  'tạm biệt pip',
  'thời tiết hôm nay sao',

  // Casual mentions (merely contain an object word, no how-to ask)
  'what time is it',
  'mấy giờ rồi bạn ơi',
  'I love coffee so much',
  'đàn guitar này nhìn đẹp quá',
  'tui thích xe porsche 911 lắm',
  'hôm qua mới mua cái bàn phím mới',
  'tui đang đọc sách ở nhà nè',

  // Secret archive (PIP does not give it away)
  'hidden archive ở đâu',
  'tập lưu trữ ẩn dùng sao',
]

test('PIP says to turn Unikey and Vietkey off before anything else about the typing lessons', () => {
  for (const line of HOW_TO.keyboard.what) assert.match(line, /Unikey.*Vietkey/)
})

test('findHowTo hits every positive query accurately with valid step indices', () => {
  for (const [question, expectedObject, expectedStep] of POSITIVES) {
    const hit = findHowTo(question)
    assert.deepEqual(hit, { object: expectedObject, step: expectedStep }, `query: "${question}"`)
    if (hit.step !== null) {
      assert.ok(hit.step >= 0 && hit.step < HOW_TO[hit.object].steps.length, `step out of bounds for "${question}"`)
    }
  }
})

test('findHowTo returns null for all negative queries (precision guard)', () => {
  for (const question of NEGATIVES) {
    assert.equal(findHowTo(question), null, `expected null for "${question}"`)
  }
})

const POPUP_EVENTS = [
  { kind: 'mistakes', key: 'F' },
  { kind: 'lessonDone', wpm: 28, accuracy: 0.84, last: false },
  { kind: 'lessonDone', wpm: 35, accuracy: 0.94, last: false },
  { kind: 'lessonDone', wpm: 58, accuracy: 0.99, last: true },
  { kind: 'switch', feel: 'linear' },
  { kind: 'switch', feel: 'tactile' },
  { kind: 'switch', feel: 'clicky' },
  { kind: 'ime' },
  { kind: 'timerStarted', minutes: 25 },
  { kind: 'timerPaused' },
  { kind: 'timerReset' },
  { kind: 'taskAdded' },
  { kind: 'guestSigned' },
  { kind: 'guestRude' },
  { kind: 'guestBlocked' },
  { kind: 'taskDone', left: 3 },
  { kind: 'taskDone', left: 0 },
  { kind: 'tracksAdded', count: 4 },
  { kind: 'musicOn' },
  { kind: 'musicOff' },
  { kind: 'lightOff' },
  { kind: 'lightOn' },
  { kind: 'apart' },
  { kind: 'together' },
]

test('createPopupEventLines cycles all wordings, honours tones, formats placeholders, and fits bubbles', () => {
  for (const event of POPUP_EVENTS) {
    for (const lang of ['vi', 'en']) {
      // Cycles cleanly through all >= 3 wordings without repeating before wrap or twice in a row.
      const say = createPopupEventLines(() => 0)
      const firstThree = [say(event, lang, 'warm'), say(event, lang, 'warm'), say(event, lang, 'warm')]
      assert.equal(new Set(firstThree).size, 3, `expected 3 distinct lines for ${JSON.stringify(event)} (${lang})`)
      const more = Array.from({ length: 9 }, () => say(event, lang, 'warm'))
      const all = [...firstThree, ...more]
      all.forEach((line, i) => {
        assert.equal(typeof line, 'string')
        assert.ok(line.length > 0 && line.length <= 80, `${line.length}: ${line}`)
        assert.ok(!line.includes('{') && !line.includes('}'), `unfilled placeholder: ${line}`)
        assert.ok(!EMOJI.test(line), `emoji in line: ${line}`)
        assert.notEqual(line, all[i - 1], `repeated back-to-back: ${line}`)
      })

      // Null tone is always silent.
      assert.equal(say(event, lang, null), null, `expected null when tone is null for ${event.kind}`)

      // Huffy and hurt stay silent except for help, and for who signs the guestbook.
      const helpfulOnly = ['mistakes', 'ime', 'guestSigned', 'guestRude', 'guestBlocked'].includes(event.kind)
      for (const tone of PIP_VOICE_TONES) {
        const res = createPopupEventLines(() => 0)(event, lang, tone)
        if ((tone === 'huffy' || tone === 'hurt') && !helpfulOnly) {
          assert.equal(res, null, `expected null for ${event.kind} with tone ${tone}`)
        } else {
          assert.equal(typeof res, 'string', `expected line for ${event.kind} with tone ${tone}`)
        }
      }
    }

    // Vietnamese and English wordings never match each other.
    const sayVi = createPopupEventLines(() => 0)
    const sayEn = createPopupEventLines(() => 0)
    for (let i = 0; i < 3; i++) {
      assert.notEqual(sayVi(event, 'vi', 'warm'), sayEn(event, 'en', 'warm'), JSON.stringify(event))
    }
  }

  // Distinct pools for lessonDone tiers and taskDone left === 0 vs left > 0.
  const collect = (event, lang) => {
    const say = createPopupEventLines(() => 0)
    return new Set([say(event, lang, 'warm'), say(event, lang, 'warm'), say(event, lang, 'warm')])
  }
  const slow = collect({ kind: 'lessonDone', wpm: 30, accuracy: 0.85, last: false }, 'vi')
  const good = collect({ kind: 'lessonDone', wpm: 35, accuracy: 0.95, last: false }, 'vi')
  const fast = collect({ kind: 'lessonDone', wpm: 45, accuracy: 0.98, last: false }, 'vi')
  for (const line of slow) assert.ok(!good.has(line) && !fast.has(line))
  for (const line of good) assert.ok(!fast.has(line))

  const leftSome = collect({ kind: 'taskDone', left: 2 }, 'en')
  const leftZero = collect({ kind: 'taskDone', left: 0 }, 'en')
  for (const line of leftSome) assert.ok(!leftZero.has(line))
})
