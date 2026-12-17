#!/usr/bin/env node
// PreToolUse (création de PR) : un agent séparé (claude -p) relit les changements
// en lecture seule (Read, Grep, Glob sur un fichier de diff) et renvoie à l'agent parent ce qui va et ce qui ne va pas.
//  - Problèmes trouvés : la PR est bloquée une fois, avec le rapport.
//  - Aucun problème : la PR passe, le rapport est donné à l'agent.
//  - Même commit déjà relu : pas de seconde revue (l'agent a vu le rapport et décide).
//  - Claude absent, pas connecté ou en erreur : la PR n'est pas bloquée (on prévient l'agent).
//  - Session cloud (CLAUDE_CODE_REMOTE=true) : un claude -p imbriqué n'a pas de connexion. Le hook bloque une fois par
//    branche et demande à l'agent de la session de lancer lui-même la revue (subagent code-reviewer du projet).
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { allow, baseRef, block, git, isPrCreation, parseReview, projectDir, readInput, run, tail } from './lib.mjs'

if (process.env.CLAUDE_PR_REVIEW_RUNNING) allow('PreToolUse') // pas de boucle

const input = readInput()
// Une commande Bash qui ne crée pas de PR n'est pas concernée (settings.json lance ce hook pour toute commande `gh`).
if (input.tool_input?.command !== undefined && !isPrCreation(input.tool_input.command)) allow('PreToolUse')
const root = projectDir(input)
const base = baseRef(input.tool_input?.command, root)
const head = git(['rev-parse', 'HEAD'], root)
if (!base || !head) allow('PreToolUse', 'Revue non lancée : branche de base introuvable (git fetch origin).')

const diffStat = git(['diff', '--shortstat', `${base}...HEAD`], root)
if (!diffStat) allow('PreToolUse') // rien à relire

// Mémoire de la revue, dans .git : rien à versionner.
const gitDir = path.resolve(root, git(['rev-parse', '--git-dir'], root) || '.git')
const cacheDir = path.join(gitDir, 'claude-pr-review')
const cloud = process.env.CLAUDE_CODE_REMOTE === 'true'
// Cloud : une demande par branche. Après les corrections de la revue, le nouveau commit ne doit pas redemander une revue.
const branch = git(['branch', '--show-current'], root) || head
const stamp = path.join(cacheDir, cloud ? `cloud-${branch.replace(/[^\w.-]/g, '_')}` : head)
if (existsSync(stamp)) {
  allow(
    'PreToolUse',
    cloud ? 'La revue de cette branche a déjà été demandée. Pas de nouvelle demande.' : 'Ce commit a déjà été relu par le subagent de revue. Pas de nouvelle revue.',
  )
}

if (cloud) {
  mkdirSync(cacheDir, { recursive: true })
  writeFileSync(stamp, new Date().toISOString())
  // Le subagent code-reviewer n'a pas Bash (#221) : il lit le diff dans ce fichier.
  const diffFile = `${stamp}.diff`
  writeFileSync(diffFile, git(['diff', `${base}...HEAD`], root) ?? '')
  block(
    `PR bloquée une fois : revue de code demandée (session cloud, pas de claude -p). Lancer le subagent code-reviewer sur les changements de la branche (${diffStat.trim()}) : lui donner le fichier ${diffFile} (sortie de git diff ${base}...HEAD), car il n'a pas Bash. Règles du projet : CLAUDE.md et .claude/rules/. Il ne doit modifier aucun fichier.\nCorriger les points bloquants (bugs, failles, règle de CLAUDE.md non respectée), faire un commit, puis relancer la même commande de création de PR. La revue ne sera pas redemandée pour cette branche. Si un point est faux ou voulu, relancer sans changer le code.`,
  )
}

// #221 : lecture seule. Le hook écrit le diff dans un fichier ; claude -p le lit avec Read, Grep et Glob, et rien d'autre :
// ni Bash (même `git diff --output=…` écrit un fichier), ni sous-agent, ni skill (un skill peut ajouter des outils).
// Les refus passent avant toute règle `allow` (utilisateur ou projet) ; dontAsk refuse tout outil non permis, sans question.
mkdirSync(cacheDir, { recursive: true })
const diffFile = `${stamp}.diff`
writeFileSync(diffFile, git(['diff', `${base}...HEAD`], root) ?? '')

const prompt = `Tu es le relecteur d'une pull request. Le diff de la branche courante par rapport à ${base} (${diffStat.trim()}) est dans le fichier ${diffFile} : lis-le avec Read, puis lis le code autour avec Read, Grep et Glob. Cherche les bugs, les failles et les règles non respectées. Règles du projet : CLAUDE.md et .claude/rules/. Tu ne peux rien modifier.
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
    '--permission-mode', 'dontAsk',
    '--allowedTools', 'Read,Grep,Glob',
    '--disallowedTools', 'Bash,Edit,Write,MultiEdit,NotebookEdit,Agent,Task,Skill,WebFetch,WebSearch',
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
  allow('PreToolUse', `Revue de code : rien de bloquant.\n\n${review.body}`)
}
block(
  `PR bloquée une fois : la revue de code a trouvé des problèmes${review.verdictContradicted ? " (le verdict disait OK, mais la section Bloquant n'est pas vide)" : ''}.\n\n${review.body}\n\nCorriger les points bloquants et faire un commit, puis relancer la création de la PR. Si un point est faux ou voulu, relancer la même commande sans changer le code : la revue ne sera pas refaite pour ce commit.`,
)
