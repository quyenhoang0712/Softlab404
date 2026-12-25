import * as T from 'three'

/** Sparks winding up round a thing as it is mended. */
const SPARKS = 16
const RADIUS = 0.13
const HEIGHT = 0.2

/**
 * The mending effect: a ring of warm light sweeps up a thing while sparks wind round it, then a
 * second ring spreads out on the desk as it stands whole again. `show` poses it for `k` (0 … 1
 * through the mending) at a point; null hides it.
 */
export function createMendFx() {
  const object = new T.Group()
  object.name = 'mend-fx'
  object.userData.recon = 'skip'
  object.visible = false
  const glow = (color: string) => {
    const material = new T.MeshBasicMaterial({
      // Not additive: on the pale desk pad added light washes out.
      color, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    })
    material.userData.recon = 'skip'
    return material
  }
  const add = (geometry: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.Mesh(geometry, material)
    // Never in the way of a click on the thing itself.
    mesh.raycast = () => {}
    mesh.castShadow = mesh.receiveShadow = false
    object.add(mesh)
    return mesh
  }
  const sweepMaterial = glow('#ffa71a'), burstMaterial = glow('#7fd069'), sparkMaterial = glow('#ffc02e')
  const sweep = add(new T.TorusGeometry(RADIUS, 0.006, 6, 40).rotateX(Math.PI / 2), sweepMaterial)
  const burst = add(new T.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2), burstMaterial)
  const sparkGeometry = new T.OctahedronGeometry(0.013)
  const sparks = Array.from({ length: SPARKS }, () => add(sparkGeometry, sparkMaterial))

  return {
    object,
    show(k: number | null, at?: T.Vector3) {
      object.visible = k !== null && k > 0 && k < 1
      if (k === null || !object.visible) return
      if (at) object.position.copy(at)
      const fade = Math.min(1, k * 8, (1 - k) * 5)
      // Up and down once, with the thing inside it.
      sweep.position.y = HEIGHT * Math.sin(Math.PI * k) ** 2
      sweepMaterial.opacity = 0.85 * fade
      sparkMaterial.opacity = fade
      sparks.forEach((spark, i) => {
        const climb = (k * 2 + i / SPARKS) % 1
        const a = i * 2.4 + k * 9
        const r = RADIUS * (1.15 - 0.55 * climb)
        spark.position.set(Math.cos(a) * r, HEIGHT * 1.2 * climb, Math.sin(a) * r)
        spark.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * climb)))
      })
      // Whole again: the last stretch.
      const b = Math.max(0, (k - 0.7) / 0.3)
      burst.visible = b > 0
      burst.position.y = 0.004
      burst.scale.setScalar(Math.max(0.01, 0.08 + 0.16 * b))
      burstMaterial.opacity = 0.9 * (1 - b)
    },
  }
}
