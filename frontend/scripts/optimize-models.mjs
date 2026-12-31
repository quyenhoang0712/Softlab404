#!/usr/bin/env node
// Strips data loadGlbProp/hybridProps throw away (flat base colours, oversized textures,
// unused alpha/TANGENT/TEXCOORD_0), upgrades normals/tangents to 8-bit octahedral meshopt,
// and optionally welds/simplifies over-tessellated meshes while keeping every node, mesh,
// and material name intact.
//
// Uses meshoptimizer (already installed or `npm i --no-save meshoptimizer`) and Playwright's
// Chromium canvas (already in devDependencies) for WebP texture resizing/re-encoding.
//
// Usage:
//   node scripts/optimize-models.mjs [--src <dir>] [--out <dir>] [--only <file>] [--no-simplify]
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { brotliCompressSync, constants as zc } from 'node:zlib'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { chromium } from '@playwright/test'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
MeshoptSimplifier.useExperimentalFeatures = true

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const arg = (flag, fallback) => {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : fallback
}
const SRC_DIR = resolve(ROOT, arg('--src', 'public/models'))
const OUT_DIR = resolve(ROOT, arg('--out', 'public/models'))
const ONLY = arg('--only', '')
const NO_SIMPLIFY = args.includes('--no-simplify')

/**
 * Per-file rules mirroring hybridProps.ts and loadGlbProp.ts.
 * Every file keeps its node, mesh, and material names and glTF asset metadata.
 */
const MODEL_RULES = {
  // CC BY-NC-ND 4.0 (no derivatives): leave untouched.
  'snake_plant_in_pot__game-ready_3d_model.glb': { skip: true },

  // flat: true drops baseColorTexture; opaque: true drops alphaMode=BLEND.
  // specularTexture (316 KB lossless alpha) is resized to 256px (matte roughness=0.86 chair).
  'office_chair_gaming_chair.glb': {
    flat: [/.*/],
    opaque: [/.*/],
    textureOverrides: {
      specular: { maxSize: 256, quality: 0.85, keepAlpha: true },
      metalRough: { maxSize: 512, quality: 0.88 },
      normal: { maxSize: 512, quality: 0.90 },
    },
  },

  // All 4 materials have flat: true (drops 2 baseColor maps); Material.001 normal map is flat
  // (R 124..129, G 127..129, B 251..255) so dropping it also drops unused TANGENT.
  'robot_arm.glb': {
    flat: [/^Material\.00[1-4]\b/],
    dropFlatNormals: true,
    textureOverrides: {
      metalRough: { maxSize: 512, quality: 0.88 },
    },
  },

  // lambert3 has flat: true; lambert2 has opaque: true (strips 10 KB unused alpha chunk).
  'speakers_low_poly.glb': {
    flat: [/lambert3/],
    opaque: [/lambert2/],
    stripAlphaOnOpaque: true,
  },

  // hybridProps.ts sets maxTexture: 512 (all 3 textures were 1024px).
  'keyboard.glb': {
    maxTexture: 512,
    textureQuality: 0.88,
  },

  // repaint() replaces roughnessMap (G) and metalnessMap (B), keeping only aoMap (R).
  'soldering_iron_station.glb': {
    aoOnlyMetalRough: true,
  },

  // 99% unused TEXCOORD_0 + over-tessellated tiny spring coil (8,156 tris).
  'desk_lamp.glb': {
    simplifyMeshes: [
      { match: /^Spring013/, ratio: 0.35, error: 0.005 },
    ],
  },

  // Tiny non-interactive desk mouse: 35,541 tris / 58,604 un-welded vertices.
  'computermouse.glb': {
    weld: true,
    weldNormalTol: 25,
    simplifyMeshes: [
      { match: /.*/, ratio: 0.30, error: 0.002 },
    ],
  },

  // 77% unused TANGENT; over-tessellated tiny hardware (string ends, screws, tuners).
  'electricguitar.glb': {
    weld: true,
    simplifyMeshes: [
      { match: /^(capi_corda|Viti_corde|Tensionatori|passa_corda|Blocco_corde|Tensionatore_ponte|elettrodi_pickup|Bulloni)/, ratio: 0.35, error: 0.002 },
      { match: /^polySurface17_Gomma/, ratio: 0.45, error: 0.002 },
    ],
  },

  // Held up close and exploded: keep geometry crisp, only gentle reduction on ultra-dense
  // wheel brake/tyre meshes (14k + 13k tris per wheel, instanced 4x).
  'porsche_911.glb': {
    simplifyMeshes: [
      { match: /^TireFR\.004_1 car paint\.002_0$/, ratio: 0.40, error: 0.0015 },
      { match: /^TireFR\.004_Tire\.001_0$/, ratio: 0.55, error: 0.0015 },
    ],
  },

  'macbook/source/ASSET.glb': {},
  'mac-studio/source/mac studio2.glb': {},
  // Only 176 KB; octahedral normals subtly shift specular on its flat acrylic lid and raw gain is <3%.
  'turntable.glb': { skip: true },
  'multimeter_-_free.glb': {},
  'office_monitor__workstation_monitor.glb': {},
}

// ---------- glTF binary helpers ----------

const COMP_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const TYPE_COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }

function parseGlb(buf) {
  const magic = buf.readUInt32LE(0)
  if (magic !== 0x46546c67) throw new Error('Not a GLB file')
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binOff = 20 + jsonLen
  const binLen = binOff + 8 <= buf.length ? buf.readUInt32LE(binOff) : 0
  const bin = binLen ? buf.subarray(binOff + 8, binOff + 8 + binLen) : Buffer.alloc(0)
  return { json, bin }
}

function writeGlb(json, bin) {
  const pad4 = (b, fill) => {
    const rem = b.length % 4
    if (!rem) return b
    const out = Buffer.alloc(b.length + (4 - rem), fill)
    b.copy(out)
    return out
  }
  const jBuf = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20)
  const bBuf = pad4(bin, 0x00)
  const total = 12 + 8 + jBuf.length + 8 + bBuf.length
  const out = Buffer.alloc(total)
  out.writeUInt32LE(0x46546c67, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(total, 8)
  out.writeUInt32LE(jBuf.length, 12)
  out.writeUInt32LE(0x4e4f534a, 16)
  jBuf.copy(out, 20)
  const bo = 20 + jBuf.length
  out.writeUInt32LE(bBuf.length, bo)
  out.writeUInt32LE(0x004e4942, bo + 4)
  bBuf.copy(out, bo + 8)
  return out
}

function decodeBufferView(json, bin, bvIdx, cache) {
  if (cache.has(bvIdx)) return cache.get(bvIdx)
  const bv = json.bufferViews[bvIdx]
  const mo = bv.extensions?.EXT_meshopt_compression
  let out
  if (mo) {
    const src = new Uint8Array(bin.buffer, bin.byteOffset + (mo.byteOffset ?? 0), mo.byteLength)
    out = new Uint8Array(mo.count * mo.byteStride)
    MeshoptDecoder.decodeGltfBuffer(out, mo.count, mo.byteStride, src, mo.mode, mo.filter)
  } else {
    const off = bv.byteOffset ?? 0
    out = new Uint8Array(bin.buffer, bin.byteOffset + off, bv.byteLength)
  }
  cache.set(bvIdx, out)
  return out
}

function readAccessor(json, bin, accIdx, cache) {
  const acc = json.accessors[accIdx]
  const bv = json.bufferViews[acc.bufferView]
  const raw = decodeBufferView(json, bin, acc.bufferView, cache)
  const comps = TYPE_COMPS[acc.type]
  const csize = COMP_SIZE[acc.componentType]
  const stride = bv.byteStride || comps * csize
  const baseOff = acc.byteOffset ?? 0
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)

  const readVal = (off) => {
    switch (acc.componentType) {
      case 5120: return dv.getInt8(off)
      case 5121: return dv.getUint8(off)
      case 5122: return dv.getInt16(off, true)
      case 5123: return dv.getUint16(off, true)
      case 5125: return dv.getUint32(off, true)
      case 5126: return dv.getFloat32(off, true)
      default: throw new Error(`Unsupported componentType ${acc.componentType}`)
    }
  }
  const normScale = acc.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[acc.componentType] : 1

  const floats = new Float32Array(acc.count * comps)
  const ints = acc.componentType !== 5126 ? new Int32Array(acc.count * comps) : null
  for (let i = 0; i < acc.count; i++) {
    const row = baseOff + i * stride
    for (let k = 0; k < comps; k++) {
      const v = readVal(row + k * csize)
      if (ints) ints[i * comps + k] = v
      floats[i * comps + k] = acc.normalized ? Math.max(-1, v / normScale) : v
    }
  }
  return { acc, floats, ints, comps }
}

// ---------- Texture processing via Chromium canvas ----------

async function processImage(page, bytes, mime, opts) {
  const b64 = Buffer.from(bytes).toString('base64')
  const dataUrl = `data:${mime || 'image/webp'};base64,${b64}`
  const result = await page.evaluate(async ({ url, opts }) => {
    /* global Image, document */
    const im = new Image()
    im.src = url
    await im.decode()
    let w = im.width, h = im.height
    if (opts.maxSize && Math.max(w, h) > opts.maxSize) {
      const k = opts.maxSize / Math.max(w, h)
      w = Math.max(1, Math.round(w * k))
      h = Math.max(1, Math.round(h * k))
    }
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const ctx = c.getContext('2d')
    if (opts.stripAlpha) {
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(im, 0, 0, w, h)
    const imgData = ctx.getImageData(0, 0, w, h)
    const d = imgData.data
    let isFlatNormal = true
    if (opts.checkFlatNormal) {
      for (let i = 0; i < d.length; i += 4) {
        if (Math.abs(d[i] - 128) > 6 || Math.abs(d[i + 1] - 128) > 6 || d[i + 2] < 245) {
          isFlatNormal = false
          break
        }
      }
    } else {
      isFlatNormal = false
    }
    if (opts.aoOnly) {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i]
        d[i + 1] = r
        d[i + 2] = r
        d[i + 3] = 255
      }
      ctx.putImageData(imgData, 0, 0)
    }
    if (opts.stripAlpha) {
      for (let i = 0; i < d.length; i += 4) d[i + 3] = 255
      ctx.putImageData(imgData, 0, 0)
    }
    const outUrl = c.toDataURL('image/webp', opts.quality ?? 0.88)
    return { w, h, isFlatNormal, outB64: outUrl.split(',')[1] }
  }, { url: dataUrl, opts })
  return {
    w: result.w,
    h: result.h,
    isFlatNormal: result.isFlatNormal,
    bytes: Buffer.from(result.outB64, 'base64'),
  }
}

// ---------- Mesh welding & simplification ----------

function weldPrimitive(posData, norData, tanData, uvData, indices, normalTol = 100) {
  const n = posData.acc.count
  const map = new Map()
  const remap = new Uint32Array(n)
  const keep = []
  const qf = (v, s) => Math.round(v * s)
  for (let i = 0; i < n; i++) {
    let key = posData.ints
      ? `${posData.ints[i * 3]},${posData.ints[i * 3 + 1]},${posData.ints[i * 3 + 2]}`
      : `${qf(posData.floats[i * 3], 1e4)},${qf(posData.floats[i * 3 + 1], 1e4)},${qf(posData.floats[i * 3 + 2], 1e4)}`
    if (norData) {
      key += `|${qf(norData.floats[i * 3], normalTol)},${qf(norData.floats[i * 3 + 1], normalTol)},${qf(norData.floats[i * 3 + 2], normalTol)}`
    }
    if (uvData) {
      key += `|${qf(uvData.floats[i * 2], 2000)},${qf(uvData.floats[i * 2 + 1], 2000)}`
    }
    let idx = map.get(key)
    if (idx === undefined) {
      idx = keep.length
      map.set(key, idx)
      keep.push(i)
    }
    remap[i] = idx
  }
  const newIndices = new Uint32Array(indices.length)
  for (let i = 0; i < indices.length; i++) newIndices[i] = remap[indices[i]]
  const gather = (data) => {
    if (!data) return null
    const c = data.comps
    const floats = new Float32Array(keep.length * c)
    const ints = data.ints ? new Int32Array(keep.length * c) : null
    for (let i = 0; i < keep.length; i++) {
      const src = keep[i]
      for (let k = 0; k < c; k++) {
        floats[i * c + k] = data.floats[src * c + k]
        if (ints) ints[i * c + k] = data.ints[src * c + k]
      }
    }
    return { ...data, floats, ints, acc: { ...data.acc, count: keep.length } }
  }
  return {
    pos: gather(posData),
    nor: gather(norData),
    tan: gather(tanData),
    uv: gather(uvData),
    indices: newIndices,
  }
}

function simplifyPrimitive(pos, nor, tan, uv, indices, ratio, error) {
  const n = pos.acc.count
  const target = Math.max(3, Math.floor((indices.length * ratio) / 3) * 3)
  let newIdx
  if (nor || uv) {
    const stride = (nor ? 3 : 0) + (uv ? 2 : 0)
    const attrs = new Float32Array(n * stride)
    const weights = []
    let off = 0
    if (nor) {
      for (let i = 0; i < n; i++) {
        attrs[i * stride] = nor.floats[i * 3]
        attrs[i * stride + 1] = nor.floats[i * 3 + 1]
        attrs[i * stride + 2] = nor.floats[i * 3 + 2]
      }
      weights.push(1.0, 1.0, 1.0)
      off += 3
    }
    if (uv) {
      for (let i = 0; i < n; i++) {
        attrs[i * stride + off] = uv.floats[i * 2]
        attrs[i * stride + off + 1] = uv.floats[i * 2 + 1]
      }
      weights.push(0.5, 0.5)
    }
    ;[newIdx] = MeshoptSimplifier.simplifyWithAttributes(
      indices, pos.floats, 3, attrs, stride, weights, null, target, error, [],
    )
  } else {
    ;[newIdx] = MeshoptSimplifier.simplify(indices, pos.floats, 3, target, error, [])
  }
  return newIdx.length >= 3 ? newIdx : indices
}

function remapData(data, remap, uniqueCount) {
  if (!data) return null
  const c = data.comps
  const floats = new Float32Array(uniqueCount * c)
  const ints = data.ints ? new Int32Array(uniqueCount * c) : null
  for (let i = 0; i < remap.length; i++) {
    const dst = remap[i]
    if (dst === 0xffffffff) continue
    for (let k = 0; k < c; k++) {
      floats[dst * c + k] = data.floats[i * c + k]
      if (ints) ints[dst * c + k] = data.ints[i * c + k]
    }
  }
  return { ...data, floats, ints, acc: { ...data.acc, count: uniqueCount } }
}

// ---------- Main single-file optimizer ----------

async function optimizeGlb(page, relPath) {
  const rule = MODEL_RULES[relPath] ?? {}
  const srcPath = join(SRC_DIR, relPath)
  const outPath = join(OUT_DIR, relPath)
  const origBuf = await readFile(srcPath)
  const origBr = brotliCompressSync(origBuf, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }).length

  if (rule.skip) {
    if (srcPath !== outPath) {
      await mkdir(dirname(outPath), { recursive: true })
      await writeFile(outPath, origBuf)
    }
    return { relPath, skipped: true, origRaw: origBuf.length, origBr, newRaw: origBuf.length, newBr: origBr }
  }

  const { json, bin } = parseGlb(origBuf)
  const bvCache = new Map()

  // 1. Apply material overrides (flat, opaque) & inspect texture usage
  const mats = json.materials ?? []
  const texSlotMap = new Map() // imgIdx -> Set<'baseColor'|'metalRough'|'normal'|'occlusion'|'specular'|'emissive'>
  const textures = json.textures ?? []
  const imgIdxOfTex = (ti) => {
    const t = textures[ti]
    return t?.extensions?.EXT_texture_webp?.source ?? t?.source
  }

  for (const m of mats) {
    const name = m.name || ''
    if (rule.flat?.some(re => re.test(name))) {
      if (m.pbrMetallicRoughness?.baseColorTexture) {
        delete m.pbrMetallicRoughness.baseColorTexture
      }
    }
    if (rule.opaque?.some(re => re.test(name))) {
      delete m.alphaMode
      delete m.alphaCutoff
    }
  }

  // Detect flat normal maps if requested
  if (rule.dropFlatNormals) {
    for (const m of mats) {
      const nti = m.normalTexture?.index
      if (nti === undefined) continue
      const ii = imgIdxOfTex(nti)
      if (ii === undefined) continue
      const img = json.images[ii]
      const bv = json.bufferViews[img.bufferView]
      const slice = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength)
      const check = await processImage(page, slice, img.mimeType, { checkFlatNormal: true })
      if (check.isFlatNormal) {
        delete m.normalTexture
      }
    }
  }

  // Collect remaining texture references
  const usedTextures = new Set()
  const addSlot = (ti, slot) => {
    if (ti === undefined) return
    usedTextures.add(ti)
    const ii = imgIdxOfTex(ti)
    if (ii === undefined) return
    if (!texSlotMap.has(ii)) texSlotMap.set(ii, new Set())
    texSlotMap.get(ii).add(slot)
  }
  for (const m of mats) {
    const pbr = m.pbrMetallicRoughness ?? {}
    addSlot(pbr.baseColorTexture?.index, 'baseColor')
    addSlot(pbr.metallicRoughnessTexture?.index, 'metalRough')
    addSlot(m.normalTexture?.index, 'normal')
    addSlot(m.occlusionTexture?.index, 'occlusion')
    addSlot(m.emissiveTexture?.index, 'emissive')
    if (m.extensions?.KHR_materials_specular?.specularTexture) {
      addSlot(m.extensions.KHR_materials_specular.specularTexture.index, 'specular')
    }
    if (m.extensions?.KHR_materials_specular?.specularColorTexture) {
      addSlot(m.extensions.KHR_materials_specular.specularColorTexture.index, 'specularColor')
    }
  }

  // Determine per-material needsUV and hasNormal
  const matNeedsUV = mats.map(m => {
    const pbr = m.pbrMetallicRoughness ?? {}
    return Boolean(
      pbr.baseColorTexture || pbr.metallicRoughnessTexture ||
      m.normalTexture || m.occlusionTexture || m.emissiveTexture ||
      m.extensions?.KHR_materials_specular?.specularTexture ||
      m.extensions?.KHR_materials_specular?.specularColorTexture,
    )
  })
  const matHasNormal = mats.map(m => Boolean(m.normalTexture))

  // 2. Build new binary chunks & glTF arrays
  const binChunks = []
  let binOffset = 0
  const appendBin = (bytes) => {
    const pad = (4 - (binOffset % 4)) % 4
    if (pad) {
      binChunks.push(Buffer.alloc(pad))
      binOffset += pad
    }
    const off = binOffset
    const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    binChunks.push(buf)
    binOffset += buf.length
    return { byteOffset: off, byteLength: buf.length }
  }

  const newBufferViews = []
  const newAccessors = []
  const newImages = []
  const newTextures = []
  let fallbackOffset = 0

  const addMeshoptBV = (rawBytes, count, stride, mode, target, filter) => {
    const encoded = MeshoptEncoder.encodeGltfBuffer(rawBytes, count, stride, mode)
    const { byteOffset, byteLength } = appendBin(encoded)
    // Align fallback offset to 4
    fallbackOffset = (fallbackOffset + 3) & ~3
    const fbOff = fallbackOffset
    const fbLen = count * stride
    fallbackOffset += fbLen
    const moExt = { buffer: 0, byteOffset, byteLength, mode, byteStride: stride, count }
    if (filter) moExt.filter = filter
    const bv = {
      buffer: 1,
      byteOffset: fbOff,
      byteLength: fbLen,
      target,
      extensions: { EXT_meshopt_compression: moExt },
    }
    if (mode === 'ATTRIBUTES') bv.byteStride = stride
    const idx = newBufferViews.length
    newBufferViews.push(bv)
    return idx
  }

  // 3. Process & pack kept images
  const oldToNewImg = new Map()
  for (let ii = 0; ii < (json.images ?? []).length; ii++) {
    const slots = texSlotMap.get(ii)
    if (!slots || slots.size === 0) continue
    const img = json.images[ii]
    const bv = json.bufferViews[img.bufferView]
    let bytes = Buffer.from(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength))
    let mime = img.mimeType || 'image/webp'

    // Check if any image processing rule applies
    let procOpts = null
    if (rule.maxTexture) {
      procOpts = { maxSize: rule.maxTexture, quality: rule.textureQuality ?? 0.88 }
    }
    if (rule.textureOverrides) {
      for (const slot of slots) {
        if (rule.textureOverrides[slot]) {
          procOpts = { ...(procOpts ?? {}), ...rule.textureOverrides[slot] }
        }
      }
    }
    if (rule.stripAlphaOnOpaque && slots.has('baseColor')) {
      procOpts = { ...(procOpts ?? {}), stripAlpha: true, quality: 0.90 }
    }
    if (rule.aoOnlyMetalRough && slots.has('metalRough') && slots.has('occlusion')) {
      procOpts = { ...(procOpts ?? {}), aoOnly: true, quality: 0.88 }
    }

    if (procOpts) {
      const processed = await processImage(page, bytes, mime, procOpts)
      // Only use re-encoded if smaller (or if resized / channel-stripped)
      if (processed.bytes.length < bytes.length || procOpts.maxSize || procOpts.stripAlpha || procOpts.aoOnly) {
        bytes = processed.bytes
        mime = 'image/webp'
      }
    }

    const { byteOffset, byteLength } = appendBin(bytes)
    const bvIdx = newBufferViews.length
    newBufferViews.push({ buffer: 0, byteOffset, byteLength })
    const newImg = { bufferView: bvIdx, mimeType: mime }
    if (img.name) newImg.name = img.name
    oldToNewImg.set(ii, newImages.length)
    newImages.push(newImg)
  }

  // Remap textures
  const oldToNewTex = new Map()
  for (let ti = 0; ti < textures.length; ti++) {
    if (!usedTextures.has(ti)) continue
    const t = textures[ti]
    const oldImg = imgIdxOfTex(ti)
    const newImg = oldToNewImg.get(oldImg)
    if (newImg === undefined) continue
    const nt = {}
    if (t.sampler !== undefined) nt.sampler = t.sampler
    if (newImages[newImg].mimeType === 'image/webp') {
      nt.extensions = { EXT_texture_webp: { source: newImg } }
    } else {
      nt.source = newImg
    }
    oldToNewTex.set(ti, newTextures.length)
    newTextures.push(nt)
  }

  // Update texture indices in materials
  const remapTexRef = (ref) => {
    if (!ref) return
    const ni = oldToNewTex.get(ref.index)
    if (ni !== undefined) ref.index = ni
  }
  for (const m of mats) {
    const pbr = m.pbrMetallicRoughness
    if (pbr) {
      remapTexRef(pbr.baseColorTexture)
      remapTexRef(pbr.metallicRoughnessTexture)
    }
    remapTexRef(m.normalTexture)
    remapTexRef(m.occlusionTexture)
    remapTexRef(m.emissiveTexture)
    if (m.extensions?.KHR_materials_specular) {
      remapTexRef(m.extensions.KHR_materials_specular.specularTexture)
      remapTexRef(m.extensions.KHR_materials_specular.specularColorTexture)
    }
  }

  // 4. Process every mesh primitive (dedupe shared primitives, drop unused attributes, weld/simplify, reorder, octahedral encode)
  let trisBefore = 0, trisAfter = 0
  const newMeshes = []
  let usesQuantization = false
  const primCache = new Map()
  const idxBatches = { 2: [], 4: [] } // { accIdx, data: Uint8Array }

  for (const mesh of json.meshes ?? []) {
    const mName = mesh.name || ''
    const simpRule = !NO_SIMPLIFY ? rule.simplifyMeshes?.find(r => r.match.test(mName)) : null
    const newPrims = []

    for (const prim of mesh.primitives ?? []) {
      const matIdx = prim.material
      const needsUV = matIdx !== undefined ? matNeedsUV[matIdx] : false
      const hasNormal = matIdx !== undefined ? matHasNormal[matIdx] : false

      const cacheKey = JSON.stringify([
        prim.attributes.POSITION, prim.attributes.NORMAL, hasNormal ? prim.attributes.TANGENT : null,
        needsUV ? prim.attributes.TEXCOORD_0 : null, prim.indices, prim.mode ?? 4,
        simpRule ? `${simpRule.ratio}:${simpRule.error}` : null,
      ])
      const cached = primCache.get(cacheKey)
      if (cached) {
        trisBefore += cached.trisBefore
        trisAfter += cached.trisAfter
        const np = { attributes: { ...cached.attributes }, indices: cached.indices, mode: prim.mode ?? 4 }
        if (matIdx !== undefined) np.material = matIdx
        newPrims.push(np)
        continue
      }

      let pos = readAccessor(json, bin, prim.attributes.POSITION, bvCache)
      let nor = prim.attributes.NORMAL !== undefined ? readAccessor(json, bin, prim.attributes.NORMAL, bvCache) : null
      let tan = (hasNormal && prim.attributes.TANGENT !== undefined) ? readAccessor(json, bin, prim.attributes.TANGENT, bvCache) : null
      let uv = (needsUV && prim.attributes.TEXCOORD_0 !== undefined) ? readAccessor(json, bin, prim.attributes.TEXCOORD_0, bvCache) : null

      // Indices
      let indices
      if (prim.indices !== undefined) {
        const idxData = readAccessor(json, bin, prim.indices, bvCache)
        indices = new Uint32Array(idxData.acc.count)
        for (let i = 0; i < indices.length; i++) indices[i] = idxData.ints ? idxData.ints[i] : idxData.floats[i]
      } else {
        indices = new Uint32Array(pos.acc.count)
        for (let i = 0; i < indices.length; i++) indices[i] = i
      }

      const primTrisBefore = indices.length / 3
      trisBefore += primTrisBefore

      // Weld if requested or before simplifying
      if (rule.weld || simpRule) {
        const welded = weldPrimitive(pos, nor, tan, uv, indices, rule.weldNormalTol ?? 100)
        pos = welded.pos; nor = welded.nor; tan = welded.tan; uv = welded.uv; indices = welded.indices
      }

      // Simplify if configured
      if (simpRule && indices.length >= 30) {
        indices = simplifyPrimitive(pos, nor, tan, uv, indices, simpRule.ratio, simpRule.error)
      }

      const primTrisAfter = indices.length / 3
      trisAfter += primTrisAfter

      // Reorder vertices & indices for meshopt compression
      const [remap, uniqueCount] = MeshoptEncoder.reorderMesh(indices, true, true)
      pos = remapData(pos, remap, uniqueCount)
      nor = remapData(nor, remap, uniqueCount)
      tan = remapData(tan, remap, uniqueCount)
      uv = remapData(uv, remap, uniqueCount)

      const newAttrs = {}

      // Encode POSITION (keep i16n/s8 if already quantized int16, else f32/s12)
      {
        const n = pos.acc.count
        if (pos.acc.componentType === 5122 && pos.ints) {
          usesQuantization = true
          const raw = new Int16Array(n * 4)
          const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
          for (let i = 0; i < n; i++) {
            for (let k = 0; k < 3; k++) {
              const v = pos.ints[i * 3 + k]
              raw[i * 4 + k] = v
              if (v < min[k]) min[k] = v
              if (v > max[k]) max[k] = v
            }
          }
          const bvIdx = addMeshoptBV(new Uint8Array(raw.buffer), n, 8, 'ATTRIBUTES', 34962)
          newAttrs.POSITION = newAccessors.length
          newAccessors.push({
            bufferView: bvIdx, componentType: 5122, count: n, type: 'VEC3',
            normalized: Boolean(pos.acc.normalized), min, max,
          })
        } else {
          const raw = new Float32Array(n * 3)
          const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
          for (let i = 0; i < n; i++) {
            for (let k = 0; k < 3; k++) {
              const v = pos.floats[i * 3 + k]
              raw[i * 3 + k] = v
              if (v < min[k]) min[k] = v
              if (v > max[k]) max[k] = v
            }
          }
          const bvIdx = addMeshoptBV(new Uint8Array(raw.buffer), n, 12, 'ATTRIBUTES', 34962)
          newAttrs.POSITION = newAccessors.length
          newAccessors.push({
            bufferView: bvIdx, componentType: 5126, count: n, type: 'VEC3', min, max,
          })
        }
      }

      // Encode NORMAL as i8n/s4 OCTAHEDRAL
      if (nor) {
        usesQuantization = true
        const n = nor.acc.count
        const f4 = new Float32Array(n * 4)
        for (let i = 0; i < n; i++) {
          let x = nor.floats[i * 3], y = nor.floats[i * 3 + 1], z = nor.floats[i * 3 + 2]
          const len = Math.hypot(x, y, z)
          if (len > 1e-8) { x /= len; y /= len; z /= len } else { x = 0; y = 1; z = 0 }
          f4[i * 4] = x; f4[i * 4 + 1] = y; f4[i * 4 + 2] = z; f4[i * 4 + 3] = 0
        }
        const filtered = MeshoptEncoder.encodeFilterOct(f4, n, 4, 8)
        const bvIdx = addMeshoptBV(filtered, n, 4, 'ATTRIBUTES', 34962, 'OCTAHEDRAL')
        newAttrs.NORMAL = newAccessors.length
        newAccessors.push({
          bufferView: bvIdx, componentType: 5120, count: n, type: 'VEC3', normalized: true,
        })
      }

      // Encode TANGENT as i8n/s4 OCTAHEDRAL
      if (tan) {
        usesQuantization = true
        const n = tan.acc.count
        const f4 = new Float32Array(n * 4)
        for (let i = 0; i < n; i++) {
          let x = tan.floats[i * 4], y = tan.floats[i * 4 + 1], z = tan.floats[i * 4 + 2]
          const w = tan.floats[i * 4 + 3] >= 0 ? 1 : -1
          const len = Math.hypot(x, y, z)
          if (len > 1e-8) { x /= len; y /= len; z /= len } else { x = 1; y = 0; z = 0 }
          f4[i * 4] = x; f4[i * 4 + 1] = y; f4[i * 4 + 2] = z; f4[i * 4 + 3] = w
        }
        const filtered = MeshoptEncoder.encodeFilterOct(f4, n, 4, 8)
        const bvIdx = addMeshoptBV(filtered, n, 4, 'ATTRIBUTES', 34962, 'OCTAHEDRAL')
        newAttrs.TANGENT = newAccessors.length
        newAccessors.push({
          bufferView: bvIdx, componentType: 5120, count: n, type: 'VEC4', normalized: true,
        })
      }

      // Encode TEXCOORD_0 (keep u16n/s4 or quantize [0,1] f32 -> u16n/s4; otherwise keep f32/s8)
      if (uv) {
        const n = uv.acc.count
        if (uv.acc.componentType === 5123 && uv.ints) {
          usesQuantization = true
          const raw = new Uint16Array(n * 2)
          for (let i = 0; i < n * 2; i++) raw[i] = uv.ints[i]
          const bvIdx = addMeshoptBV(new Uint8Array(raw.buffer), n, 4, 'ATTRIBUTES', 34962)
          newAttrs.TEXCOORD_0 = newAccessors.length
          newAccessors.push({
            bufferView: bvIdx, componentType: 5123, count: n, type: 'VEC2',
            normalized: Boolean(uv.acc.normalized),
          })
        } else {
          let inUnit = true
          for (let i = 0; i < n * 2; i++) {
            const v = uv.floats[i]
            if (v < 0 || v > 1) { inUnit = false; break }
          }
          if (inUnit) {
            usesQuantization = true
            const raw = new Uint16Array(n * 2)
            for (let i = 0; i < n * 2; i++) raw[i] = Math.round(uv.floats[i] * 65535)
            const bvIdx = addMeshoptBV(new Uint8Array(raw.buffer), n, 4, 'ATTRIBUTES', 34962)
            newAttrs.TEXCOORD_0 = newAccessors.length
            newAccessors.push({
              bufferView: bvIdx, componentType: 5123, count: n, type: 'VEC2', normalized: true,
            })
          } else {
            const raw = new Float32Array(uv.floats)
            const bvIdx = addMeshoptBV(new Uint8Array(raw.buffer), n, 8, 'ATTRIBUTES', 34962)
            newAttrs.TEXCOORD_0 = newAccessors.length
            newAccessors.push({
              bufferView: bvIdx, componentType: 5126, count: n, type: 'VEC2',
            })
          }
        }
      }

      // Batch INDICES (u16 if uniqueCount <= 65535 else u32, TRIANGLES mode)
      const use32 = uniqueCount > 65535
      const idxStride = use32 ? 4 : 2
      const idxRaw = use32 ? new Uint32Array(indices) : Uint16Array.from(indices)
      const idxAcc = newAccessors.length
      newAccessors.push({
        bufferView: -1, componentType: use32 ? 5125 : 5123, count: indices.length, type: 'SCALAR', byteOffset: 0,
      })
      idxBatches[idxStride].push({ accIdx: idxAcc, count: indices.length, bytes: new Uint8Array(idxRaw.buffer) })

      primCache.set(cacheKey, { attributes: newAttrs, indices: idxAcc, trisBefore: primTrisBefore, trisAfter: primTrisAfter })
      const np = { attributes: newAttrs, indices: idxAcc, mode: prim.mode ?? 4 }
      if (matIdx !== undefined) np.material = matIdx
      newPrims.push(np)
    }

    const nm = { primitives: newPrims }
    if (mesh.name) nm.name = mesh.name
    newMeshes.push(nm)
  }

  // Emit batched index bufferViews (one shared TRIANGLES BV per stride)
  for (const stride of [2, 4]) {
    const batch = idxBatches[stride]
    if (!batch.length) continue
    const totalCount = batch.reduce((s, b) => s + b.count, 0)
    const combined = new Uint8Array(totalCount * stride)
    let off = 0
    for (const item of batch) {
      combined.set(item.bytes, off)
      newAccessors[item.accIdx].byteOffset = off
      off += item.bytes.length
    }
    const bvIdx = addMeshoptBV(combined, totalCount, stride, 'TRIANGLES', 34963)
    for (const item of batch) newAccessors[item.accIdx].bufferView = bvIdx
  }

  // 5. Assemble final glTF JSON preserving asset, scenes, nodes, materials, samplers
  const newBin = Buffer.concat(binChunks)
  const extUsed = new Set(['EXT_meshopt_compression'])
  const extReq = new Set(['EXT_meshopt_compression'])
  if (usesQuantization) {
    extUsed.add('KHR_mesh_quantization')
    extReq.add('KHR_mesh_quantization')
  }
  if (newImages.some(im => im.mimeType === 'image/webp')) {
    extUsed.add('EXT_texture_webp')
    extReq.add('EXT_texture_webp')
  }
  for (const m of mats) {
    for (const k of Object.keys(m.extensions ?? {})) extUsed.add(k)
  }
  for (const k of json.extensionsUsed ?? []) {
    if (k.startsWith('KHR_materials_') && mats.some(m => m.extensions?.[k])) extUsed.add(k)
    if (k === 'KHR_texture_transform') extUsed.add(k)
  }

  const outJson = {
    asset: json.asset,
    extensionsUsed: [...extUsed].sort(),
    extensionsRequired: [...extReq].sort(),
    scene: json.scene ?? 0,
    scenes: json.scenes,
    nodes: json.nodes,
    meshes: newMeshes,
    materials: mats,
    accessors: newAccessors,
    bufferViews: newBufferViews,
    buffers: [
      { byteLength: newBin.length },
      { byteLength: fallbackOffset, extensions: { EXT_meshopt_compression: { fallback: true } } },
    ],
  }
  if (newTextures.length) outJson.textures = newTextures
  if (newImages.length) outJson.images = newImages
  if (json.samplers?.length && newTextures.length) outJson.samplers = json.samplers

  const outBuf = writeGlb(outJson, newBin)
  const newBr = brotliCompressSync(outBuf, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }).length

  await mkdir(dirname(outPath), { recursive: true })
  await writeFile(outPath, outBuf)
  return {
    relPath,
    skipped: false,
    origRaw: origBuf.length,
    origBr,
    newRaw: outBuf.length,
    newBr,
    trisBefore: Math.round(trisBefore),
    trisAfter: Math.round(trisAfter),
  }
}

async function main() {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const targets = ONLY ? [ONLY] : Object.keys(MODEL_RULES)
  let sumOrigRaw = 0, sumOrigBr = 0, sumNewRaw = 0, sumNewBr = 0
  try {
    for (const rel of targets) {
      const r = await optimizeGlb(page, rel)
      sumOrigRaw += r.origRaw; sumOrigBr += r.origBr; sumNewRaw += r.newRaw; sumNewBr += r.newBr
      const pctRaw = ((1 - r.newRaw / r.origRaw) * 100).toFixed(1)
      const pctBr = ((1 - r.newBr / r.origBr) * 100).toFixed(1)
      const triNote = r.skipped ? '(skipped)' : `tris ${r.trisBefore}->${r.trisAfter}`
      console.log(
        `${rel.padEnd(44)} raw ${(r.origRaw / 1024).toFixed(1).padStart(6)} -> ${(r.newRaw / 1024).toFixed(1).padStart(6)} KB (-${pctRaw.padStart(4)}%) | br ${(r.origBr / 1024).toFixed(1).padStart(6)} -> ${(r.newBr / 1024).toFixed(1).padStart(6)} KB (-${pctBr.padStart(4)}%) | ${triNote}`,
      )
    }
    console.log(
      `\nTOTAL: raw ${(sumOrigRaw / 1024 / 1024).toFixed(2)} -> ${(sumNewRaw / 1024 / 1024).toFixed(2)} MB (-${((1 - sumNewRaw / sumOrigRaw) * 100).toFixed(1)}%) | br ${(sumOrigBr / 1024 / 1024).toFixed(2)} -> ${(sumNewBr / 1024 / 1024).toFixed(2)} MB (-${((1 - sumNewBr / sumOrigBr) * 100).toFixed(1)}%)`,
    )
  } finally {
    await browser.close()
  }
}

await main()
