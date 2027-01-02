import type { Lang } from '../../../shared/i18n'
import { parseHole, type PartKind, type Point, type ResistorKind, type Terminal } from '../../../shared/circuit/board'
import { isPartDead, type Bench, type DeadThing, type WireColour } from '../../../shared/circuit/bench'
import type { CircuitId } from '../../../shared/circuit/circuits'
import type { MessageId, PointOwner } from './benchGame'

/*
 * Every user-facing string, printed terminal label, part spec, resistor colour band, and
 * wire colour in English and Vietnamese (full accents, short, friendly lab-mate tone).
 */

type Bilingual = Readonly<Record<Lang, string>>

/** The exact label silkscreened beside each terminal on its instrument or module. */
export const PRINTED_TERMINALS: Readonly<Record<Terminal, string>> = {
  'psu.+': '+',
  'psu.-': '-',
  'mcu.5V': '5V',
  'mcu.3V3': '3V3',
  'mcu.GND1': 'GND',
  'mcu.GND2': 'GND',
  'mcu.D2': 'D2',
  'mcu.D3': 'D3',
  'mcu.D4': 'D4',
  'mcu.D5': 'D5',
  'mcu.D6': 'D6',
  'mcu.D7': 'D7',
  'mcu.D8': 'D8',
  'mcu.D9': 'D9',
  'motor.M1': 'M1',
  'motor.M2': 'M2',
  'servo.SIG': 'SIG',
  'servo.5V': '5V',
  'servo.GND': 'GND',
  'sensor.VCC': 'VCC',
  'sensor.TRIG': 'TRIG',
  'sensor.ECHO': 'ECHO',
  'sensor.GND': 'GND',
}

export function printedTerminal(terminal: Terminal): string {
  return PRINTED_TERMINALS[terminal]
}

const TERMINAL_NAMES: Readonly<Record<Terminal, Bilingual>> = {
  'psu.+': { en: 'Supply +', vi: 'Nguồn +' },
  'psu.-': { en: 'Supply -', vi: 'Nguồn -' },
  'mcu.5V': { en: 'Controller 5V', vi: 'MCU 5V' },
  'mcu.3V3': { en: 'Controller 3V3', vi: 'MCU 3V3' },
  'mcu.GND1': { en: 'Controller GND (top)', vi: 'MCU GND (trên)' },
  'mcu.GND2': { en: 'Controller GND (bottom)', vi: 'MCU GND (dưới)' },
  'mcu.D2': { en: 'Controller D2', vi: 'MCU D2' },
  'mcu.D3': { en: 'Controller D3', vi: 'MCU D3' },
  'mcu.D4': { en: 'Controller D4', vi: 'MCU D4' },
  'mcu.D5': { en: 'Controller D5', vi: 'MCU D5' },
  'mcu.D6': { en: 'Controller D6', vi: 'MCU D6' },
  'mcu.D7': { en: 'Controller D7', vi: 'MCU D7' },
  'mcu.D8': { en: 'Controller D8', vi: 'MCU D8' },
  'mcu.D9': { en: 'Controller D9', vi: 'MCU D9' },
  'motor.M1': { en: 'Motor M1', vi: 'Motor M1' },
  'motor.M2': { en: 'Motor M2', vi: 'Motor M2' },
  'servo.SIG': { en: 'Servo SIG', vi: 'Servo SIG' },
  'servo.5V': { en: 'Servo 5V', vi: 'Servo 5V' },
  'servo.GND': { en: 'Servo GND', vi: 'Servo GND' },
  'sensor.VCC': { en: 'Sensor VCC', vi: 'Cảm biến VCC' },
  'sensor.TRIG': { en: 'Sensor TRIG', vi: 'Cảm biến TRIG' },
  'sensor.ECHO': { en: 'Sensor ECHO', vi: 'Cảm biến ECHO' },
  'sensor.GND': { en: 'Sensor GND', vi: 'Cảm biến GND' },
}

const SHORT_TERMINAL_NAMES: Readonly<Record<Terminal, Bilingual>> = {
  'psu.+': { en: 'PSU +', vi: 'Nguồn +' },
  'psu.-': { en: 'PSU -', vi: 'Nguồn -' },
  'mcu.5V': { en: 'MCU 5V', vi: 'MCU 5V' },
  'mcu.3V3': { en: 'MCU 3V3', vi: 'MCU 3V3' },
  'mcu.GND1': { en: 'MCU GND', vi: 'MCU GND' },
  'mcu.GND2': { en: 'MCU GND', vi: 'MCU GND' },
  'mcu.D2': { en: 'D2', vi: 'D2' },
  'mcu.D3': { en: 'D3', vi: 'D3' },
  'mcu.D4': { en: 'D4', vi: 'D4' },
  'mcu.D5': { en: 'D5', vi: 'D5' },
  'mcu.D6': { en: 'D6', vi: 'D6' },
  'mcu.D7': { en: 'D7', vi: 'D7' },
  'mcu.D8': { en: 'D8', vi: 'D8' },
  'mcu.D9': { en: 'D9', vi: 'D9' },
  'motor.M1': { en: 'Motor M1', vi: 'Motor M1' },
  'motor.M2': { en: 'Motor M2', vi: 'Motor M2' },
  'servo.SIG': { en: 'Servo SIG', vi: 'Servo SIG' },
  'servo.5V': { en: 'Servo 5V', vi: 'Servo 5V' },
  'servo.GND': { en: 'Servo GND', vi: 'Servo GND' },
  'sensor.VCC': { en: 'Sensor VCC', vi: 'Cảm biến VCC' },
  'sensor.TRIG': { en: 'TRIG', vi: 'TRIG' },
  'sensor.ECHO': { en: 'ECHO', vi: 'ECHO' },
  'sensor.GND': { en: 'Sensor GND', vi: 'Cảm biến GND' },
}

export function describePoint(point: Point, lang: Lang): string {
  const hole = parseHole(point)
  if (!hole) return TERMINAL_NAMES[point as Terminal][lang]
  if (hole.row === 't+') return lang === 'vi' ? `Thanh + trên, cột ${hole.col}` : `Top + rail, col ${hole.col}`
  if (hole.row === 't-') return lang === 'vi' ? `Thanh - trên, cột ${hole.col}` : `Top - rail, col ${hole.col}`
  if (hole.row === 'b+') return lang === 'vi' ? `Thanh + dưới, cột ${hole.col}` : `Bottom + rail, col ${hole.col}`
  if (hole.row === 'b-') return lang === 'vi' ? `Thanh - dưới, cột ${hole.col}` : `Bottom - rail, col ${hole.col}`
  return lang === 'vi' ? `Lỗ ${point}` : `Hole ${point}`
}

export function shortPointLabel(point: Point, lang: Lang): string {
  const hole = parseHole(point)
  if (!hole) return SHORT_TERMINAL_NAMES[point as Terminal][lang]
  if (hole.row === 't+') return lang === 'vi' ? `+ trên ${hole.col}` : `Top +${hole.col}`
  if (hole.row === 't-') return lang === 'vi' ? `- trên ${hole.col}` : `Top -${hole.col}`
  if (hole.row === 'b+') return lang === 'vi' ? `+ dưới ${hole.col}` : `Bot +${hole.col}`
  if (hole.row === 'b-') return lang === 'vi' ? `- dưới ${hole.col}` : `Bot -${hole.col}`
  return point
}

/** Standard EIA 4-band resistor colour codes (5% gold tolerance). */
export const RESISTOR_BANDS: Readonly<Record<ResistorKind, readonly [string, string, string, string]>> = {
  r220: ['#c8372d', '#c8372d', '#734022', '#caa142'],
  r1k: ['#734022', '#1d1e20', '#c8372d', '#caa142'],
  r2k: ['#c8372d', '#1d1e20', '#c8372d', '#caa142'],
}

export const RESISTOR_SHORT: Readonly<Record<ResistorKind, string>> = {
  r220: '220 Ω',
  r1k: '1 kΩ',
  r2k: '2 kΩ',
}

export const PART_META: Readonly<Record<PartKind, {
  short: Bilingual
  name: Bilingual
}>> = {
  r220: { short: { en: '220 Ω', vi: '220 Ω' }, name: { en: '220 ohm resistor', vi: 'Điện trở 220 Ω' } },
  r1k: { short: { en: '1 kΩ', vi: '1 kΩ' }, name: { en: '1 kohm resistor', vi: 'Điện trở 1 kΩ' } },
  r2k: { short: { en: '2 kΩ', vi: '2 kΩ' }, name: { en: '2 kohm resistor', vi: 'Điện trở 2 kΩ' } },
  led: { short: { en: 'LED', vi: 'LED đỏ' }, name: { en: 'Red LED', vi: 'LED đỏ' } },
  cap470: { short: { en: '470 µF', vi: '470 µF' }, name: { en: '470 uF capacitor', vi: 'Tụ 470 µF' } },
  driver: { short: { en: 'Driver', vi: 'Driver' }, name: { en: 'Motor driver', vi: 'IC motor driver' } },
}

export interface WireStyle {
  stroke: string
  highlight: string
  name: Bilingual
}

export const WIRE_STYLES: Readonly<Record<WireColour, WireStyle>> = {
  red: { stroke: '#d23e34', highlight: '#eb796e', name: { en: 'Red', vi: 'Đỏ' } },
  black: { stroke: '#2c3036', highlight: '#656c76', name: { en: 'Black', vi: 'Đen' } },
  yellow: { stroke: '#dfaf2c', highlight: '#f5d97a', name: { en: 'Yellow', vi: 'Vàng' } },
  blue: { stroke: '#3574c9', highlight: '#76a9ec', name: { en: 'Blue', vi: 'Xanh dương' } },
  green: { stroke: '#369a58', highlight: '#72cb8e', name: { en: 'Green', vi: 'Xanh lá' } },
  orange: { stroke: '#de7828', highlight: '#f3aa6b', name: { en: 'Orange', vi: 'Cam' } },
  white: { stroke: '#dfd9cc', highlight: '#ffffff', name: { en: 'White', vi: 'Trắng' } },
}

export const MESSAGES: Readonly<Record<MessageId, Bilingual>> = {
  'power-on-locked': {
    en: 'Switch the power off first.',
    vi: 'Tắt nguồn trước đã nhé.',
  },
  taken: {
    en: 'That point is already taken.',
    vi: 'Lỗ hoặc chân này đã có dây hay linh kiện rồi.',
  },
  'does-not-fit': {
    en: 'That part does not fit there.',
    vi: 'Linh kiện không cắm vừa chỗ này.',
  },
  'same-point': {
    en: 'Pick two different points.',
    vi: 'Chọn hai điểm khác nhau nhé.',
  },
  'hole-only': {
    en: 'Parts only plug into breadboard holes.',
    vi: 'Linh kiện chỉ cắm vào lỗ trên breadboard thôi.',
  },
  'driver-row-e': {
    en: 'Place the driver on row e (cols 1–28) across the centre channel.',
    vi: 'Cắm driver lên hàng e (cột 1–28) bắc ngang rãnh giữa nhé.',
  },
  'second-lead-too-far': {
    en: 'Too far for the second lead: pick one of the lit holes.',
    vi: 'Chân thứ hai xa quá: chọn một trong mấy lỗ đang sáng nhé.',
  },
  'circuit-locked': {
    en: 'Pass the previous circuit first to open this one.',
    vi: 'Chạy qua mạch trước đã rồi mới mở mạch này nhé.',
  },
}

export function leadPrompt(kind: PartKind, second: boolean, turned: boolean, lang: Lang): string {
  const vi = lang === 'vi'
  if (kind === 'driver') {
    return vi
      ? 'Đặt motor driver trên hàng e (nhấn R để xoay 180°).'
      : 'Place the motor driver on row e (press R to turn it round).'
  }
  if (kind === 'led') {
    const isAnode = second ? turned : !turned
    if (isAnode) {
      return vi
        ? (second ? 'Bấm lỗ chân dài (+, anode).' : 'Bấm lỗ đầu: chân dài (+, anode). Nhấn R để đảo.')
        : (second ? 'Click hole for long leg (+, anode).' : 'First hole: long leg (+, anode). Press R to flip.')
    }
    return vi
      ? (second ? 'Bấm lỗ chân ngắn (−, cathode).' : 'Bấm lỗ đầu: chân ngắn (−, cathode). Nhấn R để đảo.')
      : (second ? 'Click hole for short leg (−, cathode).' : 'First hole: short leg (−, cathode). Press R to flip.')
  }
  if (kind === 'cap470') {
    const isPlus = second ? turned : !turned
    if (isPlus) {
      return vi
        ? (second ? 'Bấm lỗ chân dương (+).' : 'Bấm lỗ đầu: chân dài (+). Nhấn R để đảo.')
        : (second ? 'Click hole for + leg.' : 'First hole: long leg (+). Press R to flip.')
    }
    return vi
      ? (second ? 'Bấm lỗ chân âm (−, có vạch).' : 'Bấm lỗ đầu: chân âm (−, có vạch). Nhấn R để đảo.')
      : (second ? 'Click hole for − leg (striped side).' : 'First hole: − leg (striped side). Press R to flip.')
  }
  const value = PART_META[kind].short[lang]
  return vi
    ? (second ? `Bấm lỗ chân thứ hai cho điện trở ${value}.` : `Bấm lỗ đầu cho điện trở ${value} (xa tối đa 10 cột).`)
    : (second ? `Click the second hole for the ${value} resistor.` : `First hole for the ${value} resistor (up to 10 cols).`)
}

export function describeDeadSwap(item: DeadThing, lang: Lang): string {
  const vi = lang === 'vi'
  if (item.kind === 'pin') {
    const pin = printedTerminal(item.pin)
    return vi ? `Thay chân ${pin}` : `Swap pin ${pin}`
  }
  if (item.reason === 'burnt') {
    return vi ? 'Thay LED cháy' : 'Swap burnt LED'
  }
  return vi ? 'Thay tụ bị xì' : 'Swap vented capacitor'
}

export const MODULE_META: Readonly<Record<CircuitId, { module: Bilingual; plainGoal: Bilingual }>> = {
  power: {
    module: { en: 'Power (the heart)', vi: 'Nguồn điện (trái tim)' },
    plainGoal: { en: 'Bring electricity to the brain', vi: 'Đưa điện tới cho não robot' },
  },
  eyes: {
    module: { en: 'Sight light', vi: 'Đèn mắt' },
    plainGoal: { en: 'Let the brain switch the eyes on and off', vi: 'Giúp não bật và tắt đôi mắt' },
  },
  wheels: {
    module: { en: 'Motor driver', vi: 'Mạch lái bánh xe' },
    plainGoal: { en: 'Let the brain turn the wheels both ways', vi: 'Giúp não quay bánh xe cả hai chiều' },
  },
  arms: {
    module: { en: 'Arm control', vi: 'Điều khiển tay' },
    plainGoal: { en: 'Let the brain move the arm without fainting', vi: 'Giúp não vẫy tay mà không bị tụt áp' },
  },
  sense: {
    module: { en: 'Distance sense', vi: 'Cảm biến khoảng cách' },
    plainGoal: { en: 'Let the brain feel what is in front of it', vi: 'Giúp não cảm nhận vật ở phía trước' },
  },
}

export function modulesCountLabel(done: number, total: number, lang: Lang): string {
  return lang === 'vi' ? `${done}/${total} mô-đun` : `${done} of ${total} modules`
}

export function seeOnRobotLabel(name: string, lang: Lang): string {
  const who = name || (lang === 'vi' ? 'robot của bạn' : 'your robot')
  return lang === 'vi' ? `Xem trên ${who}` : `See it on ${who}`
}

export function fitBrainOnRobotLabel(name: string, lang: Lang): string {
  const who = name || (lang === 'vi' ? 'robot của bạn' : 'your robot')
  return lang === 'vi' ? `Gắn não cho ${who}` : `Fit the brain in ${who}`
}

export function describeCursorStatus(
  point: Point,
  owner: PointOwner | null,
  bench: Bench,
  lang: Lang,
): string {
  const where = describePoint(point, lang)
  const vi = lang === 'vi'
  if (!owner) return `${where}: ${vi ? 'trống' : 'empty'}`
  if (owner.kind === 'wire') {
    const other = owner.wire.from === point ? owner.wire.to : owner.wire.from
    const colour = WIRE_STYLES[owner.wire.colour].name[lang].toLowerCase()
    const target = describePoint(other, lang)
    return vi
      ? `${where}: dây ${colour} nối tới ${target}`
      : `${where}: ${colour} wire to ${target}`
  }
  const name = PART_META[owner.part.kind].name[lang]
  const dead = isPartDead(bench, owner.part.id)
  const deadTag = dead
    ? (owner.part.kind === 'led' ? (vi ? ', đã cháy' : ', burnt') : (vi ? ', đã xì' : ', vented'))
    : ''
  const legLabel = owner.part.kind === 'led'
    ? (owner.leg === 'anode' ? '+' : '−')
    : owner.leg
  return `${where}: ${name} (${legLabel})${deadTag}`
}

export const UI_WORDS = {
  benchTitle: { en: "Making the robot's brain", vi: 'Làm não cho robot' },
  benchAria: { en: 'Circuit bench: breadboard, instruments and parts', vi: 'Bàn lắp mạch: breadboard, đồng hồ đo và linh kiện' },
  brainBoardAria: { en: "Robot's brain board", vi: 'Bo mạch não robot' },
  technicalDetails: { en: 'Technical details', vi: 'Chi tiết kỹ thuật' },
  brainReadyTitle: { en: 'The brain is ready', vi: 'Não robot đã sẵn sàng' },
  brainReadyBodyRobot: {
    en: 'All five modules are in place. Head over to your robot to fit its brain in.',
    vi: 'Cả năm mô-đun đều đã gắn đủ. Qua chỗ robot để lắp não cho nó nhé.',
  },
  brainReadyBodyAwake: {
    en: 'All five modules are in place. See everything your robot can do now.',
    vi: 'Cả năm mô-đun đều đã gắn đủ. Qua xem robot của bạn làm được những gì nhé.',
  },
  brainReadyBodyNone: {
    en: 'All five modules are in place. Now build a robot from the drawers to fit this brain into.',
    vi: 'Cả năm mô-đun đều đã gắn đủ. Giờ qua các ngăn kéo chế một chú robot để gắn não vào nhé.',
  },
  buildRobotForBrain: { en: 'Build a robot for it', vi: 'Chế robot để gắn não' },
  backToBench: { en: 'Stay on the bench', vi: 'Ở lại bàn mạch' },
  circuitsLabel: { en: 'Circuits', vi: 'Năm mạch robot' },
  goal: { en: 'Goal', vi: 'Mục tiêu' },
  pinMap: { en: 'Pin map', vi: 'Sơ đồ chân' },
  hints: { en: 'Hints', vi: 'Gợi ý' },
  askHint: { en: 'Hint', vi: 'Gợi ý' },
  parts: { en: 'Parts', vi: 'Linh kiện' },
  wires: { en: 'Wire', vi: 'Màu dây' },
  meter: { en: 'Meter', vi: 'Đồng hồ đo' },
  redProbe: { en: 'Red', vi: 'Que đỏ' },
  blackProbe: { en: 'Black', vi: 'Que đen' },
  liftProbes: { en: 'Lift probes', vi: 'Nhấc que đo' },
  voltsMode: { en: 'DC V', vi: 'Đo áp' },
  contMode: { en: 'CONT', vi: 'Thông mạch' },
  beep: { en: 'BEEP', vi: 'BÍP' },
  powerOn: { en: 'Power ON', vi: 'Nguồn BẬT' },
  powerOff: { en: 'Power OFF', vi: 'Nguồn TẮT' },
  steps: { en: 'Test steps', vi: 'Bước chạy thử' },
  undo: { en: 'Undo', vi: 'Hoàn tác' },
  redo: { en: 'Redo', vi: 'Làm lại' },
  remove: { en: 'Remove', vi: 'Gỡ bỏ' },
  rotate: { en: 'Flip (R)', vi: 'Xoay (R)' },
  passed: { en: 'Circuit passed', vi: 'Mạch chạy chuẩn rồi!' },
  nextCircuit: { en: 'Next circuit', vi: 'Mạch tiếp theo' },
  allPassed: {
    en: 'All five circuits pass: the robot brain is ready.',
    vi: 'Cả năm mạch đều chạy ngon lành: não robot sẵn sàng rồi đó!',
  },
  readyPrompt: {
    en: 'Wire the breadboard, then flip Power ON to test.',
    vi: 'Cắm dây và linh kiện xong thì gạt bật nguồn để chạy thử nhé.',
  },
  wiringPrompt: {
    en: 'Click another point to finish the wire, or Esc to drop it.',
    vi: 'Bấm điểm tiếp theo để nối dây, hoặc nhấn Esc để bỏ.',
  },
  probePromptRed: {
    en: 'Click any point on the bench to touch the red probe (Esc to put down).',
    vi: 'Bấm bất kỳ lỗ hay chân nào để chạm que đỏ (Esc để đặt xuống).',
  },
  probePromptBlack: {
    en: 'Click any point on the bench to touch the black probe (Esc to put down).',
    vi: 'Bấm bất kỳ lỗ hay chân nào để chạm que đen (Esc để đặt xuống).',
  },
  selectedPrompt: {
    en: 'Selected: press Delete or Remove to take it off.',
    vi: 'Đang chọn: bấm Delete hoặc Gỡ bỏ để tháo ra.',
  },
  supplyLabel: { en: 'DC SUPPLY', vi: 'NGUỒN DC' },
  mcuLabel: { en: 'CONTROLLER', vi: 'VI ĐIỀU KHIỂN' },
  motorLabel: { en: 'DC MOTOR', vi: 'MOTOR DC' },
  servoLabel: { en: 'ARM SERVO', vi: 'SERVO TAY' },
  sensorLabel: { en: 'DISTANCE', vi: 'CẢM BIẾN' },
  yourRobotLabel: { en: 'YOUR ROBOT', vi: 'ROBOT CỦA BẠN' },
  plainRobotLabel: { en: 'ROBOT', vi: 'ROBOT MẪU' },
  robotWheelsCable: { en: 'WHEELS', vi: 'BÁNH XE' },
  robotArmCable: { en: 'ARM', vi: 'CÁNH TAY' },
  robotSenseCable: { en: 'SENSE', vi: 'CẢM BIẾN' },
  fwd: { en: 'FWD', vi: 'TỚI' },
  rev: { en: 'REV', vi: 'LUI' },
  swing: { en: 'ACTIVE', vi: 'QUAY' },
  ping: { en: 'ECHO 5V', vi: 'ECHO 5V' },
  brownout: { en: 'BROWNOUT', vi: 'SỤT ÁP' },
  burnt: { en: 'BURNT', vi: 'CHÁY' },
  vented: { en: 'VENTED', vi: 'XÌ' },
  deadPin: { en: 'DEAD', vi: 'HỎNG' },
  keyboardHint: {
    en: 'Arrows move · Enter presses · R turns · Del removes · Esc drops',
    vi: 'Mũi tên di chuyển · Enter bấm · R xoay · Del gỡ · Esc đặt xuống',
  },
  playMode: { en: 'Play mode', vi: 'Cách chơi' },
  modeGuide: { en: 'Show me how', vi: 'Chỉ mình làm' },
  modeFree: { en: 'On my own', vi: 'Tự làm' },
  takeItOff: { en: 'Take it off', vi: 'Gỡ ra' },
  swapIt: { en: 'Swap it', vi: 'Thay mới' },
  turnPowerOff: { en: 'Turn power off', vi: 'Tắt nguồn' },
  guidePowerOffFirst: {
    en: 'Switch power off so you can finish wiring the next step.',
    vi: 'Tắt nguồn trước để tiếp tục cắm bước kế tiếp nhé.',
  },
  guideCheckWire: { en: 'Wrong wire', vi: 'Dây nối nhầm' },
  guideCheckPart: { en: 'Check this part', vi: 'Xem lại linh kiện' },
  guidePartDead: { en: 'Part damaged', vi: 'Linh kiện bị hỏng' },
  guideWatch: { en: 'Look at the bench', vi: 'Xem kết quả' },
  introTitle: { en: 'Three things before you start', vi: 'Ba điều nhanh trước khi bắt đầu' },
  introSkip: { en: 'Skip', vi: 'Bỏ qua' },
  introStart: { en: 'Start building', vi: 'Bắt đầu lắp' },
  introStep1: {
    en: 'Five holes in a column are one piece of metal underneath, so they light up together.',
    vi: 'Năm lỗ trong một cột là cùng một thanh kim loại bên dưới nên sẽ sáng cùng nhau.',
  },
  introStep2: {
    en: 'A wire carries electricity from one point to another.',
    vi: 'Một sợi dây dẫn điện từ điểm này sang điểm kia.',
  },
  introStep3: {
    en: 'Build with the power off, then switch Power ON to test.',
    vi: 'Cắm dây khi nguồn đang tắt, xong rồi mới bật Nguồn để chạy thử.',
  },
} as const
