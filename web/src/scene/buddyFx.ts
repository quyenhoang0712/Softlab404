import * as T from 'three'

/**
 * What PIP's antics give off, drawn in PIP's parent's frame (metres) rather than PIP's own (drawn
 * units): the Zzz of a nap, and the arcs, sparks and smoke of a shock. Unlit, see-through, no
 * shadows, no clicks, left out of the reconstruction; everything hidden until an antic shows it.
 * Each is a pose for a time, as the rest of PIP is, so it runs on PIP's clock and freezes with it.
 */
export interface BuddyFx {
  object: T.Group
  /** Zzz rising from `head`, `s` seconds into the sleep; null hides them. */
  zzz(head: T.Vector3 | null, s: number): void
  /** Arcs from `from` to each of `to`, flickering (`s` seconds in); null hides them. */
  arcs(from: T.Vector3 | null, to: readonly T.Vector3[], s: number): void
  /** Sparks: each burst flies out from `at`, `s` seconds after it went off (gone after SPARK_LIFE). */
  sparks(bursts: readonly SparkBurst[]): void
  /** Smoke rising from `at`, `s` seconds after it started, thinning out by `fade` (0 … 1); null hides it. */
  smoke(at: T.Vector3 | null, s: number, fade?: number): void
  /** Hides everything. */
  hide(): void
}

export interface SparkBurst {
  at: T.Vector3
  s: number
  /** How many of the sparks, how fast (m/s), and a seed so each burst flies its own way. */
  count: number
  speed: number
  seed: number
}

/** How long a spark flies, seconds. */
export const SPARK_LIFE = 0.55
const SPARKS = 30
const ZEDS = 3
/** Seconds each Z takes to rise and fade. */
const ZED_CYCLE = 2.7
const PUFFS = 6
const ARCS = 3
const ARC_STEPS = 9

function unlit(color: T.ColorRepresentation, opacity = 1, additive = false) {
  const m = new T.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, toneMapped: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
  })
  m.userData.recon = 'skip'
  return m
}

/** A Z, 1 unit tall, in its x-y plane: two bars and the slant between them. */
function zedGeometry() {
  const bar = 0.24
  const top = new T.BoxGeometry(1, bar, bar).translate(0, 0.5 - bar / 2, 0)
  const bottom = new T.BoxGeometry(1, bar, bar).translate(0, -0.5 + bar / 2, 0)
  const slant = new T.BoxGeometry(Math.hypot(1 - bar, 1 - bar) * 0.98, bar, bar).rotateZ(Math.PI / 4)
  const parts = [top, bottom, slant].map(g => g.toNonIndexed())
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0)
  const position = new Float32Array(count * 3)
  let at = 0
  for (const g of parts) {
    position.set(g.attributes.position.array as Float32Array, at)
    at += g.attributes.position.array.length
    g.dispose()
  }
  ;[top, bottom, slant].forEach(g => g.dispose())
  const z = new T.BufferGeometry()
  z.setAttribute('position', new T.BufferAttribute(position, 3))
  return z
}

/** A seeded number in 0 … 1 for (seed, i). */
const hash = (seed: number, i: number) => {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** `viewYaw`: the heading toward the camera, which the Zzz face. */
export function createBuddyFx(viewYaw: number): BuddyFx {
  const object = new T.Group()
  object.name = 'pip-fx'
  object.userData.recon = 'skip'

  const zedMaterials = Array.from({ length: ZEDS }, () => unlit('#f3ead9'))
  const zedShape = zedGeometry()
  const zeds = zedMaterials.map((material, i) => {
    const mesh = new T.Mesh(zedShape, material)
    mesh.name = `pip-zzz-${i}`
    mesh.rotation.y = viewYaw
    return mesh
  })

  const dummy = new T.Object3D()
  const sparkMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), unlit('#fff1a8', 1, true), SPARKS)
  sparkMesh.name = 'pip-sparks'
  sparkMesh.frustumCulled = false

  // Each arc: a chain of thin, bright boxes from one end to the other, jagged afresh every flicker.
  const arcMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), unlit('#c9f6ff', 0.95, true), ARCS * ARC_STEPS)
  arcMesh.name = 'pip-arcs'
  arcMesh.frustumCulled = false

  const puffMaterials = Array.from({ length: PUFFS }, () => unlit('#5f5b57', 0.55))
  const puffShape = new T.IcosahedronGeometry(1, 1)
  const puffs = puffMaterials.map((material, i) => {
    const mesh = new T.Mesh(puffShape, material)
    mesh.name = `pip-smoke-${i}`
    return mesh
  })

  const all: T.Object3D[] = [...zeds, sparkMesh, arcMesh, ...puffs]
  for (const o of all) {
    o.raycast = () => {}
    o.castShadow = o.receiveShadow = false
    o.visible = false
    o.renderOrder = 3
    object.add(o)
  }

  const a = new T.Vector3(), b = new T.Vector3(), mid = new T.Vector3(), along = new T.Vector3()
  const x = new T.Vector3(1, 0, 0)

  /** Places instance `i` of `mesh` as a thin box from `p` to `q`. */
  function beam(mesh: T.InstancedMesh, i: number, p: T.Vector3, q: T.Vector3, thick: number) {
    along.subVectors(q, p)
    const length = along.length()
    mid.addVectors(p, q).multiplyScalar(0.5)
    dummy.position.copy(mid)
    dummy.quaternion.setFromUnitVectors(x, length > 1e-6 ? along.divideScalar(length) : x)
    dummy.scale.set(Math.max(length, 1e-4), thick, thick)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }

  return {
    object,
    zzz(head, s) {
      zeds.forEach((zed, i) => {
        // Each Z in turn: up and off to one side, growing, fading out at the top.
        const since = s - (i * ZED_CYCLE) / ZEDS
        const k = (since % ZED_CYCLE) / ZED_CYCLE
        const on = head !== null && since >= 0
        zed.visible = on
        if (!head || !on) return
        const side = Math.sin(viewYaw + Math.PI / 2), across = Math.cos(viewYaw + Math.PI / 2)
        const drift = 0.05 * k + 0.012 * Math.sin(k * 7 + i)
        zed.position.set(head.x + side * drift, head.y + 0.03 + 0.16 * k, head.z + across * drift)
        zed.scale.setScalar(0.022 + 0.03 * k)
        zed.rotation.z = -0.25 + 0.2 * Math.sin(k * 5 + i)
        zedMaterials[i].opacity = 0.95 * Math.min(1, k / 0.15) * Math.min(1, (1 - k) / 0.35)
      })
    },
    arcs(from, to, s) {
      arcMesh.visible = from !== null && to.length > 0
      if (!from) return
      // A new jag 30 times a second; each arc now and then drops out for a flicker.
      const flick = Math.floor(s * 30)
      for (let arc = 0; arc < ARCS; arc++) {
        const end = to[arc % to.length]
        const live = hash(flick, arc + 7) > 0.18
        for (let i = 0; i < ARC_STEPS; i++) {
          const u0 = i / ARC_STEPS, u1 = (i + 1) / ARC_STEPS
          const jag = (u: number, j: number) => (u <= 0 || u >= 1 ? 0 : 0.03 * Math.sin(Math.PI * u) * (hash(flick * 13 + arc, j) * 2 - 1))
          a.lerpVectors(from, end, u0)
          a.x += jag(u0, i * 3); a.y += jag(u0, i * 3 + 1); a.z += jag(u0, i * 3 + 2)
          b.lerpVectors(from, end, u1)
          b.x += jag(u1, i * 3 + 3); b.y += jag(u1, i * 3 + 4); b.z += jag(u1, i * 3 + 5)
          beam(arcMesh, arc * ARC_STEPS + i, a, b, live ? 0.004 + 0.002 * hash(flick, i) : 0)
        }
      }
      arcMesh.instanceMatrix.needsUpdate = true
    },
    sparks(bursts) {
      let n = 0
      for (const burst of bursts) {
        if (burst.s < 0 || burst.s > SPARK_LIFE) continue
        for (let i = 0; i < burst.count && n < SPARKS; i++, n++) {
          // Out in every direction, more up than down, under gravity, shrinking as it cools.
          const yaw = hash(burst.seed, i) * Math.PI * 2
          const pitch = -0.3 + hash(burst.seed, i + 50) * 1.6
          const v = burst.speed * (0.45 + 0.55 * hash(burst.seed, i + 100))
          const t = burst.s
          dummy.position.set(
            burst.at.x + Math.cos(yaw) * Math.cos(pitch) * v * t,
            burst.at.y + Math.sin(pitch) * v * t - 4.9 * t * t,
            burst.at.z + Math.sin(yaw) * Math.cos(pitch) * v * t,
          )
          const life = 1 - t / SPARK_LIFE
          dummy.quaternion.identity()
          dummy.scale.setScalar(0.009 * Math.max(0.2, life))
          dummy.updateMatrix()
          sparkMesh.setMatrixAt(n, dummy.matrix)
        }
      }
      sparkMesh.count = n
      sparkMesh.visible = n > 0
      if (n) sparkMesh.instanceMatrix.needsUpdate = true
    },
    smoke(at, s, fade = 0) {
      puffs.forEach((puff, i) => {
        const k = ((s + i * 0.37) % 2.2) / 2.2
        puff.visible = at !== null && s >= i * 0.15 && fade < 1
        if (!at || !puff.visible) return
        puff.position.set(at.x + 0.02 * Math.sin(i * 2.1 + k * 4), at.y + 0.02 + 0.18 * k, at.z + 0.02 * Math.cos(i * 1.7 + k * 3))
        puff.scale.setScalar(0.012 + 0.032 * k)
        puffMaterials[i].opacity = 0.6 * Math.min(1, k / 0.12) * (1 - k) * (1 - fade)
      })
    },
    hide() {
      for (const o of all) o.visible = false
    },
  }
}
