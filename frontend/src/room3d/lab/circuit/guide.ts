import {
  bareNode,
  BOT_ROWS,
  COLUMNS,
  GPIO_PINS,
  isHole,
  isResistorKind,
  legsOf,
  parseHole,
  RESISTOR_OHMS,
  TOP_ROWS,
  type Hole,
  type PartKind,
  type Point,
  type ResistorKind,
  type Terminal,
} from '../../../shared/circuit/board'
import {
  isPartDead,
  occupiedPoints,
  type Bench,
  type DeadThing,
  type Placed,
  type Wire,
  type WireColour,
} from '../../../shared/circuit/bench'
import type { CircuitId, Words } from '../../../shared/circuit/circuits'
import { powerOn } from '../../../shared/circuit/run'
import { UnionFind } from '../../../shared/circuit/solve'
import { bareNodePoints } from './layout'

/*
 * Pure step-by-step wiring guide for all five robot circuits ("Show me how" mode).
 * Every step checks electrical connectivity rather than fixed holes, skips what was already wired
 * another way, adapts suggested holes to stay clear of taken points, and flags wrong wires or dead parts.
 */

export const CIRCUIT_PARTS: Readonly<Record<CircuitId, readonly PartKind[]>> = {
  power: [],
  eyes: ['r220', 'led'],
  wheels: ['driver'],
  arms: ['cap470'],
  sense: ['r1k', 'r2k'],
}

export type GuideHand =
  | { kind: 'wire'; colour: WireColour }
  | { kind: 'part'; part: PartKind; turned?: boolean }
  | { kind: 'power' }
  | { kind: 'watch' }

export interface GuideStep {
  id: string
  say: Words
  why: Words
  hand?: GuideHand
  from?: Point
  to?: Point
  done: (bench: Bench) => boolean
}

export interface WrongWire {
  wire: Wire
  say: Words
}

export interface WrongPart {
  part: Placed
  say: Words
}

export interface DeadGuideInfo {
  item: DeadThing
  target: string
  say: Words
}

export interface CurrentStepOptions {
  power?: boolean
  passed?: boolean
}

type Half = 'top' | 'bot'
type RailRow = 't+' | 't-' | 'b+' | 'b-'

interface Strip {
  half: Half
  col: number
}

function wireGraph(bench: Bench, skipWireId?: string): UnionFind {
  const uf = new UnionFind()
  for (const wire of bench.wires) {
    if (wire.id === skipWireId) continue
    uf.union(bareNode(wire.from), bareNode(wire.to))
  }
  return uf
}

function sameNode(uf: UnionFind, a: Point, b: Point): boolean {
  return uf.find(bareNode(a)) === uf.find(bareNode(b))
}

function stripRows(half: Half): readonly string[] {
  return half === 'top' ? TOP_ROWS : BOT_ROWS
}

function stripHoles(strip: Strip): Hole[] {
  return stripRows(strip.half).map(row => `${row}${strip.col}` as Hole)
}

function holeStrip(point: Point): Strip | null {
  const parsed = parseHole(point)
  if (!parsed) return null
  if ((TOP_ROWS as readonly string[]).includes(parsed.row)) return { half: 'top', col: parsed.col }
  if ((BOT_ROWS as readonly string[]).includes(parsed.row)) return { half: 'bot', col: parsed.col }
  return null
}

function sameStrip(a: Strip, b: Strip): boolean {
  return a.half === b.half && a.col === b.col
}

function scanCols(preferred: number, min = 1, max = COLUMNS): number[] {
  const out: number[] = []
  for (let d = 0; d <= max - min; d += 1) {
    const hi = preferred + d
    if (hi >= min && hi <= max) out.push(hi)
    if (d > 0) {
      const lo = preferred - d
      if (lo >= min && lo <= max) out.push(lo)
    }
  }
  return out
}

function isStripClean(strip: Strip, taken: ReadonlySet<Point>): boolean {
  return stripHoles(strip).every(hole => !taken.has(hole))
}

function freeHoleInStrip(strip: Strip, taken: ReadonlySet<Point>, preferredRow?: string): Hole | null {
  if (preferredRow) {
    const pref = `${preferredRow}${strip.col}` as Hole
    if (stripHoles(strip).includes(pref) && !taken.has(pref)) return pref
  }
  return stripHoles(strip).find(hole => !taken.has(hole)) ?? null
}

/** Next free point on the exact same bare-board strip, rail, or MCU ground plane. */
function freeInBareNode(preferred: Point, taken: ReadonlySet<Point>): Point | null {
  if (!taken.has(preferred)) return preferred
  const peers = bareNodePoints(preferred).filter(p => !taken.has(p))
  if (!peers.length) return null
  const parsed = parseHole(preferred)
  if (!parsed) return peers[0]
  peers.sort((a, b) => {
    const pa = parseHole(a)
    const pb = parseHole(b)
    if (!pa || !pb) return 0
    return Math.abs(pa.col - parsed.col) - Math.abs(pb.col - parsed.col)
  })
  return peers[0]
}

/** Free point anywhere on the same electrical node (falls back to wired strips when a terminal is already used). */
function freeOnNode(bench: Bench, uf: UnionFind, preferred: Point, taken: ReadonlySet<Point>): Point | null {
  const direct = freeInBareNode(preferred, taken)
  if (direct) return direct
  const root = uf.find(bareNode(preferred))
  for (const wire of bench.wires) {
    for (const end of [wire.from, wire.to]) {
      if (uf.find(bareNode(end)) !== root) continue
      const peer = freeInBareNode(end, taken)
      if (peer) return peer
    }
  }
  return null
}

function freeOnRail(rail: RailRow, nearCol: number, taken: ReadonlySet<Point>): Hole | null {
  const clamped = Math.min(COLUMNS, Math.max(1, nearCol))
  const found = freeInBareNode(`${rail}${clamped}` as Hole, taken)
  return found && isHole(found) ? found : null
}

/** Free hole on a + or - rail, preferring a rail already fed by the supply. */
function freeOnPowerRail(
  uf: UnionFind,
  sign: '+' | '-',
  preferredRail: RailRow,
  nearCol: number,
  taken: ReadonlySet<Point>,
  maxColDist?: number,
): Hole | null {
  const source: Terminal = sign === '+' ? 'psu.+' : 'psu.-'
  const otherRail = `${preferredRail.startsWith('t') ? 'b' : 't'}${sign}` as RailRow
  const prefSample = `${preferredRail}1` as Hole
  const otherSample = `${otherRail}1` as Hole
  const order: readonly RailRow[] = sameNode(uf, source, prefSample)
    ? [preferredRail, otherRail]
    : sameNode(uf, source, otherSample)
      ? [otherRail, preferredRail]
      : [preferredRail, otherRail]

  for (const rail of order) {
    for (const col of scanCols(nearCol, 1, COLUMNS)) {
      if (maxColDist !== undefined && Math.abs(col - nearCol) > maxColDist) continue
      const hole = `${rail}${col}` as Hole
      if (!taken.has(hole)) return hole
    }
  }
  return null
}

function freeRailPair(
  sign: '+' | '-',
  preferredCol: number,
  taken: ReadonlySet<Point>,
): readonly [Hole, Hole] | null {
  const topRail = `t${sign}` as RailRow
  const botRail = `b${sign}` as RailRow
  for (const col of scanCols(preferredCol, 1, COLUMNS)) {
    const top = `${topRail}${col}` as Hole
    const bot = `${botRail}${col}` as Hole
    if (!taken.has(top) && !taken.has(bot)) return [top, bot]
  }
  const top = freeOnRail(topRail, preferredCol, taken)
  const bot = freeOnRail(botRail, preferredCol, taken)
  return top && bot ? [top, bot] : null
}

function findStripOnNode(bench: Bench, uf: UnionFind, target: Point, forbidden: readonly Point[]): Strip | null {
  for (const bad of forbidden) {
    if (sameNode(uf, target, bad)) return null
  }
  const root = uf.find(bareNode(target))
  for (const wire of bench.wires) {
    for (const end of [wire.from, wire.to]) {
      if (uf.find(bareNode(end)) !== root) continue
      const strip = holeStrip(end)
      if (strip) return strip
    }
  }
  for (const part of bench.parts) {
    for (const hole of Object.values(part.legs)) {
      if (uf.find(bareNode(hole)) !== root) continue
      const strip = holeStrip(hole)
      if (strip) return strip
    }
  }
  return null
}

function cleanStripNear(
  preferred: Strip,
  taken: ReadonlySet<Point>,
  minCol = 1,
  maxCol = COLUMNS,
  avoid?: Strip,
): Strip | null {
  const halves: readonly Half[] = preferred.half === 'top' ? ['top', 'bot'] : ['bot', 'top']
  for (const half of halves) {
    for (const col of scanCols(preferred.col, minCol, maxCol)) {
      const strip: Strip = { half, col }
      if (avoid && sameStrip(strip, avoid)) continue
      if (isStripClean(strip, taken)) return strip
    }
  }
  return null
}

function cleanTripleForEyes(taken: ReadonlySet<Point>): readonly [Strip, Strip, Strip] | null {
  for (const half of ['top', 'bot'] as const) {
    for (const col of scanCols(3, 1, COLUMNS - 5)) {
      const s1: Strip = { half, col }
      const s2: Strip = { half, col: col + 4 }
      const s3: Strip = { half, col: col + 5 }
      if (isStripClean(s1, taken) && isStripClean(s2, taken) && isStripClean(s3, taken)) {
        return [s1, s2, s3]
      }
    }
  }
  return null
}

function cleanPairForSense(taken: ReadonlySet<Point>): readonly [Strip, Strip] | null {
  for (const half of ['top', 'bot'] as const) {
    for (const col of scanCols(24, 1, COLUMNS - 2)) {
      const s1: Strip = { half, col }
      const s2: Strip = { half, col: col + 2 }
      if (isStripClean(s1, taken) && isStripClean(s2, taken)) {
        return [s1, s2]
      }
    }
  }
  return null
}

function freeDriverAnchor(taken: ReadonlySet<Point>): Hole | null {
  for (const col of scanCols(12, 1, COLUMNS - 2)) {
    const anchor = `e${col}` as Hole
    const legs = legsOf('driver', anchor, false)
    if (!legs) continue
    if (Object.values(legs).some(h => taken.has(h))) continue
    const clean = [col, col + 1, col + 2].every(c =>
      isStripClean({ half: 'top', col: c }, taken) && isStripClean({ half: 'bot', col: c }, taken),
    )
    if (clean) return anchor
  }
  for (const col of scanCols(12, 1, COLUMNS - 2)) {
    const anchor = `e${col}` as Hole
    const legs = legsOf('driver', anchor, false)
    if (!legs || Object.values(legs).some(h => taken.has(h))) continue
    const hasRoom = [col, col + 1, col + 2].every(c =>
      stripHoles({ half: 'top', col: c }).filter(h => !taken.has(h)).length >= 2
      && stripHoles({ half: 'bot', col: c }).filter(h => !taken.has(h)).length >= 2,
    )
    if (hasRoom) return anchor
  }
  return null
}

// ── Circuit-specific electrical completion checks ────────────────────────────

function eyesReady(bench: Bench, uf: UnionFind): boolean {
  const leds = bench.parts.filter(p => p.kind === 'led' && !isPartDead(bench, p.id))
  if (!leds.length) return false
  const r220s = bench.parts.filter(p => p.kind === 'r220')
  for (const led of leds) {
    const an = led.legs.anode
    const ca = led.legs.cathode
    if (sameNode(uf, an, ca)) continue
    if (sameNode(uf, ca, 'psu.-')) {
      for (const r of r220s) {
        if (
          (sameNode(uf, r.legs.a, 'mcu.D2') && sameNode(uf, r.legs.b, an))
          || (sameNode(uf, r.legs.b, 'mcu.D2') && sameNode(uf, r.legs.a, an))
        ) {
          return true
        }
      }
    }
    if (sameNode(uf, an, 'mcu.D2')) {
      for (const r of r220s) {
        if (
          (sameNode(uf, r.legs.a, ca) && sameNode(uf, r.legs.b, 'psu.-'))
          || (sameNode(uf, r.legs.b, ca) && sameNode(uf, r.legs.a, 'psu.-'))
        ) {
          return true
        }
      }
    }
  }
  return powerOn(bench, 'eyes').passed
}

function findEyesState(bench: Bench, uf: UnionFind) {
  const complete = eyesReady(bench, uf)
  const d2Strip = findStripOnNode(bench, uf, 'mcu.D2', ['psu.+', 'psu.-'])

  let d2Res: { part: Placed; farHole: Hole; farStrip: Strip } | null = null
  for (const part of bench.parts) {
    if (part.kind !== 'r220') continue
    const a = part.legs.a
    const b = part.legs.b
    if (sameNode(uf, a, b)) continue
    if (sameNode(uf, a, 'mcu.D2') && !sameNode(uf, b, 'psu.+') && !sameNode(uf, b, 'psu.-')) {
      const strip = holeStrip(b)
      if (strip) {
        d2Res = { part, farHole: b, farStrip: strip }
        break
      }
    }
    if (sameNode(uf, b, 'mcu.D2') && !sameNode(uf, a, 'psu.+') && !sameNode(uf, a, 'psu.-')) {
      const strip = holeStrip(a)
      if (strip) {
        d2Res = { part, farHole: a, farStrip: strip }
        break
      }
    }
  }

  let ledOnRes: Placed | null = null
  let ledOnD2: Placed | null = null
  for (const part of bench.parts) {
    if (part.kind !== 'led' || isPartDead(bench, part.id)) continue
    const an = part.legs.anode
    const ca = part.legs.cathode
    if (sameNode(uf, an, ca)) continue
    if (d2Res && sameNode(uf, an, d2Res.farHole)) {
      ledOnRes = part
      break
    }
    if (sameNode(uf, an, 'mcu.D2') && !sameNode(uf, ca, 'psu.-')) {
      ledOnD2 = part
    }
  }

  let catRes: { part: Placed; farHole: Hole } | null = null
  if (ledOnD2) {
    for (const part of bench.parts) {
      if (part.kind !== 'r220') continue
      if (sameNode(uf, part.legs.a, ledOnD2.legs.cathode)) {
        catRes = { part, farHole: part.legs.b }
        break
      }
      if (sameNode(uf, part.legs.b, ledOnD2.legs.cathode)) {
        catRes = { part, farHole: part.legs.a }
        break
      }
    }
  }

  return { complete, d2Strip, d2Res, ledOnRes, ledOnD2, catRes }
}

function driverChannels(driver: Placed, uf: UnionFind) {
  const { IN1, IN2, OUT1, OUT2, VM, GND } = driver.legs
  const swapped = !sameNode(uf, 'mcu.D3', IN1)
    && !sameNode(uf, 'motor.M1', OUT1)
    && (sameNode(uf, 'mcu.D3', IN2) || sameNode(uf, 'motor.M1', OUT2))
  return {
    inA: swapped ? IN2 : IN1,
    inB: swapped ? IN1 : IN2,
    outA: swapped ? OUT2 : OUT1,
    outB: swapped ? OUT1 : OUT2,
    vm: VM,
    gnd: GND,
  }
}

function dividerVolts(topKind: ResistorKind, botKind: ResistorKind): number {
  const rTop = RESISTOR_OHMS[topKind]
  const rBot = RESISTOR_OHMS[botKind]
  return (4.9 * rBot) / (470 + rTop + rBot)
}

function isSafeDividerPair(topKind: ResistorKind, botKind: ResistorKind): boolean {
  const v = dividerVolts(topKind, botKind)
  return v >= 2.05 && v <= 3.5
}

function matchingBottomKind(topKind: ResistorKind): ResistorKind {
  if (topKind === 'r220') return 'r1k'
  return 'r2k'
}

function findSenseDivider(bench: Bench, uf: UnionFind): { rTop: Placed; rBot: Placed; midHole: Hole } | null {
  const resistors = bench.parts.filter(p => isResistorKind(p.kind))
  for (const rTop of resistors) {
    const legs: readonly [Hole, Hole] = [rTop.legs.a, rTop.legs.b]
    for (const [echoSide, midHole] of [[legs[0], legs[1]], [legs[1], legs[0]]] as const) {
      if (!sameNode(uf, echoSide, 'sensor.ECHO')) continue
      if (sameNode(uf, midHole, 'sensor.ECHO') || sameNode(uf, midHole, 'psu.-') || sameNode(uf, midHole, 'psu.+')) continue
      for (const rBot of resistors) {
        if (rBot.id === rTop.id) continue
        if (!isSafeDividerPair(rTop.kind as ResistorKind, rBot.kind as ResistorKind)) continue
        const matches = (sameNode(uf, rBot.legs.a, midHole) && sameNode(uf, rBot.legs.b, 'psu.-'))
          || (sameNode(uf, rBot.legs.b, midHole) && sameNode(uf, rBot.legs.a, 'psu.-'))
        if (matches) return { rTop, rBot, midHole }
      }
    }
  }
  return null
}

function findSenseTopResistor(
  bench: Bench,
  uf: UnionFind,
): { part: Placed; midHole: Hole; midStrip: Strip; bottomKind: ResistorKind } | null {
  for (const part of bench.parts) {
    if (!isResistorKind(part.kind)) continue
    const legs: readonly [Hole, Hole] = [part.legs.a, part.legs.b]
    for (const [echoSide, midHole] of [[legs[0], legs[1]], [legs[1], legs[0]]] as const) {
      if (!sameNode(uf, echoSide, 'sensor.ECHO')) continue
      if (sameNode(uf, midHole, 'sensor.ECHO') || sameNode(uf, midHole, 'psu.-') || sameNode(uf, midHole, 'psu.+')) continue
      const midStrip = holeStrip(midHole)
      if (midStrip) {
        return { part, midHole, midStrip, bottomKind: matchingBottomKind(part.kind) }
      }
    }
  }
  return null
}

function senseReady(bench: Bench, uf: UnionFind): boolean {
  const div = findSenseDivider(bench, uf)
  if (div && sameNode(uf, div.midHole, 'mcu.D7')) return true
  if (
    bench.parts.some(p => isResistorKind(p.kind))
    && sameNode(uf, 'sensor.VCC', 'psu.+')
    && sameNode(uf, 'sensor.GND', 'psu.-')
    && sameNode(uf, 'mcu.D6', 'sensor.TRIG')
  ) {
    return powerOn(bench, 'sense').passed
  }
  return false
}

// ── Watch steps (shown once power is on and the circuit passes) ──────────────

const WATCH_STEPS: Readonly<Record<CircuitId, GuideStep>> = {
  power: {
    id: 'power-watch',
    say: {
      en: 'The green RUN light is on: the brain runs and both power lines carry 5 V.',
      vi: 'Đèn xanh RUN đã sáng: não robot đang chạy và cả hai hàng nguồn đều có 5 V.',
    },
    why: {
      en: 'Power is ready. Move to the next module whenever you are ready.',
      vi: 'Mạch nguồn đã xong. Bạn có thể qua mô-đun tiếp theo bất cứ lúc nào.',
    },
    hand: { kind: 'watch' },
    done: () => false,
  },
  eyes: {
    id: 'eyes-watch',
    say: {
      en: 'The red LED and the robot eyes switch on and off on command.',
      vi: 'Đèn LED đỏ và mắt robot bật tắt đúng theo lệnh từ mạch não.',
    },
    why: {
      en: 'The resistor kept the current safe so the light shines without burning out.',
      vi: 'Điện trở đã hãm dòng an toàn để đèn sáng rõ mà không bị cháy.',
    },
    hand: { kind: 'watch' },
    done: () => false,
  },
  wheels: {
    id: 'wheels-watch',
    say: {
      en: 'The robot wheels spin forwards and then backwards.',
      vi: 'Bánh xe robot quay tới rồi đảo chiều quay lui gọn gàng.',
    },
    why: {
      en: 'The driver chip carries the heavy motor current so the brain pins stay safe.',
      vi: 'Chip driver gánh phần dòng lớn của motor để các chân não luôn an toàn.',
    },
    hand: { kind: 'watch' },
    done: () => false,
  },
  arms: {
    id: 'arms-watch',
    say: {
      en: 'The robot arm waves while the brain stays steadily lit.',
      vi: 'Cánh tay robot vẫy lên trong khi đèn mạch não vẫn sáng ổn định.',
    },
    why: {
      en: 'The capacitor cushioned the startup surge so the brain did not reset.',
      vi: 'Tụ điện đã đỡ cú giật dòng lúc khởi động nên não không bị ngất.',
    },
    hand: { kind: 'watch' },
    done: () => false,
  },
  sense: {
    id: 'sense-watch',
    say: {
      en: 'The sensor sends a pulse and the brain reads the echo safely.',
      vi: 'Cảm biến phát sóng và mạch não đọc tín hiệu phản hồi an toàn.',
    },
    why: {
      en: 'The two resistors stepped the 5 V echo down to a level the 3.3 V brain can read.',
      vi: 'Hai điện trở đã hạ tín hiệu 5 V xuống mức an toàn cho chân 3.3 V của não.',
    },
    hand: { kind: 'watch' },
    done: () => false,
  },
}

function powerOnStep(id: string): GuideStep {
  return {
    id,
    say: {
      en: 'Flip the Power switch on at the bottom right.',
      vi: 'Gạt công tắc Nguồn sang BẬT ở góc dưới bên phải.',
    },
    why: {
      en: 'We wired with the power off to keep parts safe; now let us test it.',
      vi: 'Ta cắm dây khi nguồn đang tắt cho an toàn, giờ bật lên chạy thử nhé.',
    },
    hand: { kind: 'power' },
    done: () => false,
  }
}

// ── Step builders for each of the five circuits ──────────────────────────────

function buildPowerSteps(bench: Bench): GuideStep[] {
  const uf = wireGraph(bench)
  const taken = occupiedPoints(bench)

  const plusOnBotOnly = sameNode(uf, 'psu.+', 'b+1') && !sameNode(uf, 'psu.+', 't+1')
  const minusOnBotOnly = sameNode(uf, 'psu.-', 'b-1') && !sameNode(uf, 'psu.-', 't-1')

  const plusPair = freeRailPair('+', 30, taken)
  const minusPair = freeRailPair('-', 30, taken)

  const psuPlusFrom = freeOnNode(bench, uf, 'psu.+', taken) ?? undefined
  const psuPlusTo = freeOnRail('t+', 1, taken) ?? freeOnRail('b+', 1, taken) ?? undefined

  const psuMinusFrom = freeOnNode(bench, uf, 'psu.-', taken) ?? undefined
  const psuMinusTo = freeOnRail(plusOnBotOnly ? 'b-' : 't-', 1, taken)
    ?? freeOnRail(plusOnBotOnly ? 't-' : 'b-', 1, taken)
    ?? undefined

  const mcu5vFrom = freeOnPowerRail(uf, '+', 't+', 2, taken) ?? undefined
  const mcu5vTo = freeOnNode(bench, uf, 'mcu.5V', taken) ?? undefined

  const mcuGndFrom = freeOnPowerRail(uf, '-', 't-', 2, taken) ?? undefined
  const mcuGndTo = freeOnNode(bench, uf, 'mcu.GND1', taken) ?? undefined

  return [
    {
      id: 'power-psu-plus',
      say: {
        en: 'Drag a red wire from the red + of the supply to the top red + line of the board.',
        vi: 'Kéo một dây đỏ từ cực + màu đỏ của nguồn tới hàng + màu đỏ trên bảng cắm.',
      },
      why: {
        en: 'That red line now carries electricity to every hole along it.',
        vi: 'Cả hàng đỏ đó giờ đã mang điện tới mọi lỗ dọc theo nó.',
      },
      hand: { kind: 'wire', colour: 'red' },
      from: psuPlusFrom,
      to: psuPlusTo,
      done: b => {
        const g = wireGraph(b)
        return sameNode(g, 'psu.+', 't+1') || sameNode(g, 'psu.+', 'b+1')
      },
    },
    {
      id: 'power-psu-minus',
      say: {
        en: 'Drag a black wire from the supply - to the blue - line of the board.',
        vi: 'Kéo một dây đen từ cực - của nguồn tới hàng - màu xanh trên bảng cắm.',
      },
      why: {
        en: 'Electricity always needs a return path back to the supply.',
        vi: 'Dòng điện luôn cần đường quay về cực - của nguồn mới chảy được.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: psuMinusFrom,
      to: psuMinusTo,
      done: b => {
        const g = wireGraph(b)
        return sameNode(g, 'psu.-', 't-1') || sameNode(g, 'psu.-', 'b-1')
      },
    },
    {
      id: 'power-join-plus',
      say: {
        en: 'Join the top red + line to the bottom red + line with a red wire.',
        vi: 'Nối một dây đỏ từ hàng + đỏ phía trên xuống hàng + đỏ phía dưới.',
      },
      why: {
        en: 'The top and bottom lines are separate pieces of metal inside the board.',
        vi: 'Hai hàng nguồn trên và dưới tách rời nhau bên trong bảng cắm nên cần nối cầu.',
      },
      hand: { kind: 'wire', colour: 'red' },
      from: plusPair ? (plusOnBotOnly ? plusPair[1] : plusPair[0]) : undefined,
      to: plusPair ? (plusOnBotOnly ? plusPair[0] : plusPair[1]) : undefined,
      done: b => {
        const g = wireGraph(b)
        return sameNode(g, 'psu.+', 't+1') && sameNode(g, 't+1', 'b+1')
      },
    },
    {
      id: 'power-join-minus',
      say: {
        en: 'Join the top blue - line to the bottom blue - line with a black wire.',
        vi: 'Nối một dây đen từ hàng - xanh phía trên xuống hàng - xanh phía dưới.',
      },
      why: {
        en: 'Now parts on either half of the board share the same return path.',
        vi: 'Nhờ vậy linh kiện ở nửa trên hay nửa dưới đều dùng chung đường về nguồn.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: minusPair ? (minusOnBotOnly ? minusPair[1] : minusPair[0]) : undefined,
      to: minusPair ? (minusOnBotOnly ? minusPair[0] : minusPair[1]) : undefined,
      done: b => {
        const g = wireGraph(b)
        return sameNode(g, 'psu.-', 't-1') && sameNode(g, 't-1', 'b-1')
      },
    },
    {
      id: 'power-mcu-5v',
      say: {
        en: 'Connect the red + line to the 5V pin on the green controller board.',
        vi: 'Nối một dây đỏ từ hàng + đỏ vào chân 5V trên mạch điều khiển màu xanh.',
      },
      why: {
        en: 'That feeds electricity into the robot brain so it can wake up.',
        vi: 'Đường này đưa điện vào não robot để nó có thể khởi động.',
      },
      hand: { kind: 'wire', colour: 'red' },
      from: mcu5vFrom,
      to: mcu5vTo,
      done: b => sameNode(wireGraph(b), 'mcu.5V', 'psu.+'),
    },
    {
      id: 'power-mcu-gnd',
      say: {
        en: 'Connect the blue - line to a GND pin on the green controller board.',
        vi: 'Nối một dây đen từ hàng - xanh vào một chân GND trên mạch điều khiển.',
      },
      why: {
        en: 'That finishes the power loop so the brain lights up and runs.',
        vi: 'Đường này khép kín vòng điện để não sáng đèn và bắt đầu chạy.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: mcuGndFrom,
      to: mcuGndTo,
      done: b => sameNode(wireGraph(b), 'mcu.GND1', 'psu.-'),
    },
    powerOnStep('power-on'),
  ]
}

function buildEyesSteps(bench: Bench): GuideStep[] {
  const uf = wireGraph(bench)
  const taken = occupiedPoints(bench)
  const state = findEyesState(bench, uf)

  const triple = cleanTripleForEyes(taken)
  const fallbackS1: Strip = triple?.[0] ?? cleanStripNear({ half: 'top', col: 3 }, taken) ?? { half: 'top', col: 3 }
  const d2Strip = state.d2Strip ?? fallbackS1

  const resDestStrip: Strip = state.d2Res?.farStrip
    ?? (triple && sameStrip(d2Strip, triple[0]) ? triple[1] : null)
    ?? (() => {
      const minC = Math.max(1, d2Strip.col - 10)
      const maxC = Math.min(COLUMNS, d2Strip.col + 10)
      for (const half of [d2Strip.half, d2Strip.half === 'top' ? 'bot' : 'top'] as const) {
        for (const col of scanCols(Math.min(COLUMNS - 1, d2Strip.col + 4), minC, maxC)) {
          const cand: Strip = { half, col }
          if (sameStrip(cand, d2Strip) || !isStripClean(cand, taken)) continue
          const hasNeighbor = cleanStripNear(
            { half, col: Math.min(COLUMNS, col + 1) },
            taken,
            Math.max(1, col - 2),
            Math.min(COLUMNS, col + 2),
            cand,
          )
          if (hasNeighbor) return cand
        }
      }
      return cleanStripNear({ half: d2Strip.half, col: Math.min(COLUMNS - 1, d2Strip.col + 4) }, taken, minC, maxC, d2Strip)
    })()
    ?? { half: d2Strip.half, col: Math.min(COLUMNS - 1, d2Strip.col + 4) }

  const ledCatStrip: Strip = (state.ledOnRes ? holeStrip(state.ledOnRes.legs.cathode) : null)
    ?? (triple && sameStrip(resDestStrip, triple[1]) ? triple[2] : null)
    ?? cleanStripNear(
      { half: resDestStrip.half, col: Math.min(COLUMNS, resDestStrip.col + 1) },
      taken,
      Math.max(1, resDestStrip.col - 2),
      Math.min(COLUMNS, resDestStrip.col + 2),
      resDestStrip,
    )
    ?? { half: resDestStrip.half, col: Math.min(COLUMNS, resDestStrip.col + 1) }

  // If the visitor already placed the LED straight on D2 (alternate order), place the resistor on its cathode side.
  let resFrom: Hole | undefined
  let resTo: Hole | undefined
  if (state.ledOnD2 && !state.catRes) {
    const catStrip = holeStrip(state.ledOnD2.legs.cathode)
    if (catStrip) {
      resFrom = freeHoleInStrip(catStrip, taken, 'b') ?? undefined
      resTo = freeOnPowerRail(uf, '-', catStrip.half === 'top' ? 't-' : 'b-', catStrip.col, taken, 10) ?? undefined
    }
  } else {
    resFrom = freeHoleInStrip(d2Strip, taken, 'b') ?? undefined
    resTo = freeHoleInStrip(resDestStrip, taken, 'b') ?? undefined
  }

  const d2From = freeOnNode(bench, uf, 'mcu.D2', taken) ?? undefined
  const d2To = freeHoleInStrip(d2Strip, taken, 'a') ?? undefined

  const ledFrom = freeHoleInStrip(resDestStrip, taken, 'c') ?? undefined
  const ledTo = freeHoleInStrip(ledCatStrip, taken, 'c') ?? undefined

  const gndSourceStrip = state.catRes
    ? holeStrip(state.catRes.farHole)
    : ledCatStrip
  const gndFrom = gndSourceStrip ? (freeHoleInStrip(gndSourceStrip, taken, 'a') ?? undefined) : undefined
  const gndTo = gndSourceStrip
    ? (freeOnPowerRail(uf, '-', gndSourceStrip.half === 'top' ? 't-' : 'b-', gndSourceStrip.col, taken) ?? undefined)
    : undefined

  return [
    {
      id: 'eyes-d2-wire',
      say: {
        en: 'Drag a yellow wire from D2 on the controller to the pulsing hole on the board.',
        vi: 'Kéo một dây vàng từ chân D2 trên mạch điều khiển sang lỗ đang nhấp nháy trên bảng.',
      },
      why: {
        en: 'Pin D2 is the signal the brain switches on and off to blink the eyes.',
        vi: 'Chân D2 là tín hiệu để mạch não bật tắt đôi mắt của robot.',
      },
      hand: { kind: 'wire', colour: 'yellow' },
      from: d2From,
      to: d2To,
      done: b => {
        const g = wireGraph(b)
        const s = findEyesState(b, g)
        return s.complete || s.d2Strip !== null
      },
    },
    {
      id: 'eyes-resistor',
      say: {
        en: 'Click the two pulsing holes to place the 220 ohm resistor across them.',
        vi: 'Bấm lần lượt hai lỗ đang nhấp nháy để cắm điện trở 220 Ω nối qua đó.',
      },
      why: {
        en: 'The resistor slows the electricity down so the LED glows safely instead of burning.',
        vi: 'Điện trở giúp hãm dòng điện lại để LED sáng êm mà không bị cháy.',
      },
      hand: { kind: 'part', part: 'r220', turned: false },
      from: resFrom,
      to: resTo,
      done: b => {
        const g = wireGraph(b)
        const s = findEyesState(b, g)
        return s.complete || s.d2Res !== null || s.catRes !== null
      },
    },
    {
      id: 'eyes-led',
      say: {
        en: 'Click the first pulsing hole for the long + leg of the LED, then the second for the short - leg.',
        vi: 'Bấm lỗ nhấp nháy đầu tiên cho chân dài (+) của LED, rồi lỗ thứ hai cho chân ngắn (-).',
      },
      why: {
        en: 'Electricity only flows through an LED one way, from + to -.',
        vi: 'Điện chỉ đi qua LED theo một chiều từ chân dương (+) sang chân âm (-).',
      },
      hand: { kind: 'part', part: 'led', turned: false },
      from: ledFrom,
      to: ledTo,
      done: b => {
        const g = wireGraph(b)
        const s = findEyesState(b, g)
        return s.complete || s.ledOnRes !== null || s.ledOnD2 !== null
      },
    },
    {
      id: 'eyes-gnd-wire',
      say: {
        en: 'Drag a black wire from the pulsing hole by the short LED leg to the blue - line.',
        vi: 'Kéo một dây đen từ lỗ nhấp nháy cạnh chân ngắn LED lên hàng - màu xanh.',
      },
      why: {
        en: 'That gives electricity a way back to the supply so the light can turn on.',
        vi: 'Đường này khép kín mạch về nguồn để đèn LED có thể bật sáng.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: gndFrom,
      to: gndTo,
      done: b => eyesReady(b, wireGraph(b)),
    },
    powerOnStep('eyes-on'),
  ]
}

function buildWheelsSteps(bench: Bench): GuideStep[] {
  const uf = wireGraph(bench)
  const taken = occupiedPoints(bench)
  const driver = bench.parts.find(p => p.kind === 'driver')

  const anchor = freeDriverAnchor(taken) ?? 'e12'
  const fallbackLegs = legsOf('driver', anchor, false)!

  const ch = driver
    ? driverChannels(driver, uf)
    : {
        inA: fallbackLegs.IN1,
        inB: fallbackLegs.IN2,
        outA: fallbackLegs.OUT1,
        outB: fallbackLegs.OUT2,
        vm: fallbackLegs.VM,
        gnd: fallbackLegs.GND,
      }

  const holeForLeg = (legHole: Hole, topRow: string, botRow: string): Hole | undefined => {
    const strip = holeStrip(legHole)
    if (!strip) return undefined
    return freeHoleInStrip(strip, taken, strip.half === 'top' ? topRow : botRow) ?? undefined
  }

  const vmStrip = holeStrip(ch.vm)
  const gndStrip = holeStrip(ch.gnd)

  const vmFrom = holeForLeg(ch.vm, 'a', 'j')
  const vmTo = vmStrip
    ? (freeOnPowerRail(uf, '+', vmStrip.half === 'bot' ? 'b+' : 't+', vmStrip.col, taken) ?? undefined)
    : undefined

  const gndFrom = holeForLeg(ch.gnd, 'a', 'j')
  const gndTo = gndStrip
    ? (freeOnPowerRail(uf, '-', gndStrip.half === 'top' ? 't-' : 'b-', gndStrip.col, taken) ?? undefined)
    : undefined

  const d3From = freeOnNode(bench, uf, 'mcu.D3', taken) ?? undefined
  const d3To = holeForLeg(ch.inA, 'a', 'j')

  const d4From = freeOnNode(bench, uf, 'mcu.D4', taken) ?? undefined
  const d4To = holeForLeg(ch.inB, 'a', 'j')

  const m1From = holeForLeg(ch.outA, 'a', 'j')
  const m1To = freeOnNode(bench, uf, 'motor.M1', taken) ?? undefined

  const m2From = holeForLeg(ch.outB, 'a', 'j')
  const m2To = freeOnNode(bench, uf, 'motor.M2', taken) ?? undefined

  return [
    {
      id: 'wheels-driver',
      say: {
        en: 'Click the pulsing hole on row e to snap the motor driver across the middle groove.',
        vi: 'Bấm vào lỗ nhấp nháy ở hàng e để cắm chip driver bắc ngang rãnh giữa.',
      },
      why: {
        en: 'The wheels need more current than a brain pin can handle, so this chip does the heavy lifting.',
        vi: 'Bánh xe cần dòng mạnh hơn mức chân não chịu nổi, nên chip này sẽ kéo thay.',
      },
      hand: { kind: 'part', part: 'driver', turned: false },
      from: driver ? undefined : anchor,
      done: b => b.parts.some(p => p.kind === 'driver'),
    },
    {
      id: 'wheels-driver-vm',
      say: {
        en: 'Connect the driver VM strip to the red + power line with a red wire.',
        vi: 'Nối dây đỏ từ cột chân VM của driver ra hàng + màu đỏ.',
      },
      why: {
        en: 'VM brings 5 V motor power straight from the supply into the driver chip.',
        vi: 'Chân VM lấy điện 5 V trực tiếp từ nguồn để cấp lực quay bánh xe.',
      },
      hand: { kind: 'wire', colour: 'red' },
      from: vmFrom,
      to: vmTo,
      done: b => {
        const d = b.parts.find(p => p.kind === 'driver')
        return d !== undefined && sameNode(wireGraph(b), d.legs.VM, 'psu.+')
      },
    },
    {
      id: 'wheels-driver-gnd',
      say: {
        en: 'Connect the driver GND strip to the blue - line with a black wire.',
        vi: 'Nối dây đen từ cột chân GND của driver ra hàng - màu xanh.',
      },
      why: {
        en: 'The driver needs the same return path as the brain so it can understand its signals.',
        vi: 'Driver cần chung đường mass với mạch não thì mới hiểu được tín hiệu điều khiển.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: gndFrom,
      to: gndTo,
      done: b => {
        const d = b.parts.find(p => p.kind === 'driver')
        return d !== undefined && sameNode(wireGraph(b), d.legs.GND, 'psu.-')
      },
    },
    {
      id: 'wheels-d3',
      say: {
        en: 'Connect D3 on the controller to the pulsing hole on the driver input strip.',
        vi: 'Nối dây xanh dương từ chân D3 trên mạch điều khiển sang lỗ nhấp nháy ở ngõ vào driver.',
      },
      why: {
        en: 'D3 tells the driver when to push the wheels forwards.',
        vi: 'Chân D3 ra lệnh cho driver quay bánh xe tiến về phía trước.',
      },
      hand: { kind: 'wire', colour: 'blue' },
      from: d3From,
      to: d3To,
      done: b => {
        const d = b.parts.find(p => p.kind === 'driver')
        if (!d) return false
        const g = wireGraph(b)
        const c = driverChannels(d, g)
        return sameNode(g, 'mcu.D3', c.inA)
      },
    },
    {
      id: 'wheels-d4',
      say: {
        en: 'Connect D4 on the controller to the second input strip on the driver.',
        vi: 'Nối dây xanh lá từ chân D4 trên mạch điều khiển sang ngõ vào thứ hai của driver.',
      },
      why: {
        en: 'D4 tells the driver when to reverse the wheels.',
        vi: 'Chân D4 ra lệnh cho driver đảo chiều cho bánh xe quay lui.',
      },
      hand: { kind: 'wire', colour: 'green' },
      from: d4From,
      to: d4To,
      done: b => {
        const d = b.parts.find(p => p.kind === 'driver')
        if (!d) return false
        const g = wireGraph(b)
        const c = driverChannels(d, g)
        return sameNode(g, 'mcu.D4', c.inB)
      },
    },
    {
      id: 'wheels-m1',
      say: {
        en: 'Connect the first driver output strip to M1 on the robot wheels cable.',
        vi: 'Nối dây cam từ ngõ ra thứ nhất của driver sang chân M1 của dây bánh xe.',
      },
      why: {
        en: 'This wire carries motor power from the driver out to one side of the wheel motor.',
        vi: 'Sợi dây này dẫn điện mạnh từ driver ra một cực của động cơ bánh xe.',
      },
      hand: { kind: 'wire', colour: 'orange' },
      from: m1From,
      to: m1To,
      done: b => {
        const d = b.parts.find(p => p.kind === 'driver')
        if (!d) return false
        const g = wireGraph(b)
        const c = driverChannels(d, g)
        return sameNode(g, c.outA, 'motor.M1')
      },
    },
    {
      id: 'wheels-m2',
      say: {
        en: 'Connect the second driver output strip to M2 on the robot wheels cable.',
        vi: 'Nối dây trắng từ ngõ ra thứ hai của driver sang chân M2 của dây bánh xe.',
      },
      why: {
        en: 'With both wires attached, the driver can flip direction to spin forwards or backwards.',
        vi: 'Khi đủ hai dây, driver có thể đổi cực để bánh xe quay tới hoặc quay lui.',
      },
      hand: { kind: 'wire', colour: 'white' },
      from: m2From,
      to: m2To,
      done: b => {
        const d = b.parts.find(p => p.kind === 'driver')
        if (!d) return false
        const g = wireGraph(b)
        const c = driverChannels(d, g)
        return sameNode(g, c.outB, 'motor.M2')
      },
    },
    powerOnStep('wheels-on'),
  ]
}

function findCapPair(uf: UnionFind, taken: ReadonlySet<Point>): readonly [Hole, Hole] | null {
  const preferTop = sameNode(uf, 'psu.+', 't+1') || !sameNode(uf, 'psu.+', 'b+1')
  const order: readonly (readonly [RailRow, RailRow])[] = preferTop
    ? [['t+', 't-'], ['b+', 'b-']]
    : [['b+', 'b-'], ['t+', 't-']]

  for (const [posRail, negRail] of order) {
    for (const col of scanCols(20, 1, COLUMNS)) {
      const plus = `${posRail}${col}` as Hole
      const minus = `${negRail}${col}` as Hole
      if (!taken.has(plus) && !taken.has(minus)) return [plus, minus]
    }
  }
  return null
}

function buildArmsSteps(bench: Bench): GuideStep[] {
  const uf = wireGraph(bench)
  const taken = occupiedPoints(bench)

  const v5From = freeOnNode(bench, uf, 'servo.5V', taken) ?? undefined
  const v5To = freeOnPowerRail(uf, '+', 't+', 18, taken) ?? undefined

  const gndFrom = freeOnNode(bench, uf, 'servo.GND', taken) ?? undefined
  const gndTo = freeOnPowerRail(uf, '-', 't-', 18, taken) ?? undefined

  const sigFrom = freeOnNode(bench, uf, 'mcu.D5', taken) ?? undefined
  const sigTo = freeOnNode(bench, uf, 'servo.SIG', taken) ?? undefined

  const capPair = findCapPair(uf, taken)

  return [
    {
      id: 'arms-servo-5v',
      say: {
        en: 'Connect 5V on the robot arm cable to the red + power line.',
        vi: 'Nối dây đỏ từ chân 5V của dây cánh tay lên hàng + màu đỏ.',
      },
      why: {
        en: 'The arm motor draws its power straight from the 5 V rail.',
        vi: 'Động cơ cánh tay lấy điện trực tiếp từ thanh nguồn 5 V.',
      },
      hand: { kind: 'wire', colour: 'red' },
      from: v5From,
      to: v5To,
      done: b => sameNode(wireGraph(b), 'servo.5V', 'psu.+'),
    },
    {
      id: 'arms-servo-gnd',
      say: {
        en: 'Connect GND on the robot arm cable to the blue - line.',
        vi: 'Nối dây đen từ chân GND của dây cánh tay lên hàng - màu xanh.',
      },
      why: {
        en: 'That gives the arm its return path back to the supply.',
        vi: 'Đường này khép kín mạch về nguồn cho cánh tay robot.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: gndFrom,
      to: gndTo,
      done: b => sameNode(wireGraph(b), 'servo.GND', 'psu.-'),
    },
    {
      id: 'arms-servo-sig',
      say: {
        en: 'Connect D5 on the controller to SIG on the robot arm cable.',
        vi: 'Nối dây vàng từ chân D5 trên mạch điều khiển sang chân SIG của dây cánh tay.',
      },
      why: {
        en: 'D5 sends the wave command that tells the arm when to lift.',
        vi: 'Chân D5 gửi lệnh điều khiển để cánh tay biết lúc nào cần giơ lên vẫy.',
      },
      hand: { kind: 'wire', colour: 'yellow' },
      from: sigFrom,
      to: sigTo,
      done: b => sameNode(wireGraph(b), 'mcu.D5', 'servo.SIG'),
    },
    {
      id: 'arms-cap',
      say: {
        en: 'Click the red + hole first, then the blue - hole to place the 470 uF capacitor.',
        vi: 'Bấm lỗ hàng + đỏ trước, rồi lỗ hàng - xanh để cắm tụ điện 470 µF đúng chiều.',
      },
      why: {
        en: 'The capacitor acts like a tiny tank of charge so the arm startup surge does not make the brain faint.',
        vi: 'Tụ điện giống như bình dự trữ điện nhỏ, đỡ cú giật dòng lúc tay mới quay để não khỏi sụt áp.',
      },
      hand: { kind: 'part', part: 'cap470', turned: false },
      from: capPair?.[0],
      to: capPair?.[1],
      done: b => {
        const g = wireGraph(b)
        if (!sameNode(g, 'servo.5V', 'psu.+') || !sameNode(g, 'servo.GND', 'psu.-')) return false
        return b.parts.some(
          p => p.kind === 'cap470'
            && !isPartDead(b, p.id)
            && sameNode(g, p.legs['+'], 'servo.5V')
            && sameNode(g, p.legs['-'], 'servo.GND'),
        )
      },
    },
    powerOnStep('arms-on'),
  ]
}

function buildSenseSteps(bench: Bench): GuideStep[] {
  const uf = wireGraph(bench)
  const taken = occupiedPoints(bench)

  const echoStripExisting = findStripOnNode(bench, uf, 'sensor.ECHO', ['psu.+', 'psu.-', 'mcu.D7'])
  const topRes = findSenseTopResistor(bench, uf)
  const div = findSenseDivider(bench, uf)

  const pair = cleanPairForSense(taken)
  const echoStrip: Strip = echoStripExisting
    ?? pair?.[0]
    ?? cleanStripNear({ half: 'top', col: 24 }, taken)
    ?? { half: 'top', col: 24 }

  const midStrip: Strip = (div ? holeStrip(div.midHole) : null)
    ?? topRes?.midStrip
    ?? (pair && sameStrip(echoStrip, pair[0]) ? pair[1] : null)
    ?? cleanStripNear(
      { half: echoStrip.half, col: Math.min(COLUMNS, echoStrip.col + 2) },
      taken,
      Math.max(1, echoStrip.col - 10),
      Math.min(COLUMNS, echoStrip.col + 10),
      echoStrip,
    )
    ?? { half: echoStrip.half, col: Math.min(COLUMNS, echoStrip.col + 2) }

  const bottomKind: ResistorKind = topRes?.bottomKind ?? 'r2k'
  const bottomLabel = bottomKind === 'r1k' ? '1 kΩ' : '2 kΩ'

  const vccFrom = freeOnNode(bench, uf, 'sensor.VCC', taken) ?? undefined
  const vccTo = freeOnPowerRail(uf, '+', 'b+', 22, taken) ?? undefined

  const gndFrom = freeOnNode(bench, uf, 'sensor.GND', taken) ?? undefined
  const gndTo = freeOnPowerRail(uf, '-', 'b-', 22, taken) ?? undefined

  const trigFrom = freeOnNode(bench, uf, 'mcu.D6', taken) ?? undefined
  const trigTo = freeOnNode(bench, uf, 'sensor.TRIG', taken) ?? undefined

  const echoFrom = freeOnNode(bench, uf, 'sensor.ECHO', taken) ?? undefined
  const echoTo = freeHoleInStrip(echoStrip, taken, 'a') ?? undefined

  const rTopFrom = freeHoleInStrip(echoStrip, taken, 'b') ?? undefined
  const rTopTo = freeHoleInStrip(midStrip, taken, 'b') ?? undefined

  const rBotFrom = freeHoleInStrip(midStrip, taken, 'c') ?? undefined
  const rBotTo = freeOnPowerRail(uf, '-', midStrip.half === 'top' ? 't-' : 'b-', midStrip.col, taken, 10) ?? undefined

  const d7From = freeHoleInStrip(midStrip, taken, 'a') ?? undefined
  const d7To = freeOnNode(bench, uf, 'mcu.D7', taken) ?? undefined

  return [
    {
      id: 'sense-vcc',
      say: {
        en: 'Connect VCC on the sensor cable to the red + power line.',
        vi: 'Nối dây đỏ từ chân VCC của cảm biến sang hàng + màu đỏ.',
      },
      why: {
        en: 'The distance sensor needs 5 V power to send out its sound pulse.',
        vi: 'Cảm biến khoảng cách cần nguồn 5 V để phát xung siêu âm.',
      },
      hand: { kind: 'wire', colour: 'red' },
      from: vccFrom,
      to: vccTo,
      done: b => sameNode(wireGraph(b), 'sensor.VCC', 'psu.+'),
    },
    {
      id: 'sense-gnd',
      say: {
        en: 'Connect GND on the sensor cable to the blue - line.',
        vi: 'Nối dây đen từ chân GND của cảm biến sang hàng - màu xanh.',
      },
      why: {
        en: 'That completes the power path for the distance sensor.',
        vi: 'Đường này khép kín mạch nguồn cho cảm biến khoảng cách.',
      },
      hand: { kind: 'wire', colour: 'black' },
      from: gndFrom,
      to: gndTo,
      done: b => sameNode(wireGraph(b), 'sensor.GND', 'psu.-'),
    },
    {
      id: 'sense-trig',
      say: {
        en: 'Connect D6 on the controller to TRIG on the sensor cable.',
        vi: 'Nối dây xanh dương từ chân D6 trên mạch điều khiển sang chân TRIG của cảm biến.',
      },
      why: {
        en: 'D6 taps the sensor whenever the brain wants to check what is ahead.',
        vi: 'Chân D6 kích cảm biến mỗi khi não muốn kiểm tra xem phía trước có gì.',
      },
      hand: { kind: 'wire', colour: 'blue' },
      from: trigFrom,
      to: trigTo,
      done: b => sameNode(wireGraph(b), 'mcu.D6', 'sensor.TRIG'),
    },
    {
      id: 'sense-echo-wire',
      say: {
        en: 'Connect ECHO on the sensor cable to the pulsing hole on the board, not straight to the brain.',
        vi: 'Nối dây xanh lá từ chân ECHO sang lỗ nhấp nháy trên bảng, đừng nối thẳng vào mạch não.',
      },
      why: {
        en: 'The echo comes back at 5 V, which is too strong for the 3.3 V brain input until we step it down.',
        vi: 'Tín hiệu ECHO trả về tới 5 V, quá mạnh cho chân 3.3 V của não nên phải hạ áp trước.',
      },
      hand: { kind: 'wire', colour: 'green' },
      from: echoFrom,
      to: echoTo,
      done: b => {
        const g = wireGraph(b)
        return senseReady(b, g) || findStripOnNode(b, g, 'sensor.ECHO', ['psu.+', 'psu.-', 'mcu.D7']) !== null
      },
    },
    {
      id: 'sense-rtop',
      say: {
        en: 'Click the two pulsing holes to place the 1 kΩ resistor from the ECHO strip to a new column.',
        vi: 'Bấm hai lỗ đang nhấp nháy để cắm điện trở 1 kΩ từ cột ECHO sang một cột mới.',
      },
      why: {
        en: 'This is the upper half of our two-resistor voltage divider.',
        vi: 'Đây là nửa trên của cầu phân áp hai điện trở để giảm điện áp xuống.',
      },
      hand: { kind: 'part', part: 'r1k', turned: false },
      from: rTopFrom,
      to: rTopTo,
      done: b => {
        const g = wireGraph(b)
        return senseReady(b, g) || findSenseTopResistor(b, g) !== null
      },
    },
    {
      id: 'sense-rbot',
      say: {
        en: `Click the two pulsing holes to place the ${bottomLabel} resistor from that middle column to the blue - line.`,
        vi: `Bấm hai lỗ đang nhấp nháy để cắm điện trở ${bottomLabel} từ cột giữa đó xuống hàng - màu xanh.`,
      },
      why: {
        en: 'Together the two resistors lower the 5 V echo to a safe 2.8 V at the middle column.',
        vi: 'Hai điện trở phối hợp hạ tín hiệu 5 V xuống mức an toàn khoảng 2.8 V tại cột giữa.',
      },
      hand: { kind: 'part', part: bottomKind, turned: false },
      from: rBotFrom,
      to: rBotTo,
      done: b => {
        const g = wireGraph(b)
        return senseReady(b, g) || findSenseDivider(b, g) !== null
      },
    },
    {
      id: 'sense-d7',
      say: {
        en: 'Connect the safe middle column to D7 on the controller with a white wire.',
        vi: 'Nối dây trắng từ cột giữa an toàn đó về chân D7 trên mạch điều khiển.',
      },
      why: {
        en: 'Now D7 can hear every echo safely without being damaged.',
        vi: 'Giờ chân D7 có thể đọc mọi tín hiệu phản hồi mà không sợ hỏng.',
      },
      hand: { kind: 'wire', colour: 'white' },
      from: d7From,
      to: d7To,
      done: b => senseReady(b, wireGraph(b)),
    },
    powerOnStep('sense-on'),
  ]
}

/** All resolved guide steps for `circuitId` given the current bench (build steps plus power-on). */
export function guideSteps(bench: Bench, circuitId: CircuitId): readonly GuideStep[] {
  switch (circuitId) {
    case 'power':
      return buildPowerSteps(bench)
    case 'eyes':
      return buildEyesSteps(bench)
    case 'wheels':
      return buildWheelsSteps(bench)
    case 'arms':
      return buildArmsSteps(bench)
    case 'sense':
      return buildSenseSteps(bench)
  }
}

/** Finds the first step of `circuitId` not electrically satisfied yet, or the watch step once powered and passed. */
export function currentStep(
  bench: Bench,
  circuitId: CircuitId,
  options?: CurrentStepOptions,
): GuideStep {
  if (options?.power && options.passed) return WATCH_STEPS[circuitId]
  const steps = guideSteps(bench, circuitId)
  return steps.find(step => !step.done(bench)) ?? steps[steps.length - 1]
}

/** Returns the final observation step shown after switching power on and passing `circuitId`. */
export function watchStep(circuitId: CircuitId): GuideStep {
  return WATCH_STEPS[circuitId]
}

// ── Wrong wire, backwards part, and dead-part diagnosis for the guide bar ───

function culpritWire(bench: Bench, bad: (uf: UnionFind) => boolean): Wire | null {
  if (!bad(wireGraph(bench))) return null
  for (let i = bench.wires.length - 1; i >= 0; i -= 1) {
    const wire = bench.wires[i]
    if (!bad(wireGraph(bench, wire.id))) return wire
  }
  return bench.wires[bench.wires.length - 1] ?? null
}

/** Finds a clearly wrong or blocking wire so "Show me how" can highlight it and offer "Take it off". */
export function findWrongWire(bench: Bench, circuitId: CircuitId): WrongWire | null {
  const checks: readonly [((uf: UnionFind) => boolean), Words][] = [
    [
      uf => sameNode(uf, 'psu.+', 'psu.-'),
      {
        en: 'This wire connects + straight to -, making a short circuit.',
        vi: 'Sợi dây này nối thẳng cực + sang cực -, gây chập nguồn.',
      },
    ],
    [
      uf => sameNode(uf, 'psu.+', 't-1')
        || sameNode(uf, 'psu.+', 'b-1')
        || sameNode(uf, 'psu.-', 't+1')
        || sameNode(uf, 'psu.-', 'b+1'),
      {
        en: 'This wire puts + and - on the wrong colour power line.',
        vi: 'Sợi dây này đang nối ngược cực + vào hàng xanh hoặc - vào hàng đỏ.',
      },
    ],
    [
      uf => GPIO_PINS.some(pin => sameNode(uf, 'sensor.ECHO', pin)),
      {
        en: 'This wire sends 5 V straight from ECHO into a 3.3 V brain pin, which will break it.',
        vi: 'Sợi dây này đưa thẳng 5 V từ ECHO vào chân 3.3 V, sẽ làm hỏng chân đó.',
      },
    ],
    [
      uf => GPIO_PINS.some(pin => sameNode(uf, 'psu.+', pin) || sameNode(uf, 'mcu.5V', pin)),
      {
        en: 'This wire puts 5 V straight onto a 3.3 V brain pin, which is too high for it.',
        vi: 'Sợi dây này đưa thẳng 5 V vào chân 3.3 V, áp quá cao sẽ làm hỏng chân.',
      },
    ],
    [
      uf => sameNode(uf, 'mcu.5V', 'psu.-') || sameNode(uf, 'mcu.GND1', 'psu.+'),
      {
        en: 'This wire connects the controller 5V and GND backwards.',
        vi: 'Sợi dây này đang nối ngược chân nguồn 5V và GND của mạch điều khiển.',
      },
    ],
    [
      uf => GPIO_PINS.some(pin => sameNode(uf, 'motor.M1', pin) || sameNode(uf, 'motor.M2', pin)),
      {
        en: 'This wire hooks the wheel motor straight to a brain pin. Use the motor driver chip instead.',
        vi: 'Sợi dây này nối thẳng motor bánh xe vào chân mạch não. Hãy đi qua chip driver nhé.',
      },
    ],
    [
      uf => sameNode(uf, 'servo.5V', 'psu.-')
        || sameNode(uf, 'servo.GND', 'psu.+')
        || sameNode(uf, 'sensor.VCC', 'psu.-')
        || sameNode(uf, 'sensor.GND', 'psu.+')
        || bench.parts.some(
          p => p.kind === 'driver' && (sameNode(uf, p.legs.VM, 'psu.-') || sameNode(uf, p.legs.GND, 'psu.+')),
        ),
      {
        en: 'This wire swaps + and - on one of the parts.',
        vi: 'Sợi dây này đang nối đảo cực + và - cho một bộ phận.',
      },
    ],
  ]

  for (const [bad, say] of checks) {
    const wire = culpritWire(bench, bad)
    if (wire) return { wire, say }
  }

  if (circuitId === 'eyes') {
    const directLed = culpritWire(
      bench,
      uf => bench.parts.some(
        p => p.kind === 'led'
          && !isPartDead(bench, p.id)
          && sameNode(uf, p.legs.anode, 'mcu.D2')
          && sameNode(uf, p.legs.cathode, 'psu.-'),
      ),
    )
    if (directLed) {
      return {
        wire: directLed,
        say: {
          en: 'This wire puts the LED straight on D2 with no resistor, which will burn it out.',
          vi: 'Sợi dây này nối thẳng LED vào D2 không qua điện trở, bật lên sẽ cháy LED.',
        },
      }
    }
  }

  if (circuitId === 'wheels') {
    const driver = bench.parts.find(p => p.kind === 'driver')
    if (driver) {
      const reversed = culpritWire(bench, uf => {
        const { IN1, IN2, OUT1, OUT2 } = driver.legs
        return (sameNode(uf, 'mcu.D3', IN1) && sameNode(uf, 'mcu.D4', IN2) && sameNode(uf, 'motor.M1', OUT2) && sameNode(uf, 'motor.M2', OUT1))
          || (sameNode(uf, 'mcu.D3', IN2) && sameNode(uf, 'mcu.D4', IN1) && sameNode(uf, 'motor.M1', OUT1) && sameNode(uf, 'motor.M2', OUT2))
      })
      if (reversed) {
        return {
          wire: reversed,
          say: {
            en: 'This motor wire is swapped, so the wheels will turn backwards.',
            vi: 'Sợi dây motor này bị nối chéo nên bánh xe sẽ quay ngược chiều.',
          },
        }
      }
    }
  }

  // Catch any stray wire sitting on a required terminal when no free hole exists to continue from it.
  const step = currentStep(bench, circuitId)
  if (step.hand?.kind === 'wire' && (!step.from || !step.to)) {
    const uf = wireGraph(bench)
    const taken = occupiedPoints(bench)
    const needed: readonly Terminal[] = circuitId === 'power'
      ? ['psu.+', 'psu.-', 'mcu.5V', 'mcu.GND1']
      : circuitId === 'eyes'
        ? ['mcu.D2']
        : circuitId === 'wheels'
          ? ['mcu.D3', 'mcu.D4', 'motor.M1', 'motor.M2']
          : circuitId === 'arms'
            ? ['mcu.D5', 'servo.5V', 'servo.GND', 'servo.SIG']
            : ['mcu.D6', 'mcu.D7', 'sensor.VCC', 'sensor.GND', 'sensor.TRIG', 'sensor.ECHO']
    for (const term of needed) {
      if (!taken.has(term) || freeOnNode(bench, uf, term, taken) !== null) continue
      const blocking = bench.wires.find(w => w.from === term || w.to === term)
      if (blocking) {
        return {
          wire: blocking,
          say: {
            en: 'This wire is plugged into the wrong spot and blocks the next connection.',
            vi: 'Sợi dây này cắm nhầm chỗ và chắn mất chân cần nối tiếp theo.',
          },
        }
      }
    }
  }

  return null
}

/** Catches a backwards LED, backwards capacitor, or unsafe divider resistor in "Show me how". */
export function findWrongPart(bench: Bench, circuitId: CircuitId): WrongPart | null {
  const uf = wireGraph(bench)
  if (circuitId === 'eyes' && !eyesReady(bench, uf)) {
    const state = findEyesState(bench, uf)
    for (const part of bench.parts) {
      if (part.kind !== 'led' || isPartDead(bench, part.id)) continue
      const backOnRes = state.d2Res !== null && sameNode(uf, part.legs.cathode, state.d2Res.farHole)
      const backOnD2 = sameNode(uf, part.legs.cathode, 'mcu.D2')
      if (backOnRes || backOnD2) {
        return {
          part,
          say: {
            en: 'This LED is backwards: its long + leg needs to face D2 so electricity can pass.',
            vi: 'Con LED này bị cắm ngược chiều: chân dài (+) cần hướng về phía D2 để điện đi qua.',
          },
        }
      }
    }
  }

  if (circuitId === 'arms') {
    for (const part of bench.parts) {
      if (part.kind !== 'cap470' || isPartDead(bench, part.id)) continue
      if (sameNode(uf, part.legs['-'], 'psu.+') && sameNode(uf, part.legs['+'], 'psu.-')) {
        return {
          part,
          say: {
            en: 'This capacitor is backwards and will pop if switched on: put its + leg on the red + line.',
            vi: 'Tụ điện này đang cắm ngược cực, bật nguồn sẽ bị xì: hãy cắm chân + vào hàng đỏ nhé.',
          },
        }
      }
    }
  }

  if (circuitId === 'sense' && !senseReady(bench, uf)) {
    const resistors = bench.parts.filter(p => isResistorKind(p.kind))
    for (const rTop of resistors) {
      const legs: readonly [Hole, Hole] = [rTop.legs.a, rTop.legs.b]
      for (const [echoSide, midHole] of [[legs[0], legs[1]], [legs[1], legs[0]]] as const) {
        if (!sameNode(uf, echoSide, 'sensor.ECHO')) continue
        if (sameNode(uf, midHole, 'sensor.ECHO') || sameNode(uf, midHole, 'psu.-')) continue
        for (const rBot of resistors) {
          if (rBot.id === rTop.id) continue
          const toGnd = (sameNode(uf, rBot.legs.a, midHole) && sameNode(uf, rBot.legs.b, 'psu.-'))
            || (sameNode(uf, rBot.legs.b, midHole) && sameNode(uf, rBot.legs.a, 'psu.-'))
          if (toGnd && !isSafeDividerPair(rTop.kind as ResistorKind, rBot.kind as ResistorKind)) {
            return {
              part: rBot,
              say: {
                en: 'These two divider resistors are swapped or the wrong values: use 1 kΩ on the ECHO side and 2 kΩ to the blue - line.',
                vi: 'Hai điện trở hạ áp bị đảo hoặc sai giá trị: đặt 1 kΩ phía ECHO và 2 kΩ nối xuống hàng - xanh nhé.',
              },
            }
          }
        }
      }
    }
  }

  return null
}

/** One-sentence plain explanation of what killed a dead part or pin, for the guide bar. */
export function describeDeadGuide(item: DeadThing): DeadGuideInfo {
  if (item.kind === 'part') {
    if (item.reason === 'burnt') {
      return {
        item,
        target: item.id,
        say: {
          en: 'Too much electricity burnt out the LED: swap it and keep a 220 ohm resistor in line with it.',
          vi: 'Dòng điện quá mạnh làm cháy LED: thay con mới rồi nhớ mắc nối tiếp điện trở 220 Ω nhé.',
        },
      }
    }
    return {
      item,
      target: item.id,
      say: {
        en: 'The capacitor was plugged in backwards and popped: swap it and put its + leg on the red + line.',
        vi: 'Tụ bị cắm ngược cực nên bị xì và chập mạch: thay con mới rồi cắm chân + vào hàng đỏ nhé.',
      },
    }
  }
  const pinName = item.pin.replace('mcu.', '')
  if (item.reason === 'overcurrent') {
    return {
      item,
      target: item.pin,
      say: {
        en: `Pin ${pinName} pushed too much current and broke: swap it, then use a resistor or the motor driver.`,
        vi: `Chân ${pinName} gánh dòng quá lớn nên bị hỏng: thay mới rồi nhớ dùng điện trở hoặc chip driver nhé.`,
      },
    }
  }
  return {
    item,
    target: item.pin,
    say: {
      en: `Pin ${pinName} received more than 3.6 V and broke: swap it, then step 5 V down with two resistors first.`,
      vi: `Chân ${pinName} chịu điện áp quá 3.6 V nên bị hỏng: thay mới rồi hạ áp 5 V bằng hai điện trở trước nhé.`,
    },
  }
}
