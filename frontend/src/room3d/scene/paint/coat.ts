import * as T from 'three'
import type { PaintFinish } from '../../../shared/robot/robotData'

/** Roughness and metalness of the dry paint. */
const LOOK: Readonly<Record<PaintFinish, readonly [number, number]>> = { satin: [0.46, 0], gloss: [0.16, 0], metallic: [0.3, 0.62] }
/** How thick paint is where it begins to cover, and where nothing shows through any more: 0 … 255. */
export const COVERS = { from: 8, all: 105 } as const

let bare: T.DataTexture | null = null
const nothing = () => {
  if (!bare) {
    bare = new T.DataTexture(new Uint8Array(4), 1, 1)
    bare.needsUpdate = true
  }
  return bare
}

/** The paint on one part: its picture (colour, and thickness as alpha), how wet it is and how it shines. */
export class Coat {
  private map = { value: nothing() as T.Texture }
  private wetness = { value: 0 }
  private look = { value: new T.Vector2(...LOOK.satin) }

  /** Puts the coat on a metal, once: `paintAt` of its geometry says where on the picture each corner is. */
  on(material: T.MeshStandardMaterial) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { coatMap: this.map, coatWet: this.wetness, coatLook: this.look })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 paintAt;\nvarying vec2 vPaintAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintAt = paintAt;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D coatMap;\nuniform float coatWet;\nuniform vec2 coatLook;\nvarying vec2 vPaintAt;')
        .replace('#include <color_fragment>', `#include <color_fragment>
vec4 paint = texture2D(coatMap, vPaintAt);
float coat = smoothstep(${(COVERS.from / 255).toFixed(3)}, ${(COVERS.all / 255).toFixed(3)}, paint.a);
diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb, coat);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(coatLook.x, 0.07, coatWet), coat);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, coatLook.y, coat);')
    }
    material.customProgramCacheKey = () => 'robot-coat'
  }

  paint(map: T.Texture | null, finish: PaintFinish = 'satin') {
    this.map.value = map ?? nothing()
    this.look.value.set(...LOOK[finish])
  }

  /** 1 as it leaves the gun … 0 dry. */
  wet(level: number) { this.wetness.value = level }
}
