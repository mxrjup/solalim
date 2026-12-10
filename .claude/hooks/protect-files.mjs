#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit) : bloque les fichiers que CLAUDE.md interdit de modifier à la main.
import path from 'node:path'
import { allow, baseRef, block, git, projectDir, readInput } from './lib.mjs'

const input = readInput()
const root = projectDir(input)
const file = input.tool_input?.file_path
if (!file) allow('PreToolUse')

const rel = path.relative(root, path.resolve(input.cwd || root, file)).split(path.sep).join('/')
const name = path.posix.basename(rel)

if (/^\.env(\..+)?$/.test(name) && !/\.(example|sample|template)$/.test(name)) {
  block(`Modification bloquée : ${rel} est un fichier de secrets. Ne jamais l'écrire. Pour une nouvelle variable, modifier .env.example.`)
}
if (rel === '.git' || rel.startsWith('.git/')) {
  block('Modification bloquée : ne pas écrire dans .git/. Utiliser les commandes git.')
}
if (/^(front|back)\/package-lock\.json$/.test(rel)) {
  block(`Modification bloquée : ${rel} est généré par npm. Lancer "npm install <paquet>" dans ${rel.split('/')[0]}/ à la place.`)
}
if (rel.startsWith('back/generated/')) {
  block('Modification bloquée : back/generated/ est généré par "npx prisma generate". Modifier schema.prisma à la place.')
}
if (rel.startsWith('back/prisma/migrations/')) {
  // Une migration déjà présente dans la branche de base est fusionnée : on ne la change jamais.
  const base = baseRef('', root)
  const merged = base && git(['cat-file', '-t', `${base}:${rel}`], root) === 'blob'
  if (merged || name === 'migration_lock.toml') {
    block(`Modification bloquée : ${rel} est déjà fusionnée. Ne jamais modifier une migration existante. Créer une nouvelle migration : "npx prisma migrate dev --name <sujet>" (skill prisma-migration).`)
  }
}
allow('PreToolUse')
