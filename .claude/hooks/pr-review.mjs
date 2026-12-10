#!/usr/bin/env node
// PreToolUse (création de PR) : un agent séparé (claude -p) relit les changements
// avec le skill code-review et renvoie à l'agent parent ce qui va et ce qui ne va pas.
//  - Problèmes trouvés : la PR est bloquée une fois, avec le rapport.
//  - Aucun problème : la PR passe, le rapport est donné à l'agent.
//  - Même commit déjà relu : pas de seconde revue (l'agent a vu le rapport et décide).
//  - Claude absent, pas connecté ou en erreur : la PR n'est pas bloquée (on prévient l'agent).
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { allow, baseRef, block, git, parseReview, projectDir, readInput, run, tail } from './lib.mjs'

if (process.env.CLAUDE_PR_REVIEW_RUNNING) allow('PreToolUse') // pas de boucle

const input = readInput()
const root = projectDir(input)
const base = baseRef(input.tool_input?.command, root)
const head = git(['rev-parse', 'HEAD'], root)
if (!base || !head) allow('PreToolUse', 'Revue non lancée : branche de base introuvable (git fetch origin).')

const diffStat = git(['diff', '--shortstat', `${base}...HEAD`], root)
if (!diffStat) allow('PreToolUse') // rien à relire

// Mémoire de la revue, dans .git : rien à versionner.
const gitDir = path.resolve(root, git(['rev-parse', '--git-dir'], root) || '.git')
const cacheDir = path.join(gitDir, 'claude-pr-review')
const stamp = path.join(cacheDir, head)
if (existsSync(stamp)) {
  allow('PreToolUse', 'Ce commit a déjà été relu par le subagent de revue. Pas de nouvelle revue.')
}

const prompt = `Tu es le relecteur d'une pull request. Utilise le skill code-review (outil Skill, niveau medium) sur les changements de la branche courante par rapport à ${base} (git diff ${base}...HEAD, ${diffStat.trim()}). Règles du projet : CLAUDE.md et .claude/rules/. Ne modifie aucun fichier.
Écris le rapport en français simple et court, avec ces trois parties :
## Bloquant
(bugs, failles, règle de CLAUDE.md non respectée, avec fichier:ligne. Écrire "rien" s'il n'y a rien.)
## À améliorer
(points non bloquants)
## Ce qui va bien
(2 ou 3 points)
Termine par une dernière ligne seule : VERDICT: OK (rien de bloquant) ou VERDICT: PROBLEMES.`

const r = await run(
  'claude',
  [
    '-p',
    prompt,
    '--allowedTools', 'Read,Grep,Glob,Skill,Agent,Task,Bash(git diff:*),Bash(git log:*),Bash(git show:*),Bash(git status:*)',
    '--disallowedTools', 'Edit,Write,NotebookEdit',
    '--no-session-persistence',
    '--max-budget-usd', '3',
  ],
  { cwd: root, timeoutMs: 420_000, env: { CLAUDE_PR_REVIEW_RUNNING: '1' } },
)

const report = r.out.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').trim()
const review = parseReview(report)
if (r.code !== 0 || r.timedOut || !review) {
  allow(
    'PreToolUse',
    `Revue automatique non terminée (${r.timedOut ? 'délai dépassé' : 'erreur ou pas de verdict'}). La PR n'est pas bloquée. Fin de la sortie :\n${tail(report, 15)}`,
  )
}

mkdirSync(cacheDir, { recursive: true })
writeFileSync(stamp, new Date().toISOString())

if (!review.blocking) {
  allow('PreToolUse', `Revue de code (skill code-review) : rien de bloquant.\n\n${review.body}`)
}
block(
  `PR bloquée une fois : la revue de code (skill code-review) a trouvé des problèmes${review.verdictContradicted ? " (le verdict disait OK, mais la section Bloquant n'est pas vide)" : ''}.\n\n${review.body}\n\nCorriger les points bloquants et faire un commit, puis relancer la création de la PR. Si un point est faux ou voulu, relancer la même commande sans changer le code : la revue ne sera pas refaite pour ce commit.`,
)
