import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCaPem } from '../store.mjs'

const body = 'MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQELBQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUx'
const pem = `-----BEGIN CERTIFICATE-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----`

test('normalizeCaPem accepts dashboard paste variants and returns canonical PEM', () => {
  const variants = [
    pem,
    pem.replaceAll('\n', '\\n'),
    pem.replaceAll('\n', '\r\n'),
    `"${pem}"`,
    `'${pem.replaceAll('\n', '\\n')}'`,
    `  ${pem}  \n`,
    pem.replaceAll('\n', ' '),
  ]
  for (const v of variants) assert.equal(normalizeCaPem(v), pem)
  assert.equal(normalizeCaPem(`${pem}\n${pem}`), `${pem}\n${pem}`)
  assert.equal(normalizeCaPem(''), undefined)
  assert.equal(normalizeCaPem(undefined), undefined)
  assert.equal(normalizeCaPem('not a certificate'), undefined)
})

test('handler logs unexpected DB errors (code + message only) and still answers 503', async () => {
  const { createHandler } = await import('../handler.mjs')
  const failingDb = () => { throw Object.assign(new Error('self-signed certificate in certificate chain'), { code: 'SELF_SIGNED_CERT_IN_CHAIN' }) }
  const handle = createHandler({ DATABASE_URL: 'postgresql://u:secret@db.invalid:6543/postgres' }, { sql: failingDb })
  const logged = []
  const original = console.error
  console.error = (...args) => logged.push(args)
  const res = { headers: {}, statusCode: 0, body: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = b } }
  try {
    await handle({ method: 'GET', url: '/api/site/config?x=1', headers: {}, socket: { remoteAddress: '127.0.0.1' } }, res)
  } finally {
    console.error = original
  }
  assert.equal(res.statusCode, 503)
  assert.deepEqual(JSON.parse(res.body), { error: 'Service temporarily unavailable' })
  assert.equal(logged.length, 1)
  assert.deepEqual(logged[0][1], { path: '/api/site/config', code: 'SELF_SIGNED_CERT_IN_CHAIN', message: 'self-signed certificate in certificate chain' })
  assert.ok(!JSON.stringify(logged).includes('secret'))
})

test('Supabase hosts fall back to the bundled CA when DATABASE_CA_PEM is missing or invalid', async () => {
  const { resolveCa, isSupabaseHost } = await import('../store.mjs')
  const host = 'aws-0-ap-northeast-2.pooler.supabase.com'
  assert.ok(isSupabaseHost(host) && isSupabaseHost('db.abc.supabase.co'))
  assert.ok(!isSupabaseHost('evilsupabase.com') && !isSupabaseHost('example.com'))
  for (const value of [undefined, '', '"garbage"']) {
    assert.match(resolveCa({ DATABASE_CA_PEM: value }, host), /^-----BEGIN CERTIFICATE-----\n/)
  }
  assert.equal(resolveCa({ DATABASE_CA_PEM: pem }, host), pem)
  assert.equal(resolveCa({}, 'db.example.com'), undefined)
})

test('5xx HttpErrors are logged too', async () => {
  const { createHandler } = await import('../handler.mjs')
  const { HttpError } = await import('../validation.mjs')
  const sql = () => { throw new HttpError(503, 'Analytics environment is not configured') }
  const handle = createHandler({ DATABASE_URL: 'postgresql://u:secret@db.invalid/postgres' }, { sql })
  const logged = []
  const original = console.error
  console.error = (...args) => logged.push(args)
  const res = { headers: {}, statusCode: 0, body: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = b } }
  try {
    await handle({ method: 'GET', url: '/api/site/config', headers: {}, socket: { remoteAddress: '127.0.0.1' } }, res)
  } finally {
    console.error = original
  }
  assert.equal(res.statusCode, 503)
  assert.deepEqual(logged[0][1], { path: '/api/site/config', code: 'HTTP_503', message: 'Analytics environment is not configured' })
  assert.ok(!JSON.stringify(logged).includes('secret'))
})

test('a hung request is answered with 504 at the deadline instead of staying pending', async () => {
  const { createHandler } = await import('../handler.mjs')
  const never = () => new Promise(() => {})
  const handle = createHandler({ DATABASE_URL: 'postgresql://u:secret@db.invalid/postgres' }, { sql: never, deadlineMs: 50 })
  const logged = []
  const original = console.error
  console.error = (...args) => logged.push(args)
  const res = { headers: {}, statusCode: 0, body: '', writableEnded: false, setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = b; this.writableEnded = true } }
  const started = Date.now()
  try {
    await handle({ method: 'GET', url: '/api/site/config', headers: {}, socket: { remoteAddress: '127.0.0.1' } }, res)
  } finally {
    console.error = original
  }
  assert.ok(Date.now() - started < 1000)
  assert.equal(res.statusCode, 504)
  assert.deepEqual(JSON.parse(res.body), { error: 'Service timed out. Please retry.' })
  assert.equal(logged[0][1].code, 'REQUEST_TIMEOUT')
})
