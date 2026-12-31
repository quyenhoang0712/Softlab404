import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import postgres from 'postgres'

const home = path.resolve(process.env.SOFTLAB_DATA_DIR || path.join(homedir(), 'Library/Application Support/SoftLab'))
const cluster = path.join(home, 'postgres16')
const migrations = new URL('./supabase/migrations/', import.meta.url)
const port = '5432' // Unix socket suffix only.

export function nativeConnection(user = 'softlab_app') {
  return postgres({ path: path.join(home, '.s.PGSQL.' + port), user, database: 'postgres',
    max: 2, ssl: false, connect_timeout: 3, onnotice: () => {} })
}

async function initialize(owner) {
  await owner.begin(async sql => {
    await sql`create table if not exists public.native_migrations (name text primary key)`
    const applied = new Set((await sql`select name from public.native_migrations`).map(row => row.name))
    if (!applied.size) {
      await sql`create table public.native_secret (value text not null)`
      await sql`insert into public.native_secret values (${randomBytes(32).toString('hex')})`
      await sql`create schema auth`
      await sql`create table auth.users (id uuid primary key default gen_random_uuid(), email text unique not null,
        salt bytea not null, password_hash bytea not null)`
    }
    for (const name of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
      if (applied.has(name)) continue
      const source = readFileSync(new URL(name, migrations), 'utf8')
      // The checked-in scripts wrap themselves in transactions. Record their receipt in the same transaction.
      await sql.unsafe(source.replace(/^begin;\s*/i, '').replace(/commit;\s*$/i, ''))
      await sql`insert into public.native_migrations values (${name})`
    }
    if (!applied.size) {
      await sql`create role softlab_app login in role softlab_backend`
      await sql`grant usage on schema auth to softlab_app`
      await sql`grant select on auth.users to softlab_app`
      await sql`update softlab.system_settings set dataset='test' where singleton`
    }
  })
}

export async function startDatabase(onExit) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const stat = lstatSync(home)
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077))
    throw new Error('SOFTLAB_DATA_DIR must be a private directory owned by the current user (mode 0700).')
  const bin = process.env.SOFTLAB_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin'
  const binary = name => path.join(bin, name)
  if (!existsSync(binary('postgres'))) throw new Error('Install PostgreSQL 16 with brew install postgresql@16, or set SOFTLAB_PG_BIN.')
  if (!existsSync(cluster)) {
    const temp = mkdtempSync(path.join(home, 'init-'))
    execFileSync(binary('initdb'), ['-D', temp, '-U', 'softlab_owner', '--auth-local=trust',
      '--auth-host=reject', '--encoding=UTF8', '--locale=C'], { stdio: 'inherit' })
    renameSync(temp, cluster)
  }
  if (readFileSync(path.join(cluster, 'PG_VERSION'), 'utf8').trim() !== '16')
    throw new Error('This local data directory requires its original PostgreSQL major version.')
  const pg = spawn(binary('postgres'), ['-D', cluster, '-k', home, '-p', port,
    '-c', 'listen_addresses=', '-c', 'unix_socket_permissions=0700'], { stdio: 'inherit' })
  let closing = false
  const done = once(pg, 'exit')
  done.then(() => { if (!closing) onExit() }, () => onExit())
  const owner = nativeConnection('softlab_owner')
  let maintenance
  const close = async () => {
    closing = true
    clearInterval(maintenance)
    await owner.end({ timeout: 2 })
    pg.kill('SIGINT') // PostgreSQL fast shutdown flushes the WAL and disconnects clients.
    await done
  }
  try {
    let ready = false
    for (let attempt = 0; attempt < 150 && pg.exitCode === null && !pg.signalCode; attempt++) {
      const file = path.join(cluster, 'postmaster.pid')
      const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []
      if (lines[0] === String(pg.pid) && lines[7]?.trim() === 'ready') { ready = true; break }
      await delay(100)
    }
    if (!ready) throw new Error('Private PostgreSQL did not start. Check the server messages above.')
    await initialize(owner)
    await owner`select softlab.maintain()`
    maintenance = setInterval(() => owner`select softlab.maintain()`.catch(err => console.error(err.message)), 86400000)
    const [secret] = await owner`select value from public.native_secret`
    return { close, rateLimitSecret: secret.value }
  } catch (error) {
    await close()
    throw error
  }
}
