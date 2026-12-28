import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { followDaypart, lampsForDaypart, localDaypart, roomLight } from '../src/scene/lighting.ts'

test('Auto uses local hours, including the minutes before each change and midnight', () => {
  for (const [hour, minute, expected] of [
    [0, 0, 'night'], [5, 59, 'night'], [6, 0, 'morning'], [9, 59, 'morning'],
    [10, 0, 'day'], [16, 59, 'day'], [17, 0, 'sunset'], [18, 59, 'sunset'],
    [19, 0, 'night'], [23, 59, 'night'],
  ]) {
    assert.equal(localDaypart(new Date(2026, 4, 10, hour, minute)), expected)
  }
})

test('Day and morning switch the three lamps off; sunset and night switch them on; in between each is the user’s', () => {
  const OFF = { deskLampOn: false, lightBarOn: false, benchLampOn: false }
  const ON = { deskLampOn: true, lightBarOn: true, benchLampOn: true }
  assert.deepEqual(lampsForDaypart('morning'), OFF)
  assert.deepEqual(lampsForDaypart('day'), OFF)
  assert.deepEqual(lampsForDaypart('sunset'), ON)
  assert.deepEqual(lampsForDaypart('night'), ON)

  // The room opens (the first reading) by day with the lamps off, at night with them on.
  const start = { ...ON, brightness: 1, warmth: 0.45, preset: 'auto' }
  assert.deepEqual(followDaypart(start, null, 'day'), { ...start, ...OFF })
  assert.equal(followDaypart(start, null, 'night'), start)

  // Night → day (a preset, or auto crossing the hour): off. The user switches one back on: it stays.
  let state = followDaypart(start, 'night', 'day')
  assert.deepEqual({ deskLampOn: state.deskLampOn, lightBarOn: state.lightBarOn, benchLampOn: state.benchLampOn }, OFF)
  assert.equal(state.brightness, 1)
  state = { ...state, benchLampOn: true }
  assert.equal(followDaypart(state, 'day', 'day'), state)
  // Day → morning: off again; → sunset: all on; the user switches the desk lamp off; → night: on.
  state = followDaypart(state, 'day', 'morning')
  assert.equal(state.benchLampOn, false)
  state = followDaypart(state, 'morning', 'sunset')
  assert.deepEqual({ deskLampOn: state.deskLampOn, lightBarOn: state.lightBarOn, benchLampOn: state.benchLampOn }, ON)
  state = { ...state, deskLampOn: false }
  assert.equal(followDaypart(state, 'sunset', 'sunset').deskLampOn, false)
  assert.equal(followDaypart(state, 'sunset', 'night').deskLampOn, true)
})

test('The lighting state follows the daypart in the room’s context, and the evening is clearly brighter than before', async () => {
  const context = (await Promise.all(['useRoomPreferences.ts', 'roomState.ts'].map(file =>
    readFile(new URL(`../src/rooms/node_01/vision/${file}`, import.meta.url), 'utf8')))).join('\n')
  assert.match(context, /settleLamps\(daypart\)/)
  assert.match(context, /followDaypart\(lighting, lampsDaypart, daypart\)/)
  // Sunset and night: the sky, the fill and the lamps up on the old 0.88 / 0.56 and 1.06 / 0.3.
  assert.ok(roomLight.sunset.ambient >= 1.25 && roomLight.sunset.fillPower >= 0.8)
  assert.ok(roomLight.night.ambient >= 1.45 && roomLight.night.fillPower >= 0.7)
  assert.ok(roomLight.sunset.lamp > 2.1 && roomLight.night.lamp > 3.35)
  assert.ok(roomLight.sunset.bar > 1.38 && roomLight.night.bar > 2.28)
  assert.ok(roomLight.sunset.shelf > 0.38 && roomLight.night.shelf > 0.84)
  for (const part of ['sunset', 'night']) assert.ok(roomLight[part].exposure >= roomLight.day.exposure)
})
