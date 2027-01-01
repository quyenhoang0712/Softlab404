import * as T from 'three'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { Feelings } from '../feelings/feelingsModel'
import type { RpsSign } from '../hands/handSigns'
import type { PipRoutine } from '../presence'
import type { PipAnimationId } from '../types'
import { isBuddyMoveId, type BuddyMoveId } from './buddyMoves'
import { createDeskBuddy } from './deskBuddy'
import { buddyHeight } from '../host/scene'

/** How PIP is on the stage; each call to `set` changes only what it names. */
export interface PipStageState {
  /** Staying there, asleep, or away. It does not stroll: there is nowhere to go. */
  routine: Exclude<PipRoutine, 'free'>
  feelings: Feelings | null | undefined
  /** The face of what it is saying; null for how it feels. */
  face: Pip3DEmotionId | null
  reducedMotion: boolean
  /** Its sign in rock-paper-scissors, beside it. */
  sign: RpsSign | null
}

export interface PipStage {
  set(state: Partial<PipStageState>): void
  /**
   * Plays an animation of the 2D PIP's as the 3D one does it; those it has nothing for do nothing.
   * PIP is not told when it speaks here: that would break off the move that goes with the words.
   */
  act(id: PipAnimationId): void
  dispose(): void
}

/** 2D animations by the 3D move nearest to them. The moves both share go by their own name. */
const AS_MOVE: Partial<Record<PipAnimationId, BuddyMoveId>> = {
  happy: 'wiggle',
  dance: 'robot_dance',
  celebration: 'victory',
  angry: 'stomp',
  confused: 'scratch_head',
  head_tilt: 'scratch_head',
  yawn: 'big_stretch',
}
const AS_WAVE = new Set<PipAnimationId>(['greeting'])
const AS_HOP = new Set<PipAnimationId>(['bounce', 'jump', 'surprised'])

/** The move, wave or hop the 3D PIP does for a 2D animation, or null. */
export function stageAct(id: PipAnimationId): BuddyMoveId | 'wave' | 'hop' | null {
  if (isBuddyMoveId(id)) return id
  return AS_MOVE[id] ?? (AS_WAVE.has(id) ? 'wave' : AS_HOP.has(id) ? 'hop' : null)
}

/** How long a move waits for PIP to be free before it is dropped (seconds). */
const ACT_WAIT = 3

function mesh(geometry: T.BufferGeometry, color: string, at: [number, number, number] = [0, 0, 0], turn = 0) {
  const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }))
  m.position.set(...at)
  m.rotation.z = turn
  return m
}

/** A stone, a sheet of paper, a pair of scissors: each about 8 cm, on its own middle. */
function signModel(sign: RpsSign): T.Group {
  const group = new T.Group()
  if (sign === 'rock') {
    const stone = mesh(new T.DodecahedronGeometry(0.036), '#a2978a')
    stone.scale.set(1.12, 0.88, 1)
    group.add(stone)
  } else if (sign === 'paper') {
    group.add(mesh(new T.BoxGeometry(0.06, 0.08, 0.003), '#f4ead6'))
    for (const y of [0.022, 0.008, -0.006, -0.02]) group.add(mesh(new T.BoxGeometry(0.042, 0.003, 0.005), '#b49c7c', [0, y, 0]))
  } else {
    for (const side of [-1, 1]) {
      const half = new T.Group()
      half.add(mesh(new T.BoxGeometry(0.01, 0.05, 0.004), '#d5d2cb', [0, 0.026, side * 0.002]))
      half.add(mesh(new T.TorusGeometry(0.0125, 0.004, 8, 20), '#d08a4e', [0, -0.026, side * 0.002]))
      half.add(mesh(new T.BoxGeometry(0.007, 0.018, 0.004), '#d08a4e', [0, -0.007, side * 0.002]))
      half.rotation.z = side * 0.32
      group.add(half)
    }
  }
  return group
}

function free(root: T.Object3D) {
  root.traverse(o => {
    const { geometry, material } = o as T.Mesh
    geometry?.dispose()
    for (const m of Array.isArray(material) ? material : material ? [material] : []) m.dispose()
  })
}

/** Creates the stage's PIP buddy on its open round floor, sounding like the one in the room. */
export function createStageBuddy() {
  const buddy = createDeskBuddy({
    stops: [{ name: 'home', zone: 'desk', at: [0, 0, 0], yaw: 0 }],
    paths: [],
    surfaceBelow: () => 0,
    viewYaw: 0,
    height: buddyHeight,
    openHome: true,
  })
  buddy.setRoutine('stay')
  return buddy
}

/**
 * The 3D PIP by itself on a small round stage, drawn on `canvas`: the very one from the room, with its
 * moods and moves. Throws where there is no WebGL.
 */
export function createPipStage(canvas: HTMLCanvasElement): PipStage {
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  gl.toneMapping = T.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.04
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

  const scene = new T.Scene()
  scene.add(new T.HemisphereLight('#fff1dc', '#4a3a2b', 1.7))
  const key = new T.DirectionalLight('#ffe2b8', 2.2)
  key.position.set(0.6, 1, 1.1)
  const rim = new T.DirectionalLight('#9db6d8', 0.9)
  rim.position.set(-1, 0.7, -0.6)
  scene.add(key, rim)
  const floor = new T.Mesh(new T.CylinderGeometry(0.17, 0.178, 0.016, 64), new T.MeshStandardMaterial({ color: '#4b3d30', roughness: 0.85 }))
  floor.position.y = -0.0085
  scene.add(floor)

  const buddy = createStageBuddy()
  scene.add(buddy.object, buddy.fx)

  const camera = new T.PerspectiveCamera(26, 1, 0.05, 10)
  camera.position.set(0, 0.19, 0.8)
  camera.lookAt(0, 0.112, 0)

  let still = false
  let sign: { name: RpsSign; model: T.Group; since: number } | null = null
  let waiting: { id: BuddyMoveId; until: number } | null = null
  let frame = 0
  const now = () => performance.now() / 1000

  const draw = () => {
    frame = requestAnimationFrame(draw)
    const t = now()
    if (waiting) {
      if (buddy.perform(waiting.id, t) || t > waiting.until) waiting = null
    }
    buddy.update(t)
    if (sign) {
      const age = t - sign.since
      sign.model.scale.setScalar(still ? 1 : Math.min(1, age / 0.22) * (1 + 0.25 * Math.max(0, Math.sin(Math.min(1, age / 0.4) * Math.PI))))
      sign.model.position.y = 0.15 + (still ? 0 : Math.sin(age * 2.4) * 0.005)
      sign.model.rotation.y = still ? 0 : Math.sin(age * 1.5) * 0.4
    }
    gl.render(scene, camera)
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    gl.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const watcher = new ResizeObserver(resize)
  watcher.observe(canvas)
  resize()
  frame = requestAnimationFrame(draw)

  return {
    set(state) {
      if (state.reducedMotion !== undefined) {
        still = state.reducedMotion
        buddy.setReducedMotion(still)
        if (still) buddy.rest()
      }
      if (state.routine !== undefined) buddy.setRoutine(state.routine)
      if ('feelings' in state) buddy.setFeelings(state.feelings ?? null)
      if (state.face !== undefined) buddy.setEmotion(state.face)
      if (state.sign !== undefined && state.sign !== (sign?.name ?? null)) {
        if (sign) {
          scene.remove(sign.model)
          free(sign.model)
        }
        sign = state.sign && { name: state.sign, model: signModel(state.sign), since: now() }
        if (sign) {
          sign.model.position.set(0.175, 0.15, 0.03)
          scene.add(sign.model)
        }
      }
    },
    act(id) {
      const act = stageAct(id)
      if (!act || still) return
      if (act === 'wave' || act === 'hop') buddy.react(act === 'wave' ? 'hover' : 'click', now(), 0)
      else waiting = { id: act, until: now() + ACT_WAIT }
    },
    dispose() {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      free(scene)
      gl.dispose()
    },
  }
}
