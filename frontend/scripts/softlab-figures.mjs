// What the glass board counts that only the repository knows, read when the site is built.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DAY = 86_400_000

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000 }).trim()

/** The commits up to `head`, and the days from the first to the last, both counted. */
function history(cwd, head) {
  const days = git(cwd, 'log', '--format=%as', head).split('\n').sort()
  return { commits: days.length, days: Math.round((Date.parse(days[days.length - 1]) - Date.parse(days[0])) / DAY) + 1 }
}

/** null when the whole history cannot be had: the board then leaves the figure out, rather than show a wrong one. */
function readHistory(cwd, env) {
  try {
    if (git(cwd, 'rev-parse', '--is-shallow-repository') === 'false') return history(cwd, 'HEAD')
  } catch { /* No repository here: ask GitHub. */ }
  const { VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: repo, VERCEL_GIT_COMMIT_SHA: head } = env
  if (!owner || !repo || !head) return null
  // Vercel copies only the last few commits. This takes all of them, without the files.
  const copy = mkdtempSync(join(tmpdir(), 'softlab-history-'))
  try {
    git(copy, 'clone', '--quiet', '--bare', '--filter=tree:0', `https://github.com/${owner}/${repo}.git`, '.')
    return history(copy, head)
  } catch {
    return null
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
}

export function softlabFigures({ cwd = ROOT, env = process.env } = {}) {
  const past = readHistory(cwd, env)
  if (!past) console.warn('[softlab-figures] no full git history: the glass board leaves out its days and commits')
  const bookLessons = ['ai20k', 'cv', 'python']
    .flatMap(book => readdirSync(join(ROOT, 'src/shared/content', book)))
    .filter(file => /^(?:day|lesson)-\d+\.md$/.test(file)).length
  return { days: past?.days ?? null, commits: past?.commits ?? null, bookLessons }
}
