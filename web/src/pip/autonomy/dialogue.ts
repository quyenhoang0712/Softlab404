import type { Lang } from '../../i18n'
import type { PipMoodId } from './emotionEngine'
import type { Room01MemoryState } from './memory'
import { TOOL_REGISTRY } from '../../../../shared/tools.mjs'

// Tool names come straight from the shared registry so PIP says exactly what the room's labels say.
const WORKSPACE_NAMES: Record<string, { en: string; vi: string }> = Object.fromEntries(
  TOOL_REGISTRY.map(tool => [tool.id, tool.title]),
)

/**
 * Generates a grounded contextual observation line strictly from actual Room 01 memory.
 * Returns null when no real Room 01 observations exist (never fabricates memories).
 */
export function buildRoom01ContextualLine(room01: Room01MemoryState, lang: Lang): string | null {
  if (room01.totalObservations <= 0) return null
  const vi = lang === 'vi'

  const topWs = Object.entries(room01.workspaceVisits)
    .filter(([k]) => k !== 'dev_terminal')
    .sort((a, b) => b[1] - a[1])[0]
  if (topWs && topWs[1] >= 2) {
    const label = WORKSPACE_NAMES[topWs[0]]?.[lang] ?? topWs[0]
    return vi
      ? `Bạn ghé ${label} ${topWs[1]} lần rồi đấy.`
      : `You’ve visited ${label} ${topWs[1]} times already.`
  }

  const gestures = Object.entries(room01.gestureOutcomes).filter(([, g]) => g.completed > 0)
  if (gestures.length > 0) {
    const [gid, g] = gestures[0]
    return vi
      ? `Cử chỉ ${gid} vừa rồi khá mượt (${g.completed} lần).`
      : `Clean ${gid} gesture tracking (${g.completed} completed).`
  }

  const topSeq = Object.entries(room01.transitionCounts).sort((a, b) => b[1] - a[1])[0]
  if (topSeq) {
    const [from, to] = topSeq[0].split('->')
    const fromLabel = WORKSPACE_NAMES[from]?.[lang] ?? from
    const toLabel = WORKSPACE_NAMES[to]?.[lang] ?? to
    return vi
      ? `Tôi thấy bạn đi từ ${fromLabel} sang ${toLabel}.`
      : `Noticed you moving from ${fromLabel} to ${toLabel}.`
  }

  if (room01.preferences.lighting_preset === 'night') {
    return vi ? 'Ánh đèn đêm trong phòng khá ấm áp đấy.' : 'Night lighting suits this room nicely.'
  }
  if (room01.lastWorkspace && room01.lastWorkspace !== 'dev_terminal') {
    const label = WORKSPACE_NAMES[room01.lastWorkspace]?.[lang] ?? room01.lastWorkspace
    return vi ? `Vừa xem ${label} xong à?` : `Just checked ${label}?`
  }
  return null
}

const lines = {
  typo: [['Khoan, để tôi chỉ chỗ này.', 'Wait, let me show you.'], ['Suýt đúng rồi!', 'Almost had it!']],
  repeat: [['Hừm… nhìn kỹ phần này nhé.', 'Hmph… take a closer look here.'], ['Thử lại cùng tôi nhé.', 'One more try, together.']],
  clear: [['Ơ này! Nhà của tôi!', 'Hey! My house!'], ['Tôi vừa dọn xong mà!', 'I just tidied up!']],
  poke: [['Này! Tôi đâu phải nút bấm!', 'Hey! I’m not a button!'], ['Bắt được tôi rồi. Cho tôi nghỉ tí!', 'You got me. Give me a breather!']],
  proud: [['Cũng khá đấy!', 'Nicely done!'], ['Chuẩn rồi đấy.', 'Right on target.']],
  lesson: [['Hừm… học trò của tôi có khác.', 'Hmph… that’s my student.'], ['Bài này bạn làm tốt đấy!', 'You nailed that lesson!']],
  help: [['Được rồi, tập trung nhé.', 'All right, let’s focus.'], ['Tôi ở đây. Mình làm từng bước nhé.', 'I’m here. One step at a time.']],
  back: [['Cuối cùng cũng quay lại. Chào nhé!', 'Back at last. Well, hello!'], ['Tôi có đợi đâu… chào bạn.', 'I wasn’t waiting… hey there.']],
  rest: [['Tôi chợp mắt chút nhé.', 'I’m resting my pixels.'], ['Khẽ thôi nhé…', 'A little quiet, please…']],
  idle: [['Tôi đi dạo đây.', 'I’m taking a stroll.'], ['Để tôi ngó quanh một chút.', 'Time for a look around.']],
  mood_happy: [
    ['Hôm nay nhịp làm việc mượt quá!', 'Things are flowing smoothly today!'],
    ['Ở cạnh bạn vui phết đấy.', 'Hanging out with you is fun.'],
    ['Năng lượng đang lên, mình làm tiếp nhé!', 'Good vibes—ready for the next step!'],
  ],
  mood_bored: [
    ['Hơi yên ắng nhỉ… có gì mới để thử không?', 'A bit quiet in here… anything new to try?'],
    ['Chán quá, tôi lượn một vòng quanh đây nhé.', 'Getting a little bored—going to wander around.'],
    ['Lặp đi lặp lại mãi… hay mình đổi gió chút?', 'Same loop again… fancy trying something new?'],
  ],
  mood_tired: [
    ['Ngáp… pin hơi yếu rồi, cho tôi nghỉ chút nhé.', 'Yawn… battery is dipping, taking a breather.'],
    ['Chạy nãy giờ hơi thấm mệt rồi đấy.', 'Been moving a while—starting to feel tired.'],
    ['Tôi ngồi im nạp lại năng lượng một lát nhé.', 'Going to sit still and recharge for a bit.'],
  ],
  mood_curious: [
    ['Ồ, có gì mới kìa? Để tôi ngó xem!', 'Ooh, something new? Let me take a peek!'],
    ['Thú vị đấy, bạn định thử gì tiếp theo?', 'Interesting—what are you going to try next?'],
    ['Tôi đang để mắt xem chuyện gì sắp xảy ra đây.', 'Keeping an eye on what happens next.'],
  ],
} as const

const MOOD_TOPIC: Record<PipMoodId, keyof typeof lines> = {
  happy: 'mood_happy',
  bored: 'mood_bored',
  tired: 'mood_tired',
  curious: 'mood_curious',
}

export class PipDialogue {
  private counts = new Map<keyof typeof lines, number>()
  next(topic: keyof typeof lines, lang: Lang) {
    const count = this.counts.get(topic) ?? 0
    this.counts.set(topic, count + 1)
    const pool = lines[topic]
    return pool[count % pool.length][lang === 'vi' ? 0 : 1]
  }
  nextForMood(mood: PipMoodId, lang: Lang) {
    return this.next(MOOD_TOPIC[mood], lang)
  }
}
