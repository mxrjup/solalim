#!/usr/bin/env node
// PostToolUse (Edit|Write) : schema.prisma a changé -> rappel de la migration, dans la même PR.
import path from 'node:path'
import { allow, baseRef, changedFiles, projectDir, readInput } from './lib.mjs'

const input = readInput()
const root = projectDir(input)
const file = input.tool_input?.file_path || ''
const rel = path.relative(root, path.resolve(input.cwd || root, file)).split(path.sep).join('/')
if (rel !== 'back/prisma/schema.prisma') allow('PostToolUse')

const hasMigration = changedFiles(baseRef('', root), root).some((f) =>
  /^back\/prisma\/migrations\/[^/]+\/migration\.sql$/.test(f),
)
allow(
  'PostToolUse',
  hasMigration
    ? 'schema.prisma a changé. Une nouvelle migration existe déjà dans la branche : vérifier qu\'elle couvre ce changement (sinon en créer une autre, jamais modifier une migration fusionnée).'
    : 'schema.prisma a changé. Créer la migration dans la même PR : suivre le skill prisma-migration ("cd back && npx prisma migrate dev --name <sujet>", puis "npx prisma generate"). Ne jamais modifier une migration déjà fusionnée.',
)
