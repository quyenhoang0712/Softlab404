import { fields, requireValue } from './validation.mjs'

// The guestbook: anyone may sign, an admin decides what others get to read.

export const NAME_MAX = 40
export const MESSAGE_MAX = 200
/** What a visitor leafs through: the newest ones. */
const SHOWN = 60
/** With this many still waiting the book takes no more: no one could flood the table. */
const WAITING_MAX = 500
/** What the admin sees of each kind at once. */
const LISTED = 200

/** One line of plain text: no line breaks, control characters, or marks that hide or reorder letters. */
const plain = (value) =>
  value
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g, '')
    .trim()

/** Something to read in it, not only spaces and joiners. */
const says = /[\p{L}\p{N}\p{P}\p{S}]/u

/** As the database counts them: by character, not by UTF-16 unit. */
const length = (text) => [...text].length

export function signature(input) {
  fields(input, ['name', 'message'])
  requireValue(typeof input.name === 'string' && typeof input.message === 'string')
  const name = plain(input.name), message = plain(input.message)
  requireValue(says.test(name) && length(name) <= NAME_MAX, 400, 'Invalid name')
  requireValue(says.test(message) && length(message) <= MESSAGE_MAX, 400, 'Invalid message')
  return { name, message }
}

export async function readGuestbook(sql) {
  const entries = await sql`select id, name, message, created_at from softlab.guestbook
    where status='approved' order by created_at desc limit ${SHOWN}`
  return { entries }
}

export async function sign(sql, { name, message }) {
  const [row] = await sql`insert into softlab.guestbook(name, message)
    select ${name}, ${message}
    where (select count(*) from softlab.guestbook where status='pending') < ${WAITING_MAX}
    returning id`
  requireValue(row, 429, 'The guestbook is full for now. Try again later.', 3600)
  return { id: row.id, status: 'pending' }
}

export async function listGuestbook(sql) {
  const list = (status) => sql`select id, name, message, created_at from softlab.guestbook
    where status=${status} order by created_at desc limit ${LISTED}`
  const [pending, approved] = [await list('pending'), await list('approved')]
  return { pending, approved }
}

/** Approves or deletes one; both are written in the audit log. */
export async function moderate(sql, userId, input) {
  fields(input, ['id', 'action'])
  requireValue(typeof input.id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(input.id))
  requireValue(['approve', 'delete'].includes(input.action))
  const approve = input.action === 'approve'
  await sql.begin(async (tx) => {
    const [row] = approve
      ? await tx`update softlab.guestbook set status='approved', approved_at=now() where id=${input.id} and status='pending' returning id`
      : await tx`delete from softlab.guestbook where id=${input.id} returning id`
    requireValue(row, 404, 'No such entry')
    await tx`insert into softlab.admin_audit_logs(user_id, action) values(${userId}, ${approve ? 'guestbook_approved' : 'guestbook_deleted'})`
  })
}
