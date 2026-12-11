// Cloud-only setup, called by session-context.mjs on SessionStart (startup, resume).
// Local sessions: returns at once and does nothing. Never throws: a failed step is reported, not fatal.
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { run, tail } from './lib.mjs'

export const isCloud = () => process.env.CLAUDE_CODE_REMOTE === 'true'

// Same variables as CI: the Cypress binary host is not reachable from cloud sessions, and husky needs no hooks there.
const NPM_ENV = { CYPRESS_INSTALL_BINARY: '0', HUSKY: '0' }

async function npmCi(root, area) {
  const dir = path.join(root, area)
  const lock = path.join(dir, 'package-lock.json')
  if (!existsSync(lock)) return `${area}: no package-lock.json, skipped`
  // The stamp lives inside node_modules: "npm ci" deletes the folder first, so a failed install leaves no stamp.
  const hash = createHash('sha256').update(readFileSync(lock)).digest('hex')
  const stamp = path.join(dir, 'node_modules', '.cloud-setup-hash')
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === hash) return `${area}: node_modules already up to date`
  const r = await run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir, timeoutMs: 280_000, env: NPM_ENV })
  if (r.code !== 0) return `${area}: npm ci FAILED (${r.timedOut ? 'timeout' : `code ${r.code}`})\n${tail(r.out, 15)}`
  writeFileSync(stamp, hash)
  return `${area}: npm ci ok`
}

async function graphify() {
  // The folder of "uv tool" executables is not always in PATH in cloud sessions.
  const dirResult = await run('uv', ['tool', 'dir', '--bin'], { timeoutMs: 30_000 })
  if (dirResult.code !== 0) return 'graphify: uv not found, skipped'
  const binDir = dirResult.out.trim().split('\n').pop()
  const exe = path.join(binDir, 'graphify')
  if (!existsSync(exe)) {
    const r = await run('uv', ['tool', 'install', 'graphifyy'], { timeoutMs: 240_000 })
    if (r.code !== 0) return `graphify: uv tool install FAILED\n${tail(r.out, 10)}`
  }
  // Later Bash commands of the session find "graphify" through CLAUDE_ENV_FILE.
  if (process.env.CLAUDE_ENV_FILE && !(process.env.PATH ?? '').split(path.delimiter).includes(binDir)) {
    appendFileSync(process.env.CLAUDE_ENV_FILE, `export PATH="${binDir}:$PATH"\n`)
  }
  const r = await run(exe, ['install', '--platform', 'claude'], { timeoutMs: 60_000 })
  if (r.code !== 0) return `graphify: "graphify install" FAILED\n${tail(r.out, 10)}`
  return 'graphify: ok'
}

// The container writes its own ~/.gitconfig (Claude, signed with Claude's key) after the setup script, so this runs at every start.
// Signing is off: a commit signed with Claude's key under the name of the person would be false.
async function gitIdentity() {
  const { GIT_USER_NAME: name, GIT_USER_EMAIL: email } = process.env
  if (!name || !email) return 'git: GIT_USER_NAME or GIT_USER_EMAIL not set, identity unchanged'
  for (const [k, v] of [['user.name', name], ['user.email', email], ['commit.gpgsign', 'false']]) {
    const r = await run('git', ['config', '--global', k, v], { timeoutMs: 10_000 })
    if (r.code !== 0) return `git: "git config ${k}" FAILED\n${tail(r.out, 5)}`
  }
  return `git: commits as ${name}, unsigned`
}

/** Installs dependencies and graphify in cloud sessions. Returns one status line (or more) per step. */
export async function cloudSetup(root) {
  if (!isCloud()) return []
  return Promise.all([npmCi(root, 'front'), npmCi(root, 'back'), graphify(), gitIdentity()])
}
