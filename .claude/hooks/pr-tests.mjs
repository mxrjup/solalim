#!/usr/bin/env node
// PreToolUse (création de PR) : lance les tests des parties modifiées.
// Si un test échoue, la PR est bloquée et l'agent reçoit le résultat.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { allow, baseRef, block, changedFiles, hasBin, isPrCreation, nodeEnv, projectDir, readInput, run, tail } from './lib.mjs'

const input = readInput()
// Une commande Bash qui ne crée pas de PR n'est pas concernée (settings.json lance ce hook pour toute commande `gh`).
if (input.tool_input?.command !== undefined && !isPrCreation(input.tool_input.command)) allow('PreToolUse')
const root = projectDir(input)
const base = baseRef(input.tool_input?.command, root)
const files = changedFiles(base, root)

const suites = []
if (files.some((f) => f.startsWith('front/'))) {
  suites.push({ area: 'front', bin: 'vitest', cmd: 'npx', args: ['--no-install', 'vitest', 'run'] })
}
if (files.some((f) => f.startsWith('back/'))) {
  suites.push({ area: 'back', bin: 'jest', cmd: 'npm', args: ['test'] }) // npm test : suit le script `test` du back (une seule source ; NestJS 12 en ESM y ajoutera ses options, voir #100)
}
if (suites.length === 0) allow('PreToolUse', 'Tests non lancés : aucun fichier de front/ ou back/ modifié.')

const missing = suites.filter((s) => !hasBin(path.join(root, s.area), s.bin))
if (missing.length) {
  block(
    `PR bloquée : impossible de lancer les tests. Lancer "npm ci" dans ${missing.map((s) => `${s.area}/`).join(' et ')}, puis relancer la création de la PR.`,
  )
}

const results = await Promise.all(
  suites.map(async (s) => {
    const dir = path.join(root, s.area)
    const env = nodeEnv(dir) // le back demande Node 24 (.nvmrc), la VM cloud lance les hooks avec Node 22 (#227)
    // Le client Prisma n'est pas versionné : les tests du back en ont besoin.
    if (s.area === 'back' && !existsSync(path.join(dir, 'generated', 'prisma'))) {
      const gen = await run('npx', ['--no-install', 'prisma', 'generate'], { cwd: dir, timeoutMs: 120_000, env })
      if (gen.code !== 0) return { ...s, code: 1, timedOut: gen.timedOut, out: `"prisma generate" a échoué :\n${gen.out}` }
    }
    return { ...s, ...(await run(s.cmd, s.args, { cwd: dir, timeoutMs: 280_000, env })) }
  }),
)

const failed = results.filter((r) => r.code !== 0)
if (failed.length === 0) {
  allow('PreToolUse', `Tests OK (${results.map((r) => r.area).join(', ')}). La PR peut être créée.`)
}

const report = failed
  .map((r) => `--- ${r.area} : ${r.timedOut ? 'arrêt après le délai' : 'tests en échec'} ---\n${tail(r.out, 70)}`)
  .join('\n\n')
block(
  `PR bloquée : les tests ne passent pas. Corriger le code (ou le test s'il est faux), faire un commit, puis relancer la création de la PR. Ne pas ignorer ni supprimer de test.\n\n${report}`,
)
