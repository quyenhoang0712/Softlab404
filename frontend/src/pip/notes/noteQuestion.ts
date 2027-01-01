import { dayOf } from '../host/notes'
import { foldVietnamese, hasDiacritics, normalizeExact } from '../library/textFold'

export type NotePeriod = 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'month'
export type TimeScope =
  | { kind: 'day'; day: string }
  | { kind: 'range'; from: string; to: string; period: NotePeriod }
export type NoteQuestion =
  | { kind: 'day'; day: string }
  | { kind: 'range'; from: string; to: string; period: NotePeriod }
  | { kind: 'latest'; before?: string }
  | { kind: 'subject'; subject: string; asksWhen: boolean; within?: TimeScope }
  | { kind: 'tasks'; filter: 'todo' | 'done' | 'all' }
  | { kind: 'summary' }

// One list of month and weekday words used everywhere (dates, ranges, and past-study checks).
const EN_MONTHS: readonly [string, number][] = [
  ['january', 1], ['jan', 1], ['february', 2], ['feb', 2], ['march', 3], ['mar', 3], ['april', 4], ['apr', 4],
  ['may', 5], ['june', 6], ['jun', 6], ['july', 7], ['jul', 7], ['august', 8], ['aug', 8],
  ['september', 9], ['sept', 9], ['sep', 9], ['october', 10], ['oct', 10], ['november', 11], ['nov', 11], ['december', 12], ['dec', 12],
]
const VI_MONTHS: readonly [string, number][] = [
  ['muoi hai', 12], ['muoi mot', 11], ['muoi', 10], ['chin', 9], ['tam', 8], ['bay', 7],
  ['sau', 6], ['nam', 5], ['tu', 4], ['ba', 3], ['hai', 2], ['mot', 1], ['gieng', 1], ['chap', 12],
]
// ISO weekday (Mon = 0 … Sun = 6). Vietnamese comes first so "thứ …" never matches English "thu".
const WEEKDAYS: readonly [string, number][] = [
  ['thu hai', 0], ['thu 2', 0], ['t2', 0], ['thu ba', 1], ['thu 3', 1], ['t3', 1], ['thu tu', 2], ['thu 4', 2], ['t4', 2],
  ['thu nam', 3], ['thu 5', 3], ['t5', 3], ['thu sau', 4], ['thu 6', 4], ['t6', 4], ['thu bay', 5], ['thu 7', 5], ['t7', 5],
  ['chu nhat', 6], ['cn', 6], ['monday', 0], ['mon', 0], ['tuesday', 1], ['tues', 1], ['tue', 1], ['wednesday', 2], ['wed', 2],
  ['thursday', 3], ['thurs', 3], ['thu', 3], ['friday', 4], ['fri', 4], ['saturday', 5], ['sat', 5], ['sunday', 6], ['sun', 6],
]

const EN_MONTH_MAP = Object.fromEntries(EN_MONTHS)
const VI_MONTH_MAP = Object.fromEntries(VI_MONTHS)
const EN_MONTH_ALT = EN_MONTHS.map(([w]) => w).join('|')
const VI_MONTH_ALT = VI_MONTHS.map(([w]) => w.replace(/ /g, '\\s+')).join('|')
const VI_WEEKDAY_RE = new RegExp(`\\b(?:${WEEKDAYS.slice(0, 20).map(([w]) => w.replace(/ /g, '\\s+')).join('|')})\\b`)
const AMBIGUOUS_EN_ABBR = new Set(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'may', 'mar'])

/** Chat spelling and the words of other regions, as the patterns below know them. */
const PLAINER: readonly (readonly [RegExp, string])[] = [
  [/(?<![\p{L}\d])(?:hqua|hqa|h\.qua)(?![\p{L}\d])/giu, 'hôm qua'],
  [/(?<![\p{L}\d])(?:hnay|h\.nay)(?![\p{L}\d])/giu, 'hôm nay'],
  [/(?<![\p{L}\d])(?:bữa hổm|hổm rày|bua hom ray|hom ray)(?![\p{L}\d])/giu, 'hôm bữa'],
  [/(?<=(?:cái|cai|học|hoc|ghi|việc|viec|những|nhung)\s)chi(?![\p{L}\d]|\s+(?:tiết|tiet|phí|phi)(?![\p{L}\d]))/giu, 'gì'],
  [/(?<![\p{L}\d])(?:mấy|may) (?:bữa|bua|hôm|hom|ngày|ngay) (?:nay|rày|ray)(?![\p{L}\d])/giu, 'gần đây'],
  [/\s+(?:rứa|rua|dợ|dzậy|dzay|vại)(?=[\s?!.]*$)/giu, ''],
  // 'tháng 12 vừa rồi' is tháng 12; 'tháng vừa rồi' is the last one.
  [/(?<=(?:tháng|thang)\s+\d{1,2})\s+(?:vừa|vua)\s+(?:rồi|roi|qua)(?![\p{L}\d])/giu, ''],
  [/(?<=(?:tháng|thang|tuần|tuan)\s)(?:vừa|vua)\s+(?:rồi|roi|qua)(?![\p{L}\d])/giu, 'trước'],
]

const PRON = '(?:minh|tui|toi|to|em|tao|t|mk)'
const VI_NOTE = '(?:so(?:\\s+(?:tay|hoc|ghi\\s+chu))?|ghi\\s+chu)'
const EN_NOTE = '(?:my\\s+)?(?:study\\s+)?(?:notes?|notebook)'
const OWN = `(?:\\s+cua\\s+${PRON})?`
const LAST_WEEK_RE = /\b(?:tuan\s+(?:truoc|roi)|(?:last|previous)\s+week(?:'s)?)\b/
const THIS_WEEK_RE = /\b(?:tuan\s+nay|this\s+week(?:'s)?|weekly)\b/
const LAST_MONTH_RE = /\b(?:thang\s+(?:truoc|roi)|(?:last|previous)\s+month(?:'s)?)\b/
const THIS_MONTH_RE = /\b(?:thang\s+nay|this\s+month(?:'s)?|monthly)\b/

// Reject PIP's diary, guestbook, hidden archive, 2nd-person small talk, room how-to, shelf books, and concepts.
const ABOUT_PIP_OR_OTHER =
  /\b(?:cua\s+pip|pip'?s|nhat\s+ky|diary|so\s+luu\s+but|luu\s+but|ky\s+so|ky\s+ten\s+(?:vao|vo)\s+so|so\s+ban\s+lab|bench\s+notebook|guest\s?book|hidden\s+archive|tap\s+luu\s+tru\s+an|secret\s+book|jupyter)\b|\bpip\s+(?:hoc|lam|ghi|nho|biet|co|dang|thich|vui|buon|status|help|read|play|sleep|wake|hide|show|model|stats|reset|auto|focus|game|feel|us|memory)\b/
const SECOND_PERSON_EN = /\b(?:you|your|yours)\b/
const SECOND_PERSON_VI_EXACT = /(?:^|[\s,?!])(?:bạn|cậu|mày)(?=$|[\s,?!.])/
const NON_YOU_BAN = /(?:^|[\s,?!])(?:bàn|bán|bản|bận)(?=$|[\s,?!.])/
const SECOND_PERSON_VI_FOLDED = /\b(?:ban(?!\s+(?:phim|lab|ghi|than|ve))|cau)\b/
const POLITE_HELPER =
  /\b(?:ban\s+(?:xem|coi|tim|kiem|doc|tra|cho|giup)|(?:can|could|would)\s+you\s+(?:check|show|tell|find|read|list|search|look))\b/
const OWN_CONTEXT = new RegExp(`\\b(?:${PRON}|i|my|me|trong\\s+so|ghi\\s+chu|bang\\s+viec|danh\\s+sach\\s+viec|viec\\s+can\\s+lam)\\b`)
const HOW_TO_OR_LOCATION =
  /\b(?:o\s+dau|cho\s+nao|nam\s+(?:o\s+)?dau|v(?:o|ao)\s+dau|tai\s+dau|(?:xem|coi)\s+dau|where\s+(?:is|are|do\s+i|can\s+i|to)|where'?s|wheres|(?:dung|xai|sai|lam|lat|them|xoa|sua|tick)\s+sao|su\s+dung|dung\s+de|de\s+lam\s+gi|lam\s+the\s+nao|ra\s+sao|kieu\s+gi|cach\s+(?:nao|dung|xai|ghi|viet|them|xoa|sua|don|lat|mo|doc|luu|tick)|huong\s+dan|(?:cong|tac)\s+dung|chuc\s+nang|(?:dung|xai|mo)\s+dc|(?:don|them|xoa)\s+viec|tu\s+luu|luu\s+o\s+dau|how\s+(?:do\s+i|to|can\s+i|does|do\s+you)|what\s+(?:is|are)\s+.+\s+for|what\s+does\s+.+\s+do|can\s+i\s+(?:use|add|edit|delete|remove|open|write|save|clear|check\s+off|mark|turn)|does\s+(?:the\s+|my\s+)?notebook\s+save|add\s+a\s+task|clear\s+finished)\b/
const NOTE_RECALL_SAO = new RegExp(`\\b${PRON}\\s+(?:da\\s+|co\\s+)?(?:ghi|viet|note)\\b.*\\b(?:sao|the\\s+nao)\\b`)
const NON_NOTES_DOMAIN =
  /\b(?:(?:nen|se|dinh|muon)\s+hoc|hoc\s+gi\s+(?:gio|bay\s+gio|ta|day|tiep|nua)|(?:what\s+)?should\s+i\s+(?:learn|study|write|note)|(?:want|going)\s+to\s+learn|thoi\s+tiet|weather|may\s+gio|what\s+time|thu\s+may|what\s+day\s+is\s+it|what'?s\s+the\s+date|(?:mo|doc|trong)\s+sach|sach\s+tren\s+ke|books?\s+on\s+the\s+shelf|in\s+the\s+(?:\w+\s+)?books?|ke\s+sach|bookshelf|luong\s+bao\s+nhieu|muc\s+luong|tuyen\s+dung|xin\s+viec|salary)\b/
const CONCEPT_QUESTION =
  /\b(?:la\s+(?:cai\s+)?gi|nghia\s+la\s+gi|la\s+ai|who\s+is|define|explain|giai\s+thich)\b|\bwhat(?:'s|\s+is)\b(?!\s+(?:left\s+to\s+do|(?:still\s+)?left\s+on\s+my|still\s+left|done|on\s+my\s+(?:to-?do|task)|in\s+(?:my\s+)?(?:notes?|notebook)|my\s+(?:latest|last|most\s+recent)\s+note))/
const TERMINAL_FRAMING = /\b(?:lenh|commands?|join\s+lab|enter\s+room)\b/
const EXPLICIT_OWN_NOTE = new RegExp(`\\b(?:trong\\s+so|ghi\\s+chu|so\\s+(?:tay|hoc)\\s+cua\\s+${PRON}|${PRON}\\s+(?:da\\s+|co\\s+)?(?:ghi|viet|note)|(?:my|in\\s+my)\\s+(?:notes?|notebook))\\b`)

const BEFORE_TODAY_RE = /\b(?:(?:lan|bua|hom|trang)\s+truoc|hom\s+bua|last\s+time|previous\s+(?:note|page|time))\b/
const LATEST_RE =
  /\b(?:(?:lan|bua|hom|ngay)\s+gan\s+nhat|lan\s+cuoi|gan\s+nhat|moi\s+nhat|gan\s+day|dao\s+nay|latest|most\s+recent|recently|lately|last\s+note|what\s+did\s+i\s+(?:(?:write|learn|study|note)\s+last|last\s+(?:write|learn|study|note)))\b/
const DIRECT_LATEST_RE =
  /^(?:gan\s+day|dao\s+nay|lately|recently)\??$|\bwhat\s+was\s+i\s+(?:study|learn|work)ing\b|\b(?:(?:dang\s+)?(?:hoc|ghi)\s+(?:toi|den)\s+dau(?:\s+roi)?|where\s+(?:did\s+i\s+(?:leave\s+off|stop)|was\s+i\s+in\s+my\s+notes?))\b/
const RECAP_CUE = /\b(?:tong\s+ket|tom\s+tat|diem\s+lai|xem\s+lai|coi\s+lai|on\s+lai|recap|sum\s+up|summary|summari[sz]e|wrap\s+up)\b/

const EMPTY_SUBJECTS = new Set([
  '', 'gi', 'cai gi', 'nhung gi', 'gi do', 'gi khong', 'gi ko', 'gi k', 'khong', 'ko', 'k',
  'what', 'anything', 'something', 'nothing', 'everything', 'notes', 'note', 'notebook',
  'viec', 'viec gi', 'viec nao', 'bai', 'bai gi', 'chu', 'tu', 've', 'gi vui', 'vui',
])
const NON_SUBJECT = new RegExp(
  `${BEFORE_TODAY_RE.source}|${LATEST_RE.source}|^(?:(?:ngay|mung|hom|thang|nam)\\s+)?\\d+(?:[/.-]\\d+)*$|\\b(?:khong\\s+biet|cho\\s+hoi|co\\s+nho|lam\\s+on|giup\\s+${PRON}|sao|the\\s+nao)\\b`,
)
const TRAIL_RE =
  /(?:\s+(?:khong|ko|k|chua|vay|nha|nhe|nhi|ha|ta|a|roi|duoc\s+khong|dc\s+ko|trong\s+so(?:\s+(?:tay|hoc))?|trong\s+ghi\s+chu|in\s+(?:my\s+)?(?:notes?|notebook)|yet|at\s+all))+$/
const LEAD_RE = /^(?:ve|chu|tu\s+khoa|tu|cai|mon|vu|nhung\s+gi|cai\s+gi|gi|about|on|for|the\s+word|word|term)\s+/

const addDays = (base: Date, delta: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta, 12)
const isoWeekday = (d: Date) => (d.getDay() + 6) % 7
const monthRange = (year: number, month: number, period: NotePeriod): TimeScope => ({
  kind: 'range', from: dayOf(new Date(year, month - 1, 1, 12)), to: dayOf(new Date(year, month, 0, 12)), period,
})
const resolveMonth = (mo: number, yearStr: string | undefined, today: Date): TimeScope =>
  monthRange(yearStr ? Number(yearStr) : mo <= today.getMonth() + 1 ? today.getFullYear() : today.getFullYear() - 1, mo, 'month')

function validDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const d = new Date(year, month - 1, day, 12)
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : null
}

function resolveDayMonth(day: number, month: number, year: number | null, today: Date): string | null {
  if (year !== null) { const d = validDate(year, month, day); return d ? dayOf(d) : null }
  const todayStr = dayOf(today)
  const lookback = month === 2 && day === 29 ? 8 : 1
  for (let y = today.getFullYear(); y >= today.getFullYear() - lookback; y--) {
    const d = validDate(y, month, day)
    if (d && dayOf(d) <= todayStr) return dayOf(d)
  }
  return null
}

const parseViMonth = (raw: string) => {
  const num = Number(raw)
  return Number.isFinite(num) && num >= 1 && num <= 12 ? num : VI_MONTH_MAP[raw.replace(/\s+/g, ' ')] ?? 0
}
const unaccentedAt = (exact: string, folded: string, start: number, len: number) =>
  exact.length !== folded.length || !hasDiacritics(exact.slice(start, start + len))

function removeSpan(nfc: string, folded: string, start: number, end: number): { nfc: string; folded: string } {
  const lead = folded.slice(0, start).match(/(?:^|\s)(?:vao|hoi|trong|tu|on|in|from|for|during)\s+$/)
  const cutStart = lead ? start - lead[0].length + (lead[0].startsWith(' ') ? 1 : 0) : start
  const cut = (s: string) => `${s.slice(0, cutStart)} ${s.slice(end)}`.replace(/\s+/g, ' ').trim()
  return { nfc: nfc.length === folded.length ? cut(nfc) : cut(folded), folded: cut(folded) }
}

type TimeResult = { scope: TimeScope; start: number; end: number; invalid?: false } | { invalid: true }

const EXPLICIT_DATES: readonly [RegExp, (m: RegExpMatchArray) => [number, number, number | null]][] = [
  [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, m => [Number(m[3]), Number(m[2]), Number(m[1])]],
  [/(?:^|[^\d/.-])(?:(?:ngay|mung|hom)\s+)?(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{4}))?(?=$|[^\d/.-])/, m => [Number(m[1]), Number(m[3]), m[4] ? Number(m[4]) : null]],
  [new RegExp(`\\b(?:(?:ngay|mung|hom)\\s+)?(\\d{1,2})\\s+thang\\s+(1[0-2]|0?[1-9]|${VI_MONTH_ALT})(?:\\s+(?:nam\\s+)?(\\d{4}))?\\b`), m => [Number(m[1]), parseViMonth(m[2]), m[3] ? Number(m[3]) : null]],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${EN_MONTH_ALT})(?:,?\\s+(\\d{4}))?\\b`), m => [Number(m[1]), EN_MONTH_MAP[m[2]], m[3] ? Number(m[3]) : null]],
  [new RegExp(`\\b(${EN_MONTH_ALT})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`), m => [Number(m[2]), EN_MONTH_MAP[m[1]], m[3] ? Number(m[3]) : null]],
]
const REL_DAYS: readonly [RegExp, (m: RegExpMatchArray, today: Date) => number | null][] = [
  // 'ngày 28': the last one there was.
  [/\bngay\s+(\d{1,2})\b(?!\s*(?:[/.-]|thang|truoc|nay|nua))/, (m, today) => { for (let back = 0; back < 62; back++) if (addDays(today, -back).getDate() === Number(m[1])) return -back; return null }],
  [/\b(\d{1,3})\s+(?:ngay|bua|hom)\s+truoc\b|\b(\d{1,3})\s+days?\s+ago\b/, m => { const n = Number(m[1] ?? m[2]); return n >= 1 && n <= 366 ? -n : null }],
  [/\btwo\s+days?\s+ago\b|\b(?:hom|bua|ngay)\s+kia\b|\bday\s+before\s+yesterday\b/, () => -2],
  [/\b(?:hom|bua|ngay)\s+qua\b|\byesterday(?:'s)?\b/, () => -1],
  [/\b(?:hom|bua|ngay)\s+nay\b|\btoday(?:'s)?\b/, () => 0],
]
const VI_MONTH_ONLY = new RegExp(`\\bthang\\s+(1[0-2]|0?[1-9]|${VI_MONTH_ALT})(?:(?:\\s+(?:nam\\s+)?|[/.-])(\\d{4}))?\\b`)
const EN_MONTH_ONLY = new RegExp(`\\b(?:(in|from|for|during|of)\\s+)?(${EN_MONTH_ALT})(?:'s)?(?:\\s+(\\d{4}))?\\b`)

function extractTimeScope(folded: string, exact: string, today: Date): TimeResult | null {
  for (const [re, parts] of EXPLICIT_DATES) {
    const m = folded.match(re)
    if (!m || m.index === undefined) continue
    const [d, mo, y] = parts(m)
    const day = resolveDayMonth(d, mo, y, today)
    if (!day) return { invalid: true }
    return { scope: { kind: 'day', day }, start: m.index + Math.max(0, m[0].search(/[a-z0-9]/)), end: m.index + m[0].length }
  }
  for (const [re, delta] of REL_DAYS) {
    const m = folded.match(re)
    if (!m || m.index === undefined) continue
    const off = delta(m, today)
    if (off !== null) return { scope: { kind: 'day', day: dayOf(addDays(today, off)) }, start: m.index, end: m.index + m[0].length }
  }
  if (/(?:^|,\s*)nay\b/.test(exact)) {
    const m = folded.match(new RegExp(`(?:^|,\\s*)(nay)(?=\\s+(?:${PRON}|ghi|viet|hoc)\\b)`))
    if (m && m.index !== undefined) {
      const start = m.index + m[0].indexOf('nay')
      return { scope: { kind: 'day', day: dayOf(today) }, start, end: start + 3 }
    }
  }

  const todayDow = isoWeekday(today)
  const thisMon = addDays(today, -todayDow)
  const lw = folded.match(LAST_WEEK_RE)
  const tw = folded.match(THIS_WEEK_RE)

  for (const [word, targetDow] of WEEKDAYS) {
    const m = folded.match(new RegExp(`\\b(?:(last)\\s+)?(${word.replace(/ /g, '\\s+')})(?:'s)?\\b`))
    if (!m || m.index === undefined) continue
    if (AMBIGUOUS_EN_ABBR.has(word)) {
      const wStart = m.index + m[0].indexOf(m[2])
      const enCtx = Boolean(m[1]) || /\b(?:on|from|this)\s+$/.test(folded.slice(0, m.index)) || /^(?:'s|\s+(?:notes?|last\s+week|this\s+week))/.test(folded.slice(m.index + m[0].length))
      if (!unaccentedAt(exact, folded, wStart, m[2].length) || !enCtx) continue
    }
    let start = m.index, end = m.index + m[0].length
    const diff = (todayDow - targetDow + 7) % 7
    let day = dayOf(addDays(today, -(m[1] && diff === 0 ? 7 : diff)))
    if (lw && lw.index !== undefined) { day = dayOf(addDays(thisMon, -7 + targetDow)); start = Math.min(start, lw.index); end = Math.max(end, lw.index + lw[0].length) }
    else if (tw && tw.index !== undefined) { day = dayOf(addDays(thisMon, targetDow)); start = Math.min(start, tw.index); end = Math.max(end, tw.index + tw[0].length) }
    return { scope: { kind: 'day', day }, start, end }
  }

  const spanHit = (scope: TimeScope, m: RegExpMatchArray): TimeResult =>
    ({ scope, start: m.index!, end: m.index! + m[0].length })

  if (lw?.index !== undefined) {
    const lastMon = addDays(thisMon, -7)
    return spanHit({ kind: 'range', from: dayOf(lastMon), to: dayOf(addDays(lastMon, 6)), period: 'last_week' }, lw)
  }
  if (tw?.index !== undefined) return spanHit({ kind: 'range', from: dayOf(thisMon), to: dayOf(addDays(thisMon, 6)), period: 'this_week' }, tw)

  const lm = folded.match(LAST_MONTH_RE)
  if (lm?.index !== undefined) {
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1, 12)
    return spanHit(monthRange(prev.getFullYear(), prev.getMonth() + 1, 'last_month'), lm)
  }
  const tm = folded.match(THIS_MONTH_RE)
  if (tm?.index !== undefined) return spanHit(monthRange(today.getFullYear(), today.getMonth() + 1, 'this_month'), tm)

  const viMon = folded.match(VI_MONTH_ONLY)
  if (viMon?.index !== undefined) {
    const mo = parseViMonth(viMon[1])
    if (mo >= 1 && mo <= 12) return spanHit(resolveMonth(mo, viMon[2], today), viMon)
  }
  const enMon = folded.match(EN_MONTH_ONLY)
  if (enMon?.index !== undefined) {
    const w = enMon[2]
    const ok = !AMBIGUOUS_EN_ABBR.has(w) || (
      unaccentedAt(exact, folded, enMon.index + enMon[0].indexOf(w), w.length) &&
      (Boolean(enMon[1]) || Boolean(enMon[3]) || /^(?:'s|\s+(?:notes?|recap|summary))/.test(folded.slice(enMon.index + enMon[0].length)))
    )
    if (ok) return spanHit(resolveMonth(EN_MONTH_MAP[w], enMon[3], today), enMon)
  }
  return null
}

function sliceOriginal(nfc: string, folded: string, m: RegExpMatchArray): string {
  const raw = m[1]
  if (!raw) return ''
  if (nfc.length === folded.length && m.index !== undefined) {
    const start = folded.indexOf(raw, m.index)
    if (start !== -1) return nfc.slice(start, start + raw.length)
  }
  return raw
}

function cleanSubject(raw: string): string | null {
  let text = raw.trim().replace(/^["'“”‘’`]+|["'“”‘’`?!.,;:]+$/g, '').trim()
  for (let pass = 0; pass < 3 && text; pass++) {
    const f = foldVietnamese(text)
    const lead = f.match(LEAD_RE)
    if (lead && text.length === f.length) { text = text.slice(lead[0].length).trim(); continue }
    const trail = f.match(TRAIL_RE)
    if (trail && trail.index !== undefined && text.length === f.length) { text = text.slice(0, trail.index).trim(); continue }
    break
  }
  text = text.replace(/^["'“”‘’`]+|["'“”‘’`?!.,;:]+$/g, '').trim()
  const f = foldVietnamese(text).replace(/[^a-z0-9\s/_+-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return !f || f.length < 2 || EMPTY_SUBJECTS.has(f) || NON_SUBJECT.test(f) ? null : text
}

const WHEN_SUBJECT: readonly RegExp[] = [
  new RegExp(`\\b(?:hom|ngay|bua|khi|luc)\\s+nao\\s+(?:${PRON}\\s+)?(?:da\\s+|co\\s+)?(?:hoc|ghi|viet|note|ghi\\s+chu)(?:\\s+(?:duoc|lai|ve|bai|chu|tu))?\\s+(.+)$`),
  new RegExp(`\\b${PRON}\\s+(?:da\\s+|co\\s+)?(?:hoc|ghi|viet|note)(?:\\s+(?:duoc|lai|ve|bai))?\\s+(.+?)\\s+(?:hom|ngay|bua|khi|luc)\\s+nao\\b`),
  new RegExp(`^(.+?)\\s+(?:${PRON}\\s+)?(?:da\\s+|co\\s+)?(?:hoc|ghi|viet|note|ghi\\s+chu)(?:\\s+(?:duoc|lai))?\\s+(?:hom|ngay|bua|khi|luc)\\s+nao\\b`),
  /\b(?:when|what\s+day|which\s+day)\s+(?:did\s+i|have\s+i)\s+(?:learn(?:ed|t)?|stud(?:y|ied)|writ(?:e|ten)|wrote|note[d]?|jot(?:\s+down)?|take\s+notes?)(?:\s+(?:about|on))?\s+(.+)$/,
]
const SEARCH_SUBJECT: readonly RegExp[] = [
  new RegExp(`\\bco\\s+(?:${VI_NOTE}|note|dong|trang|cho)\\s+nao\\s+(?:${PRON}\\s+)?(?:nhac|noi|ghi|viet)(?:\\s+(?:toi|den|ve))*\\s+(.+)$`),
  new RegExp(`\\b(?:cho(?:\\s+${PRON})?\\s+)?(?:tim|tra|kiem|loc|xem|coi|doc|mo)(?:\\s+lai)?\\s+(?:trong\\s+)?(?:${VI_NOTE}|notes?|notebook)${OWN}\\s+(?:(?:ve|chu|tu\\s+khoa|tu|muc|doan)\\s+)?(.+)$`),
  new RegExp(`^(?:cac\\s+|nhung\\s+)?${VI_NOTE}${OWN}\\s+(?:ve|chu|tu)\\s+(.+)$`),
  new RegExp(`\\btrong\\s+${VI_NOTE}${OWN}\\s+(?:${PRON}\\s+)?(?:co\\s+)?(?:(?:ghi|viet|note|nhac(?:\\s+toi|\\s+den)?)?(?:\\s+(?:gi|cai\\s+gi|nhung\\s+gi|gi\\s+do))?\\s+(?:ve|chu|tu)|(?:ghi|viet|nhac|chu|tu))\\s+(.+)$`),
  new RegExp(`\\b(?:trong\\s+${VI_NOTE}${OWN}|${VI_NOTE}\\s+(?:cua\\s+)?${PRON})\\s+co\\s+(?:(?:ghi|gi)\\s+)?(?:ve\\s+)?(.+)$`),
  new RegExp(`\\b${PRON}\\s+(?:da\\s+|co\\s+)?(?:ghi|viet|note|ghi\\s+chu|hoc)(?:\\s+(?:duoc|lai))?\\s+(?:gi|nhung\\s+gi|cai\\s+gi|chu\\s+gi|gi\\s+do)?\\s*(?:ve|lien\\s+quan(?:\\s+toi|\\s+den)?)\\s+(.+)$`),
  new RegExp(`\\b${PRON}\\s+(?:da\\s+|co\\s+)(?:(?:ghi|viet|note|ghi\\s+chu)|hoc(?:\\s+ve)?)\\s+(.+?)\\s+(?:khong|ko|k|chua)\\b`),
  new RegExp(`^(.+?)\\s+${PRON}\\s+(?:da\\s+|co\\s+)?(?:ghi|viet|note|ghi\\s+chu)(?:\\s+(?:duoc|lai))?\\s+(?:gi|cai\\s+gi|nhung\\s+gi|sao|the\\s+nao|nhu\\s+the\\s+nao)\\b`),
  /\b(?:co\s+)?(?:ghi|viet|note)(?:\s+(?:duoc|lai))?\s+(?:gi|cai\s+gi|nhung\s+gi)?\s*ve\s+(.+)$/,
  new RegExp(`\\b(?:search|look\\s+up|find|check|show(?:\\s+me)?)\\s+(?:in\\s+)?${EN_NOTE}\\s+(?:for|about|on)\\s+(.+)$`),
  new RegExp(`\\b(?:find|search(?:\\s+for)?|look\\s+up)\\s+(.+?)\\s+in\\s+${EN_NOTE}\\b`),
  new RegExp(`\\b(?:(?:what(?:'s|\\s+is)|anything)\\s+in\\s+${EN_NOTE}|(?:do\\s+i\\s+have|is\\s+there)\\s+(?:anything|(?:any\\s+)?notes?)(?:\\s+in\\s+${EN_NOTE})?)\\s+(?:about|on|for)\\s+(.+)$`),
  /\b(?:what\s+)?(?:did\s+i|have\s+i)\s+(?:note[d]?|writ(?:e|ten)|wrote|learn(?:ed|t)?|stud(?:y|ied)|jot(?:\s+down)?|put(?:\s+down)?|record(?:ed)?|take\s+notes?)\s+(?:anything\s+)?(?:about|on)\s+(.+)$/,
  /\bdid\s+i\s+(?:note|write\s+down|record)\s+(.+)$/,
  /^(?:(?:any|got\s+any|have\s+any|show(?:\s+me)?|my|study)\s+)*(?:notes?|notebook\s+entries)\s+(?:about|on|for)\s+(.+)$/,
]
const SCOPED_ONLY_SUBJECT: readonly RegExp[] = [
  /\b(?:co\s+)?hoc(?:\s+(?:duoc|lai))?\s+(?:gi|cai\s+gi|nhung\s+gi)?\s*ve\s+(.+)$/,
  /\bco\s+(?:ghi|viet|note)\s+(.+?)\s+(?:khong|ko|k|chua)\b/,
]

function parseSummary(folded: string): NoteQuestion | null {
  const ok =
    (/\b(?:may|bao\s+nhieu)\s+(?:ngay|bua|hom|trang|ghi\s+chu)\b/.test(folded) && /\b(?:ghi|viet|hoc|so|ghi\s+chu|note)\b/.test(folded) && !/\b(?:bai|sach|nam|thang)\b/.test(folded)) ||
    (/\bhow\s+many\s+(?:days|pages|entries|notes)\b/.test(folded) && /\b(?:have\s+i|did\s+i|i\s+have|do\s+i\s+have|written|wrote|noted|studied|my\s+(?:notes?|notebook))\b/.test(folded)) ||
    /\b(?:my\s+(?:notebook|notes)\s+(?:summary|overview)|(?:summary|overview)\s+of\s+my\s+(?:notes|notebook))\b/.test(folded)
  return ok ? { kind: 'summary' } : null
}

function parseTasks(folded: string): NoteQuestion | null {
  const done =
    /\b(?:(?:xong|hoan\s+thanh)\s+(?:duoc\s+)?(?:nhung\s+)?(?:viec|task|muc)\s+(?:gi|nao)|(?:viec|task|muc)\s+(?:gi|nao)\s+(?:da\s+|lam\s+)?xong|(?:minh|tui|toi)\s+(?:da\s+)?(?:lam\s+)?xong\s+(?:duoc\s+)?(?:nhung\s+)?gi\b|(?:nhung\s+)?(?:viec|task)\s+(?:da\s+(?:lam|xong|hoan\s+thanh)|xong\s+roi)|(?:da\s+)?(?:xong|hoan\s+thanh)\s+(?:duoc\s+)?(?:may|nhung|cac)\s+(?:viec|task))\b/.test(folded) ||
    /\b(?:(?:what|which)\s+(?:tasks?|to-?dos?)\s+(?:have\s+i\s+|are\s+)?(?:done|finished|completed)|(?:what|which)\s+(?:have\s+i|did\s+i)\s+(?:finish(?:ed)?|complet(?:e|ed)|get\s+done|(?:tick|check)(?:ed)?\s+off)|(?:my\s+)?(?:completed|finished|done)\s+tasks?|what(?:'s|\s+is)\s+done)\b/.test(folded)
  if (done) return { kind: 'tasks', filter: 'done' }

  const todo =
    new RegExp(`\\b(?:con\\s+(?:nhung\\s+|cac\\s+|may\\s+)?(?:no|ton|dong|ket)\\s+(?:viec|task|muc)|(?:no|ton)\\s+(?:viec|task)\\s+(?:gi|nao)|con\\s+(?:nhung\\s+|cac\\s+|may\\s+)?(?:viec|task|muc|gi)\\s+(?:gi\\s+|nao\\s+)?(?:chua\\s+(?:lam|xong)|can\\s+lam|phai\\s+lam|hom\\s+nay|khong|ko|k\\b|nua)|(?:viec|task|muc)\\s+(?:gi\\s+|nao\\s+)?(?:chua\\s+(?:lam|xong)|can\\s+lam)|(?:(?:hom|bua|ngay)\\s+nay|nay)\\s+(?:${PRON}\\s+)?(?:con\\s+)?(?:phai|can)\\s+lam\\s+(?:nhung\\s+)?(?:gi|viec\\s+gi)|${PRON}\\s+(?:con\\s+)?(?:phai|can)\\s+lam\\s+(?:nhung\\s+)?(?:gi|viec\\s+gi)|(?:cong\\s+)?viec\\s+(?:cua\\s+)?(?:hom|bua|ngay)\\s+nay|chua\\s+(?:lam|xong)\\s+(?:nhung\\s+)?(?:viec|task)\\s+(?:gi|nao)|con\\s+viec\\s+(?:gi|nao))\\b`).test(folded) ||
    /\b(?:what(?:'s|\s+is|\s+are)\s+(?:still\s+)?left\s+to\s+do|anything\s+left\s+to\s+do|what\s+do\s+i\s+(?:still\s+)?(?:have|need)\s+(?:left\s+)?to\s+do|what\s+(?:tasks?|to-?dos?)\s+(?:are\s+)?(?:left|remaining|unfinished|incomplete|pending|not\s+done|still\s+open)|(?:which|what)\s+tasks?\s+(?:aren't|are\s+not|haven't\s+been)\s+done|(?:my\s+)?(?:unfinished|incomplete|pending|remaining|open)\s+tasks?|tasks?\s+(?:left|not\s+done|today|for\s+today)|today(?:'s)?\s+tasks?|(?:my\s+)?to-?dos?(?:\s+list)?|what(?:'s|\s+is)\s+on\s+my\s+to-?do)\b/.test(folded)
  if (todo) return { kind: 'tasks', filter: 'todo' }

  const all =
    new RegExp(`\\b(?:(?:danh\\s+sach|bang)\\s+viec${OWN}|(?:xem|coi|doc|kiem)\\s+(?:danh\\s+sach\\s+viec|bang\\s+viec|(?:cac\\s+)?tasks?${OWN})|(?:cac\\s+)?tasks?(?:\\s+list)?\\s+cua\\s+${PRON}|${PRON}\\s+co\\s+(?:nhung\\s+|may\\s+|bao\\s+nhieu\\s+)?(?:viec|tasks?)(?:\\s+gi|\\s+nao)?|trong\\s+so\\s+co\\s+(?:nhung\\s+)?(?:viec|tasks?)\\s+(?:gi|nao))\\b`).test(folded) ||
    /^(?:(?:show|list|check|see|view|read|all)\s+)?my\s+(?:tasks?|task\s+list)\??$|\b(?:what\s+(?:are\s+my\s+tasks?|(?:'s|\s+is)\s+on\s+my\s+task\s+list)|how\s+many\s+tasks?\s+do\s+i\s+have|(?:show|list|check|read|see)\s+my\s+(?:tasks?|task\s+list))\b/.test(folded)
  return all ? { kind: 'tasks', filter: 'all' } : null
}

function parseSubject(nfc: string, folded: string, within?: TimeScope): NoteQuestion | null {
  const tryList = (list: readonly RegExp[], asksWhen: boolean): NoteQuestion | null => {
    for (const pat of list) {
      const m = folded.match(pat)
      if (!m) continue
      const subject = cleanSubject(sliceOriginal(nfc, folded, m))
      if (subject) return within ? { kind: 'subject', subject, asksWhen, within } : { kind: 'subject', subject, asksWhen }
    }
    return null
  }
  return tryList(WHEN_SUBJECT, true) ?? tryList(SEARCH_SUBJECT, false) ?? (within ? tryList(SCOPED_ONLY_SUBJECT, false) : null)
}

function hasNoteOrStudyAsk(folded: string): boolean {
  if (RECAP_CUE.test(folded)) return true
  if (/\b(?:ghi\s+chu|so\s+(?:tay|hoc|ghi\s+chu)|trong\s+so|trang\s+(?:hom\s+nay|hom\s+qua|moi\s+nhat|truoc)|study\s+notes?|my\s+(?:notes?|notebook)|notes?)\b/.test(folded)) {
    if (/\b(?:love|like|hate|tired|lazy|so\s+many|too\s+many|thich|met|luoi|ghet|nhieu\s+qua)\b/.test(folded)) return false
    return folded.split(/\s+/).length <= 6 || /\b(?:gi|xem|coi|doc|mo|co|what|show|read|check|see|tell|from)\b|\?/.test(folded)
  }
  if (new RegExp(`\\b${PRON}\\b`).test(folded) && /\b(?:hoc|ghi|viet|note)\b/.test(folded) && /\b(?:gi|xem|coi|doc|nhac)\b/.test(folded)) return true
  if (/\b(?:(?:ghi|viet|note)\s+(?:duoc\s+|lai\s+)?|hoc\s+(?:duoc|da)\s+)(?:nhung\s+|cai\s+)?gi\b/.test(folded)) return true
  if (
    (/\b(?:hom\s+(?:qua|kia)|bua\s+qua|(?:tuan|thang)\s+(?:truoc|roi)|ngay\s+\d{1,2}|\d{1,2}[/.-]\d{1,2})\b/.test(folded) ||
      VI_MONTH_ONLY.test(folded) || BEFORE_TODAY_RE.test(folded) || LATEST_RE.test(folded) || VI_WEEKDAY_RE.test(folded)) &&
    /\bhoc\s+(?:nhung\s+|cai\s+)?gi\b/.test(folded)
  ) return true
  return /\b(?:what|show|read|check|tell|last\s+time)\b/.test(folded) &&
    /\bi\s+(?:learn(?:ed|t)?|stud(?:y|ied)|wrote|write|written|note[ds]?|jotted|recorded|put\s+down)\b/.test(folded)
}

/**
 * Recognises questions about the visitor's own lab study notebook or task list.
 * Returns null for anything doubtful so how-to, books, commands, small talk, and PIP's diary stay untouched.
 */
export function parseNoteQuestion(query: string, now: Date): NoteQuestion | null {
  const stripped = query.trim()
    .replace(/^(?:hey\s+|hi\s+|chao\s+|chào\s+|oi\s+|ơi\s+)?pip(?:\s+(?:oi|ơi|a|à|ne|nè|nha|nhé))?\s*[,:!]?\s+/i, '')
    .replace(/[\s,]+(?:pip(?:\s+(?:oi|ơi))?|oi\s+pip|ơi\s+pip)[?!.\s]*$/i, '').trim()
  if (stripped.length < 3) return null

  const nfc = PLAINER.reduce((text, [said, plainer]) => text.replace(said, plainer), stripped.normalize('NFC').replace(/\s+/g, ' ')).trim()
  const exact = normalizeExact(nfc)
  const folded = foldVietnamese(nfc).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim()
  if (!folded || ABOUT_PIP_OR_OTHER.test(folded)) return null

  const isSecondPerson = SECOND_PERSON_EN.test(folded) || SECOND_PERSON_VI_EXACT.test(exact) ||
    (!NON_YOU_BAN.test(exact) && SECOND_PERSON_VI_FOLDED.test(folded))
  if (isSecondPerson && !(POLITE_HELPER.test(folded) && OWN_CONTEXT.test(folded))) return null

  if (HOW_TO_OR_LOCATION.test(folded)) return null
  if (/(?:\b(?:the\s+nao|nhu\s+the\s+nao)\b|\bsao\??$)/.test(folded) && !NOTE_RECALL_SAO.test(folded)) return null
  if (NON_NOTES_DOMAIN.test(folded) || CONCEPT_QUESTION.test(folded)) return null
  if (TERMINAL_FRAMING.test(folded) && !EXPLICIT_OWN_NOTE.test(folded)) return null

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  const summary = parseSummary(folded)
  if (summary) return summary
  const tasks = parseTasks(folded)
  if (tasks) return tasks

  const timeRes = extractTimeScope(folded, exact, today)
  if (timeRes?.invalid) return null
  const withoutTime = timeRes ? removeSpan(nfc, folded, timeRes.start, timeRes.end) : { nfc, folded }

  const subject = parseSubject(withoutTime.nfc, withoutTime.folded, timeRes?.scope)
  if (subject) return subject
  if (DIRECT_LATEST_RE.test(folded)) return { kind: 'latest' }
  if (
    timeRes &&
    timeRes.scope.kind === 'range' &&
    timeRes.scope.period !== 'this_week' &&
    timeRes.scope.period !== 'last_week' &&
    withoutTime.folded.replace(/[?!.,]+/g, '').trim() === ''
  ) return timeRes.scope

  if (!hasNoteOrStudyAsk(folded)) return null
  if (timeRes) return timeRes.scope
  if (BEFORE_TODAY_RE.test(folded)) return { kind: 'latest', before: dayOf(today) }
  if (LATEST_RE.test(folded)) return { kind: 'latest' }
  return null
}
