import * as T from 'three'
import { addHitbox, boundsIn } from '../hitbox'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { seeded, texture } from './artwork'

/*
 * The 01 / lab door leaf: a frame-and-panel door in warm walnut-oak, Japanese/Nordic plain. Stiles,
 * rails and two panels recessed 12 mm, one grain texture for all of it (projected in metres on the
 * leaf, so nothing stretches), a black name plate standing 6 mm proud of the upper panel, and a
 * slim lever on a round rose.
 */

/** Pixels per metre of the grain texture: about 1.6 px per millimetre, sharp at the closest zoom. */
const grainPx = 640
const grainW = 0.8, grainH = 2.0

/**
 * Straight, even quarter-sawn grain, warm through and through: fine darker lines that drift a
 * little, broad soft bands a shade lighter or darker, a few pale flecks. No grey, nothing blotchy.
 */
function doorGrain() {
  const map = texture(Math.round(grainW * grainPx), Math.round(grainH * grainPx), (ctx, w, h) => {
    const next = seeded(4711)
    ctx.fillStyle = '#93613f'
    ctx.fillRect(0, 0, w, h)
    // Broad growth bands across the width.
    for (let x = 0; x < w; ) {
      const band = 6 + next() * 22
      ctx.fillStyle = next() < 0.5 ? `rgba(122, 76, 46, ${(0.18 + next() * 0.2).toFixed(3)})` : `rgba(176, 124, 86, ${(0.14 + next() * 0.18).toFixed(3)})`
      ctx.fillRect(x, 0, band, h)
      x += band
    }
    // Fine grain lines running the height, each with a slow, slight drift.
    ctx.lineCap = 'round'
    for (let i = 0; i < 260; i++) {
      const x = next() * w, sway = 1.5 + next() * 4, period = 260 + next() * 420, phase = next() * 6.28
      ctx.strokeStyle = next() < 0.75
        ? `rgba(84, 50, 30, ${(0.18 + next() * 0.24).toFixed(3)})`
        : `rgba(196, 146, 104, ${(0.16 + next() * 0.18).toFixed(3)})`
      ctx.lineWidth = 0.6 + next() * 1.4
      ctx.beginPath()
      for (let y = -10; y <= h + 10; y += 24) {
        const px = x + Math.sin(y / period * 6.28 + phase) * sway
        if (y < 0) ctx.moveTo(px, y)
        else ctx.lineTo(px, y)
      }
      ctx.stroke()
    }
    // Short pale ray flecks, as in quarter-sawn oak.
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(214, 170, 126, ${(0.1 + next() * 0.14).toFixed(3)})`
      ctx.fillRect(next() * w, next() * h, 1 + next() * 1.5, 6 + next() * 18)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  // three clamps this to what the GPU offers: the renderer's maximum.
  map.anisotropy = 16
  return map
}

type Grain = 'vertical' | 'horizontal'

/** A box whose UVs come from its place on the leaf, in metres, so the grain runs on unbroken. */
function leafBox(size: readonly [number, number, number], at: readonly [number, number, number], grain: Grain) {
  const geometry = new T.BoxGeometry(...size)
  const pos = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + at[0], y = pos.getY(i) + at[1], z = pos.getZ(i) + at[2]
    // Along the grain and across it, in metres.
    let along = grain === 'vertical' ? y : x, across = grain === 'vertical' ? x : y
    if (Math.abs(normal.getX(i)) > 0.5 && grain === 'horizontal') along = z
    if (Math.abs(normal.getX(i)) > 0.5 && grain === 'vertical') across = z
    if (Math.abs(normal.getY(i)) > 0.5 && grain === 'vertical') along = z
    if (Math.abs(normal.getY(i)) > 0.5 && grain === 'horizontal') across = z
    uv.setXY(i, across / grainW, along / grainH)
  }
  uv.needsUpdate = true
  geometry.translate(...at)
  return geometry
}

/** The name plate: matte black, a fine pale-bronze line inset from its edge, widely spaced mono type. */
function plateTexture() {
  const map = texture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1a1c20'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#a88c66'
    ctx.lineWidth = 5
    ctx.strokeRect(16, 16, w - 32, h - 32)
    ctx.fillStyle = '#ece3d0'
    ctx.font = '500 104px "SF Mono", ui-monospace, Menlo, Consolas, monospace'
    ctx.textBaseline = 'middle'
    // Even tracking, drawn a glyph at a time so it does not depend on letterSpacing support.
    const text = '01 / lab', track = 22
    const widths = [...text].map(ch => ctx.measureText(ch).width)
    const total = widths.reduce((a, b) => a + b, 0) + track * (text.length - 1)
    let x = (w - total) / 2
    for (const [i, ch] of [...text].entries()) {
      ctx.fillText(ch, x, h / 2 + 4)
      x += widths[i] + track
    }
  })
  map.anisotropy = 16
  return map
}

export interface DoorLeafSpec {
  /** The leaf's left and right edges, bottom and top, in world x and y. */
  x0: number
  x1: number
  bottom: number
  top: number
  /** World z of the leaf's room-side face. */
  face: number
}

/**
 * Swings a leaf from doorLeaf about its hinge (the x1 edge, on the room-side face) by `angle`
 * radians: positive opens it into the room.
 */
export function swingDoor(leaf: T.Object3D, angle: number) {
  const { x, z } = leaf.userData.hinge as { x: number; z: number }
  const c = Math.cos(angle), s = Math.sin(angle)
  leaf.rotation.y = angle
  leaf.position.set(x - (x * c + z * s), 0, z - (-x * s + z * c))
}

export function doorLeaf({ x0, x1, bottom, top, face }: DoorLeafSpec) {
  const group = new T.Group()
  group.name = 'door'
  group.userData.reconEdges = 'bbox'
  // It swings (swingDoor): the hover outline rides on it.
  group.userData.movable = true
  group.userData.hinge = { x: x1, z: face }
  // The way out of 01 / lab: a click on the leaf takes the visitor back to the Terminal.
  group.userData.interactiveId = 'lab-door'
  const add = (geometry: T.BufferGeometry, material: T.Material | T.Material[], cast = true) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    mesh.raycast = () => {}
    group.add(mesh)
    return mesh
  }

  const wood = new T.MeshStandardMaterial({ map: doorGrain(), roughness: 0.58, metalness: 0.02 })
  const thick = 0.054, recess = 0.012, mid = face - thick / 2
  const width = x1 - x0, cx = (x0 + x1) / 2
  const stile = 0.115, topRail = 0.115, lockRail = 0.11, bottomRail = 0.2
  const lockY = 1.02
  // Stiles full height, rails between them: the frame.
  for (const sx of [x0 + stile / 2, x1 - stile / 2]) add(leafBox([stile, top - bottom, thick], [sx, (bottom + top) / 2, mid], 'vertical'), wood)
  const innerW = width - 2 * stile
  for (const [y, h] of [[top - topRail / 2, topRail], [lockY, lockRail], [bottom + bottomRail / 2, bottomRail]] as const) {
    add(leafBox([innerW, h, thick], [cx, y, mid], 'horizontal'), wood)
  }
  // Two panels, 12 mm behind the frame's face, with a thin shadow reveal round each.
  const panelThick = thick - 2 * recess
  const reveal = new T.MeshStandardMaterial({ color: '#4a2f1e', roughness: 0.8 })
  const panels = [
    [lockY + lockRail / 2, top - topRail],
    [bottom + bottomRail, lockY - lockRail / 2],
  ] as const
  for (const [p0, p1] of panels) {
    const h = p1 - p0, y = (p0 + p1) / 2
    add(leafBox([innerW, h, panelThick], [cx, y, mid], 'vertical'), wood, false)
    // A 4 mm dark quirk where the panel meets the frame, sharp at any zoom.
    for (const side of [-1, 1]) {
      add(new T.BoxGeometry(0.004, h, 0.002).translate(cx + side * (innerW / 2 - 0.002), y, face - recess + 0.001), reveal, false)
      add(new T.BoxGeometry(innerW, 0.004, 0.002).translate(cx, y + side * (h / 2 - 0.002), face - recess + 0.001), reveal, false)
    }
  }

  // The name plate, 0.3 × 0.075 m, standing 6 mm proud of the upper panel.
  const plateDepth = 0.006
  const plateFace = new T.MeshStandardMaterial({ map: plateTexture(), roughness: 0.72, metalness: 0.05 })
  const plateEdge = new T.MeshStandardMaterial({ color: '#8a7354', roughness: 0.45, metalness: 0.6 })
  add(
    new T.BoxGeometry(0.3, 0.075, plateDepth).translate(cx, 1.6, face - recess + plateDepth / 2),
    [plateEdge, plateEdge, plateEdge, plateEdge, plateFace, plateEdge],
    false,
  )

  // A slim lever handle: matte black rose, a short neck, and a dark-bronze lever with soft corners
  // that turns toward the hinge side; a matching key rose below.
  const black = new T.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.55, metalness: 0.3 })
  const bronze = new T.MeshStandardMaterial({ color: '#4b3a2a', roughness: 0.32, metalness: 0.75 })
  const hx = x0 + stile / 2 + 0.012
  const rose = (y: number, r: number) => add(new T.CylinderGeometry(r, r, 0.01, 40).rotateX(Math.PI / 2).translate(hx, y, face + 0.005), black)
  rose(1.0, 0.027)
  add(new T.CylinderGeometry(0.0085, 0.0085, 0.05, 24).rotateX(Math.PI / 2).translate(hx, 1.0, face + 0.034), bronze)
  add(new RoundedBoxGeometry(0.135, 0.018, 0.016, 3, 0.006).translate(hx + 0.058, 1.0, face + 0.06), bronze)
  rose(0.9, 0.019)
  add(new T.BoxGeometry(0.004, 0.014, 0.002).translate(hx, 0.9, face + 0.011), new T.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.9 }), false)

  addHitbox(group, boundsIn(group), { pad: 0.012 })
  return group
}
