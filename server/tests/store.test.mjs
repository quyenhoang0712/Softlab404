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
