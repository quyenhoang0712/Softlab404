import * as T from 'three'
import type { CircuitId } from '../../../shared/circuit/circuits'
import { emptyRobotData, type RobotData } from '../../../shared/robot/robotData'
import { ROBOT_PARTS, ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { ASSEMBLY_ORDER, ROBOT_DRAWERS, type AssemblyPart } from '../../lab/robot/workshop'
import { labBenchMat, labBenchSize, labBenchYaw, ROBOT_BENCH_SPOT } from '../architecture'
import { addHitbox } from '../hitbox'
import { roomViewYaw } from '../workstationLayout'
import type { RobotDrawer } from './robotDrawers'
import { ROBOT_DRAWER_TRAVEL } from './robotDrawers'
import { FIT_Y, GRIP_Y, REST_Y, ROBOT_HEIGHT, ROBOT_RADIUS, robotBrainModel, robotPartModel, type RobotPartModel } from './robotModels'

/**
 * The robot workshop: the parts in their four drawers, the robot arm that puts the chosen ones together on the cutting
 * mat, and the robot that stands there afterwards. What is chosen and what is built comes from the robot's record
 * (shared/robot); this only shows it. Everything on the bench is in the bench's own frame, like labGear's.
 */

/** The bench's robot arm, as the workshop uses it: where it stands, and its gripper put anywhere it reaches. */
export interface WorkshopArm {
  /** The axis it turns on, bench-local. */
  pivot: () => { x: number; z: number }
  /** How far from that axis the gripper is when it is `height` over the mat. */
  reach: (height: number) => number
  /** Points it `turn` radians from straight along the bench (toward the room's side is positive), that high; `k` is how much of the way from its idle pose. */
  pose: (turn: number, height: number, k: number) => void
}

const MAT = labBenchSize.height + labBenchMat.thickness
/** It faces the room, as PIP does. */
const YAW = roomViewYaw - labBenchYaw
const DEG = Math.PI / 180
/** Where each part lies ready, as the arm's turn. */
const READY_AT: Readonly<Record<AssemblyPart, number>> = { wheels: 30 * DEG, body: -30 * DEG, arms: 56 * DEG, head: -56 * DEG, brain: -80 * DEG }
/** The gripper's height as it swings across: over everything that stands on the mat by then. */
const HIGH = 0.315

/** Seconds: the tray slides off and the parts come down; then each part; then the robot wakes. */
export const INTRO_S = 1.5
export const PART_S = 1.62
export const WAKE_S = 2.6
export const ASSEMBLY_S = INTRO_S + PART_S * ASSEMBLY_ORDER.length + WAKE_S
/** Within a part's time: over it, down, closed on it, up, across, down with it, open. */
const AT = { over: 0.35, down: 0.55, grip: 0.62, up: 0.85, across: 1.2, fitted: 1.44 } as const
const DRAWER_S = 0.45
const TRAY_S = 0.7
const LIFT_S = 0.22
/** How far a chosen part stands out of its foam. */
const LIFT = 0.034

type ShowStep = 'hop' | 'eyes' | 'wheels' | 'arms' | 'sense'
const SHOW_ORDER = ['eyes', 'wheels', 'arms', 'sense'] as const satisfies readonly CircuitId[]
const SHOW_S: Readonly<Record<ShowStep, number>> = {
  hop: 0.5,
  eyes: 0.56,
  wheels: 0.8,
  arms: 1.2,
  sense: 1.4,
}
/** Distance the robot rolls forwards and back when its wheels circuit is wired, metres. */
const ROLL_M = 0.02

function buildShow(wired: ReadonlySet<CircuitId>): ShowStep[] {
  const steps: ShowStep[] = ['hop']
  for (const id of SHOW_ORDER) if (wired.has(id)) steps.push(id)
  return steps
}

const showDuration = (steps: readonly ShowStep[]) => steps.reduce((sum, step) => sum + SHOW_S[step], 0)

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k) }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** From 0 at `a` to 1 at `b`. */
const along = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
/** Falls and settles: 0 at the top … 1 on the mat, with one small bounce. */
const land = (x: number) => {
  const k = clamp01(x)
  return k < 0.72 ? (k / 0.72) ** 2 : 1 - 0.07 * Math.sin(((k - 0.72) / 0.28) * Math.PI)
}

/** Where the arm is `t` seconds into the work, which part it is at, and whether it holds it. */
export function assemblyPose(t: number): { part: AssemblyPart; index: number; turn: number; height: number; k: number; held: boolean; fitting: number; done: number } {
  const last = ASSEMBLY_ORDER.length - 1
  const work = t - INTRO_S
  const index = Math.min(last, Math.max(0, Math.floor(work / PART_S)))
  const part = ASSEMBLY_ORDER[index]
  const s = work - index * PART_S
  if (work < 0) return { part, index: 0, turn: 0, height: HIGH, k: along(t, INTRO_S - 0.8, INTRO_S), held: false, fitting: 0, done: 0 }
  const over = work - ASSEMBLY_ORDER.length * PART_S
  if (over >= 0) return { part, index: last, turn: 0, height: HIGH, k: 1 - along(over, 0, 0.8), held: false, fitting: 1, done: ASSEMBLY_ORDER.length }
  const grab = REST_Y[part] + GRIP_Y[part], fit = FIT_Y[part] + GRIP_Y[part]
  const turn = READY_AT[part] * (along(s, 0, AT.over) - along(s, AT.up, AT.across))
  const height = s < AT.grip
    ? mix(HIGH, grab, along(s, AT.over, AT.down))
    : s < AT.across ? mix(grab, HIGH, along(s, AT.grip, AT.up)) : s < AT.fitted ? mix(HIGH, fit, along(s, AT.across, AT.fitted - 0.03)) : mix(fit, HIGH, along(s, AT.fitted, PART_S))
  const held = s >= AT.down && s < AT.fitted
  return { part, index, turn, height, k: 1, held, fitting: along(s, AT.across, AT.fitted - 0.03), done: index + (s >= AT.fitted ? 1 : 0) }
}

interface DrawerPart { model: RobotPartModel; slot: RobotSlot; id: string; bed: T.Matrix4; lift: number; hitbox: T.Mesh }

export interface WorkshopStep {
  /** Wants the next frame. */
  busy: boolean
  /** Something that throws a shadow moved. */
  casting: boolean
  /** What the arm is at, while it works. */
  part: AssemblyPart | null
  /** The robot is whole, this once. */
  finished: boolean
}

export function createRobotWorkshop({ drawers, bench, arm, tray }: {
  drawers: Record<RobotSlot, RobotDrawer>
  /** Its group: bench-local. */
  bench: T.Object3D
  arm: WorkshopArm
  /** Slides the parts tray off the spot (0 … 1). */
  tray: (aside: number) => void
}) {
  // The parts in their drawers, turned up to the one who looks in; each with a box of its own to click.
  const turnUp = new T.Matrix4().makeRotationX(-0.62), lieDown = new T.Matrix4().makeRotationX(-Math.PI / 2 + 0.16)
  const parts: DrawerPart[] = ROBOT_SLOTS.flatMap(slot => ROBOT_PARTS[slot].map(({ id }, i) => {
    const model = robotPartModel(slot, id)
    const bed = drawers[slot].beds[i].clone()
    if (slot === 'arms') bed.multiply(new T.Matrix4().setPosition(0, 0.012, -0.04)).multiply(lieDown)
    else bed.multiply(new T.Matrix4().setPosition(0, 0.012, slot === 'wheels' ? 0.005 : 0.03)).multiply(turnUp)
    const box = new T.Box3(new T.Vector3(-0.05, -0.012, -0.16), new T.Vector3(0.05, 0.11, 0.07))
    const hitbox = addHitbox(drawers[slot].group, box, { pad: 0, name: 'robot-part-box' })
    hitbox.applyMatrix4(drawers[slot].beds[i])
    hitbox.userData.robotPart = { slot, id }
    hitbox.visible = false
    return { model, slot, id, bed, lift: 0, hitbox }
  }))
  const brain = robotBrainModel()

  const robot = new T.Group()
  robot.name = 'my-robot'
  robot.userData.interactiveId = 'my-robot'
  robot.userData.movable = true
  robot.visible = false
  robot.add(brain.object)
  const touch = addHitbox(robot, new T.Box3(new T.Vector3(-ROBOT_RADIUS, 0, -0.055), new T.Vector3(ROBOT_RADIUS, ROBOT_HEIGHT, 0.06)), { pad: 0.012 })
  bench.add(robot)

  let data: RobotData = emptyRobotData()
  let wired: ReadonlySet<CircuitId> = new Set()
  let openSlot: RobotSlot | null = null
  const openness: Record<RobotSlot, number> = { head: 0, body: 0, wheels: 0, arms: 0 }
  let aside = 0
  /** Seconds into the work, or -1. */
  let work = -1
  let greet = -1
  let greetFresh = false
  let showSteps: ShowStep[] = []
  let last = -1
  let still = false
  let wasCasting = false
  /** The robot's own four parts, while it has any. */
  let own: Partial<Record<RobotSlot, DrawerPart>> = {}
  /** Where it is put together: right under the gripper, wherever this arm has it. */
  const spot: { x: number; z: number } = { ...ROBOT_BENCH_SPOT }
  const turnY = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), YAW)
  const back = turnY.clone().invert()
  const at = new T.Vector3(), held = new T.Vector3(), fit = new T.Vector3()

  const lights = (level: number) => {
    own.head?.model.light?.(level)
    own.body?.model.light?.(level)
    brain.light?.(level)
  }
  // Until its eyes circuit is wired, the eyes sit at half light.
  const restLights = () => {
    own.head?.model.light?.(wired.has('eyes') ? 1 : 0.5)
    own.body?.model.light?.(1)
    brain.light?.(1)
  }

  /** The gripper's place, bench-local. */
  const gripper = (turn: number, height: number, out: T.Vector3) => {
    const { x, z } = arm.pivot(), r = arm.reach(height)
    return out.set(x - r * Math.cos(turn), MAT + height, z + r * Math.sin(turn))
  }
  /** A bench-local point in the robot's own frame, as it stands. */
  const intoRobot = (point: T.Vector3) => point.sub(robot.position).applyQuaternion(back)

  function toDrawer(part: DrawerPart) {
    part.model.spread?.(0)
    part.model.wave?.(0)
    part.model.roll?.(0)
    part.model.light?.(0)
    drawers[part.slot].group.add(part.model.object)
    part.model.object.visible = openness[part.slot] > 0
    part.lift = 0
    placeInDrawer(part)
  }
  function placeInDrawer(part: DrawerPart) {
    part.bed.decompose(part.model.object.position, part.model.object.quaternion, part.model.object.scale)
    part.model.object.position.y += LIFT * smooth(part.lift)
  }
  parts.forEach(toDrawer)

  function take(ids: Partial<Record<RobotSlot, string>>) {
    for (const slot of ROBOT_SLOTS) {
      const wanted = parts.find(part => part.slot === slot && part.id === ids[slot]), had = own[slot]
      if (had === wanted) continue
      if (had) toDrawer(had)
      own[slot] = wanted
      if (!wanted) continue
      // Out of the foam it is upright again.
      wanted.model.object.quaternion.identity()
      wanted.model.object.scale.setScalar(1)
      robot.add(wanted.model.object)
    }
    if (!ROBOT_SLOTS.some(slot => own[slot])) own = {}
  }

  /** All of it where it belongs, awake, at its place on the bench. */
  function stand() {
    robot.position.set(ROBOT_BENCH_SPOT.x, MAT, ROBOT_BENCH_SPOT.z)
    robot.rotation.set(0, YAW, 0)
    for (const part of [...Object.values(own).map(({ model }) => model), brain]) {
      part.object.position.set(0, FIT_Y[part.part], 0)
      part.object.quaternion.identity()
      part.object.scale.setScalar(1)
      part.object.visible = true
      part.spread?.(1)
      part.wave?.(0)
      part.roll?.(0)
    }
    restLights()
  }

  /** What `t` seconds of work look like. */
  function build(t: number) {
    const pose = assemblyPose(t)
    arm.pose(pose.turn, pose.height, pose.k)
    const wake = t - (INTRO_S + PART_S * ASSEMBLY_ORDER.length)
    robot.position.set(spot.x, MAT, spot.z)
    robot.quaternion.copy(turnY)
    ASSEMBLY_ORDER.forEach((name, i) => {
      const model = name === 'brain' ? brain : own[name]!.model
      const { object } = model
      const down = (t - 0.35 - i * 0.13) / 0.5
      object.visible = down > 0
      fit.set(0, FIT_Y[name], 0)
      if (i < pose.done) {
        object.position.copy(fit)
        model.spread?.(1)
        return
      }
      if (i === pose.index && pose.held) {
        gripper(pose.turn, pose.height, held)
        held.y -= GRIP_Y[name]
        object.position.copy(intoRobot(held).lerp(fit, pose.fitting))
        model.spread?.(pose.fitting)
        return
      }
      gripper(READY_AT[name], REST_Y[name] + GRIP_Y[name], at)
      at.y += 0.24 * (1 - land(down)) - GRIP_Y[name]
      object.position.copy(intoRobot(at))
      object.scale.setScalar(Math.max(0.01, smooth(down * 4)))
    })
    if (wake < 0) {
      lights(0)
      return
    }
    // The brain is in: the eyes flicker, then hold; it looks about, rolls to its place and waves.
    const flicker = wake < 0.25 ? 0 : wake < 0.9 ? (Math.sin(wake * 47) > -0.1 ? 0.35 + wake * 0.5 : 0.05) : 1
    lights(flicker)
    const head = own.head!.model.object
    head.rotation.y = 0.5 * Math.sin(Math.PI * 2 * along(wake, 0.7, 1.5)) * (wake < 1.5 ? 1 : 0)
    brain.object.quaternion.copy(head.quaternion)
    const roll = along(wake, 1.05, 1.6)
    robot.position.x = mix(spot.x, ROBOT_BENCH_SPOT.x, roll)
    robot.position.z = mix(spot.z, ROBOT_BENCH_SPOT.z, roll)
    wakeHello(clamp01((wake - 1.5) / (WAKE_S - 1.5)))
  }

  /** One small hop, and a wave of the right hand at the end of assembly: 0 … 1. */
  function wakeHello(k: number) {
    robot.position.y = MAT + 0.018 * Math.max(0, Math.sin(clamp01(k / 0.3) * Math.PI))
    const up = smooth(clamp01((k - 0.15) / 0.25)) * (1 - smooth(clamp01((k - 0.8) / 0.2)))
    own.arms?.model.wave?.(up * (1 + 0.09 * Math.sin(k * 30)))
  }

  /** Plays the active beat of the wired show at `elapsed` seconds, holding every other part still at rest. */
  function playShow(steps: readonly ShowStep[], elapsed: number) {
    robot.position.set(ROBOT_BENCH_SPOT.x, MAT, ROBOT_BENCH_SPOT.z)
    own.wheels?.model.roll?.(0)
    own.arms?.model.wave?.(0)
    if (own.head) own.head.model.object.rotation.y = 0
    brain.object.quaternion.identity()
    restLights()

    let left = elapsed
    for (const step of steps) {
      const span = SHOW_S[step]
      if (left >= span) {
        left -= span
        continue
      }
      const k = clamp01(left / span)
      if (step === 'hop') {
        robot.position.y = MAT + 0.018 * Math.sin(k * Math.PI)
      } else if (step === 'eyes') {
        const blink = (from: number, to: number) => (k > from && k < to ? Math.sin(((k - from) / (to - from)) * Math.PI) ** 2 : 0)
        const close = Math.max(blink(0.06, 0.44), blink(0.56, 0.94))
        own.head?.model.light?.(1 - 0.95 * close)
      } else if (step === 'wheels') {
        const dist = ROLL_M * (k < 0.5 ? smooth(k / 0.5) : 1 - smooth((k - 0.5) / 0.5))
        robot.position.x = ROBOT_BENCH_SPOT.x + Math.sin(YAW) * dist
        robot.position.z = ROBOT_BENCH_SPOT.z + Math.cos(YAW) * dist
        own.wheels?.model.roll?.(dist)
      } else if (step === 'arms') {
        const up = smooth(k / 0.22) * (1 - smooth((k - 0.78) / 0.22))
        own.arms?.model.wave?.(up * (1 + 0.09 * Math.sin(k * 24)))
      } else if (step === 'sense') {
        const yaw = k < 0.2
          ? 0.48 * smooth(k / 0.2)
          : k < 0.36
            ? 0.48
            : k < 0.64
              ? mix(0.48, -0.48, smooth((k - 0.36) / 0.28))
              : k < 0.8
                ? -0.48
                : mix(-0.48, 0, smooth((k - 0.8) / 0.2))
        const pulse = (from: number, to: number) => (k > from && k < to ? Math.sin(((k - from) / (to - from)) * Math.PI) ** 2 : 0)
        const beat = Math.max(pulse(0.2, 0.36), pulse(0.64, 0.8))
        if (own.head) {
          own.head.model.object.rotation.y = yaw
          brain.object.quaternion.copy(own.head.model.object.quaternion)
        }
        own.body?.model.light?.(1 + 1.2 * beat)
      }
      return
    }
  }

  function approach(now: number, target: number, dt: number, seconds: number) {
    if (still || seconds <= 0) return target
    const step = dt / seconds
    return Math.abs(target - now) <= step ? target : now + Math.sign(target - now) * step
  }

  return {
    /** The robot, when it stands (for the ones who click it). */
    robot,
    /** Shows what the record says: what is taken from the drawers, and who stands on the bench. */
    show(next: RobotData) {
      data = next
      if (work >= 0) return
      // It stood there already as the room was built: the tray is out of its way.
      if (last < 0) tray(aside = next.robot ? 1 : 0)
      const ids = next.robot ? Object.fromEntries(ROBOT_SLOTS.map(slot => [slot, next.robot!.parts[slot].id])) : {}
      take(ids)
      robot.visible = touch.visible = next.robot !== null
      if (next.robot) stand()
      else {
        greet = -1
        greetFresh = false
      }
    },
    /** Which circuits have passed on the bench: what it shows when looked at, and how bright its eyes stand. */
    setWired(passed: readonly CircuitId[]) {
      wired = new Set(passed)
      if (data.robot && work < 0 && greet < 0) restLights()
    },
    /** Slides that drawer out, and any other in. */
    open(slot: RobotSlot | null) { openSlot = slot },
    /** Has the arm put the chosen parts together. */
    assemble() {
      if (work >= 0 || data.robot || ROBOT_SLOTS.some(slot => !data.chosen[slot])) return false
      take(data.chosen)
      const { x, z } = arm.pivot()
      spot.x = x - arm.reach(0.13)
      spot.z = z
      work = 0
      greet = -1
      greetFresh = false
      robot.visible = true
      touch.visible = false
      return true
    },
    /** Straight to the end of it. */
    hurry() { if (work >= 0) work = ASSEMBLY_S },
    working: () => work >= 0,
    /** It is looked at: it plays one show of what is wired. */
    hello() {
      if (!data.robot || work >= 0 || still) return
      showSteps = buildShow(wired)
      greet = 0
      greetFresh = true
    },
    /** Everything where it is at `nowSec`. After the room's own motion, which puts the arm in its idle pose. */
    step(nowSec: number, calm = false): WorkshopStep {
      const dt = last < 0 ? 0 : Math.min(Math.max(nowSec - last, 0), 0.2)
      last = nowSec
      still = calm
      let busy = false, casting = false
      for (const slot of ROBOT_SLOTS) {
        const target = openSlot === slot ? 1 : 0, before = openness[slot]
        openness[slot] = approach(before, target, dt, DRAWER_S)
        drawers[slot].group.position.x = ROBOT_DRAWER_TRAVEL * smooth(openness[slot])
        if (openness[slot] !== before) busy = casting = true
      }
      for (const part of parts) {
        const open = openness[part.slot] > 0
        const mine = own[part.slot] === part
        part.hitbox.visible = openness[part.slot] > 0.6 && !mine && !data.robot && work < 0
        if (mine) continue
        // Nothing to draw in a drawer that is shut.
        part.model.object.visible = open
        const before = part.lift
        part.lift = approach(before, data.chosen[part.slot] === part.id ? 1 : 0, open ? dt : 1, LIFT_S)
        if (part.lift === before) continue
        placeInDrawer(part)
        if (open) busy = casting = true
      }
      const trayBefore = aside
      aside = approach(aside, data.robot || work >= 0 ? 1 : 0, dt, TRAY_S)
      if (aside !== trayBefore) {
        tray(smooth(aside))
        busy = casting = true
      }

      let finished = false
      const part = work >= 0 ? assemblyPose(work).part : null
      if (work >= 0) {
        work = still ? ASSEMBLY_S : work + dt
        if (work >= ASSEMBLY_S) {
          work = -1
          finished = true
          touch.visible = true
          stand()
        } else build(work)
        busy = casting = true
      } else if (greet >= 0) {
        if (still) {
          greet = -1
          greetFresh = false
          stand()
        } else {
          // Skip the first frame's dt so a long idle gap before hello() does not jump past the hop.
          if (greetFresh) greetFresh = false
          else greet += dt
          const total = showDuration(showSteps)
          if (greet >= total) {
            greet = -1
            stand()
          } else {
            playShow(showSteps, greet)
            busy = casting = true
          }
        }
      }
      // Awake for as long as it stands: the room's reconstruction, as a page opens, dims whatever glows.
      if (data.robot && work < 0 && greet < 0) restLights()
      const baked = casting || wasCasting
      wasCasting = casting
      return { busy, casting: baked, part, finished }
    },
    /** The part a ray hit first, in a drawer that is open. */
    partHit(hits: readonly { object: T.Object3D }[]): { slot: RobotSlot; id: string } | null {
      for (const { object } of hits) {
        const hit = object.userData.robotPart as { slot: RobotSlot; id: string } | undefined
        if (hit) return hit
      }
      return null
    },
    /** For the tests. */
    drawerOf: (slot: RobotSlot) => ({ id: ROBOT_DRAWERS[slot], open: openness[slot], group: drawers[slot].group }),
    partsOf: (slot: RobotSlot) => parts.filter(part => part.slot === slot).map(({ id, model }) => ({ id, object: model.object })),
  }
}

export type RobotWorkshop = ReturnType<typeof createRobotWorkshop>
