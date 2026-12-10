#!/usr/bin/env node
// PreToolUse (Bash) : bloque les commandes dangereuses. Les règles sont dans guard-rules.mjs.
import { checkCommand } from './guard-rules.mjs'
import { allow, block, git, projectDir, readInput } from './lib.mjs'

const input = readInput()
const command = input.tool_input?.command || ''
const current = /\bgit\b[^;&|]*\bpush\b/.test(command) ? git(['branch', '--show-current'], projectDir(input)) : ''
const why = checkCommand(command, current)
if (why) block(`Commande bloquée : ${why}. Demander à Marius ou Wassim de la lancer à la main s'il le faut vraiment.`)
allow('PreToolUse')
