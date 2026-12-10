#!/usr/bin/env node
// PostToolUse (Edit|Write) : lance eslint sur le seul fichier modifié.
// Pas de --fix : le fichier ne change pas sous les pieds de l'agent.
// Code 2 + texte sur stderr = l'agent voit les erreurs et corrige.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { allow, block, hasBin, projectDir, readInput, run, tail } from './lib.mjs'

const input = readInput()
const root = projectDir(input)
const file = input.tool_input?.file_path
if (!file) allow('PostToolUse')

const abs = path.resolve(input.cwd || root, file)
const rel = path.relative(root, abs).split(path.sep).join('/')
const area = rel.startsWith('front/') ? 'front' : rel.startsWith('back/') ? 'back' : null
const ext = path.extname(rel)
const exts = area === 'front' ? ['.vue', '.ts', '.tsx', '.js', '.mjs', '.cjs'] : ['.ts', '.js']
const skip = /(^|\/)(node_modules|dist|generated|coverage)\//.test(rel)

if (!area || skip || !exts.includes(ext) || !existsSync(abs)) allow('PostToolUse')

const dir = path.join(root, area)
if (!hasBin(dir, 'eslint')) {
  allow('PostToolUse', `Lint non lancé : eslint absent. Lancer "npm ci" dans ${area}/.`)
}

const r = await run('npx', ['--no-install', 'eslint', '--no-warn-ignored', path.relative(dir, abs)], {
  cwd: dir,
  timeoutMs: 90_000,
})
if (r.timedOut) allow('PostToolUse', `Lint de ${rel} arrêté après 90 s. Lancer eslint à la main.`)
if (r.code === 0) allow('PostToolUse')

block(`ESLint a trouvé des erreurs dans ${rel}. Corriger avant de continuer :\n${tail(r.out, 60)}`)
