import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomUUID, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import postgres from 'postgres'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { provisionNativeAdmin, verifyPassword } from '../native-auth.mjs'
import { createHandler } from '../handler.mjs'

const enabled = process.env.RUN_LOCAL_ADMIN_QA === '1'
test('isolated PostgreSQL and Supabase Auth lifecycle', { skip: !enabled }, async (t) => {
  const env = { ...process.env, RATE_LIMIT_SECRET: randomBytes(40).toString('hex') }
  assert.equal(env.ANALYTICS_MODE, 'test')
  assert(!env.VERCEL)
  for (const key of ['DATABASE_URL', 'QA_OWNER_DATABASE_URL', 'SUPABASE_URL']) {
    assert(['127.0.0.1', 'localhost'].includes(new URL(env[key]).hostname))
  }
  assert(new URL(env.DATABASE_URL).pathname.endsWith('_test'))
  assert.equal(new URL(env.DATABASE_URL).pathname, new URL(env.QA_OWNER_DATABASE_URL).pathname)
  const owner = postgres(env.QA_OWNER_DATABASE_URL, { max: 1 })
  const appSql = postgres(env.DATABASE_URL, { max: 1 })
  const id = randomUUID()
  try {
    await verifyLifecycle(t, env, owner, appSql, createHandler(env), id)
  } finally {
    try {
      await owner`delete from softlab.analytics_sessions where id=${id}`
    } finally {
      await Promise.all([owner.end(), appSql.end()])
    }
  }
})

const nativeAvailable = existsSync((process.env.SOFTLAB_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin') + '/postgres')
test('native PostgreSQL admin, analytics and report lifecycle', { skip: !nativeAvailable }, async t => {
  const previous = process.env.SOFTLAB_DATA_DIR
  const dir = mkdtempSync('/tmp/softlab-test-')
  process.env.SOFTLAB_DATA_DIR = dir
  const { startDatabase, nativeConnection } = await import('../native-db.mjs')
  const db = await startDatabase(() => {})
  const owner = nativeConnection('softlab_owner'), appSql = nativeConnection()
  const env = { RATE_LIMIT_SECRET: db.rateLimitSecret, ANALYTICS_MODE: 'test',
    QA_ADMIN_EMAIL: 'admin@example.test', QA_ADMIN_PASSWORD: randomBytes(24).toString('hex'),
    QA_NON_ADMIN_EMAIL: 'guest@example.test', QA_NON_ADMIN_PASSWORD: randomBytes(24).toString('hex') }
  try {
    await provisionNativeAdmin(owner, env.QA_ADMIN_EMAIL, env.QA_ADMIN_PASSWORD)
    await provisionNativeAdmin(owner, env.QA_NON_ADMIN_EMAIL, env.QA_NON_ADMIN_PASSWORD)
    await owner`delete from softlab.admin_users where user_id in (select id from auth.users where email=${env.QA_NON_ADMIN_EMAIL})`
    await verifyLifecycle(t, env, owner, appSql, createHandler(env, { sql: appSql, verifyPassword }))
  } finally {
    await Promise.all([owner.end(), appSql.end()])
    await db.close()
    rmSync(dir, { recursive: true })
    if (previous === undefined) delete process.env.SOFTLAB_DATA_DIR
    else process.env.SOFTLAB_DATA_DIR = previous
  }
})

async function verifyLifecycle(t, env, owner, appSql, handler, id = randomUUID()) {
  const server = createServer(handler).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  env.APP_ORIGIN = base
  const req = (path, data, cookie, origin = base) =>
    fetch(base + '/api/' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {
        ...(data === undefined ? {} : { origin, 'Content-Type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    })
  const visitor = randomUUID(),
    auth = { email: env.QA_ADMIN_EMAIL, password: env.QA_ADMIN_PASSWORD }
  const context = {
    referrer: '',
    landing: '/',
    viewport: 'large',
    language: 'vi',
    campaign: '',
    medium: '',
    source: '',
  }
  const initial = {
    consent: true,
    session: id,
    visitor,
    context,
    events: [
      'session_start',
      'page_view',
      'terminal_ready',
      'room_enter_requested',
      'room_entered',
      'tool_opened',
      'tool_used',
      'application_error',
    ].map((name, i) => ({
      name,
      id: randomUUID(),
      at: Date.now() - 100 + i,
      ...(name.startsWith('room_')
        ? { detail: 'node_01' }
        : name.startsWith('tool_')
          ? { detail: 'cv_library' }
          : {}),
    })),
  }
  t.after(() => { server.closeAllConnections(); server.close() })
  assert.equal((await req('admin/report')).status, 401)
  assert.equal((await req('admin/login', auth, null, 'http://other.test')).status, 403)
  const login = await req('admin/login', auth)
  assert.equal(login.status, 200)
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  await t.test('private control changes are validated, versioned, published selectively and audited', async () => {
    assert.equal((await req('admin/control')).status, 401)
    assert.equal((await req('admin/control', {})).status, 401)
    const { controls, revision } = await (await req('admin/control', undefined, cookie)).json()
    const change = (key, value, rev = revision, origin = base) =>
      req('admin/control', { key, value, revision: rev }, cookie, origin)
    try {
      assert.equal((await change('maintenance', true, revision, 'http://other.test')).status, 403)
      assert.equal((await change('node_02', true)).status, 400)
      assert.equal((await change('unknown_tool', false)).status, 400)
      assert.equal((await change('maintenance', 'true')).status, 400)
      assert.equal((await change('assistant', { en: 'Private QA draft', vi: 'Bản nháp' })).status, 200)
      assert.equal((await change('maintenance', true)).status, 409)
      const results = await Promise.all([change('maintenance', true, revision + 1), change('maintenance', true, revision + 1)])
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409])
      assert.equal((await change('dev_terminal', false, revision + 2)).status, 200)
      const chapter = { published: false, title: { en: 'Hidden QA chapter', vi: 'Chương ẩn' }, note: { en: 'Private note', vi: 'Ghi chú' } }
      assert.equal((await change('chapter-pixels', chapter, revision + 3)).status, 200)
      const published = await (await req('site/config')).json()
      assert.equal(published.controls.maintenance, true)
      assert.equal(published.controls.dev_terminal, false)
      assert(!Object.hasOwn(published.controls, 'assistant'))
      assert.deepEqual(published.controls['chapter-pixels'], { published: false })
      assert.equal((await (await req('admin/control', undefined, cookie)).json()).controls.assistant.en, 'Private QA draft')
      assert((await owner`select 1 from softlab.admin_audit_logs where action='update_chapter-pixels' and user_id is not null`).length)
    } finally {
      await owner`update softlab.system_settings set controls=${owner.json(controls)}, controls_revision=controls_revision+1 where singleton`
    }
  })
  await t.test('the guestbook shows only what an admin approved, as plain text, and takes a few lines a visitor', async () => {
    const book = async () => (await (await req('guestbook')).json()).entries
    const list = async () => (await req('admin/guestbook', undefined, cookie)).json()
    const logged = async (action) => Number((await owner`select count(*) n from softlab.admin_audit_logs where action=${action}`)[0].n)
    try {
      assert.deepEqual(await book(), [])
      assert.equal((await req('guestbook', { name: 'An', message: 'Chào' }, null, 'http://other.test')).status, 403)
      for (const wrong of [
        {}, { name: 'An' }, { name: ' ', message: 'Chào' }, { name: 'An', message: '\n\u200b ' }, { name: 'An', message: 5 },
        { name: 'x'.repeat(41), message: 'Chào' }, { name: 'An', message: 'x'.repeat(201) }, { name: 'An', message: 'Chào', status: 'approved' },
      ]) assert.equal((await req('guestbook', wrong)).status, 400, JSON.stringify(wrong))
      const markup = '<b>Phòng</b> đẹp quá <script>alert(1)</script>'
      const signed = await req('guestbook', { name: '  Nguye\u0302\u0303n\u202e An ', message: markup.replace(' ', '\n') })
      assert.equal(signed.status, 201)
      const { id: first, status } = await signed.json()
      assert.equal(status, 'pending')
      assert.equal((await req('guestbook', { name: '🤖'.repeat(40), message: '👍'.repeat(200) })).status, 201)
      assert.equal((await req('guestbook', { name: 'Spam', message: 'ba' })).status, 201)
      const tooMany = await req('guestbook', { name: 'Spam', message: 'bốn' })
      assert.equal(tooMany.status, 429)
      assert(Number(tooMany.headers.get('retry-after')) > 0)

      assert.deepEqual(await book(), [])
      assert.equal((await req('admin/guestbook')).status, 401)
      assert.equal((await req('admin/guestbook', { id: first, action: 'approve' })).status, 401)
      const { pending, approved } = await list()
      assert.equal(pending.length, 3)
      assert.deepEqual(approved, [])
      const moderate = (id, action, origin = base) => req('admin/guestbook', { id, action }, cookie, origin)
      assert.equal((await moderate(first, 'approve', 'http://other.test')).status, 403)
      assert.equal((await moderate(first, 'publish')).status, 400)
      assert.equal((await moderate('1 or 1=1', 'delete')).status, 400)
      assert.equal((await moderate(randomUUID(), 'approve')).status, 404)
      assert.equal((await moderate(first, 'approve')).status, 204)
      assert.equal((await moderate(pending.find(row => row.name === 'Spam').id, 'delete')).status, 204)
      const shown = await book()
      assert.deepEqual(shown.map(({ id, name, message }) => ({ id, name, message })), [{ id: first, name: 'Nguyễn An', message: markup }])
      assert.deepEqual(Object.keys(shown[0]).sort(), ['created_at', 'id', 'message', 'name'])
      assert.equal((await moderate(first, 'delete')).status, 204)
      assert.deepEqual(await book(), [])
      assert.equal(await logged('guestbook_approved'), 1)
      assert.equal(await logged('guestbook_deleted'), 2)
      await assert.rejects(() => appSql`update softlab.guestbook set message='changed'`)
    } finally {
      await owner`delete from softlab.guestbook`
    }
  })
  await t.test('the guestbook migration can be run twice', async () => {
    const source = readFileSync(new URL('../supabase/migrations/20270102090000_guestbook.sql', import.meta.url), 'utf8')
    const one = await owner.reserve()
    try {
      await one.unsafe(source)
    } finally {
      one.release()
    }
    assert.equal((await req('guestbook')).status, 200)
  })
  assert.equal((await req('analytics/ingest', initial, cookie)).status, 204)
  const queryCount = async () =>
    Number((await owner`select count(*) n from softlab.analytics_events where session_id=${id}`)[0].n)
  assert.equal(await queryCount(), 0)
  assert.equal((await req('analytics/ingest', { ...initial, consent: false })).status, 400)
  assert.equal((await req('analytics/ingest', initial)).status, 204)
  await Promise.all([req('analytics/ingest', initial), req('analytics/ingest', initial)])
  assert.equal(await queryCount(), initial.events.length)
  assert.equal(
    (
      await owner`select count(*)::int n from softlab.application_errors where event_id=${initial.events.at(-1).id}`
    )[0].n,
    1,
  )
  for (const page of [
    'overview',
    'live',
    'visitors',
    'sources',
    'geography',
    'devices',
    'rooms',
    'tools',
    'terminal',
    'journey',
    'errors',
    'settings',
    'security',
  ]) {
    const res = await req('admin/report?page=' + page, undefined, cookie)
    assert.equal(res.status, 200, page)
    const data = await res.json()
    if (page === 'live') assert(data.tables.activity.some((r) => r.session === id.slice(0, 8)))
    if (page === 'journey')
      assert(data.tables.funnel.find((r) => r.device === 'All' && r.stage === 'tool_used').sessions >= 1)
  }
  const old = await (
    await req('admin/report?page=overview&period=custom&from=2001-01-01&to=2001-01-01', undefined, cookie)
  ).json()
  assert.equal(old.current.sessions, 0)
  const dl = await req('admin/export?page=tools', undefined, cookie)
  assert.match(dl.headers.get('content-type'), /text\/csv/)
  assert.match(await dl.text(), /Vision Library/)
  await owner`update softlab.analytics_sessions set last_active=now()-interval '121 seconds' where id=${id}`
  const live = await (await req('admin/report?page=live', undefined, cookie)).json()
  assert(!live.tables.activity.some((r) => r.session === id.slice(0, 8)))
  assert.equal((await req('admin/logout', {}, cookie)).status, 204)
  assert.equal((await req('admin/report', undefined, cookie)).status, 401)
  // Verify multi-session revocation and non-allowlisted Auth user denial.
  const s1 = await req('admin/login', auth)
  const s2 = await req('admin/login', auth)
  assert.equal(s1.status, 200)
  assert.equal(s2.status, 200)
  const c1 = s1.headers.get('set-cookie').split(';')[0]
  const c2 = s2.headers.get('set-cookie').split(';')[0]
  assert.equal((await req('admin/logout', { scope: 'others' }, c2)).status, 204)
  assert.equal((await req('admin/report', undefined, c1)).status, 401)
  assert.equal((await req('admin/report', undefined, c2)).status, 200)
  assert.equal((await req('admin/logout', {}, c2)).status, 204)

  // Verify public/unprivileged DB access and restricted backend role boundaries.
  await assert.rejects(() =>
    appSql`insert into softlab.admin_users(user_id) values(${randomUUID()})`,
  )
  await assert.rejects(() =>
    appSql`update softlab.system_settings set dataset='production' where singleton`,
  )
  await assert.rejects(() => appSql`select softlab.maintain()`)

  // Verify non-allowlisted Auth user cannot access admin login even with valid Auth credentials.
  if (env.QA_NON_ADMIN_EMAIL && env.QA_NON_ADMIN_PASSWORD) {
    const denied = await req('admin/login', {
      email: env.QA_NON_ADMIN_EMAIL,
      password: env.QA_NON_ADMIN_PASSWORD,
    })
    assert.equal(denied.status, 401)
  }

  // Verify DNT/GPC headers suppress collection without error.
  const gpc = await fetch(base + '/api/analytics/config', { headers: { 'Sec-GPC': '1' } })
  assert.equal((await gpc.json()).enabled, false)

  // Verify all CSV export pages work when authenticated.
  const s3 = await req('admin/login', auth)
  const c3 = s3.headers.get('set-cookie').split(';')[0]
  for (const expPage of ['overview', 'visitors', 'sources', 'geography', 'devices', 'rooms', 'tools', 'terminal', 'journey', 'errors', 'security']) {
    const expRes = await req('admin/export?page=' + expPage, undefined, c3)
    assert.equal(expRes.status, 200, 'export ' + expPage)
    assert.match(expRes.headers.get('content-type'), /text\/csv/)
  }
  assert.equal((await req('admin/logout', {}, c3)).status, 204)

  for (let i = 0; i < 7; i++) await req('admin/login', { email: 'absent@softlab.test', password: 'invalid' })
  assert.equal((await req('admin/login', auth)).status, 429)
}
