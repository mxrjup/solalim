// Copies the hooks of the repo's .claude/settings.json into a user-level settings.json.
// Why: a cloud thread of a claude.ai project does not read the repo's hooks, but it may read ~/.claude/settings.json of the VM.
// "$CLAUDE_PROJECT_DIR" is replaced by the real repo path: a cloud thread starts in the parent folder (/home/user),
// so the variable would point there and every hook would fail with "Cannot find module" (a non-blocking error).
// shortcut: the copied commands differ from the repo ones, so a session that reads both files runs each hook twice. Harmless, fix if it is slow.
// Usage: node cloud-user-hooks.mjs <repo settings.json> <user settings.json>. Safe to run again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [repoFile, userFile] = process.argv.slice(2)
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8') || '{}') : {})

const root = path.resolve(path.dirname(repoFile), '..')
const pin = (command) => (command.includes('$CLAUDE_PROJECT_DIR') ? `CLAUDE_PROJECT_DIR='${root}' ${command.replaceAll('$CLAUDE_PROJECT_DIR', root)}` : command)
const pinGroup = (group) => ({ ...group, hooks: group.hooks.map((h) => (h.command ? { ...h, command: pin(h.command) } : h)) })

const repoHooks = read(repoFile).hooks ?? {}
const user = read(userFile)
user.hooks ??= {}
for (const [event, groups] of Object.entries(repoHooks)) {
  // Also drops the unpinned copy that an earlier version of this script wrote.
  const old = new Set(groups.map((g) => JSON.stringify(g)))
  user.hooks[event] = (user.hooks[event] ?? []).filter((g) => !old.has(JSON.stringify(g)))
  const known = new Set(user.hooks[event].map((g) => JSON.stringify(g)))
  for (const group of groups.map(pinGroup)) if (!known.has(JSON.stringify(group))) user.hooks[event].push(group)
}
mkdirSync(path.dirname(userFile), { recursive: true })
writeFileSync(userFile, `${JSON.stringify(user, null, 2)}\n`)
console.log(`hooks: ${Object.keys(repoHooks).length} events copied to ${userFile}`)
