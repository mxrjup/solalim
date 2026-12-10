// Règles de guard-bash.mjs, séparées pour pouvoir les tester. C'est un filet de sécurité
// contre les erreurs, pas une barrière de sécurité : un agent déterminé peut le contourner.
const PROTECTED = new Set(['main', 'development'])
const BLANK_QUOTES = /"(?:[^"\\]|\\.)*"|'[^']*'/g

/** Découpe une commande en mots, en gardant le texte entre guillemets sans les guillemets. */
function tokenize(segment) {
  return (segment.match(/"(?:[^"\\]|\\.)*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/^(["'])(.*)\1$/s, '$2'))
}

/** Si la commande est un "git push", rend ses arguments (sans les options globales de git). */
function pushArgs(tokens) {
  let i = tokens.findIndex((t) => t === 'git')
  if (i < 0) return null
  i += 1
  while (i < tokens.length && tokens[i].startsWith('-')) {
    i += /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(tokens[i]) ? 2 : 1
  }
  return tokens[i] === 'push' ? tokens.slice(i + 1) : null
}

function checkPush(args, currentBranch) {
  const flags = args.filter((a) => a.startsWith('-'))
  if (flags.some((f) => /^(--force(-with-lease|-if-includes)?(=.*)?|-[a-zA-Z]*f[a-zA-Z]*)$/.test(f))) return 'push forcé'
  if (flags.some((f) => /^--(all|mirror|delete)$/.test(f) || f === '-d')) return 'push de toutes les branches ou suppression de branche distante'
  const positional = args.filter((a) => !a.startsWith('-'))
  const refspecs = positional.slice(1)
  if (refspecs.some((r) => r.startsWith('+'))) return 'push forcé'
  if (refspecs.some((r) => r.startsWith(':'))) return 'suppression de branche distante'
  const targets = refspecs.map((r) => (r.includes(':') ? r.split(':').pop() : r).replace(/^refs\/heads\//, ''))
  if (targets.some((t) => PROTECTED.has(t))) return 'push vers main ou development (passer par une PR)'
  // Pas de branche donnée, ou HEAD : on pousse la branche courante.
  if ((refspecs.length === 0 || refspecs.includes('HEAD')) && PROTECTED.has(currentBranch)) {
    return `push depuis la branche protégée ${currentBranch} (créer une branche feat/, fix/ ou chore/)`
  }
  return null
}

const RULES = [
  [/\brm\s+(?:-\w+\s+)*-\w*[rR]\w*\s+(?:-\w+\s+)*(?:\/|~\/?|\$HOME\/?|\.\.?\/?|\*|\.\/\*)(?:\s|$)/, 'rm -r sur la racine, le dossier personnel ou le dossier courant'],
  [/--no-verify\b/, '--no-verify (il saute les hooks git, dont commitlint)'],
  [/\bgit\s+(?:-\S+\s+\S+\s+)*reset\s+--hard\b/, 'git reset --hard'],
  [/\bgit\s+(?:-\S+\s+\S+\s+)*clean\s+-\w*f/, 'git clean -f'],
  [/\bgit\s+(?:-\S+\s+\S+\s+)*(?:checkout|restore)\s+(?:--\s+)?\.(?:\s|$)/, 'git checkout . / git restore . (perte des changements)'],
  [/\bgit\s+(?:-\S+\s+\S+\s+)*branch\s+-D\b/, 'git branch -D'],
  [/\bprisma\s+(?:migrate\s+reset|db\s+push\s+.*--force-reset)\b/, 'prisma migrate reset (efface la base)'],
  [/\bdocker(?:-|\s+)compose\b[^;&|]*\bdown\b[^;&|]*\s(?:-v|--volumes)\b/, 'docker compose down -v (efface les volumes : base et MinIO)'],
]

/** Rend la raison du blocage (texte), ou null si la commande est permise. */
export function checkCommand(command, currentBranch = '', depth = 0) {
  if (!command) return null
  const bare = command.replace(BLANK_QUOTES, '""')
  for (const [re, why] of RULES) if (re.test(bare)) return why
  if (/\bDROP\s+(?:TABLE|DATABASE|SCHEMA)\b|\bTRUNCATE\s+TABLE\b/i.test(command)) return 'DROP/TRUNCATE sur la base (utiliser une migration Prisma)'

  for (const segment of command.split(/&&|\|\||;|\||\n/)) {
    const args = pushArgs(tokenize(segment))
    if (args) {
      const why = checkPush(args, currentBranch)
      if (why) return why
    }
  }
  // bash -c "...", sh -c '...', eval "..." : on relit le texte lancé.
  if (depth < 2) {
    for (const m of command.matchAll(/\b(?:(?:ba|z|da)?sh\s+-\w*c|eval)\s+("(?:[^"\\]|\\.)*"|'[^']*')/g)) {
      const why = checkCommand(m[1].slice(1, -1), currentBranch, depth + 1)
      if (why) return why
    }
  }
  return null
}
