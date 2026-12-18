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
