import type { Lang } from '../i18n'
import { GPIO_PINS, type GpioPin, type Terminal } from './board'
import type { Bench, DeadThing } from './bench'
import type { PinLevels, Solution } from './solve'

/*
 * The five robot circuits: pin maps, test programs, electrical pass criteria, and all wording in English and Vietnamese.
 * Every circuit is judged purely on the solved voltages and currents, never by matching hole coordinates.
 */

export const CIRCUIT_IDS = ['power', 'eyes', 'wheels', 'arms', 'sense'] as const
export type CircuitId = (typeof CIRCUIT_IDS)[number]

/** Which part of the robot each circuit brings to life. */
export type CircuitSlot = 'brain' | 'head' | 'wheels' | 'arms' | 'body'

export type Words = Readonly<Record<Lang, string>>

export interface PinMapEntry {
  pin: Terminal
  role: Words
}

export interface ProgramStep {
  id: string
  label: Words
  pins: PinLevels
}

export interface StepResult {
  stepId: string
  pins: PinLevels
  solution: Solution
  /** Present when the servo started on this step and the inrush surge was solved. */
  surge?: Solution
}

export type Symptom =
  | { id: 'supply-cc'; volts: number; amps: number }
  | { id: 'mcu-unpowered'; volts: number }
  | { id: 'mcu-brownout'; volts: number }
  | { id: 'rail-unpowered'; rail: 'top' | 'bottom'; volts: number }
  | { id: 'rail-reversed'; rail: 'top' | 'bottom'; volts: number }
  | { id: 'pin-overload'; pin: GpioPin; milliamps: number }
  | { id: 'pin-dead'; pin: GpioPin; reason: 'overcurrent' | 'overvoltage'; value: number }
  | { id: 'pin-already-dead'; pin: GpioPin }
  | { id: 'led-missing' }
  | { id: 'led-dark'; partId: string; milliamps: number }
  | { id: 'led-dim'; partId: string; milliamps: number }
  | { id: 'led-too-bright'; partId: string; milliamps: number }
  | { id: 'led-stays-on'; partId: string; milliamps: number }
  | { id: 'led-burnt'; partId: string; milliamps: number }
  | { id: 'part-already-dead'; partId: string; kind: 'led' | 'cap470' }
  | { id: 'cap-vented'; partId: string; volts: number }
  | { id: 'driver-unpowered'; partId: string; volts: number; gndVolts: number }
  | { id: 'motor-stalled'; milliamps: number }
  | { id: 'motor-reversed'; milliamps: number }
  | { id: 'motor-one-way'; direction: 'forward' | 'reverse'; milliamps: number }
  | { id: 'servo-unpowered'; volts: number }
  | { id: 'servo-no-signal'; sigVolts: number }
  | { id: 'servo-stays-on'; sigVolts: number }
  | { id: 'sensor-unpowered'; volts: number }
  | { id: 'sensor-no-trigger'; trigVolts: number }
  | { id: 'echo-low'; volts: number }
  | { id: 'echo-high'; volts: number }
  | { id: 'echo-stays-high'; volts: number }

export interface CircuitCheckResult {
  passed: boolean
  symptoms: Symptom[]
}

export interface CircuitSpec {
  id: CircuitId
  slot: CircuitSlot
  name: Words
  goal: Words
  lesson: Words
  /** Three hints asked for one at a time: where to look, what to measure, what to do. */
  hints: readonly [Words, Words, Words]
  pinMap: readonly PinMapEntry[]
  program: readonly ProgramStep[]
  check: (bench: Bench, steps: readonly StepResult[], died: readonly DeadThing[]) => CircuitCheckResult
}

const MOTOR_TURN_AMPS = 0.06
const PIN_SPEC_AMPS = 0.012
const RAIL_TARGET_VOLTS = 5.0
const RAIL_TOLERANCE_VOLTS = 0.3
const EPS = 1e-6

function shortPin(pin: GpioPin): string {
  return pin.replace('mcu.', '')
}

function railVolts(sol: Solution, pos: 't+1' | 'b+1', neg: 't-1' | 'b-1'): { floating: boolean; volts: number } {
  const floating = sol.floating.has(pos) || sol.floating.has(neg)
  return { floating, volts: floating ? 0 : sol.volts[pos] - sol.volts[neg] }
}

const POWER_CIRCUIT: CircuitSpec = {
  id: 'power',
  slot: 'brain',
  name: { en: 'Power the heart', vi: 'Cấp nguồn cho mạch não' },
  goal: {
    en: 'Power both breadboard rails at 5 V (within 0.3 V) and bring up the controller.',
    vi: 'Cấp 5 V (sai lệch không quá 0.3 V) cho cả hai cặp thanh nguồn trên breadboard và chạy mạch điều khiển.',
  },
  lesson: {
    en: 'Top and bottom breadboard rails are separate until you jumper them, and tying + to - shorts the supply into CC mode.',
    vi: 'Thanh nguồn trên và dưới trên breadboard tách riêng nếu chưa nối cầu, còn nối nhầm + với - sẽ chập nguồn và bật đèn CC.',
  },
  hints: [
    {
      en: 'Check both pairs of rails on the breadboard: the top rails and the bottom rails are not linked internally.',
      vi: 'Để ý cả hai cặp thanh nguồn trên và dưới của breadboard: bên trong chúng không hề nối với nhau đâu.',
    },
    {
      en: 'With power on, probe between the top + and - rails, then the bottom + and - rails, and between 5V and GND on the controller.',
      vi: 'Bật nguồn rồi lấy đồng hồ đo áp giữa thanh + với - phía trên, thanh + với - phía dưới, và giữa chân 5V với GND trên MCU xem sao.',
    },
    {
      en: 'Wire supply + to top + and supply - to top -, jumper top + to bottom + and top - to bottom -, then feed controller 5V from + and GND from -.',
      vi: 'Nối cực + nguồn vào thanh + trên và cực - nguồn vào thanh - trên, nối cầu thanh + trên xuống + dưới và - trên xuống - dưới, rồi cấp 5V từ thanh + và GND từ thanh - cho MCU.',
    },
  ],
  pinMap: [
    { pin: 'mcu.5V', role: { en: '5 V power in', vi: 'Nguồn vào 5 V' } },
    { pin: 'mcu.GND1', role: { en: 'Common ground (GND)', vi: 'Mass chung (GND)' } },
    { pin: 'mcu.GND2', role: { en: 'Common ground (GND)', vi: 'Mass chung (GND)' } },
  ],
  program: [
    { id: 'power', label: { en: 'Power up', vi: 'Cấp nguồn' }, pins: {} },
  ],
  check(_bench, steps, died) {
    const symptoms: Symptom[] = []
    const sol = steps[0]?.solution
    if (!sol) return { passed: false, symptoms }

    const top = railVolts(sol, 't+1', 't-1')
    const bot = railVolts(sol, 'b+1', 'b-1')
    const topOk = !top.floating && Math.abs(top.volts - RAIL_TARGET_VOLTS) <= RAIL_TOLERANCE_VOLTS
    const botOk = !bot.floating && Math.abs(bot.volts - RAIL_TARGET_VOLTS) <= RAIL_TOLERANCE_VOLTS
    const commonGnd = !top.floating
      && !bot.floating
      && Math.abs(sol.volts['t-1'] - sol.volts['b-1']) <= 0.1
      && Math.abs(sol.volts['t-1']) <= 0.1
    const mcuOk = sol.mcu.running

    if (sol.supply.mode !== 'cc') {
      if (!topOk) {
        symptoms.push(!top.floating && top.volts < -0.5
          ? { id: 'rail-reversed', rail: 'top', volts: top.volts }
          : { id: 'rail-unpowered', rail: 'top', volts: top.volts })
      }
      if (!botOk) {
        symptoms.push(!bot.floating && bot.volts < -0.5
          ? { id: 'rail-reversed', rail: 'bottom', volts: bot.volts }
          : { id: 'rail-unpowered', rail: 'bottom', volts: bot.volts })
      }
      if (!mcuOk) symptoms.push({ id: 'mcu-unpowered', volts: sol.mcu.volts })
    }

    const passed = sol.supply.mode === 'cv' && mcuOk && topOk && botOk && commonGnd && died.length === 0
    return { passed, symptoms }
  },
}

const EYES_CIRCUIT: CircuitSpec = {
  id: 'eyes',
  slot: 'head',
  name: { en: 'Light the eyes', vi: 'Bật đèn mắt' },
  goal: {
    en: 'When D2 is high, the red LED carries 2 to 20 mA; when D2 is low, it is dark.',
    vi: 'Khi D2 mức cao, LED đỏ dẫn dòng từ 2 đến 20 mA; khi D2 mức thấp thì LED tắt.',
  },
  lesson: {
    en: 'An LED needs a series resistor to limit current and only conducts from anode to cathode.',
    vi: 'LED cần điện trở nối tiếp để hạn dòng và chỉ dẫn điện theo một chiều từ anode sang cathode.',
  },
  hints: [
    {
      en: 'Follow the path from D2 through your resistor and LED all the way back to GND, and check the LED polarity.',
      vi: 'Dò lại đường đi từ chân D2 qua điện trở và LED về tới GND, nhớ xem kỹ chiều anode/cathode của LED.',
    },
    {
      en: 'Probe the voltage at the LED anode and cathode against GND while D2 is high: a conducting red LED drops about 2.0 V.',
      vi: 'Đo áp ở chân anode và cathode của LED so với GND lúc D2 ở mức cao: LED đỏ khi sáng sụt áp cỡ 2.0 V.',
    },
    {
      en: 'Put a 220 ohm resistor in series with the LED between D2 and GND, with the anode facing D2 and the cathode facing GND.',
      vi: 'Mắc nối tiếp điện trở 220 Ω với LED giữa chân D2 và GND, chân anode hướng về D2 còn cathode hướng về GND.',
    },
  ],
  pinMap: [
    { pin: 'mcu.D2', role: { en: 'Eye LED output (3.3 V)', vi: 'Ngõ ra LED mắt (3.3 V)' } },
  ],
  program: [
    { id: 'led-on', label: { en: 'D2 high', vi: 'D2 mức cao' }, pins: { 'mcu.D2': 'high' } },
    { id: 'led-off', label: { en: 'D2 low', vi: 'D2 mức thấp' }, pins: { 'mcu.D2': 'low' } },
  ],
  check(bench, steps, died) {
    const symptoms: Symptom[] = []
    const onSol = steps[0]?.solution
    const offSol = steps[1]?.solution
    if (!onSol || !offSol) return { passed: false, symptoms }

    const cc = onSol.supply.mode === 'cc' || offSol.supply.mode === 'cc'
    const mcuOk = onSol.mcu.running && offSol.mcu.running
    const leds = bench.parts.filter(part => part.kind === 'led')
    const burnedIds = new Set(died.filter(d => d.kind === 'part').map(d => d.id))

    let goodLed = false
    for (const led of leds) {
      if (burnedIds.has(led.id)) continue
      const onAmps = onSol.parts[led.id]?.amps ?? 0
      const offAmps = offSol.parts[led.id]?.amps ?? 0
      if (onAmps >= 0.002 - EPS && onAmps <= 0.02 + EPS && offAmps < 0.001 - EPS) {
        goodLed = true
      }
    }

    if (!cc) {
      if (!mcuOk) {
        symptoms.push({ id: 'mcu-unpowered', volts: Math.min(onSol.mcu.volts, offSol.mcu.volts) })
      } else if (!leds.length) {
        symptoms.push({ id: 'led-missing' })
      } else if (!goodLed) {
        for (const led of leds) {
          if (burnedIds.has(led.id)) continue
          const onAmps = onSol.parts[led.id]?.amps ?? 0
          const offAmps = offSol.parts[led.id]?.amps ?? 0
          if (onAmps < 0.001 - EPS) {
            symptoms.push({ id: 'led-dark', partId: led.id, milliamps: onAmps * 1000 })
          } else if (onAmps < 0.002 - EPS) {
            symptoms.push({ id: 'led-dim', partId: led.id, milliamps: onAmps * 1000 })
          } else if (onAmps > 0.02 + EPS) {
            symptoms.push({ id: 'led-too-bright', partId: led.id, milliamps: onAmps * 1000 })
          } else if (offAmps >= 0.001 - EPS) {
            symptoms.push({ id: 'led-stays-on', partId: led.id, milliamps: offAmps * 1000 })
          }
        }
      }
    }

    const passed = !cc && mcuOk && goodLed && died.length === 0
    return { passed, symptoms }
  },
}

const WHEELS_CIRCUIT: CircuitSpec = {
  id: 'wheels',
  slot: 'wheels',
  name: { en: 'Drive the wheels', vi: 'Chạy động cơ bánh xe' },
  goal: {
    en: 'D3 high and D4 low turns the motor forwards; D3 low and D4 high turns it backwards; no pin exceeds 12 mA.',
    vi: 'D3 cao, D4 thấp thì motor quay tới; đảo lại thì quay lui; không chân MCU nào vượt quá 12 mA.',
  },
  lesson: {
    en: 'A motor draws far more current than a logic pin can survive: use the motor driver, and tie its GND to the common ground.',
    vi: 'Motor ăn dòng vượt xa mức chịu đựng của chân logic: phải chạy qua driver và nối chân GND của driver vào mass chung.',
  },
  hints: [
    {
      en: 'Put the motor driver across the centre channel between rows e and f, and check both its VM and GND pins.',
      vi: 'Cắm IC motor driver bắc ngang rãnh giữa hàng e và hàng f, rồi kiểm tra kỹ hai chân VM và GND của nó.',
    },
    {
      en: 'Probe the driver VM against GND, and check continuity from the driver GND pin to controller GND with the power off.',
      vi: 'Đo áp VM so với GND của driver, và tắt nguồn đo thông mạch từ chân GND của driver về chân GND của MCU.',
    },
    {
      en: 'Wire D3 to IN1, D4 to IN2, driver GND to -, VM to +, OUT1 to motor M1 and OUT2 to motor M2.',
      vi: 'Nối D3 vào IN1, D4 vào IN2, GND của driver về thanh -, VM lên thanh +, OUT1 ra M1 và OUT2 ra M2 của motor.',
    },
  ],
  pinMap: [
    { pin: 'mcu.D3', role: { en: 'Driver input IN1', vi: 'Ngõ vào driver IN1' } },
    { pin: 'mcu.D4', role: { en: 'Driver input IN2', vi: 'Ngõ vào driver IN2' } },
  ],
  program: [
    { id: 'forward', label: { en: 'D3 high, D4 low', vi: 'D3 cao, D4 thấp' }, pins: { 'mcu.D3': 'high', 'mcu.D4': 'low' } },
    { id: 'reverse', label: { en: 'D3 low, D4 high', vi: 'D3 thấp, D4 cao' }, pins: { 'mcu.D3': 'low', 'mcu.D4': 'high' } },
  ],
  check(bench, steps, died) {
    const symptoms: Symptom[] = []
    const fwdSol = steps[0]?.solution
    const revSol = steps[1]?.solution
    if (!fwdSol || !revSol) return { passed: false, symptoms }

    const cc = fwdSol.supply.mode === 'cc' || revSol.supply.mode === 'cc'
    const mcuOk = fwdSol.mcu.running && revSol.mcu.running
    let pinOverSpec = false
    for (const sol of [fwdSol, revSol]) {
      for (const pin of GPIO_PINS) {
        if (Math.abs(sol.mcu.pinAmps[pin]) > PIN_SPEC_AMPS + EPS) pinOverSpec = true
      }
    }

    const fwdOk = fwdSol.motor.amps >= MOTOR_TURN_AMPS - EPS
    const revOk = revSol.motor.amps <= -MOTOR_TURN_AMPS + EPS

    if (!cc) {
      if (!mcuOk) {
        symptoms.push({ id: 'mcu-unpowered', volts: Math.min(fwdSol.mcu.volts, revSol.mcu.volts) })
      } else {
        for (const part of bench.parts) {
          if (part.kind !== 'driver') continue
          const reading = fwdSol.parts[part.id]
          if (reading && !reading.powered) {
            symptoms.push({
              id: 'driver-unpowered',
              partId: part.id,
              volts: reading.volts,
              gndVolts: fwdSol.volts[part.legs.GND],
            })
          }
        }
        if (fwdSol.motor.amps <= -MOTOR_TURN_AMPS + EPS && revSol.motor.amps >= MOTOR_TURN_AMPS - EPS) {
          symptoms.push({ id: 'motor-reversed', milliamps: fwdSol.motor.amps * 1000 })
        } else if (!fwdOk && !revOk) {
          symptoms.push({ id: 'motor-stalled', milliamps: fwdSol.motor.amps * 1000 })
        } else if (!fwdOk) {
          symptoms.push({ id: 'motor-one-way', direction: 'forward', milliamps: fwdSol.motor.amps * 1000 })
        } else if (!revOk) {
          symptoms.push({ id: 'motor-one-way', direction: 'reverse', milliamps: revSol.motor.amps * 1000 })
        }
      }
    }

    const passed = !cc && mcuOk && !pinOverSpec && fwdOk && revOk && died.length === 0
    return { passed, symptoms }
  },
}

const ARMS_CIRCUIT: CircuitSpec = {
  id: 'arms',
  slot: 'arms',
  name: { en: 'Move the arms', vi: 'Điều khiển cánh tay servo' },
  goal: {
    en: 'D5 drives the arm servo and the controller stays up through the starting surge.',
    vi: 'D5 kích servo chạy mà mạch điều khiển không bị sụt áp reset lúc servo khởi động.',
  },
  lesson: {
    en: 'A servo pulls a brief 0.65 A surge when it starts, sagging the rail across the supply leads unless a bulk capacitor buffers it.',
    vi: 'Lúc mới chạy servo giật dòng 0.65 A làm sụt áp trên dây nguồn; cần tụ lọc lớn mắc đúng chiều ngang thanh nguồn để gánh xung.',
  },
  hints: [
    {
      en: 'Look at the supply rails feeding the servo: what holds the voltage steady during its starting surge?',
      vi: 'Nhìn vào thanh nguồn đang nuôi servo: có gì giữ áp khỏi sụt lúc servo giật dòng khởi động chưa?',
    },
    {
      en: 'Probe between 5V and GND on the servo and between SIG and GND on the servo; check if the controller resets below 4.35 V.',
      vi: 'Đo áp giữa chân 5V với GND và giữa SIG với GND trên servo; xem mạch điều khiển có tụt dưới 4.35 V không.',
    },
    {
      en: 'Wire servo 5V to +, servo GND to -, servo SIG to D5, and place the 470 uF capacitor across + and - with + on the + rail.',
      vi: 'Nối chân 5V của servo lên +, GND của servo về -, SIG của servo vào D5, rồi cắm tụ 470 uF ngang thanh + và - đúng cực (+ vào thanh +).',
    },
  ],
  pinMap: [
    { pin: 'mcu.D5', role: { en: 'Arm servo signal (SIG)', vi: 'Tín hiệu servo cánh tay (SIG)' } },
  ],
  program: [
    { id: 'servo-idle', label: { en: 'D5 low', vi: 'D5 mức thấp' }, pins: { 'mcu.D5': 'low' } },
    { id: 'servo-move', label: { en: 'D5 high', vi: 'D5 mức cao' }, pins: { 'mcu.D5': 'high' } },
  ],
  check(_bench, steps, died) {
    const symptoms: Symptom[] = []
    const idleStep = steps[0]
    const moveStep = steps[1]
    if (!idleStep || !moveStep) return { passed: false, symptoms }

    const idleSol = idleStep.solution
    const moveSol = moveStep.solution
    const surgeSol = moveStep.surge

    const cc = idleSol.supply.mode === 'cc'
      || moveSol.supply.mode === 'cc'
      || surgeSol?.supply.mode === 'cc'
    const mcuOk = idleSol.mcu.running && moveSol.mcu.running
    const idleOff = !idleSol.servo.active
    const moveOn = moveSol.servo.active
    const surgeOk = surgeSol !== undefined
      && surgeSol.mcu.running
      && !surgeSol.mcu.brownout
      && surgeSol.supply.mode === 'cv'

    if (!cc) {
      if (!mcuOk) {
        symptoms.push({ id: 'mcu-unpowered', volts: Math.min(idleSol.mcu.volts, moveSol.mcu.volts) })
      } else if (!idleOff) {
        symptoms.push({ id: 'servo-stays-on', sigVolts: idleSol.servo.sigVolts })
      } else if (!moveOn) {
        if (moveSol.servo.volts < 4.5 - EPS) {
          symptoms.push({ id: 'servo-unpowered', volts: moveSol.servo.volts })
        } else {
          symptoms.push({ id: 'servo-no-signal', sigVolts: moveSol.servo.sigVolts })
        }
      }
    }

    const passed = !cc && mcuOk && idleOff && moveOn && surgeOk && died.length === 0
    return { passed, symptoms }
  },
}

const SENSE_CIRCUIT: CircuitSpec = {
  id: 'sense',
  slot: 'body',
  name: { en: 'Wire the distance sensor', vi: 'Đọc cảm biến khoảng cách' },
  goal: {
    en: 'D6 triggers the sensor and D7 safely reads an echo between 2.0 V and 3.6 V.',
    vi: 'D6 kích cảm biến và D7 đọc tín hiệu echo an toàn trong khoảng 2.0 V đến 3.6 V.',
  },
  lesson: {
    en: 'A 5 V echo straight into a 3.3 V input kills the pin: step it down with a resistor divider such as 1 kohm over 2 kohm.',
    vi: 'Đưa thẳng echo 5 V vào chân 3.3 V sẽ chết chân MCU: phải hạ áp bằng cầu phân áp như 1 kΩ trên, 2 kΩ dưới.',
  },
  hints: [
    {
      en: 'Check the voltage levels between the 5 V sensor echo and the 3.3 V controller input D7.',
      vi: 'Để ý mức áp giữa chân ECHO 5 V của cảm biến và chân ngõ vào D7 chỉ chịu tối đa 3.6 V của MCU.',
    },
    {
      en: 'Probe VCC against GND on the sensor, then probe the midpoint of your divider against GND while D6 is high.',
      vi: 'Đo áp giữa chân VCC với GND trên cảm biến, rồi đo điểm giữa cầu phân áp so với GND khi D6 ở mức cao.',
    },
    {
      en: 'Power sensor VCC from 5 V and sensor GND from -, wire D6 to TRIG, and divide ECHO through 1 kohm to D7 with 2 kohm from D7 to GND.',
      vi: 'Cấp 5 V cho chân VCC và mass cho GND của cảm biến, nối D6 vào TRIG, rồi mắc 1 kΩ từ ECHO sang D7 và 2 kΩ từ D7 về GND.',
    },
  ],
  pinMap: [
    { pin: 'mcu.D6', role: { en: 'Sensor trigger (TRIG)', vi: 'Chân kích cảm biến (TRIG)' } },
    { pin: 'mcu.D7', role: { en: 'Sensor echo input (3.3 V max 3.6 V)', vi: 'Ngõ vào echo (3.3 V, tối đa 3.6 V)' } },
  ],
  program: [
    { id: 'sensor-idle', label: { en: 'D6 low', vi: 'D6 mức thấp' }, pins: { 'mcu.D6': 'low', 'mcu.D7': 'in' } },
    { id: 'sensor-ping', label: { en: 'D6 high', vi: 'D6 mức cao' }, pins: { 'mcu.D6': 'high', 'mcu.D7': 'in' } },
  ],
  check(bench, steps, died) {
    const symptoms: Symptom[] = []
    const idleSol = steps[0]?.solution
    const pingSol = steps[1]?.solution
    if (!idleSol || !pingSol) return { passed: false, symptoms }

    const cc = idleSol.supply.mode === 'cc' || pingSol.supply.mode === 'cc'
    const mcuOk = idleSol.mcu.running && pingSol.mcu.running
    const sensorIdleOk = idleSol.sensor.powered && !idleSol.sensor.triggered
    const sensorPingOk = pingSol.sensor.powered && pingSol.sensor.triggered
    const d7Idle = idleSol.mcu.pinVolts['mcu.D7']
    const d7Ping = pingSol.mcu.pinVolts['mcu.D7']
    const d7IdleOk = d7Idle < 0.8 + EPS
    const d7PingOk = d7Ping >= 2.0 - EPS && d7Ping <= 3.6 + EPS
    const d7Dead = bench.dead.some(d => d.kind === 'pin' && d.pin === 'mcu.D7')
      || died.some(d => d.kind === 'pin' && d.pin === 'mcu.D7')

    if (!cc) {
      if (!mcuOk) {
        symptoms.push({ id: 'mcu-unpowered', volts: Math.min(idleSol.mcu.volts, pingSol.mcu.volts) })
      } else if (!pingSol.sensor.powered) {
        symptoms.push({ id: 'sensor-unpowered', volts: pingSol.sensor.volts })
      } else if (!pingSol.sensor.triggered) {
        symptoms.push({ id: 'sensor-no-trigger', trigVolts: pingSol.sensor.trigVolts })
      } else if (!d7IdleOk) {
        symptoms.push({ id: 'echo-stays-high', volts: d7Idle })
      } else if (!d7Dead && !d7PingOk) {
        if (d7Ping < 2.0 - EPS) symptoms.push({ id: 'echo-low', volts: d7Ping })
        else symptoms.push({ id: 'echo-high', volts: d7Ping })
      }
    }

    const passed = !cc
      && mcuOk
      && sensorIdleOk
      && sensorPingOk
      && d7IdleOk
      && d7PingOk
      && !d7Dead
      && died.length === 0
    return { passed, symptoms }
  },
}

export const CIRCUITS: readonly CircuitSpec[] = [
  POWER_CIRCUIT,
  EYES_CIRCUIT,
  WHEELS_CIRCUIT,
  ARMS_CIRCUIT,
  SENSE_CIRCUIT,
]

export function findCircuit(id: unknown): CircuitSpec | null {
  return CIRCUITS.find(circuit => circuit.id === id) ?? null
}

export function getCircuit(id: CircuitId): CircuitSpec {
  const found = findCircuit(id)
  if (!found) throw new Error(`Unknown circuit: ${String(id)}`)
  return found
}

/** Turns a structured symptom into a plain bench observation followed by what it means in English or Vietnamese. */
export function describeSymptom(symptom: Symptom, lang: Lang): string {
  const en = lang === 'en'
  switch (symptom.id) {
    case 'supply-cc':
      return en
        ? `The supply drops to ${symptom.volts.toFixed(1)} V at ${symptom.amps.toFixed(2)} A and its CC lamp is on. Too much current is rushing out: are + and - touching directly?`
        : `Nguồn tụt xuống ${symptom.volts.toFixed(1)} V ở ${symptom.amps.toFixed(2)} A, đèn CC đang sáng. Dòng chạy quá lớn: có chỗ nào nối thẳng + sang - không?`
    case 'mcu-unpowered':
      return en
        ? `The controller reads ${symptom.volts.toFixed(1)} V and does not start (needs 4.5 V). The brain is not getting enough power: are its 5V and GND wired to the rails?`
        : `Mạch điều khiển chỉ có ${symptom.volts.toFixed(1)} V nên chưa chạy (cần ít nhất 4.5 V). Não chưa nhận đủ điện: chân 5V và GND đã nối ra thanh nguồn chưa?`
    case 'mcu-brownout':
      return en
        ? `The rail sags to ${symptom.volts.toFixed(2)} V as the servo starts and the controller resets (brownout below 4.35 V). The arm pulls a sudden gulp of power: is a 470 uF capacitor holding the rail steady?`
        : `Nguồn sụt xuống ${symptom.volts.toFixed(2)} V lúc servo khởi động nên mạch điều khiển bị reset (tụt dưới 4.35 V). Tay robot giật dòng quá mạnh: đã có tụ 470 uF giữ áp trên thanh nguồn chưa?`
    case 'rail-unpowered':
      return en
        ? `The ${symptom.rail} rail reads ${symptom.volts.toFixed(1)} V. No power reaches it yet: are the top and bottom rails joined?`
        : `Thanh nguồn ${symptom.rail === 'top' ? 'trên' : 'dưới'} đo được ${symptom.volts.toFixed(1)} V. Điện chưa tới hàng này: hai thanh nguồn trên và dưới đã nối cầu với nhau chưa?`
    case 'rail-reversed':
      return en
        ? `The ${symptom.rail} rail reads ${symptom.volts.toFixed(1)} V (polarity is reversed). Plus and minus are swapped here: did the red and black wires trade places?`
        : `Thanh nguồn ${symptom.rail === 'top' ? 'trên' : 'dưới'} đo được ${symptom.volts.toFixed(1)} V (đang bị đảo cực). Hai cực + và - bị ngược nhau ở đây: dây đỏ và dây đen có bị nối chéo không?`
    case 'pin-overload':
      return en
        ? `Pin ${shortPin(symptom.pin)} carries ${symptom.milliamps.toFixed(1)} mA (over its 12 mA rating). That pin is working too hard: does it need a resistor or the motor driver in between?`
        : `Chân ${shortPin(symptom.pin)} đang gánh ${symptom.milliamps.toFixed(1)} mA (quá mức khuyến nghị 12 mA). Chân này đang gồng quá sức: có cần thêm điện trở hay chạy qua driver không?`
    case 'pin-dead':
      if (symptom.reason === 'overcurrent') {
        return en
          ? `Pin ${shortPin(symptom.pin)} failed at ${symptom.value.toFixed(1)} mA (over 40 mA). Too much current went through this pin: swap it, then protect it with a resistor or the motor driver.`
          : `Chân ${shortPin(symptom.pin)} bị cháy ở ${symptom.value.toFixed(1)} mA (vượt quá 40 mA). Dòng quá lớn làm hỏng chân này: thay mới rồi thêm điện trở hoặc driver bảo vệ nhé.`
      }
      return en
        ? `Pin ${shortPin(symptom.pin)} failed at ${symptom.value.toFixed(1)} V (over 3.6 V). A 5 V signal is too high for a 3.3 V pin: swap it, then step the voltage down with two resistors.`
        : `Chân ${shortPin(symptom.pin)} bị hỏng ở ${symptom.value.toFixed(1)} V (vượt quá 3.6 V). Tín hiệu 5 V quá cao so với chân 3.3 V: thay mới rồi hạ áp bằng hai điện trở nhé.`
    case 'pin-already-dead':
      return en
        ? `Pin ${shortPin(symptom.pin)} is dead and needs replacing. It cannot send or read signals until you swap it.`
        : `Chân ${shortPin(symptom.pin)} đã hỏng từ trước, cần thay mới. Nó sẽ không phát hay đọc tín hiệu được cho tới khi bạn bấm thay.`
    case 'led-missing':
      return en
        ? 'There is no LED on the breadboard. Place a red LED on the board so the brain has eyes to switch on.'
        : 'Chưa có LED nào trên breadboard. Hãy cắm một con LED đỏ lên bảng để mạch não có đèn mắt mà bật.'
    case 'led-dark':
      return en
        ? `The LED is dark, ${symptom.milliamps.toFixed(1)} mA. No electricity gets through it: is it the wrong way round, or is the path open?`
        : `LED tối, dòng qua nó là ${symptom.milliamps.toFixed(1)} mA. Không có điện chạy qua: có phải LED bị cắm ngược chiều hay mạch còn hở không?`
    case 'led-dim':
      return en
        ? `The LED is very dim at ${symptom.milliamps.toFixed(1)} mA (needs 2 to 20 mA). Almost no current gets through: is the resistor value too large?`
        : `LED sáng yếu, chỉ được ${symptom.milliamps.toFixed(1)} mA (cần 2 đến 20 mA). Dòng qua nó quá nhỏ: có phải bạn đang dùng điện trở lớn quá không?`
    case 'led-too-bright':
      return en
        ? `The LED draws ${symptom.milliamps.toFixed(1)} mA (over the 20 mA target). Too much current is pushing through it: does it need a larger resistor?`
        : `LED ăn dòng ${symptom.milliamps.toFixed(1)} mA (vượt quá mức 20 mA). Dòng chạy qua nó hơi mạnh: có cần điện trở lớn hơn để hãm bớt không?`
    case 'led-stays-on':
      return en
        ? `The LED stays lit at ${symptom.milliamps.toFixed(1)} mA even when D2 is low. The brain cannot switch it off: is it wired to the 5 V rail instead of D2?`
        : `LED vẫn sáng ở ${symptom.milliamps.toFixed(1)} mA dù D2 đã xuống mức thấp. Não không tắt được đèn: có phải nó nối vào thanh 5 V thay vì chân D2 không?`
    case 'led-burnt':
      return en
        ? `The LED burnt out at ${symptom.milliamps.toFixed(1)} mA (over 30 mA). Without a resistor to hold the current back, it overheated and broke.`
        : `LED bị cháy ở ${symptom.milliamps.toFixed(1)} mA (vượt quá 30 mA). Không có điện trở hãm dòng nên nó quá tải và cháy luôn.`
    case 'part-already-dead':
      return symptom.kind === 'led'
        ? (en
            ? 'A burnt LED is still on the board; swap it for a fresh one. Electricity cannot pass through a burnt LED.'
            : 'LED bị cháy vẫn còn trên breadboard, thay con mới đi nhé. LED đã cháy không cho điện đi qua nữa.')
        : (en
            ? 'A vented capacitor is still shorting the board; swap it for a fresh one. A popped capacitor ties + straight to -.'
            : 'Tụ bị phồng chập vẫn còn trên breadboard, thay con mới đi nhé. Tụ đã hỏng đang nối thẳng + với -.')
    case 'cap-vented':
      return en
        ? `The 470 uF capacitor saw ${symptom.volts.toFixed(1)} V backwards, vented, and shorted. Polarised capacitors need their + leg on the red + side.`
        : `Tụ 470 uF chịu ${symptom.volts.toFixed(1)} V ngược cực nên bị xì và chập thẳng. Tụ có cực cần cắm đúng chân + vào phía hàng đỏ.`
    case 'driver-unpowered':
      return en
        ? `The motor driver sees ${symptom.volts.toFixed(1)} V across VM and GND (GND sits at ${symptom.gndVolts.toFixed(1)} V) and stays off. It needs 5 V on VM and a solid path from GND to the blue - line.`
        : `Motor driver đo được ${symptom.volts.toFixed(1)} V giữa VM và GND (chân GND đang ở ${symptom.gndVolts.toFixed(1)} V) nên không chạy. Nó cần 5 V ở VM và chân GND nối về hàng - xanh.`
    case 'motor-stalled':
      return en
        ? `The motor does not turn, ${Math.abs(symptom.milliamps).toFixed(1)} mA. No power reaches the wheels: are the driver inputs, outputs, VM and GND all connected?`
        : `Motor đứng yên, dòng là ${Math.abs(symptom.milliamps).toFixed(1)} mA. Điện chưa tới bánh xe: các chân vào, ra, VM và GND của driver đã nối đủ chưa?`
    case 'motor-reversed':
      return en
        ? `The motor turns the wrong way (${symptom.milliamps.toFixed(1)} mA when told to go forwards). Forwards and backwards are swapped: try trading the two motor wires or the two driver inputs.`
        : `Motor quay ngược chiều (${symptom.milliamps.toFixed(1)} mA khi lệnh quay tới). Hai chiều tới lui bị đảo: thử đổi chỗ hai dây motor hoặc hai ngõ vào driver xem sao.`
    case 'motor-one-way':
      return en
        ? `The motor does not turn in ${symptom.direction} (${Math.abs(symptom.milliamps).toFixed(1)} mA). Only one side is switching: are both D3 and D4 reaching the driver?`
        : `Motor không quay chiều ${symptom.direction === 'forward' ? 'tới' : 'lui'} (${Math.abs(symptom.milliamps).toFixed(1)} mA). Chỉ có một chiều chạy được: cả hai chân D3 và D4 đã tới driver chưa?`
    case 'servo-unpowered':
      return en
        ? `The servo sees ${symptom.volts.toFixed(1)} V across 5V and GND (needs 4.5 V) and stays still. The arm has no power: are its 5V and GND wired to the rails?`
        : `Servo chỉ có ${symptom.volts.toFixed(1)} V giữa 5V và GND (cần 4.5 V) nên đứng yên. Cánh tay chưa có điện: dây 5V và GND đã nối ra thanh nguồn chưa?`
    case 'servo-no-signal':
      return en
        ? `The servo signal reads ${symptom.sigVolts.toFixed(1)} V against its GND (needs over 2.0 V). The arm is not hearing the brain: is SIG wired to D5?`
        : `Tín hiệu SIG của servo chỉ được ${symptom.sigVolts.toFixed(1)} V so với GND của nó (cần trên 2.0 V). Tay chưa nhận lệnh từ não: chân SIG đã nối với D5 chưa?`
    case 'servo-stays-on':
      return en
        ? `The servo is already driven (${symptom.sigVolts.toFixed(1)} V on SIG) while D5 is low. The arm stays raised all the time: is SIG tied to a rail instead of D5?`
        : `Servo đã chạy (${symptom.sigVolts.toFixed(1)} V ở SIG) ngay cả khi D5 đang ở mức thấp. Tay lúc nào cũng giơ lên: có phải SIG nối nhầm vào thanh nguồn thay vì D5 không?`
    case 'sensor-unpowered':
      return en
        ? `The distance sensor sees ${symptom.volts.toFixed(1)} V across VCC and GND (needs 4.5 V). The sensor is off: are VCC and GND wired to the + and - rails?`
        : `Cảm biến khoảng cách chỉ có ${symptom.volts.toFixed(1)} V giữa VCC và GND (cần 4.5 V). Cảm biến chưa có điện: chân VCC và GND đã nối vào thanh + và - chưa?`
    case 'sensor-no-trigger':
      return en
        ? `The sensor TRIG reads ${symptom.trigVolts.toFixed(1)} V against its GND (needs over 2.0 V). Nothing tells it to measure: is TRIG wired to D6?`
        : `Chân TRIG của cảm biến chỉ có ${symptom.trigVolts.toFixed(1)} V so với GND của nó (cần trên 2.0 V). Chưa có lệnh kích đo: chân TRIG đã nối với D6 chưa?`
    case 'echo-low':
      return en
        ? `Pin D7 reads ${symptom.volts.toFixed(2)} V on the echo (needs 2.0 to 3.6 V). The signal is too weak for the brain to hear: are the divider resistors upside down, or is D7 not connected?`
        : `Chân D7 chỉ đọc được ${symptom.volts.toFixed(2)} V từ echo (cần 2.0 đến 3.6 V). Tín hiệu quá yếu để não nhận ra: hai điện trở hạ áp có bị đảo ngược hay D7 chưa nối không?`
    case 'echo-high':
      return en
        ? `Pin D7 reads ${symptom.volts.toFixed(2)} V on the echo (over 3.6 V). The voltage is too high for a 3.3 V pin: step it down further with two resistors.`
        : `Chân D7 đọc tới ${symptom.volts.toFixed(2)} V từ echo (vượt quá 3.6 V). Điện áp quá cao cho chân 3.3 V: cần hạ áp thấp hơn nữa bằng hai điện trở.`
    case 'echo-stays-high':
      return en
        ? `Pin D7 already reads ${symptom.volts.toFixed(2)} V while D6 is low. The brain thinks something is always there: is D7 wired to a power line instead of the divider?`
        : `Chân D7 đã ở mức ${symptom.volts.toFixed(2)} V ngay cả khi D6 đang mức thấp. Não tưởng lúc nào cũng có vật cản: có phải D7 nối nhầm vào đường nguồn thay vì cầu phân áp không?`
  }
}
