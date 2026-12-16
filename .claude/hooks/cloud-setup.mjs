// Cloud-only setup, called by session-context.mjs on SessionStart (startup, resume).
// Local sessions: returns at once and does nothing. Never throws: a failed step is reported, not fatal.
import { createHash } from 'node:crypto'
import { appendFileSync, closeSync, existsSync, linkSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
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

async function graphify(root) {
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
  return `graphify: ok${await graphifyGraph(exe, root)}`
}

// Graph of front/, back/ and scripts/ (the scope is set in .graphifyignore). "--code-only" is a local AST pass:
// no LLM call, no API key, no token. "--no-label" keeps "cluster-only" from asking an LLM to name the communities.
// A failure only costs the graph: the session starts anyway. --force rebuilds the whole graph at "resume".
async function graphifyGraph(exe, root) {
  const start = Date.now()
  let incomplete = ''
  for (const args of [['extract', '.', '--code-only', '--force'], ['cluster-only', '.', '--no-label', '--no-viz']]) {
    const r = await run(exe, args, { cwd: root, timeoutMs: 120_000 })
    if (r.code !== 0) return `, graph FAILED ("graphify ${args[0]}", ${r.timedOut ? 'timeout' : `code ${r.code}`})\n${tail(r.out, 10)}`
    // "extract" exits 0 even when some files could not be read (.sql without graphifyy[sql]).
    if (/AST extraction incomplete/.test(r.out)) incomplete = ', some files skipped'
  }
  return `, graph built${incomplete} in ${((Date.now() - start) / 1000).toFixed(1)} s (graphify-out/, 0 token)`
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

// A cloud session reads the repo hooks and their copy in ~/.claude/settings.json (scripts/cloud-user-hooks.mjs),
// so two SessionStart hooks start at the same time. Without a lock, both run "npm ci" in the same folder
// and "git config --global" on the same file ("could not lock config file"). The lock lets one copy run, the other skips.
const STALE_LOCK_MS = 10 * 60_000

export const lockPath = (root) =>
  path.join(tmpdir(), `solalim-cloud-setup-${createHash('sha256').update(root).digest('hex').slice(0, 12)}.lock`)

// The lock holds the PID of the copy that runs the setup. It is free again when that process is dead (setup killed)
// or when it is older than STALE_LOCK_MS (PID reused, or a file without PID).
function lockOwner(file) {
  const ageMs = Date.now() - statSync(file).mtimeMs
  const pid = Number(readFileSync(file, 'utf8'))
  let alive = true // a file without PID yet: the other copy has just created it
  if (pid > 0) {
    try {
      process.kill(pid, 0)
    } catch (error) {
      alive = error.code === 'EPERM'
    }
  }
  return { pid, ageMs, free: !alive || ageMs >= STALE_LOCK_MS }
}

function create(file) {
  const fd = openSync(file, 'wx')
  writeSync(fd, String(process.pid))
  closeSync(fd)
}

/** Returns null when the lock is taken, or the reason to skip the setup. */
function takeLock(file) {
  try {
    create(file)
    return null
  } catch (error) {
    if (error.code !== 'EEXIST') return null // no lock possible: run anyway, as before
  }
  try {
    const owner = lockOwner(file)
    if (!owner.free) return `already running in another copy of this hook (PID ${owner.pid || '?'}, started ${Math.round(owner.ageMs / 1000)} s ago)`
    // Take-over: rename is atomic, so only one copy gets the old lock. If the renamed file is no longer free,
    // another copy took it over just before: put it back and skip.
    const old = `${file}.${process.pid}.old`
    renameSync(file, old)
    if (!lockOwner(old).free) {
      try {
        linkSync(old, file)
      } catch {}
      rmSync(old, { force: true })
      return 'already running in another copy of this hook'
    }
    rmSync(old, { force: true })
    create(file)
    return null
  } catch {
    return 'another copy of this hook took over the lock left by a stopped setup'
  }
}

/** Installs dependencies and graphify in cloud sessions. Returns one status line (or more) per step. */
export async function cloudSetup(root) {
  if (!isCloud()) return []
  const lock = lockPath(root)
  const skip = takeLock(lock)
  if (skip) return [`cloud setup: skipped, ${skip}. If nothing is installed, delete ${lock} and restart the session.`]
  try {
    return await Promise.all([npmCi(root, 'front'), npmCi(root, 'back'), graphify(root), gitIdentity()])
  } finally {
    rmSync(lock, { force: true })
  }
}
