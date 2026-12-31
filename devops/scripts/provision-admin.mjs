import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import postgres from 'postgres'
import { nativeConnection } from '../../backend/native-db.mjs'
import { provisionNativeAdmin } from '../../backend/native-auth.mjs'

const root = path.resolve(import.meta.dirname, '..')
const envPath = path.join(root, '.env.local')

function parseEnvFile(filePath) {
  const out = {}
  if (!existsSync(filePath)) return out
  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx > 0) out[trimmed.slice(0, idx)] = trimmed.slice(idx + 1)
  }
  return out
}

function ask(question, hidden = false) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    if (hidden && process.stdin.isTTY) {
      const origWrite = rl._writeToOutput
      rl._writeToOutput = function (str) {
        if (str.startsWith(question)) origWrite.call(rl, question)
      }
    }
    rl.question(question, (ans) => {
      rl.close()
      if (hidden) process.stdout.write('\n')
      resolve(ans.trim())
    })
  })
}

async function main() {
  const env = { ...parseEnvFile(envPath), ...process.env }

  let email = (process.env.ADMIN_EMAIL || process.argv.slice(2).filter(arg => arg !== '--cloud')[0] || '').trim().toLowerCase()
  if (!email) email = (await ask('Admin email: ')).toLowerCase()
  if (!email || !email.includes('@')) throw new Error('A valid admin email is required.')

  let password = process.env.ADMIN_PASSWORD || ''
  if (!password) password = await ask('Admin password (min 10 chars): ', true)
  if (password.length < 10) throw new Error('Password must be at least 10 characters.')

  if (!process.argv.includes('--cloud')) {
    const owner = nativeConnection('softlab_owner')
    try {
      await provisionNativeAdmin(owner, email, password)
    } finally {
      await owner.end()
    }
    console.log('Local administrator provisioned.')
    return
  }

  const ownerUrl = env.OWNER_DATABASE_URL || env.DATABASE_URL
  const supabaseUrl = (env.SUPABASE_URL || '').replace(/\/+$/, '')
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || ''

  const missing = []
  if (!ownerUrl) missing.push('OWNER_DATABASE_URL (or DATABASE_URL)')
  if (!supabaseUrl || !supabaseUrl.startsWith('https://')) missing.push('SUPABASE_URL (https://<project-ref>.supabase.co)')
  if (!serviceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY (server CLI only, never expose to frontend)')

  if (missing.length) {
    throw new Error(`Missing Supabase Cloud configuration:\n  - ${missing.join('\n  - ')}`)
  }

  const authBaseUrl = `${supabaseUrl}/auth/v1`

  let displayName = (process.env.ADMIN_DISPLAY_NAME || process.argv.slice(2).filter(arg => arg !== '--cloud')[1] || '').trim()
  if (!displayName && process.stdin.isTTY && !process.env.ADMIN_EMAIL && !process.argv[2]) {
    displayName = await ask('Display name (optional, e.g. Casablanca): ')
  }
  const userMetadata = displayName ? { display_name: displayName, full_name: displayName } : undefined

  const createRes = await fetch(`${authBaseUrl}/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      ...(userMetadata ? { user_metadata: userMetadata } : {}),
    }),
  })

  let userId = ''
  if (createRes.ok) {
    const created = await createRes.json()
    userId = created.id || created.user?.id || ''
  } else {
    const listRes = await fetch(`${authBaseUrl}/admin/users?per_page=200`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    })
    if (!listRes.ok) throw new Error(`Supabase Auth admin API failed (${createRes.status})`)
    const listData = await listRes.json()
    const match = (listData.users || []).find((u) => (u.email || '').toLowerCase() === email)
    if (!match) throw new Error(`Failed to provision Supabase Auth user (${createRes.status})`)
    userId = match.id
    await fetch(`${authBaseUrl}/admin/users/${userId}`, {
      method: 'PUT',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        password,
        email_confirm: true,
        ...(userMetadata ? { user_metadata: userMetadata } : {}),
      }),
    })
  }

  if (!userId) throw new Error('Could not resolve administrator user UUID.')

  const sql = postgres(ownerUrl, {
    max: 1,
    ssl: {
      rejectUnauthorized: true,
      ...(env.DATABASE_CA_PEM ? { ca: env.DATABASE_CA_PEM.replaceAll('\\n', '\n') } : {}),
    },
    onnotice: () => {},
  })
  try {
    await sql`insert into softlab.admin_users(user_id) values(${userId}) on conflict do nothing`
    await sql`insert into softlab.admin_audit_logs(user_id, action) values(${userId}, 'admin_provisioned')`
  } finally {
    await sql.end()
  }

  console.log(`Provisioned Softlab administrator (${email}) -> softlab.admin_users (${userId.slice(0, 8)}…).`)
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
