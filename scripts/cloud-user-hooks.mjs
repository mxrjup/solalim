// Copies the hooks of the repo's .claude/settings.json into a user-level settings.json.
// Why: a cloud thread of a claude.ai project does not read the repo's hooks, but it may read ~/.claude/settings.json of the VM.
// The handlers are copied unchanged: Claude Code runs a handler that is defined in two settings files only once,
// so a cloud session that reads both files does not run the hooks twice.
// Usage: node cloud-user-hooks.mjs <repo settings.json> <user settings.json>. Safe to run again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [repoFile, userFile] = process.argv.slice(2)
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8') || '{}') : {})

const repoHooks = read(repoFile).hooks ?? {}
const user = read(userFile)
user.hooks ??= {}
for (const [event, groups] of Object.entries(repoHooks)) {
  const known = new Set((user.hooks[event] ??= []).map((g) => JSON.stringify(g)))
  for (const group of groups) if (!known.has(JSON.stringify(group))) user.hooks[event].push(group)
}
mkdirSync(path.dirname(userFile), { recursive: true })
writeFileSync(userFile, `${JSON.stringify(user, null, 2)}\n`)
console.log(`hooks: ${Object.keys(repoHooks).length} events copied to ${userFile}`)
