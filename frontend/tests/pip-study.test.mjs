import assert from 'node:assert/strict'
import test from 'node:test'
import {
  attachStudyTimer, isStudying, requestStudy, setStudying, stopStudy, watchStudying,
} from '../src/pip/room/studySession.ts'

const makeTimer = () => {
  const calls = []
  let minutes = 25
  return { calls, minutes: () => minutes, start: m => { calls.push(m); minutes = m; setStudying(true) }, stop: () => { calls.push('stop'); setStudying(false) } }
}

test('a stretch of work starts once, and stops when asked; with no clock there is none', () => {
  const timer = makeTimer()
  assert.equal(requestStudy(25), 'away')
  const leave = attachStudyTimer(timer)
  assert.equal(requestStudy(15), 'started')
  assert.equal(requestStudy(15), 'running')
  assert.equal(requestStudy(50), 'changed')
  assert.equal(stopStudy(), true)
  assert.equal(isStudying(), false)
  assert.equal(stopStudy(), false)
  leave()
  assert.equal(requestStudy(25), 'away')
  assert.deepEqual(timer.calls, [15, 50, 'stop'])
})

test('those who watch hear only of changes', () => {
  let heard = 0
  const stop = watchStudying(() => { heard++ })
  setStudying(true); setStudying(true); setStudying(false)
  stop()
  setStudying(true); setStudying(false)
  assert.equal(heard, 2)
})
