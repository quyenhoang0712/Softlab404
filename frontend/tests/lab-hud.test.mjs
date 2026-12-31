import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

// The stylesheets of style.css, in the order it imports them.
const styles = new URL('../src/web/style.css', import.meta.url)
const css = (await Promise.all([...(await readFile(styles, 'utf8')).matchAll(/@import '(.+)'/g)].map(m => readFile(new URL(m[1], styles), 'utf8')))).join('\n')
const room = await readFile(new URL('../src/room3d/lab/VisionRoom.tsx', import.meta.url), 'utf8')
// The scene and the hooks it is made of (its camera framing lives in useRoomCamera).
const scene = (await Promise.all(['RoomScene.tsx', 'hooks/useRoomCamera.ts'].map(f => readFile(new URL('../src/room3d/scene/' + f, import.meta.url), 'utf8')))).join('\n')

/** The body of the first `@media <query> {…}` block whose text contains `marker`. */
function mediaBlock(query, marker) {
  let from = 0
  for (;;) {
    const at = css.indexOf(`@media ${query} {`, from)
    assert.ok(at >= 0, `no @media ${query} block containing ${marker}`)
    let depth = 0, i = css.indexOf('{', at)
    const start = i
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++
      else if (css[i] === '}' && --depth === 0) break
    }
    const body = css.slice(start + 1, i)
    if (body.includes(marker)) return body
    from = i
  }
}
const rule = (body, selector) => {
  const at = body.indexOf(`${selector} {`)
  assert.ok(at >= 0, `no rule for ${selector}`)
  return body.slice(at, body.indexOf('}', at))
}

test('desktop: the 3D stage fills the window under a transparent, click-through HUD', () => {
  const desktop = mediaBlock('(hover: hover) and (pointer: fine) and (min-width: 901px)', '.lab > .stage')
  const stage = rule(desktop, '.lab > .stage')
  assert.match(stage, /position: absolute;/)
  assert.match(stage, /inset: 0;/)
  assert.match(stage, /margin: 0;/)
  assert.match(stage, /z-index: var\(--z-stage\);/)

  const bars = rule(desktop, '.lab > .topbar,\n  .lab > .control-bar')
  assert.match(bars, /background: transparent;/)
  assert.match(bars, /pointer-events: none;/)
  // Out of the grid, the stage leaves only the bars in it: they must keep the top and bottom rows.
  assert.match(desktop, /\n {2}\.lab > \.topbar \{\s*grid-row: 1;\s*\}/)
  assert.match(desktop, /\n {2}\.lab > \.control-bar \{\s*grid-row: 3;\s*\}/)
  // Only the controls take the pointer back, each on its own translucent pill.
  assert.match(desktop, /\.lab > \.topbar :is\([^)]*button[^)]*\.ui-segmented\),\n\s*\.lab > \.control-bar :is\([^)]*button[^)]*\.zoom-control\) \{\s*pointer-events: auto;/)
  for (const pill of ['.ui-btn--secondary', '.ui-segmented', '.zoom-control']) {
    assert.match(css, new RegExp(`\\n\\${pill} \\{[^}]*background: rgb\\(27 23 19 / 0\\.88\\)`), pill)
  }
  // The HUD stays above the stage.
  assert.match(css, /--z-stage: 1;/)
  assert.match(css, /--z-hud: 20;/)
})

test('touch and narrow screens keep the stacked, scrollable layout', () => {
  const mobile = mediaBlock('(hover: none), (pointer: coarse), (max-width: 900px)', '.stage {')
  const stage = rule(mobile, '  .stage')
  assert.doesNotMatch(stage, /position: absolute/)
  assert.match(stage, /min-height: clamp\(245px, 44dvh, 460px\);/)
})

test('the room frames itself in the band between the HUD bars', () => {
  assert.match(room, /const hudInsets = useHudInsets\(stageRef, topbarRef, controlBarRef\)/)
  assert.match(room, /frameInsets=\{hudInsets\}/)
  // Layout offsets, not client rects: the bars' reveal transform must not move the frame.
  assert.match(room, /top\.offsetTop \+ top\.offsetHeight - stageTop/)
  assert.doesNotMatch(room.slice(room.indexOf('function useHudInsets'), room.indexOf('function VisionRoomShell')), /getBoundingClientRect/)
  assert.match(scene, /const frameHeight = Math\.max\(160, size\.height - frameInsets\.top - frameInsets\.bottom\)/)
  assert.match(scene, /frameHeight \* \.85 \/ 6\.18/)
  assert.match(scene, /camera\.setViewOffset\(size\.width, size\.height, 0, shift, size\.width, size\.height\)/)
})
