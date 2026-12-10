#!/usr/bin/env node
// PreToolUse (Bash) : bloque les commandes dangereuses. Le texte entre guillemets est ignoré
// (sauf pour le SQL), pour ne pas bloquer un message de commit qui cite une commande.
import { allow, block, git, projectDir, readInput } from './lib.mjs'

const input = readInput()
const root = projectDir(input)
const cmd = input.tool_input?.command || ''
if (!cmd) allow('PreToolUse')

const bare = cmd.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""')
const PROTECTED = 'main|development'

const rules = [
  [/\brm\s+(?:-\w+\s+)*-\w*[rR]\w*\s+(?:-\w+\s+)*(?:\/|~|\$HOME|\.\.?|\*|\.\/\*)(?:\s|$)/, 'rm -r sur la racine, le dossier personnel ou le dossier courant'],
  [/\bgit\s+push\b[^;&|]*(?:\s--force\b|\s--force-with-lease\b|\s-f\b|\s\+\S)/, 'push forcé'],
  [new RegExp(`\\bgit\\s+push\\b[^;&|]*(?:\\s|:|/)(?:${PROTECTED})(?:\\s|$|;|&|\\|)`), 'push vers main ou development (passer par une PR)'],
  [/--no-verify\b/, "--no-verify (il saute les hooks git, dont commitlint)"],
  [/\bgit\s+reset\s+--hard\b/, 'git reset --hard'],
  [/\bgit\s+clean\s+-\w*f/, 'git clean -f'],
  [/\bgit\s+(?:checkout|restore)\s+(?:--\s+)?\.(?:\s|$)/, 'git checkout . / git restore . (perte des changements)'],
  [/\bgit\s+branch\s+-D\b/, 'git branch -D'],
  [/\bprisma\s+(?:migrate\s+reset|db\s+push\s+.*--force-reset)\b/, 'prisma migrate reset (efface la base)'],
  [/\bdocker(?:-|\s+)compose\b[^;&|]*\bdown\b[^;&|]*\s(?:-v|--volumes)\b/, 'docker compose down -v (efface les volumes : base et MinIO)'],
]
for (const [re, why] of rules) {
  if (re.test(bare)) block(`Commande bloquée : ${why}. Demander à Marius ou Wassim de la lancer à la main s'il le faut vraiment.`)
}
if (/\bDROP\s+(?:TABLE|DATABASE|SCHEMA)\b|\bTRUNCATE\s+TABLE\b/i.test(cmd)) {
  block('Commande bloquée : DROP/TRUNCATE sur la base. Utiliser une migration Prisma.')
}

// "git push" sans branche : bloqué si la branche courante est protégée.
if (/\bgit\s+push\b/.test(bare) && !new RegExp(`(?:\\s|:|/)(?:${PROTECTED})(?:\\s|$)`).test(bare)) {
  const current = git(['branch', '--show-current'], root)
  const hasRef = /\bgit\s+push\b(?:\s+-\S+)*\s+\S+\s+\S+/.test(bare)
  if (!hasRef && new RegExp(`^(?:${PROTECTED})$`).test(current)) {
    block(`Commande bloquée : la branche courante est ${current}. Créer une branche feat/..., fix/... ou chore/... puis faire une PR.`)
  }
}
allow('PreToolUse')
