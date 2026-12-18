// Build-time collector for the Room 01 "Deployment Journal".
// Reads commits made after the last curated release and turns them into
// bilingual journal entries. Never throws: without git it falls back to the
// Vercel commit env vars, and otherwise to an empty list.
import { execFileSync } from 'node:child_process'

export const BASELINE_COMMIT = '926b5a9'
export const BASELINE_VERSION = 'v1.4.0'
export const SHALLOW_LIMIT = 15

const FIELD = '\x1f'
const RECORD = '\x1e'

const CONVENTIONAL = /^(\w+)(\([^)]*\))?(!)?:\s*(.+)$/

/** Map a commit subject to a journal category and a cleaned-up description. */
export function classifyCommit(subject) {
  const match = CONVENTIONAL.exec(subject.trim())
  const type = match ? match[1].toLowerCase() : ''
  const rest = match ? match[4] : subject.trim()
  const text = rest.charAt(0).toUpperCase() + rest.slice(1)
  const category = type === 'feat' ? 'Added' : type === 'fix' ? 'Fixed' : 'Improved'
  return { category, text }
}

export function isMergeSubject(subject) {
  return /^Merge (branch|pull request|remote-tracking branch)\b/.test(subject)
}

/**
 * Group commits (newest first) by commit date into journal entries.
 * The newest group is labelled "Latest Updates" and carries the HEAD sha.
 */
export function buildAutoReleases(commits) {
  const groups = new Map()
  for (const c of commits) {
    if (!c.subject || isMergeSubject(c.subject)) continue
    if (!groups.has(c.date)) groups.set(c.date, [])
    groups.get(c.date).push(c)
  }
  const dates = [...groups.keys()].sort().reverse()
  return dates.map((date, index) => {
    const list = groups.get(date)
    const sha = list[0].sha
    const latest = index === 0
    return {
      version: `${BASELINE_VERSION}+${sha}`,
      date,
      commit: sha,
      status: 'deployed',
      auto: true,
      title: latest
        ? { en: 'Latest Updates', vi: 'Bản cập nhật mới nhất' }
        : { en: `Updates · ${date}`, vi: `Cập nhật ngày ${date}` },
      changes: list.map(c => {
        const { category, text } = classifyCommit(c.subject)
        return { category, text: { en: text, vi: text } }
      }),
    }
  })
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })
}

function readGitCommits(cwd) {
  if (git(['rev-parse', '--is-inside-work-tree'], cwd).trim() !== 'true') return null
  let range
  try {
    git(['cat-file', '-e', `${BASELINE_COMMIT}^{commit}`], cwd)
    range = [`${BASELINE_COMMIT}..HEAD`]
  } catch {
    range = ['-n', String(SHALLOW_LIMIT), 'HEAD'] // shallow clone: baseline not available
  }
  const out = git(['log', '--no-merges', `--format=%h${FIELD}%cI${FIELD}%s${RECORD}`, ...range], cwd)
  return out
    .split(RECORD)
    .map(r => r.trim())
    .filter(Boolean)
    .map(r => {
      const [sha, iso, subject] = r.split(FIELD)
      return { sha, date: iso.slice(0, 10), subject }
    })
}

function commitsFromEnv(env, now) {
  const sha = env.VERCEL_GIT_COMMIT_SHA
  const message = env.VERCEL_GIT_COMMIT_MESSAGE
  if (!sha || !message) return []
  return [{ sha: sha.slice(0, 7), date: now.toISOString().slice(0, 10), subject: message.split('\n')[0] }]
}

/** Collect auto journal entries. Safe to call anywhere; returns [] on any failure. */
export function collectDeploymentLog({ cwd = process.cwd(), env = process.env, now = new Date() } = {}) {
  try {
    const commits = readGitCommits(cwd)
    if (commits) return buildAutoReleases(commits)
  } catch {
    // no git binary, no .git directory, or unreadable history
  }
  try {
    return buildAutoReleases(commitsFromEnv(env, now))
  } catch {
    return []
  }
}

/** Vite plugin exposing the entries as `virtual:deployment-log`. */
export function deploymentLogPlugin() {
  const id = 'virtual:deployment-log'
  const resolved = '\0' + id
  return {
    name: 'softlab-deployment-log',
    resolveId(source) {
      return source === id ? resolved : null
    },
    load(source) {
      if (source !== resolved) return null
      return `export default ${JSON.stringify(collectDeploymentLog())}`
    },
  }
}
