import assert from 'node:assert/strict'
import test from 'node:test'
import { adminCommands, parseAdminCommand } from '../src/web/admin/commands.ts'

test('root commands resolve only complete, registered words', () => {
  for (const command of adminCommands) assert.equal(parseAdminCommand(command)?.command, command)
  assert.deepEqual(parseAdminCommand('  LOGS  '), { command: 'logs', page: 'errors' })
  for (const input of ['', 'help extra', 'unknown', 'overview\nrefresh']) assert.equal(parseAdminCommand(input), null)
})

test('sidebar groups every admin page into exactly one of five sections', async () => {
  const { pages } = await import('../src/web/admin/i18n.ts')
  const { sections, sectionOf, sectionCopy, auditTone } = await import('../src/web/admin/sections.ts')
  assert.deepEqual(sections.map((s) => s.id), ['overview', 'analytics', 'lab', 'errors', 'settings'])
  const grouped = sections.flatMap((s) => s.pages)
  assert.deepEqual([...grouped].sort(), [...pages].sort())
  assert.equal(new Set(grouped).size, grouped.length)
  assert.equal(sectionOf('live').id, 'overview')
  assert.equal(sectionOf('journey').id, 'analytics')
  assert.equal(sectionOf('library').id, 'lab')
  assert.equal(sectionOf('security').id, 'settings')
  for (const lang of ['en', 'vi']) for (const s of sections) assert.ok(sectionCopy[lang][s.id])
  for (const command of adminCommands) {
    const page = parseAdminCommand(command)?.page
    if (page) assert.ok(sectionOf(page))
  }
  assert.equal(auditTone('login'), 'ok')
  assert.equal(auditTone('login_denied'), 'danger')
  assert.equal(auditTone('logout'), 'neutral')
})
