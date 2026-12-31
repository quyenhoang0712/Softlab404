import assert from 'node:assert/strict'
import test from 'node:test'
import { isPhone, noticeLang } from '../src/web/phone.ts'

const device = (touch, width, height) => ({ matchMedia: () => ({ matches: touch }), screen: { width, height } })

test('only a phone, held either way, is asked to open the site elsewhere', () => {
  assert.equal(isPhone(device(true, 390, 844)), true)
  assert.equal(isPhone(device(true, 932, 430)), true)
  assert.equal(isPhone(device(true, 768, 1024)), false, 'a tablet')
  assert.equal(isPhone(device(false, 390, 844)), false, 'a computer')
})

test('the notice speaks the language chosen before, else the browser’s', () => {
  assert.equal(noticeLang('en', 'vi-VN'), 'en')
  assert.equal(noticeLang(null, 'vi-VN'), 'vi')
  assert.equal(noticeLang(null, 'de'), 'en')
})
