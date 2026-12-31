import { INTERACTIVE_REGISTRY, isUnfinished, type InteractiveId, type Lang } from '../host'
import { OBJECT_INTROS } from './roomGuide'

/** What PIP says of the things in the room that casablanca. is still making. */

type Say = Record<Lang, string>

/** In the popup of one, a wrench in its hand. */
export const CRAFTING_AT_WORK: readonly Say[] = [
  { vi: 'Khoan vào nha, casablanca. còn đang làm món này nè.', en: 'Careful in there. casablanca. is still working on this one.' },
  { vi: 'Still working! Đang siết ốc, chờ tui xíu nha.', en: 'Still working! Just tightening a few bolts.' },
  { vi: 'Nón có, cờ lê có. Xong thì chưa.', en: 'Hat, check. Wrench, check. Finished? Not yet.' },
  { vi: 'casablanca. vẽ, tui siết ốc. Đội hình chuẩn chưa?', en: 'casablanca. draws it, I tighten the bolts. Dream team.' },
  { vi: 'Coi chừng sơn ướt! Giỡn thôi, mà chưa xong thiệt.', en: 'Careful, wet paint! Kidding. It really is not done, though.' },
]

/** Out in the room, of the one it is next to or that was just closed. */
export const CRAFTING_IN_ROOM: readonly Say[] = [
  { vi: '{it} hả? casablanca. còn đang làm, xong tui hú nha!', en: '{it}? casablanca. is still on it. I will shout when it is done!' },
  { vi: '{it}: still working! casablanca. đang làm đó.', en: '{it}: still working! casablanca. is making it.' },
  { vi: '{it} chưa xong đâu, tui mới phụ casablanca. siết ốc nè.', en: '{it} is not done yet. I just helped casablanca. with the bolts.' },
  { vi: '{it} là một trong mấy món casablanca. đang làm đó, chờ xíu.', en: '{it} is one of the things casablanca. is making. Hang on.' },
]

/** Each line once, in any order, before any of them again. */
export function createCraftingTalk(lines: readonly Say[], random: () => number = Math.random) {
  let left: Say[] = []
  return (lang: Lang, it: InteractiveId): string => {
    if (!left.length) left = [...lines]
    const [line] = left.splice(Math.min(left.length - 1, Math.floor(random() * left.length)), 1)
    return line[lang].replace('{it}', INTERACTIVE_REGISTRY[it].name[lang])
  }
}

/** The thing still being made that PIP, at `stop` on its stroll, is right by and has not spoken of this visit. */
export function pickUnfinishedNearby(
  stop: string | null,
  told: ReadonlySet<InteractiveId>,
  isShown: (id: InteractiveId) => boolean,
): InteractiveId | null {
  return OBJECT_INTROS.find(({ id, near }) => stop !== null && near.includes(stop) && isUnfinished(id) && !told.has(id) && isShown(id))?.id ?? null
}
