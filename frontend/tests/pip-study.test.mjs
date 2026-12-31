import assert from 'node:assert/strict'
import test from 'node:test'
import {
  attachStudyTimer, isStudying, requestStudy, setStudying, stopStudy, STUDY_WISH_KEPT, watchStudying,
} from '../src/pip/room/studySession.ts'

const settle = () => new Promise(resolve => setTimeout(resolve, 5))
const makeTimer = () => {
  const calls = []
  return { calls, start: m => { calls.push(m); setStudying(true) }, stop: () => { calls.push('stop'); setStudying(false) } }
}

test('asked for at the Terminal, the session starts once as the visitor comes into the room', async () => {
  const timer = makeTimer()
  assert.equal(requestStudy(25), 'waiting')
  // React's strict mode mounts, unmounts and mounts again.
  attachStudyTimer(timer)()
  const leave = attachStudyTimer(timer)
  await settle()
  assert.deepEqual(timer.calls, [25])
  assert.equal(requestStudy(50), 'running')
  assert.equal(stopStudy(), true)
  assert.equal(isStudying(), false)
  leave()
  const again = attachStudyTimer(timer)
  await settle()
  assert.deepEqual(timer.calls, [25, 'stop'], 'a wish is used once')
  again()
})

test('in the room it starts at once; an old or cancelled wish starts nothing', async () => {
  const timer = makeTimer()
  let leave = attachStudyTimer(timer)
  assert.equal(requestStudy(15), 'started')
  stopStudy()
  leave()
  requestStudy(25, 0)
  leave = attachStudyTimer(timer, STUDY_WISH_KEPT + 1)
  await settle()
  leave()
  requestStudy(25)
  assert.equal(stopStudy(), true)
  assert.equal(stopStudy(), false)
  leave = attachStudyTimer(timer)
  await settle()
  leave()
  assert.deepEqual(timer.calls, [15, 'stop'])
})

test('those who watch hear only of changes', () => {
  let heard = 0
  const stop = watchStudying(() => { heard++ })
  setStudying(true); setStudying(true); setStudying(false)
  stop()
  setStudying(true); setStudying(false)
  assert.equal(heard, 2)
})
