#!/usr/bin/env node
// SessionStart. startup/resume/clear : état du dépôt. compact : rappel des règles de CLAUDE.md.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { allow, baseRef, git, projectDir, readInput } from './lib.mjs'

const input = readInput()
const root = projectDir(input)

if (input.source === 'compact') {
  let md = ''
  try {
    md = readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')
  } catch {
    allow('SessionStart')
  }
  // On relit les sections de CLAUDE.md : le rappel ne peut pas devenir faux.
  const keep = ['Commandes de contrôle', 'Flux Git', 'Règles']
  const parts = md.split(/^# /m).filter((s) => keep.some((k) => s.startsWith(k)))
  allow('SessionStart', `Rappel après compactage (extrait de CLAUDE.md) :\n${parts.map((p) => `# ${p.trim()}`).join('\n\n')}`)
}

const base = baseRef('', root)
const branch = git(['branch', '--show-current'], root) || '(HEAD détaché)'
const dirty = git(['status', '--porcelain'], root).split('\n').filter(Boolean).length
const [behind = '?', ahead = '?'] = base ? git(['rev-list', '--left-right', '--count', `${base}...HEAD`], root).split(/\s+/) : []
const log = git(['log', '--oneline', '-5'], root)
const dep = (dir) => (existsSync(path.join(root, dir, 'node_modules')) ? 'ok' : `MANQUANT (cd ${dir} && npm ci)`)
const prisma = existsSync(path.join(root, 'back', 'generated', 'prisma')) ? 'ok' : 'MANQUANT (cd back && npx prisma generate)'

allow(
  'SessionStart',
  [
    `Branche : ${branch}${base ? ` (${ahead} commit(s) devant, ${behind} derrière ${base})` : ''}. Fichiers modifiés non commités : ${dirty}.`,
    branch === 'main' || branch === 'development' ? 'ATTENTION : branche protégée. Créer une branche feat/, fix/ ou chore/ avant de coder.' : '',
    `Derniers commits :\n${log}`,
    `Dépendances : front/node_modules ${dep('front')} ; back/node_modules ${dep('back')} ; client Prisma ${prisma}.`,
    `Git : user.name=${git(['config', 'user.name'], root) || '(vide)'}, user.email=${git(['config', 'user.email'], root) || '(vide)'} (doit être l'identité GitHub de la personne, pas un compte Claude).`,
  ]
    .filter(Boolean)
    .join('\n'),
)
