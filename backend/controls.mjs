import { TOPICS } from '../shared/libraryTopics.mjs'
import { TOOL_REGISTRY } from '../shared/tools.mjs'
import { ROOM_REGISTRY } from '../shared/rooms.mjs'
import { fields, requireValue } from './validation.mjs'

const implementedRooms = ROOM_REGISTRY.filter((room) => room.implemented).map((room) => room.id)
const registeredTools = TOOL_REGISTRY.map((tool) => tool.id)
const switches = [...implementedRooms, 'maintenance', ...registeredTools]
const chapters = new Set(TOPICS.map(topic => 'chapter-' + topic.id))
function localized(value, max, required = false) {
  fields(value, ['en', 'vi'])
  for (const lang of ['en', 'vi']) {
    requireValue(typeof value[lang] === 'string' && value[lang].length <= max && (!required || value[lang].trim()))
  }
}
function validate(input) {
  fields(input, ['revision', 'key', 'value'])
  const { key, value, revision } = input
  requireValue(Number.isSafeInteger(revision) && revision >= 0)
  if (switches.includes(key)) requireValue(typeof value === 'boolean')
  else if (key === 'notice') localized(value, 240)
  else if (key === 'assistant') localized(value, 2000)
  else if (chapters.has(key)) {
    fields(value, ['published', 'title', 'note'])
    requireValue(typeof value.published === 'boolean')
    localized(value.title, 120, true)
    localized(value.note, 2000, true)
  } else requireValue(false)
}

export async function readControls(sql, publicOnly = false) {
  const [row] = await sql`select controls_revision as revision, controls from softlab.system_settings where singleton`
  if (!publicOnly) return row
  const publicEntries = Object.entries(row.controls).flatMap(([key, value]) => {
    if (switches.includes(key) || key === 'notice') return [[key, value]]
    if (chapters.has(key)) return [[key, value.published ? value : { published: false }]]
    return []
  })
  return { revision: row.revision, controls: Object.fromEntries(publicEntries) }
}

export async function updateControls(sql, userId, input) {
  validate(input)
  return sql.begin(async tx => {
    const patch = { [input.key]: input.value }
    const [row] = await tx`update softlab.system_settings
      set controls = controls || ${tx.json(patch)}::jsonb, controls_revision = controls_revision + 1
      where singleton and controls_revision = ${input.revision}
      returning controls_revision as revision, controls`
    requireValue(row, 409, 'Configuration changed. Reload before saving.')
    await tx`insert into softlab.admin_audit_logs(user_id,action) values (${userId},${'update_' + input.key})`
    return row
  })
}
