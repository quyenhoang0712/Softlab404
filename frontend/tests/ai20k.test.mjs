import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/content/markdown';
      export * from './src/shared/content/lessons';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { parseMarkdown, inline, safeHref, parseLesson, lessonsOf } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
)

const text = v => ({ t: 'text', v })

test('a lesson takes its day, title and source from the top of its file', () => {
  const lesson = parseLesson('/src/shared/content/ai20k/day-03.md', [
    '---',
    'day: 3',
    'title: "Mạng nơ-ron: học từ ví dụ"',
    'source: https://www.phantomarc.cv/day/3',
    '---',
    '',
    '# Mạng nơ-ron: học từ ví dụ',
    '',
    'Hôm nay ta học **mạng nơ-ron**.',
  ].join('\n'))
  assert.equal(lesson.day, 3)
  assert.equal(lesson.title, 'Mạng nơ-ron: học từ ví dụ')
  assert.equal(lesson.source, 'https://www.phantomarc.cv/day/3')
  // The heading that says the title again is left out: the page shows the title already.
  assert.deepEqual(lesson.blocks, [{ type: 'paragraph', text: [text('Hôm nay ta học '), { t: 'strong', c: [text('mạng nơ-ron')] }, text('.')] }])
})

test('without the top of the file, a lesson is told by its name, and by its heading', () => {
  const lesson = parseLesson('/src/shared/content/ai20k/day-07.md', '# Gradient descent\r\n\r\nĐi xuống dốc.')
  assert.equal(lesson.day, 7)
  assert.equal(lesson.title, 'Gradient descent')
  assert.equal(lesson.source, undefined)
  assert.equal(parseLesson('/src/shared/content/ai20k/day-x.md', 'no day'), null)
  assert.equal(parseLesson('/src/shared/content/ai20k/day-02.md', '---\nday:\ntitle: Hai\n---\n').day, 2)
})

test('a source that is not a web address is no link', () => {
  for (const source of ['javascript:alert(1)', 'data:text/html,hi', '//evil.example', '/day/3']) {
    assert.equal(parseLesson('day-01.md', `---\nsource: ${source}\n---\nx`).source, undefined, source)
  }
  assert.equal(safeHref(' https://a.example/b '), 'https://a.example/b')
  assert.equal(safeHref('mailto:a@b.example'), 'mailto:a@b.example')
  assert.equal(safeHref('JaVaScRiPt:alert(1)'), null)
})

test('the book is in order of days, one lesson to a day', () => {
  const lessons = lessonsOf({
    '/src/shared/content/ai20k/day-10.md': '---\nday: 10\ntitle: Mười\n---\n',
    '/src/shared/content/ai20k/day-02.md': '---\nday: 2\ntitle: Hai\n---\n',
    '/src/shared/content/ai20k/day-2.md': '---\nday: 2\ntitle: Hai nữa\n---\n',
    '/src/shared/content/ai20k/day-01.md': '---\ntitle: Một\n---\n',
  })
  assert.deepEqual(lessons.map(l => [l.day, l.title]), [[1, 'Một'], [2, 'Hai'], [10, 'Mười']])
  assert.deepEqual(lessonsOf({}), [])
})

test('Markdown blocks: headings, lists, quotes, code, rules and tables', () => {
  const blocks = parseMarkdown([
    '## Ví dụ',
    'Một dòng',
    'tiếp dòng.',
    '',
    '- táo',
    '- cam',
    '  - cam sành',
    '',
    '1. một',
    '2. hai',
    '',
    '> Ghi nhớ: *luôn* kiểm tra.',
    '',
    '```python',
    'print("**not bold**")',
    '```',
    '',
    '---',
    '',
    '| Từ | Nghĩa |',
    '|:---|---:|',
    '| AI | trí tuệ nhân tạo |',
  ].join('\n'))
  assert.deepEqual(blocks.map(b => b.type), ['heading', 'paragraph', 'list', 'list', 'quote', 'code', 'rule', 'table'])
  assert.deepEqual(blocks[0], { type: 'heading', level: 2, text: [text('Ví dụ')] })
  assert.deepEqual(blocks[1].text, [text('Một dòng tiếp dòng.')])
  const [fruit] = [blocks[2]]
  assert.equal(fruit.ordered, false)
  assert.equal(fruit.items.length, 2)
  assert.deepEqual(fruit.items[1][1], { type: 'list', ordered: false, start: 1, items: [[{ type: 'paragraph', text: [text('cam sành')] }]] })
  assert.equal(blocks[3].ordered, true)
  assert.equal(blocks[3].items.length, 2)
  assert.deepEqual(blocks[4].blocks[0].text, [text('Ghi nhớ: '), { t: 'em', c: [text('luôn')] }, text(' kiểm tra.')])
  assert.deepEqual(blocks[5], { type: 'code', lang: 'python', code: 'print("**not bold**")' })
  assert.deepEqual(blocks[7].align, ['left', 'right'])
  assert.deepEqual(blocks[7].rows, [[[text('AI')], [text('trí tuệ nhân tạo')]]])
})

test('an ordered list keeps its first number, and a paragraph ends where a list starts', () => {
  const [para, list] = parseMarkdown('Các bước:\n3. ba\n4. bốn')
  assert.deepEqual(para.text, [text('Các bước:')])
  assert.equal(list.start, 3)
})

test('inline: code, links, emphasis, and what is only text', () => {
  assert.deepEqual(inline('dùng `a*b*c` nhé'), [text('dùng '), { t: 'code', v: 'a*b*c' }, text(' nhé')])
  assert.deepEqual(inline('[YOLO](https://x.example/a_(b))'), [{ t: 'link', href: 'https://x.example/a_(b)', c: [text('YOLO')] }])
  assert.deepEqual(inline('[xấu](javascript:alert(1))'), [text('xấu')])
  assert.deepEqual(inline('![ảnh](https://x.example/p.png)'), [{ t: 'link', href: 'https://x.example/p.png', c: [text('ảnh')] }])
  assert.deepEqual(inline('<https://x.example>'), [{ t: 'link', href: 'https://x.example', c: [text('https://x.example')] }])
  assert.deepEqual(inline('snake_case_name và 2 * 3 * 4'), [text('snake_case_name và 2 * 3 * 4')])
  assert.deepEqual(inline('***cả hai***'), [{ t: 'strong', c: [{ t: 'em', c: [text('cả hai')] }] }])
  assert.deepEqual(inline('*nghiêng **đậm** nữa*'), [{ t: 'em', c: [text('nghiêng '), { t: 'strong', c: [text('đậm')] }, text(' nữa')] }])
  assert.deepEqual(inline('~~bỏ~~ \\*sao\\*'), [{ t: 'del', c: [text('bỏ')] }, text(' *sao*')])
  assert.deepEqual(inline('<b>không phải HTML</b>'), [text('<b>không phải HTML</b>')])
})

test('a hard line break stays one', () => {
  const [para] = parseMarkdown('dòng một  \ndòng hai')
  assert.deepEqual(para.text, [text('dòng một'), { t: 'br' }, text('dòng hai')])
})
