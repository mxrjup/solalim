#!/usr/bin/env node
// SessionStart (startup, resume, clear) : état du dépôt. Pas de rappel après compactage : Claude Code relit CLAUDE.md seul.
// Dans une session cloud (startup, resume), installe d'abord les dépendances et graphify : les hooks d'un même événement
// tournent en parallèle, donc l'installation est faite ici, avant le calcul de l'état, et non dans un second hook.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { cloudSetup } from './cloud-setup.mjs'
import { allow, baseRef, git, projectDir, readInput } from './lib.mjs'

const input = readInput()
const root = projectDir(input)
const setup = ['startup', 'resume'].includes(input.source) ? await cloudSetup(root) : []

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
    setup.length ? `Installation cloud :\n${setup.join('\n')}` : '',
    `Git : user.name=${git(['config', 'user.name'], root) || '(vide)'}, user.email=${git(['config', 'user.email'], root) || '(vide)'} (doit être l'identité GitHub de la personne, pas un compte Claude).`,
  ]
    .filter(Boolean)
    .join('\n'),
)
