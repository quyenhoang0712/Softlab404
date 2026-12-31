import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { batch, dateRange } from '../validation.mjs'
import { csv } from '../reports.mjs'
const time = Date.parse('2026-12-02T19:00:00Z')
const valid = () => ({
  session: randomUUID(),
  visitor: randomUUID(),
  consent: true,
  context: {
    landing: '/',
    viewport: 'small',
    language: 'vi',
    referrer: 'l.instagram.com',
    source: '',
    medium: '',
    campaign: '',
  },
  events: [{ id: randomUUID(), name: 'tool_opened', detail: 'cv_library', at: time }],
})
test('ingestion accepts registered categories and projects coarse metadata', () => {
  const data = batch(
    valid(),
    { 'user-agent': 'Instagram iPhone Mobile', 'x-vercel-ip-country': 'VN' },
    {},
    time,
  )
  assert.equal(data.session.source, 'Instagram')
  assert.equal(data.session.country, 'Unknown')
  assert.equal(data.session.device, 'Mobile')
  assert.equal(data.events[0].detail, 'cv_library')
})
test('consent, event size, typed categories and strict field allowlists', () => {
  for (const change of [
    (b) => (b.consent = false),
    (b) => (b.events[0].text = 'private'),
    (b) => (b.events[0].detail = 'unregistered'),
    (b) => (b.events[0].at = time - 31 * 60000),
    (b) => (b.events[0].duration = 12),
    (b) => (b.context.referrer = 'https://site.test/private?x=1'),
    (b) => (b.events = Array(25).fill(b.events[0])),
  ]) {
    const b = valid()
    change(b)
    assert.throws(() => batch(b, {}, {}, time))
  }
})
test('custom ranges and comparison use civil days in Ho Chi Minh City', () => {
  const r = dateRange(new URLSearchParams('period=today'), time)
  assert.equal(r.start.toISOString(), '2026-12-02T17:00:00.000Z')
  assert.equal(+r.end - +r.start, +r.start - +r.previous)
  assert.throws(() => dateRange(new URLSearchParams('period=custom&from=2026-02-30&to=2026-03-01'), time))
})
test('CSV is escaped and exported columns are fixed even for an empty report', () => {
  assert.equal(csv([], ['day', 'views']), '"day","views"')
  assert.equal(
    csv([{ category: 'a"b', name: '=value' }], ['category', 'name']),
    '"category","name"\r\n"a""b","\'=value"',
  )
})
test('TOOL_REGISTRY IDs and ROOM_REGISTRY IDs are accepted and unknown tools are rejected', () => {
  const b = valid()
  b.events[0] = { id: randomUUID(), name: 'tool_opened', detail: 'vehicle_vision', at: time }
  const data = batch(b, {}, {}, time)
  assert.equal(data.events[0].detail, 'vehicle_vision')

  const bad = valid()
  bad.events[0] = { id: randomUUID(), name: 'tool_used', detail: 'nonexistent_tool', at: time }
  assert.throws(() => batch(bad, {}, {}, time))
})
test('error categories sanitize detail fields and reject stack traces or arbitrary messages', () => {
  const errBatch = valid()
  errBatch.events[0] = { id: randomUUID(), name: 'webgl_error', at: time }
  const data = batch(errBatch, {}, {}, time)
  assert.equal(data.events[0].name, 'webgl_error')
  assert.equal(data.events[0].detail, '')

  const leaky = valid()
  leaky.events[0] = { id: randomUUID(), name: 'application_error', detail: 'Error: secret stack', at: time }
  assert.throws(() => batch(leaky, {}, {}, time))
})
