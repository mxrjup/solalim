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

/**
 * Variables d'environnement pour lancer une partie avec la version de Node de son `.nvmrc`.
 * Une VM cloud peut avoir Node 22 en tête du PATH et Node 24 dans /opt/node24 (#227).
 * Rend {} si le Node courant suffit, ou si la bonne version n'est pas installée (rien de mieux à faire).
 */
export function nodeEnv(dir, { current = process.versions.node, exists = existsSync, pathVar = process.env.PATH ?? '' } = {}) {
  let wanted
  try {
    wanted = Number.parseInt(readFileSync(path.join(dir, '.nvmrc'), 'utf8').trim().replace(/^v/, ''), 10)
  } catch {
    return {}
  }
  if (!Number.isInteger(wanted) || Number.parseInt(current, 10) >= wanted) return {}
  const bin = `/opt/node${wanted}/bin`
  return exists(path.join(bin, 'node')) ? { PATH: `${bin}${path.delimiter}${pathVar}` } : {}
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
  // Seulement la fin de ligne finale : un trim() mangerait l'espace de tête de « git status --porcelain ».
  return r.status === 0 ? r.stdout.replace(/\s+$/, '') : ''
}

const QUOTED = /"(?:[^"\\]|\\.)*"|'[^']*'/g

/**
 * Vrai si la commande crée une PR : `gh pr create`, ou `gh api repos/<o>/<r>/pulls` en POST
 * (méthode donnée, ou champs -f/-F sans méthode : gh passe alors en POST).
 * shortcut: lecture à la regex, pas un vrai analyseur de shell ; passer à un analyseur si une commande composée échappe au test.
 */
export function isPrCreation(command = '') {
  const masked = command.replace(QUOTED, '""')
  if (/(?:^|[\s;&|(])gh\s+pr\s+create(?:\s|$)/.test(masked)) return true
  if (!/\bgh\s+api\b/.test(masked)) return false
  if (!/\brepos\/(?:[\w.{}$-]+\/[\w.{}$-]+|\$\{?\w+\}?)\/pulls["']?(?=\s|$)/.test(command)) return false
  const method = /(?:^|\s)(?:-X|--method)[ =]*(\w+)/i.exec(masked)
  if (method) return method[1].toUpperCase() === 'POST'
  return /(?:^|\s)(?:-[fF]|--field|--raw-field|--input)(?=[\s=]|$|\w)/.test(masked)
}

/** Branche de base de la PR : --base/-B (gh pr) ou -f base= (gh api), sinon origin/development, sinon origin/main. */
export function baseRef(command, cwd) {
  const unquoted = (command || '').replace(QUOTED, '""')
  // --base : seulement hors guillemets (un titre peut contenir « --base ») ; base= de gh api : guillemets permis.
  const m =
    /(?:^|\s)(?:--base|-B)[ =]+([\w./-]+)/.exec(unquoted) ||
    /(?:^|\s)(?:-[fF]|--field|--raw-field)[ =]*base=["']?([\w./-]+)/.exec(command || '')
  const candidates = [m && `origin/${m[1]}`, m && m[1], 'origin/development', 'origin/main'].filter(Boolean)
  return candidates.find((ref) => git(['rev-parse', '--verify', '--quiet', ref], cwd)) || null
}

/** Fichiers modifiés dans la branche (commits) et dans l'arbre de travail. */
export function changedFiles(base, cwd) {
  const committed = base ? git(['diff', '--name-only', `${base}...HEAD`], cwd) : ''
  const dirty = git(['status', '--porcelain'], cwd)
    .split('\n')
    .map((l) => l.slice(3).replace(/^.* -> /, '').replace(/^"(.*)"$/, '$1'))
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

/**
 * Lit le rapport de la revue. Rend null s'il n'y a pas de verdict sur la DERNIÈRE ligne.
 * La PR est bloquée si le verdict est PROBLEMES, ou si la section « Bloquant » n'est pas vide
 * (même quand le verdict dit OK : on ne fait pas confiance au verdict seul).
 */
export function parseReview(raw) {
  const lines = raw.replace(ANSI, '').trim().split('\n')
  const last = lines.length - 1
  const m = /^\W*VERDICT:\s*(OK|PROBLEMES)\W*$/i.exec(lines[last]?.trim() ?? '')
  if (!m) return null
  const verdict = m[1].toUpperCase()
  const bodyLines = lines.slice(0, last)
  const start = bodyLines.findIndex((l) => /^#{1,6}\s*bloquant/i.test(l.trim()))
  let section = ''
  if (start >= 0) {
    const rest = bodyLines.slice(start + 1)
    const end = rest.findIndex((l) => /^#{1,6}\s/.test(l.trim()))
    section = (end >= 0 ? rest.slice(0, end) : rest).join('\n')
  }
  const plain = section.replace(/[*_`>\s-]+/g, ' ').trim()
  const sectionHasItems = plain !== '' && !/^(rien|aucun|aucune|néant|none|n\/a)\b/i.test(plain)
  return {
    verdict,
    body: bodyLines.join('\n').trim(),
    blocking: verdict === 'PROBLEMES' || sectionHasItems,
    verdictContradicted: verdict === 'OK' && sectionHasItems,
  }
}
