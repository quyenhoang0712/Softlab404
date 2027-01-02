import * as T from 'three'
import { MAP } from './charts'

/*
 * A layer of paint as a picture small enough to keep. A canvas would lose the colour where the paint is thin, so colour and
 * thickness lie one under the other, both opaque.
 */

export function texture(picture: Uint8Array<ArrayBuffer>): T.DataTexture {
  const map = new T.DataTexture(picture, MAP, MAP)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function toDataUrl(picture: Uint8Array): string {
  const canvas = document.createElement('canvas')
  canvas.width = MAP
  canvas.height = MAP * 2
  const c = canvas.getContext('2d')!, image = c.createImageData(MAP, MAP * 2), { data } = image, half = MAP * MAP * 4
  const mean = [0, 0, 0]
  let count = 0
  for (let i = 0; i < half; i += 4) {
    if (!picture[i + 3]) continue
    count += 1
    for (let k = 0; k < 3; k++) mean[k] += picture[i + k]
  }
  for (let i = 0; i < half; i += 4) {
    const thick = picture[i + 3]
    // Bare texels take the mean colour: a hard step to black would bleed into the paint beside it.
    for (let k = 0; k < 3; k++) {
      data[i + k] = thick ? picture[i + k] : mean[k] / Math.max(1, count)
      data[half + i + k] = thick
    }
    data[i + 3] = data[half + i + 3] = 255
  }
  c.putImageData(image, 0, 0)
  return canvas.toDataURL('image/jpeg', 0.86)
}

export async function fromDataUrl(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = MAP
  canvas.height = MAP * 2
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(image, 0, 0)
  const { data } = c.getImageData(0, 0, MAP, MAP * 2), half = MAP * MAP * 4, picture = new Uint8Array(half)
  for (let i = 0; i < half; i += 4) {
    for (let k = 0; k < 3; k++) picture[i + k] = data[i + k]
    // What the compression left of nothing is nothing.
    picture[i + 3] = data[half + i] < 5 ? 0 : data[half + i]
  }
  return picture
}
