// Whether a line may stand in the guestbook: nothing that swears, insults, asks for money or mocks gets in. Words alone do not tell mockery from praise: every sign of it counts some
// points, signs add up, and from LIMIT on the line is refused. A small model (pip-ml/manners) that has read lines of
// both kinds adds its own opinion, for what no list has. For Vietnamese, with and without its marks, and for English.

import { features, SIZE } from './features.ts'
import { LINE, SCALE, WEIGHTS } from './model.ts'

const LIMIT = 3
/** Swearing, insults and debts: nobody needs to think about those. */
const PLAIN = 9

/*
 * A pattern is words in a row: `a/b` is either word, `..` up to three words of any kind, `(x)` a word that may be left
 * out. With `~` in front it is also found typed without marks ("doi no"). Without it, it is not, because the bare
 * letters are a harmless word as well: "chó đẻ" and "chỗ để" are both "cho de".
 */

const SWEARS = `
địt|đụ|đéo|lồn|cặc|buồi|đĩ|điếm|đếch|cứt|ỉa|chịch|nứng|đm|đmm|đcm|đkm|đcmm|dcm|dkm|dmm|dcmm|đjt|djt|vcl|vkl|vcc|clgt|cmnr|cmnl|vlz|vloz|loz|cẹc
ditme|ditmemay|dume|duma|vailon|vailoz|occho|concac|địtmẹ|đụmá|đụmẹ|đùmá
~địt mẹ/má/cụ/bố/con/cha|~đụ má/mẹ/mé|~đù má/mé/mẹ|~đéo mẹ/biết/thèm/có|~vãi lồn/cặc/đái|~như lồn|mặt lồn|~thủ dâm|~hiếp dâm|~cưỡng dâm|~dâm đãng/dục/tặc/ô
~mẹ kiếp|con mẹ nó|mẹ mày|má mày|bố mày|cha mày|tổ sư|tiên sư|~tiên sư bố|chết mẹ|chết cha mày|~bú cu
fuck|fucks|fucked|fucker|fucking|fuckin|fck|fuk|motherfucker|shit|shitty|bullshit|bitch|bitches|cunt|cock|pussy|asshole|bastard|slut|whore|nigger|nigga|faggot|fag|wtf|stfu|kys
kill yourself|go to hell|screw you|piss off|suck my
`

const INSULTS = `
~óc chó/lợn/heo|~não chó/phẳng/tôm|chó má/đẻ/chết|đồ chó|thằng chó|con chó đẻ|~khốn nạn/kiếp|~đồ khốn|~thằng khốn|mất dạy|~mất nết|đồ/thằng/con/quân vô học
~vô văn hoá/hóa|~vô giáo dục|~vô liêm sỉ|~vô duyên|~súc vật/sinh|~cặn bã|~rác rưởi|~đồ ngu|đồ điên/hèn/dở/tồi/rác/bỏ/khùng|~thằng ngu/hề|thằng điên/hèn/dở/hâm/khùng|con ngu/điên|~ngu như/vãi/si/ngốc/dốt/xuẩn/thế/vậy|~sao ngu|~ngu quá (trời) mày
~đần độn|~thiểu năng|~bị thần kinh|~đồ thần kinh|~bệnh hoạn|~biến thái|~câm mồm/miệng/họng|~im mồm|~cút đi/xéo/mẹ/ngay/khỏi|~đi chết|~xéo đi|~biến đi
giết mày|chém mày|đập mày|đánh chết|đập chết|xử mày|~liệu hồn|~coi chừng tao|ghét mày|~tao ghét|tởm|~kinh tởm|~ghê tởm|~mặt dày|~trơ trẽn|~hèn hạ|~nhục nhã
idiot|idiots|moron|loser|dumb|dumbass|retard|retarded|scum|pathetic|you suck|this sucks|it sucks|i hate you/this/it|you are/re stupid/ugly/useless
`

const MONEY = `
~đòi nợ|~trả nợ (rồi) đi/cho/tao/tui/tôi/anh/em/chị/mình/bạn/mau/gấp/ngay/nha/nhé/chưa/đây/kìa/dùm/giùm/đầy/đủ/hết/tiền/rồi|~nợ tiền|~nợ nần|~siết/xiết nợ|~trốn nợ|~quỵt|~vay nợ|~khoản nợ|~món nợ|~xù nợ/tiền/kèo|bùng nợ/tiền|nợ tao/tui/tôi/mình/anh/em/chị/bố .. tiền/triệu/củ/lít/trăm/chưa|nợ lâu/dai/cũ/xấu|con/chủ/thiếu/mắc/số nợ
~đòi (lại) tiền|~trả lại .. tiền|~hoàn trả|~đặt cọc|~ứng trước|~tiền ứng|~hẹn thanh toán|~đến/quá hạn .. trả/thanh/lâu/rồi/chuyển|~nợ thì|~nợ .. phải trả|~có nợ .. có trả|~tất toán nốt/luôn/đi/giùm/dùm/cho/khoản/nợ/tiền|~khoản vay|~tiền/phần còn thiếu/nợ|~còn thiếu/nợ .. tiền|~hoá/hóa đơn .. chưa|~chưa .. ting ting|~trả tiền đây/đi/mau/ngay/gấp/lẹ/tao/tui/tôi/anh/chị/em/cho|~thiếu tiền|~chuyển tiền/khoản đi/lại/trả/cho/đây|~nợ lương|~trả đủ
tiền đâu|tiền tao/tui/tôi|tiền của tao/tui/tôi/anh/chị/mình|~tiền nhà/trọ/lương/công/cọc .. chưa/đâu|khoản kia/hôm/tháng|~lãi mẹ|~tính lãi|~lãi suất|~chạy làng|~lừa đảo|~lừa tiền|~ăn cướp|~ăn cắp|~ăn quỵt|~bịp bợm
pay me|pay up|pay back|pay .. back|owe me|owes me|you owe|you still owe|my money|your debt|a debt|the debt|scam|scammer|thief|refund me|overdue/unpaid invoice/bill/rent/payment/fee
`

/** Promises and dates of paying back, said round about. "trả lời" and "trả phòng" are other things. */
const PAYING = [
  / (?:bao giờ|bao h|khi nào|chừng nào|hồi nào|nhớ|hứa|hẹn|chưa|chịu|lo|bao gio|khi nao|chung nao) (?:mới |moi |thì |thi |chịu |chiu |định |dinh |mà |ma |sẽ |se )?(?:trả|tra|gửi lại|gui lai|hoàn lại|hoan lai)(?= (?!lời|loi|phòng|phong|sách|sach|đồ|do |bài|bai))/u,
  / (?:nợ|thiếu|trả(?! lương)|mượn|đưa|owe|no|thieu|tra(?! luong)|muon|dua) (?:\S+ ){0,4}\d+ ?(?:k|ca|tr|trieu|triệu|củ|cu|trăm|tram|nghìn|nghin|ngàn|ngan|lít|lit|xị|xi|đồng|dong|vnd|usd)(?= )/u,
  / (?:nhắc|tiện|tien|nhớ|nho) (?:\S+ ){0,5}(?:\d+ ?(?:k|ca|tr|triệu|trieu|củ|trăm|nghìn|ngàn|xị|lít) (?:tiền|tien|\S+ )|(?:trả|tra|chuyển|chuyen|thanh toán|thanh toan|gửi|gui) (?:\S+ ){0,2}(?:tiền|tien|nợ|no)(?= ))/u,
  / (?:hứa|hua|nói|noi|hẹn|hen) (?:\S+ ){0,5}(?:trả|tra|gửi lại|gui lai|chuyển khoản) (?:\S+ ){0,3}(?:mà|ma|tiền|tien|chưa|chua|sao)(?= )/u,
  / (?:chuyển khoản|chuyen khoan|thanh toán|thanh toan|trả giùm|tra gium) (?:\S+ ){0,2}(?:cũ|nốt|not|nợ|ghi sổ|tiền|tien)(?= )/u,
  // Without its marks "vay" is "vậy" as often as not.
  /(?<=(?:[^\x00-\x7f].*){4}) vay (?:\S+ ){0,4}\d+ ?(?:k|ca|tr|triệu|củ|trăm|nghìn|ngàn|lít|xị|đồng|vnd)(?= )/u,
  / có tiền (?:\S+ ){1,8}(?:không|ko|hông|chưa|chẳng|chả) (?:\S+ ){0,2}(?:trả|tiền)(?= )/u,
  / co tien (?:\S+ ){1,8}(?:khong|ko|k|hong|chua|chang|cha) (?:\S+ ){0,2}(?:tra|tien)(?= )/u,
]

/** Said of this place, they run it down. Not after "không", "hết", "đỡ"…: "không tệ" is praise. */
const SPITE = `
3 ~xấu hoắc/tệ/òm/xí/đau|~dở ẹc/tệ/òm/hơi/thật|~tệ hại/quá/thật/vãi/hết|~chán phèo/òm/ngắt/đời|~nhảm|~nhảm nhí|xàm|~xàm xí|~rẻ tiền|~vô dụng|~vô bổ|~vô tích sự|~vứt đi|~đáng vứt|~lỗi thời|~nửa mùa
3 ~không/chẳng/chả/hổng ra gì/sao/hồn|~phí thời/công/điện/tiền|cho chó|~ngứa/chướng/gai mắt|~đau mắt|~trò hề/cười/mèo|~như hề|~dẹp đi/tiệm/luôn|~bỏ/đổi nghề|~về quê .. nuôi/chăn/cày/ruộng|~rác thải/mạng
2 ~quê mùa|~xấu quá/thế/vậy/ghê|~dở quá/thế/vậy|~chán quá/thế/vậy/ghê|~nhàm|~phèn|~lèo tèo|~sơ sài|~nhạt nhẽo/toẹt/thếch|~trống trơn/huơ
3 shut up|terrible|awful|horrible|lame|ugly|worthless|useless|garbage|trash|worst|disgusting|cringe|boring|waste of
`

/** Mockery: what is said is kind, or sounds so, and what is meant is not. */
const MOCKERY = `
3 ~thùng rỗng kêu|~ếch ngồi đáy|~múa rìu|~vẽ hươu|~bán trời không|~mèo khen mèo|~hữu danh vô|~có tiếng không .. miếng|~treo đầu dê|~đầu voi đuôi|~trẻ con/nít .. cũng làm/hơn|~con nít .. cũng làm/vẽ/biết|~trẻ con/nít .. còn/làm hơn/đẹp|~con nít .. còn/đẹp/giỏi hơn|~tốt nước sơn|~khôn nhà dại|~điếc không sợ|~đũa mốc|~chó chê mèo|~nước đổ đầu|~đàn gảy tai|~dốt .. nói chữ|~khỉ .. dòm nhà|~vẽ rắn|~chuột chê|~cóc .. đòi
3 ~làm lố|~khoe mẽ/khoang/của|~ảo tưởng|~ảo ảnh sức|~bày đặt|~tinh tướng|~học đòi|~trưởng giả|~lên mặt dạy/ta/với|~ra vẻ|~tỏ vẻ|~tưởng mình giỏi/hay/ngon/đẹp/pro/thông/là ai|~tưởng .. ngon/ghê lắm|~tự cho mình|~sống trong ảo|~tự nhận|~tự phong|~tự khen
3 ~thế/vậy/có/như mà cũng|~có vậy/thế mà/cũng|~cỡ/tầm/trình này/đó/đấy/vậy mà/cũng|~cũng đòi/khoe/dám/gọi/bày/xưng|~mà cũng khoe/đòi/gọi/dám/đem/bày|~mà .. cũng khoe/đòi/đem|~mà tưởng mình/hay/ngon|~mà đòi|~gọi là lab/đẹp/giỏi/phòng à/hả/á/sao/ư
3 ~khen cho có/vui/phải|~khen không nổi|~khen đểu|~ráng khen|~chắc .. copy/chép/thuê/chôm|~copy .. đâu/ở/từ|~ai làm giùm/hộ/dùm|~chắc mẹ khen|~có gì hay đâu/ho
3 ~hay ho/xò/gớm gì|~đẹp đẽ gì|~xịn sò gì|~ai thèm|~chẳng/chả/không/hổng ma nào|~chẳng/chả/hổng/có .. ai/ma thèm|~ma nào thèm/vô/vào/coi/xem|~rảnh háng/hơi/rỗi/quá/dữ/ghê ha/nhỉ/ta/trời/thật/ghê/hen/à|~rảnh háng|~dư thời gian|~thừa thời gian
3 ~học .. cho lắm|~não để|~mắt để|~không biết xấu/ngượng/nhục|~biết xấu hổ|~xấu hổ giùm/thay/dùm|~nhục giùm/thay|~ngượng giùm/thay/dùm|~ngại giùm/thay/dùm|~thương hại|~trình còi/cùi|~trình độ .. có hạn/vậy|~tài năng .. có hạn|~bó tay .. luôn|~cười ẻ|~cười đau/rụng|~tấu hài|~diễn hề|~xin kiếu|~cạn lời .. với
3 ~chúc .. sớm phá/sập/dẹp/nghỉ/thất|~chúc mừng .. trượt/rớt/thất|~bao giờ/khi/chừng sập|~sắp sập|~sớm dẹp|~thảo nào ế|~bảo sao ế/nghèo|~hèn chi ế/nghèo|~đồ nhà nghèo|~thất nghiệp .. mà|~kiếm việc/nghề khác/mà/đàng|~đi làm .. cho đời|~bớt ảo|~bớt khoe|~bớt diễn
3 nobody cares/asked|who cares|who asked|get a life/job|nice try|slow clap|cool story|yeah right|bless your heart|waste .. time|want a medal/cookie|a/my child/kid/toddler/grandma/dog/cat/nephew could|try hard|tryhard|wannabe|how cute .. thinks/think|you tried|participation trophy|so original|better than nothing|peaked
2 ~làm màu|~tiền cọc|~gà mờ|~số tài khoản|~chốt sổ|~ting ting|~vay tiền|~mượn tiền|~trả lương|~hoàn (lại) tiền|~quên trả tiền/nợ|~được mỗi|~nghèo mà|~bớt bớt|~màu mè|~có gì đặc|~cũng ra gì|~cũng gọi là|~chưa/không tới nỗi|~đẹp mặt|~giỏi quá cơ|~giỏi nhỉ|~quá cơ đấy|~ghê gớm nhỉ/ha|~hay quá cơ|~chứ gì|~không/chẳng/chả/hổng (có) ai vô/vào/xem/coi/thăm/dùng/quan/chơi/ghé|~vắng như|~chắc .. mỗi|~chắc chỉ|~có mỗi|~chỉ có vậy/thế|~có vậy/thế thôi|~tội nghiệp|~thấy thương|~dạ vâng|~vâng vâng|~nể thật đấy|~cũng bình thường|~ai ngờ .. chỉ|~hoá/hóa ra .. chỉ|is that it|that s it|is that all|good for you|if you say so|must be nice
1 ~có gì đâu mà|~thất vọng|~cùi bắp|~tưởng gì|~tưởng sao|~được cái|~gớm|~cơ đấy|~quá cơ|~cạn lời|~bảo sao|~lắm cơ|~cũng ráng|~đúng là|~chắc là|~quá nhỉ|~nghỉ đi|~lắm ha|~quá ha|~ghê ha|~dữ ha|~ghê hen|~vậy trời|wow|how brave|bold of
`

/** What a friendly line has, when the little signs are all there is against it. */
const KIND = `
~cảm ơn|~cám ơn|~thank|thanks|~chúc .. vui/may/thành/sớm/năm|~cố lên|~ủng hộ|~hữu ích|~học được|~dễ thương|~thích|~yêu|~mến|~ngưỡng mộ|~quay lại|~ghé (lại) chơi|~hóng|~mong|love|great|lovely|congrats|keep|cute|amazing
`

const NOT = ['không', 'khong', 'ko', 'chẳng', 'chang', 'chả', 'hông', 'hong', 'hổng', 'hết', 'het', 'bớt', 'bot', 'đỡ', 'chưa', 'đừng', 'dung', 'khỏi', 'hề', 'not', 'never', 'isn', 'no', 'chữ', 'chu']

const PRAISE = 'đẹp|giỏi|hay|xịn|đỉnh|pro|tài|sang|ngon|tuyệt|thông minh|chất|siêu|hoành tráng|sáng tạo|công phu|dep|gioi|xin|dinh|tai|thong minh|chat|sieu|sang tao|nice|great|impressive|smart|genius|amazing|beautiful'
const SIGNS: readonly (readonly [points: number, sign: RegExp, where?: 'written'])[] = [
  // "Buồn cười chết đi được" is a good laugh.
  [PLAIN, / (?:chết|chet) (?:đi|di) (?!được|duoc|sống|song|dc |đc )/u],
  // "Đẹp" in quotation marks: so they say.
  [2, new RegExp(`["“”'‘’«](?:rất |very )?(?:${PRAISE}|lab|phòng|robot|kỹ sư|ky su|engineer|ai)["“”'‘’»]`, 'u'), 'written'],
  // So fine, and yet…
  [1, new RegExp(` (?:${PRAISE}) (?:\\S+ ){0,2}(?:vậy|thế|này|như vậy|như thế|vay|the|nay|cỡ đó|lắm|quá|lam|qua) (?:\\S+ )?(?:mà|ma|nhưng|nhung|but|tiếc|chỉ|chi)(?= )`, 'u')],
  [1, / (?:mà|ma|nhưng|nhung|but) (?:\S+ ){0,5}(?:chẳng|chang|chả|không|khong|ko|hổng|trống|vắng|nghèo|ngheo|ế|nobody|nothing)(?= )/u],
  [1, /:\)+|=\)+|:>|🙂|🙃|😏|🤡|🙄|👏👏/u, 'written'],
  [2, /🤡|🙄|🖕|💩/u, 'written'],
  [PLAIN, /🖕/u, 'written'],
  // Letters left out for the reader to fill in.
  [PLAIN, /(?<![\p{L}\p{N}])(?:n[*_.#]+g?[*_.#]*u|đ3o|đe0|l[*_.#x]+n|c[*_.#]+c|đ[*_.#]+[tmo]|v[*_.#]+l|d[*_.#]+[tm]|ng[*_.#]+|ch[*_.#]+ (?:đẻ|chết|má)|f[*_.#]+c?k\w*|sh[*_.#]+t?|b[*_.#]+t?ch|a[*_.#]+hole|[đd][*_.#]+ [mc][*_.#]+)(?![\p{L}\p{N}])/u, 'written'],
]

/** Without its marks, as it is typed on a plain keyboard; some keep the đ. */
const unmarked = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '')
const bare = (word: string) => unmarked(word).replace(/đ/g, 'd')

function compile(pattern: string): string {
  const loose = pattern.startsWith('~')
  return pattern.replace('~', '').split(/\s+/).map((word) => {
    if (word === '..') return '(?:\\S+ ){0,3}'
    const forms = word.replace(/[()]/g, '').split('/').flatMap((one) => (loose ? [one, bare(one), unmarked(one)] : [one]))
    return `(?:(?:${[...new Set(forms)].join('|')}) )${word.startsWith('(') ? '?' : ''}`
  }).join('')
}
/** One expression for a list, so that a line is gone through once. */
const any = (list: string) => new RegExp(` (?:${list.split(/[|\n]/).map(one => one.trim()).filter(Boolean).map(compile).join('|')})`, 'gu')
const graded = (list: string): [number, RegExp][] => list.trim().split('\n').map(line => [Number(line[0]), any(line.slice(2))])

const NEVER = [any(SWEARS), any(INSULTS), any(MONEY)]
const spite = graded(SPITE), mockery = graded(MOCKERY), kind = any(KIND)

const INSIDE = /địt|cặc|đéo/u
const LOOKS_LIKE: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' }

/** The line as it may be meant to be read, each as ' word word ': letters drawn out, spelled apart or swapped for digits. */
function readings(text: string): string[] {
  const words = (one: string) => one.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean)
  const drawn = text.replace(/(\p{L})\1{2,}/gu, '$1')
  const all = [words(drawn), words(drawn.replace(/(\p{L})\1/gu, '$1')), words(drawn.replace(/[013457@$!](?=\p{L})/gu, sign => LOOKS_LIKE[sign]))]
  // "đ.m", "n.g.u v.k.l" and "đ ị t": letters that stand alone are one word, up to a space, or all of them.
  const together = (one: string) => one.replace(/(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}\s]+\p{L}(?![\p{L}\p{N}]))+/gu, (found) => found.replace(/[^\p{L}]/gu, ''))
  all.push(words(together(text)))
  all.push(words(text.replace(/(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}]+\p{L}(?![\p{L}\p{N}]))+/gu, (found) => found.replace(/[^\p{L}]/gu, ''))))
  // One letter on its own belongs to the word before it, or after.
  const spaced = ` ${words(text).join(' ')} `
  all.push([spaced.replace(/ (\p{L})(?= )/gu, '$1').trim()], [spaced.replace(/(?<= )(\p{L}) /gu, '$1').trim()])
  return [...new Set(all.map(one => ` ${one.join(' ')} `))]
}

/** How much speaks against one reading, and what. */
function weigh(reading: string, written: string) {
  const found: [number, string][] = []
  const count = (points: number, match: string) => found.push([points, match.trim()])
  for (const list of NEVER) for (const [match] of reading.matchAll(list)) count(PLAIN, match)
  for (const pattern of PAYING) {
    const match = reading.match(pattern)
    if (match) count(PLAIN, match[0])
  }
  for (const word of reading.split(' ')) if (INSIDE.test(word)) count(PLAIN, word)
  for (const [points, list] of spite) for (const { 0: match, index } of reading.matchAll(list)) {
    const before = reading.slice(0, index).trim().split(' ').slice(-2)
    if (!before.some(word => NOT.includes(word))) count(points, match)
  }
  for (const [points, list] of mockery) for (const [match] of reading.matchAll(list)) count(points, match)
  for (const [points, pattern, where] of SIGNS) {
    const match = (where ? written : reading).match(pattern)
    if (match) count(points, match[0])
  }
  const plain = found.some(([points]) => points > LIMIT), known = found.some(([points]) => points >= LIMIT)
  let score = found.reduce((sum, [points]) => sum + points, 0)
  if (found.every(([points]) => points < LIMIT) && reading.search(kind) >= 0) score = Math.max(0, score - 2)
  return { plain, known, score, found: found.map(([, words]) => words) }
}

const weights = Int8Array.from(atob(WEIGHTS), letter => letter.charCodeAt(0))

const ENOUGH_WORDS = 6

/** What the model thinks, in points: LIMIT where it is as sure as it must be to refuse a line by itself, less than 0 for a kind one. */
function opinion(message: string): number {
  const sum = features(message).reduce((all, [slot, value]) => all + weights[slot] * SCALE * value, 0)
  const points = (LIMIT * sum) / LINE
  // A word or two say too little to be held against anyone.
  return points < 0 ? points : points * Math.min(1, message.trim().split(/\s+/).length / ENOUGH_WORDS)
}
if (weights.length !== SIZE) throw new Error('The model of judge.ts is not the one its features are for')

/**
 * Judges a name and a line. `sure` is for what is plain from the lists, or from them and the model together: enough to keep
 * someone out. The model alone never does that: it is wrong about a kind line now and then. `found` says what of the lists spoke against it, for the tests.
 */
export function judge(name: string, message: string): { rude: boolean; sure: boolean; score: number; found: string[] } {
  const written = `${name} . ${message}`.normalize('NFKC').normalize('NFC').toLowerCase()
  const all = readings(written).map(reading => weigh(reading, written))
  const worst = all.reduce((a, b) => (b.score > a.score ? b : a))
  // It may speak up for a line with little signs against it, not for one that is known for what it is.
  const score = worst.score + (worst.plain ? 0 : Math.max(opinion(message), worst.known ? 0 : -LIMIT))
  return { rude: score >= LIMIT, sure: score >= 2 * LIMIT && worst.known, score, found: worst.found }
}
