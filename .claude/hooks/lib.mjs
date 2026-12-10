// Fonctions communes aux hooks Claude Code du projet. Node seul, sans dépendance.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g

/** Lit le JSON que Claude Code envoie sur stdin. */
export function readInput() {
  try {
    return JSON.parse(readFileSync(0, 'utf8') || '{}')
  } catch {
    return {}
  }
}

/** Racine du projet. */
export function projectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()
}

/** Garde les dernières lignes d'une sortie, sans les codes de couleur. */
export function tail(text, lines = 80) {
  const all = text.replace(ANSI, '').trimEnd().split('\n')
  const cut = all.length > lines ? ['[...]', ...all.slice(-lines)] : all
  return cut.join('\n')
}

/** Lance une commande. Rend { code, out, timedOut }. Ne lève jamais d'erreur. */
export function run(cmd, args, { cwd, timeoutMs = 300_000, env = {}, input } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', CI: '1', ...env },
      shell: process.platform === 'win32',
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let out = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('error', (e) => {
      clearTimeout(timer)
      resolve({ code: 127, out: out + String(e), timedOut })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code: code ?? 1, out, timedOut })
    })
    child.stdin.on('error', () => {}) // le processus peut finir sans lire stdin
    child.stdin.end(input ?? '')
  })
}

export function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : ''
}

/** Branche de base de la PR : --base/-B de la commande, sinon origin/development, sinon origin/main. */
export function baseRef(command, cwd) {
  const m = /(?:--base|-B)[ =]+["']?([\w./-]+)/.exec(command || '')
  const candidates = [m && `origin/${m[1]}`, m && m[1], 'origin/development', 'origin/main'].filter(Boolean)
  return candidates.find((ref) => git(['rev-parse', '--verify', '--quiet', ref], cwd)) || null
}

/** Fichiers modifiés dans la branche (commits) et dans l'arbre de travail. */
export function changedFiles(base, cwd) {
  const committed = base ? git(['diff', '--name-only', `${base}...HEAD`], cwd) : ''
  const dirty = git(['status', '--porcelain'], cwd)
    .split('\n')
    .map((l) => l.slice(3).replace(/^.* -> /, ''))
    .join('\n')
  return [...new Set(`${committed}\n${dirty}`.split('\n').filter(Boolean))]
}

export const hasBin = (dir, bin) => existsSync(path.join(dir, 'node_modules', '.bin', bin))

/** Bloque l'action : le texte va à l'agent. Code 2 = blocage pour PreToolUse, retour d'erreur pour PostToolUse. */
export function block(message) {
  process.stderr.write(`${message}\n`)
  process.exit(2)
}

/** Laisse passer, avec une information pour l'agent. */
export function allow(event, context) {
  if (context) {
    process.stdout.write(
      JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: context } }),
    )
  }
  process.exit(0)
}
