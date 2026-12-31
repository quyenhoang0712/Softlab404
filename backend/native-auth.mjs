import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)

export async function verifyPassword(sql, email, password) {
  const [user] = await sql`select id, salt, password_hash from auth.users where email=${email}`
  const key = await derive(password, user?.salt ?? Buffer.alloc(16), 64)
  return user && timingSafeEqual(key, user.password_hash) ? user : null
}

export async function provisionNativeAdmin(owner, email, password) {
  const salt = randomBytes(16)
  const hash = await derive(password, salt, 64)
  await owner.begin(async sql => {
    const [user] = await sql`insert into auth.users(email,salt,password_hash) values (${email},${salt},${hash})
      on conflict(email) do update set salt=excluded.salt,password_hash=excluded.password_hash returning id`
    await sql`insert into softlab.admin_users values (${user.id}) on conflict do nothing`
    await sql`delete from softlab.admin_sessions where user_id=${user.id}`
    await sql`insert into softlab.admin_audit_logs(user_id,action) values (${user.id},'admin_provisioned')`
  })
}
