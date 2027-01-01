import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({ entryPoints: ['src/room3d/lab/notebook/manners/judge.ts'], bundle: true, write: false, format: 'esm' })
const { judge } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const lines = (text) => text.trim().split('\n')

test('friendly lines get into the guestbook, also with words that are rude elsewhere', () => {
  for (const line of lines(`
Phòng đẹp quá, mình sẽ quay lại thăm PIP.
Đẹp vậy mà không tốn tiền luôn!
Con chó nhà mình cũng mê PIP
không tệ chút nào, rất đáng ghé
Chữ mình xấu quá, mọi người thông cảm nha
Mình nợ PIP một ly cà phê nhé
Bao giờ trả lời mail mình với nha
Phong dep qua, cho de xe o dau vay
Mấy bài Python giúp mình đỡ ngu hẳn
Trang web hơi lag trên máy mình, còn lại tuyệt vời
Mạng thần kinh giải thích dễ hiểu quá
PIP nhảy lên mặt bàn làm mình giật mình
Lồng đèn trung thu treo ở cửa sổ đẹp ghê
Hay quá ha, mai dắt bạn vô coi
This is not boring at all, love it
Dũng, Dung, Phúc, Bích chào cả nhà
👍👍👍
Quảng Ngãi
nghĩa là sao
ủa gì đây
Con mèo
Buồn cười chết đi được
câu thứ tư`)) assert.equal(judge('An', line).rude, false, `${line}: ${JSON.stringify(judge('An', line))}`)
})

test('swearing, insults and debts shut the book for good, however they are spelled', () => {
  for (const line of lines(`
đm phòng như cứt
đ.m tụi mày
Đ ị t mẹ
l*n gì đây
đéooo vui
dit me may
thang ngu nay
Trả nợ đi bạn ơi
tra no cho tao
Nợ tao 500k bao giờ trả?
Có tiền làm phòng lab mà không có tiền trả cho người ta
Khoản hôm trước sao rồi em
nhớ trả nha, hẹn hoài
where is my money
f*ck this
sh!t`)) assert.equal(judge('An', line).sure, true, `${line}: ${JSON.stringify(judge('An', line))}`)
  assert.equal(judge('Đồ ngu', 'Chào cả nhà').sure, true)
})

test('mockery is heard under kind words', () => {
  for (const line of lines(`
Đẹp quá ha, chắc thuê người làm chứ gì
Cỡ này mà cũng khoe
Thùng rỗng kêu to
Trẻ con vẽ còn đẹp hơn
Rảnh quá ha, làm chi cho cực
Phòng "đẹp" lắm, chẳng ai thèm vào
Học cho lắm rồi ngồi làm ba cái này
Chúc web sớm sập
Wow so impressive, my kid could do better
khen cho vui thôi chứ có gì hay đâu`)) assert.equal(judge('An', line).rude, true, `${line}: ${JSON.stringify(judge('An', line))}`)
})

test('the longest line is judged at once', () => {
  const start = performance.now()
  for (const long of ['a '.repeat(100), 'đẹp mà '.repeat(28), 'trả '.repeat(50), 'có tiền '.repeat(25), 'x'.repeat(200)]) judge('n'.repeat(40), long)
  assert.ok(performance.now() - start < 200)
})
