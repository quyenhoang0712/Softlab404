import * as T from 'three'

/**
 * The room has nine lamps with a reach of a metre or two, and three.js works out every one of them for every pixel,
 * out of reach or not. This skips a lamp where it adds nothing: the picture is the same to the bit, for less of the GPU.
 * Changes three's shared shader text, so it has to run before the first material compiles.
 */
export function skipLampsOutOfReach() {
  const call = 'RE_Direct( directLight, geometryPosition'
  const [head, point, spot, ...rest] = T.ShaderChunk.lights_fragment_begin.split(call)
  // Another version of three, or done already: leave it as it is.
  if (rest.length !== 1 || head.includes('if ( directLight.visible )')) return
  T.ShaderChunk.lights_fragment_begin = [`${head}if ( directLight.visible ) `, `${point}if ( directLight.visible ) `, spot, ...rest]
    .reduce((text, part) => text + call + part)
}
