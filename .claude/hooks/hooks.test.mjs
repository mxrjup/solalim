// Tests des hooks : "node --test .claude/hooks/"
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { cloudSetup, lockPath } from './cloud-setup.mjs'
import { checkCommand } from './guard-rules.mjs'
import { baseRef, changedFiles, isPrCreation, nodeEnv, parseReview } from './lib.mjs'

test('guard-bash bloque', () => {
  const blocked = [
    'rm -rf /', 'rm -rf ~', 'rm -rf ~/', 'rm -fr .', 'rm -rf *',
    'git push origin main', 'git push origin "main"', 'git push origin HEAD:development',
    'git push origin refs/heads/main', 'git -C /tmp/x push origin main',
    'git push -f origin feat/x', 'git push --force-with-lease', 'git push origin +feat/x', 'git push origin :feat/x',
    'git push --all', 'git commit --no-verify -m x', 'git reset --hard HEAD~1', 'git clean -fd',
    'git checkout .', 'git branch -D x', 'npx prisma migrate reset', 'docker compose down -v',
    'docker-compose -f a.yml down --volumes', 'psql -c "DROP TABLE users"',
    'bash -c "git reset --hard"', "sh -c 'git push origin main'", 'eval "rm -rf ~"',
    'npm test && git push origin development',
  ]
  for (const c of blocked) assert.ok(checkCommand(c, 'feat/x'), `devrait bloquer : ${c}`)
  // Pas de branche donnée, ou HEAD, depuis une branche protégée.
  for (const c of ['git push', 'git push -u origin HEAD', 'git push origin']) {
    assert.ok(checkCommand(c, 'development'), `devrait bloquer sur development : ${c}`)
    assert.equal(checkCommand(c, 'feat/x'), null, `devrait passer sur feat/x : ${c}`)
  }
})

test('guard-bash laisse passer', () => {
  const allowed = [
    'rm -rf node_modules', 'rm -rf back/dist', 'git push -u origin claude/project-thread-ks60zk',
    'git push origin feat/main-menu', 'git push origin feat/development', 'git push origin development-fix',
    'git commit -m "ne pas utiliser --no-verify"', 'git commit -m "docs: git push origin main interdit"',
    'git checkout -b feat/x', 'git restore src/a.ts', 'docker compose down', 'gh pr create --base development --title x',
    'git status', 'ls', 'bash -c "ls -la"',
  ]
  for (const c of allowed) assert.equal(checkCommand(c, 'feat/x'), null, `ne devrait pas bloquer : ${c}`)
})

test('parseReview : verdict sur la dernière ligne et section Bloquant', () => {
  const ok = '## Bloquant\nrien\n## À améliorer\n- x\n## Ce qui va bien\n- y\nVERDICT: OK'
  assert.equal(parseReview(ok).blocking, false)
  const contradicted = '## Bloquant\n- a.ts:3 : faille\n- b.ts:9 : bug\n## À améliorer\n- x\nVERDICT: OK'
  const r = parseReview(contradicted)
  assert.equal(r.blocking, true)
  assert.equal(r.verdictContradicted, true)
  assert.equal(parseReview('## Bloquant\n**Rien.**\nVERDICT: PROBLEMES').blocking, true)
  assert.equal(parseReview('## Bloquant\nAucun point.\n## À améliorer\n- x\n\nVERDICT: OK\n').blocking, false)
  // "VERDICT: OK" cité au milieu du texte ne compte pas.
  assert.equal(parseReview('Je ne mets pas VERDICT: OK ici.\n## Bloquant\nrien\n'), null)
  assert.equal(parseReview('Authentication error'), null)
})

test('baseRef ignore --base dans le titre', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const sh = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' })
  sh('init', '-q', '-b', 'main')
  sh('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x')
  sh('update-ref', 'refs/remotes/origin/main', 'HEAD')
  sh('update-ref', 'refs/remotes/origin/release', 'HEAD')
  assert.equal(baseRef('gh pr create --base release', dir), 'origin/release')
  assert.equal(baseRef('gh pr create --title "fix --base release"', dir), 'origin/main')
  assert.equal(baseRef('gh api -X POST repos/o/r/pulls -f base=release', dir), 'origin/release')
  assert.equal(baseRef('gh api repos/o/r/pulls --raw-field base=release', dir), 'origin/release')
  assert.equal(baseRef('gh api -X POST repos/o/r/pulls -f base="release"', dir), 'origin/release')
})

test('isPrCreation : gh pr create et gh api .../pulls en POST seulement', () => {
  const yes = [
    'gh pr create --title x', 'cd back && gh pr create --base development',
    'gh api -X POST repos/mxrjup/solalim/pulls -f title=x -f head=feat/x -f base=development',
    'gh api repos/mxrjup/solalim/pulls -F draft=true -f title="a b && c"',
    'gh api --method POST "repos/mxrjup/solalim/pulls" -f title=x', 'gh api repos/{owner}/{repo}/pulls -ftitle=x', 'gh api repos/$GITHUB_REPOSITORY/pulls -f title=x',
  ]
  const no = [
    'gh pr view 3', 'gh issue comment 3 -b "lancer gh pr create"', 'gh api repos/mxrjup/solalim/pulls', 'gh api "repos/mxrjup/solalim/pulls?state=open"',
    'gh api repos/mxrjup/solalim/pulls/12', 'gh api repos/mxrjup/solalim/pulls/12/reviews -X POST -f event=APPROVE',
    'gh api -X PUT repos/mxrjup/solalim/pulls/9/ccr/auto_merge -f merge_method=squash',
    'gh api -X GET repos/mxrjup/solalim/pulls -f state=open', 'ls',
  ]
  for (const c of yes) assert.ok(isPrCreation(c), `devrait être une création de PR : ${c}`)
  for (const c of no) assert.equal(isPrCreation(c), false, `ne devrait pas en être une : ${c}`)
})

test('changedFiles garde le premier fichier modifié (espace de tête de git status)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const sh = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' })
  sh('init', '-q', '-b', 'main')
  mkdirSync(path.join(dir, 'front'))
  writeFileSync(path.join(dir, 'front', 'App.vue'), 'a')
  sh('add', '.')
  sh('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'x')
  writeFileSync(path.join(dir, 'front', 'App.vue'), 'b') // " M front/App.vue"
  assert.deepEqual(changedFiles(null, dir), ['front/App.vue'])
})

const here = path.dirname(fileURLToPath(import.meta.url))

test('pr-tests et pr-review laissent passer une commande gh qui ne crée pas de PR', () => {
  for (const hook of ['pr-tests.mjs', 'pr-review.mjs']) {
    const r = spawnSync(process.execPath, [path.join(here, hook)], {
      input: JSON.stringify({ tool_input: { command: 'gh api repos/mxrjup/solalim/pulls' } }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CODE_REMOTE: 'true' },
    })
    assert.equal(r.status, 0, hook)
    assert.equal(r.stderr, '', hook)
  }
})

test('pr-review en cloud : bloque une fois par branche, sans appeler claude', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const sh = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'pipe' })
  sh('init', '-q', '-b', 'main')
  sh('commit', '-q', '--allow-empty', '-m', 'x')
  sh('update-ref', 'refs/remotes/origin/main', 'HEAD')
  sh('checkout', '-q', '-b', 'feat/x')
  writeFileSync(path.join(dir, 'a.txt'), 'a')
  sh('add', '.')
  sh('commit', '-q', '-m', 'feat: a')
  const hook = () =>
    spawnSync(process.execPath, [path.join(here, 'pr-review.mjs')], {
      input: JSON.stringify({ tool_input: { command: 'gh pr create' } }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CODE_REMOTE: 'true', CLAUDE_PROJECT_DIR: dir },
    })
  const first = hook()
  assert.equal(first.status, 2)
  assert.match(first.stderr, /code-reviewer/)
  // Le subagent n'a pas Bash (#221) : le diff est écrit dans un fichier dont le chemin est donné.
  const diffFile = first.stderr.match(/fichier (\S+\.diff)/)?.[1]
  assert.ok(diffFile && readFileSync(diffFile, 'utf8').includes('a.txt'), 'le fichier du diff doit exister')
  // Un commit de correction sur la même branche ne redemande pas la revue.
  writeFileSync(path.join(dir, 'b.txt'), 'b')
  sh('add', '.')
  sh('commit', '-q', '-m', 'fix: b')
  assert.equal(hook().status, 0)
})

test('cloudSetup : rien en local, installation et PATH en cloud', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const bin = path.join(dir, 'bin')
  const uvBin = path.join(dir, 'uvbin')
  const log = path.join(dir, 'calls.log')
  mkdirSync(bin)
  mkdirSync(uvBin)
  const fake = (name, body) => {
    writeFileSync(path.join(bin, name), `#!/bin/sh\necho "${name} $*" >> "${log}"\n${body}\n`)
    chmodSync(path.join(bin, name), 0o755)
  }
  fake('npm', 'exit 0')
  fake('uv', `[ "$2" = dir ] && echo "${uvBin}"; [ "$2" = install ] && printf '#!/bin/sh\\necho "graphify $*" >> "${log}"\\nexit 0\\n' > "${uvBin}/graphify" && chmod +x "${uvBin}/graphify"; exit 0`)
  for (const area of ['front', 'back']) {
    mkdirSync(path.join(dir, area, 'node_modules'), { recursive: true })
    writeFileSync(path.join(dir, area, 'package-lock.json'), '{}')
  }
  const envFile = path.join(dir, 'env')
  const saved = { ...process.env }
  try {
    delete process.env.CLAUDE_CODE_REMOTE
    assert.deepEqual(await cloudSetup(dir), []) // local : aucun effet
    assert.equal(existsSync(log), false)

    const home = path.join(dir, 'home')
    mkdirSync(home)
    Object.assign(process.env, { CLAUDE_CODE_REMOTE: 'true', CLAUDE_ENV_FILE: envFile, PATH: `${bin}:${process.env.PATH}`,
      HOME: home, GIT_USER_NAME: 'mxrjup', GIT_USER_EMAIL: 'm@users.noreply.github.com' })
    const lines = await cloudSetup(dir)
    assert.equal(lines.length, 4)
    assert.ok(lines.every((l) => /(ok|unsigned|0 token\))$/.test(l)), lines.join('\n'))
    // Graphe du code seul, sans LLM : extraction AST (--code-only) puis clustering sans nommage (--no-label).
    const calls = readFileSync(log, 'utf8')
    assert.ok(calls.includes('graphify extract . --code-only --force'))
    assert.ok(calls.includes('graphify cluster-only . --no-label --no-viz'))
    assert.match(lines.find((l) => l.startsWith('graphify')), /graph built in/)
    // Identité git réécrite à chaque démarrage (le conteneur écrit son propre ~/.gitconfig), sans signature.
    const gitGet = (k) => execFileSync('git', ['config', '--global', k], { env: { ...process.env, HOME: home }, encoding: 'utf8' }).trim()
    assert.equal(gitGet('user.name'), 'mxrjup')
    assert.equal(gitGet('commit.gpgsign'), 'false')
    assert.match(readFileSync(envFile, 'utf8'), new RegExp(`export PATH="${uvBin}:\\$PATH"`))
    // 2e démarrage (resume) : les dépendances sont à jour, npm ci ne tourne pas.
    const npmCalls = () => readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('npm ci')).length
    assert.equal(npmCalls(), 2)
    await cloudSetup(dir)
    assert.equal(npmCalls(), 2)
    // Deux copies du hook en même temps (hooks du dépôt + copie utilisateur) : une seule fait l'installation.
    const uvCalls = () => readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('uv tool dir')).length
    const before = uvCalls()
    const both = await Promise.all([cloudSetup(dir), cloudSetup(dir)])
    assert.equal(uvCalls(), before + 1)
    assert.deepEqual(both.map((l) => l.length).sort(), [1, 4])
    assert.equal(existsSync(lockPath(dir)), false)
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
  }
})

test('cloudSetup : un graphe qui échoue est signalé, sans bloquer la session', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const uvBin = path.join(dir, 'uvbin')
  mkdirSync(uvBin)
  const bin = path.join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(path.join(bin, 'uv'), `#!/bin/sh\n[ "$2" = dir ] && echo "${uvBin}"\nexit 0\n`)
  chmodSync(path.join(bin, 'uv'), 0o755)
  writeFileSync(path.join(uvBin, 'graphify'), '#!/bin/sh\n[ "$1" = extract ] && { echo boom; exit 3; }\nexit 0\n')
  chmodSync(path.join(uvBin, 'graphify'), 0o755)
  const saved = { ...process.env }
  try {
    delete process.env.GIT_USER_NAME
    delete process.env.GIT_USER_EMAIL
    Object.assign(process.env, { CLAUDE_CODE_REMOTE: 'true', PATH: `${bin}:${process.env.PATH}` })
    const lines = await cloudSetup(dir)
    assert.match(lines.join('\n'), /graphify: ok, graph FAILED \("graphify extract", code 3\)\nboom/)
    // "extract" qui sort avec 0 mais signale une extraction incomplète : le graphe est construit, la ligne le dit.
    writeFileSync(path.join(uvBin, 'graphify'), '#!/bin/sh\n[ "$1" = extract ] && echo "AST extraction incomplete for 2 source(s)"\nexit 0\n')
    assert.match((await cloudSetup(dir)).join('\n'), /graph built, some files skipped in/)
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
  }
})

test('cloudSetup : verrou d\'une copie vivante sauté, verrou d\'un setup tué ou ancien repris', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const emptyBin = path.join(dir, 'bin')
  mkdirSync(emptyBin) // ni npm ni uv : aucune installation réelle pendant le test
  const lock = lockPath(dir)
  const saved = { ...process.env }
  try {
    delete process.env.GIT_USER_NAME
    delete process.env.GIT_USER_EMAIL
    Object.assign(process.env, { CLAUDE_CODE_REMOTE: 'true', PATH: emptyBin })
    // Verrou d'une copie vivante : setup sauté, avec le PID, l'âge et le fichier à supprimer.
    writeFileSync(lock, String(process.pid))
    const skipped = (await cloudSetup(dir)).join('\n')
    assert.match(skipped, new RegExp(`skipped.*PID ${process.pid}`))
    assert.ok(skipped.includes(lock))
    assert.equal(readFileSync(lock, 'utf8'), String(process.pid)) // le verrou de l'autre copie reste en place
    // Verrou d'un setup tué (PID mort) : repris tout de suite, sans attendre 10 minutes.
    writeFileSync(lock, '999999999')
    assert.equal((await cloudSetup(dir)).length, 4)
    assert.equal(existsSync(lock), false)
    // Verrou ancien sans PID : repris.
    writeFileSync(lock, '')
    const old = new Date(Date.now() - 60 * 60_000)
    utimesSync(lock, old, old)
    assert.equal((await cloudSetup(dir)).length, 4)
    assert.equal(existsSync(lock), false)
    // Verrou récent sans PID (l'autre copie vient de le créer) : setup sauté.
    writeFileSync(lock, '')
    assert.match((await cloudSetup(dir)).join('\n'), /skipped/)
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
  }
})

test('scripts/cloud-env-setup.sh : npm ci, stamp, graphify, hooks utilisateur, identité git, plugins en option, exit 0', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'hooks-'))
  const bin = path.join(root, 'bin')
  const link = path.join(root, 'link')
  const uvBin = path.join(root, 'uvbin')
  const log = path.join(root, 'calls.log')
  for (const d of [bin, link, uvBin, path.join(root, 'scripts')]) mkdirSync(d, { recursive: true })
  const fake = (dir, name, body) => {
    writeFileSync(path.join(dir, name), `#!/bin/sh\necho "${name} $*" >> "${log}"\n${body}\n`)
    chmodSync(path.join(dir, name), 0o755)
  }
  fake(bin, 'npm', 'mkdir -p node_modules')
  fake(bin, 'claude', 'exit 0')
  fake(bin, 'curl', 'exit 1') // sans réseau : le script saute rtk, qui ajouterait son propre hook dans les réglages
  fake(bin, 'uv', `[ "$2" = dir ] && echo "${uvBin}"; exit 0`)
  fake(uvBin, 'graphify', 'exit 0')
  for (const area of ['front', 'back']) {
    mkdirSync(path.join(root, area))
    writeFileSync(path.join(root, area, 'package-lock.json'), '{}')
  }
  for (const f of ['cloud-env-setup.sh', 'cloud-user-hooks.mjs']) {
    writeFileSync(path.join(root, 'scripts', f), readFileSync(path.join(here, '..', '..', 'scripts', f)))
  }
  const hooks = { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/x.mjs"' }] }] }
  mkdirSync(path.join(root, '.claude'))
  writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ hooks }))
  const userDir = path.join(root, 'home', '.claude')
  mkdirSync(userDir, { recursive: true })
  writeFileSync(path.join(userDir, 'settings.json'), JSON.stringify({ model: 'x', hooks: { Stop: [{ hooks: [] }] } }))
  const setup = (extra = {}) =>
    spawnSync('bash', [path.join(root, 'scripts', 'cloud-env-setup.sh')], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, BIN_LINK_DIR: link,
        HOME: path.join(root, 'home'), CLAUDE_CONFIG_DIR: userDir, GIT_USER_NAME: 'mxrjup', GIT_USER_EMAIL: 'm@users.noreply.github.com', ...extra },
    })
  const calls = () => readFileSync(log, 'utf8').split('\n').filter(Boolean)

  assert.equal(setup().status, 0)
  assert.equal(calls().filter((l) => l.startsWith('npm ci')).length, 2)
  assert.ok(existsSync(path.join(root, 'front', 'node_modules', '.cloud-setup-hash')))
  assert.ok(existsSync(path.join(link, 'graphify')))
  assert.ok(calls().includes('graphify install --platform claude'))
  assert.equal(calls().some((l) => l.startsWith('claude')), false) // plugins : désactivés par défaut

  // Hooks du dépôt copiés dans les réglages utilisateur, sans écraser le reste, sans doublon au 2e passage.
  const user = JSON.parse(readFileSync(path.join(userDir, 'settings.json'), 'utf8'))
  assert.equal(user.model, 'x')
  assert.equal(user.hooks.Stop.length, 1)
  // $CLAUDE_PROJECT_DIR est remplacé par le vrai chemin du dépôt (le thread cloud démarre dans le dossier parent).
  assert.equal(user.hooks.PreToolUse[0].hooks[0].command, `CLAUDE_PROJECT_DIR='${root}' node "${root}/x.mjs"`)
  // Identité git du commit.
  assert.equal(execFileSync('git', ['config', '--global', 'user.name'], { env: { ...process.env, HOME: path.join(root, 'home') }, encoding: 'utf8' }).trim(), 'mxrjup')

  // Ancienne copie sans chemin réel : remplacée, pas doublée.
  writeFileSync(path.join(userDir, 'settings.json'), JSON.stringify({ hooks }))
  assert.equal(setup().status, 0)
  assert.equal(JSON.parse(readFileSync(path.join(userDir, 'settings.json'), 'utf8')).hooks.PreToolUse.length, 1)

  assert.equal(setup({ INSTALL_PLUGINS: '1' }).status, 0)
  assert.equal(JSON.parse(readFileSync(path.join(userDir, 'settings.json'), 'utf8')).hooks.PreToolUse.length, 1)
  assert.equal(calls().filter((l) => l.startsWith('claude plugin install')).length, 2)
})

test('nodeEnv : met le Node du .nvmrc en tête du PATH quand le Node courant est trop vieux (#227)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nvmrc-'))
  writeFileSync(path.join(dir, '.nvmrc'), '24\n')
  const has24 = (p) => p === '/opt/node24/bin/node'
  assert.deepEqual(nodeEnv(dir, { current: '22.23.5', exists: has24, pathVar: '/usr/bin' }), { PATH: `/opt/node24/bin${path.delimiter}/usr/bin` })
  assert.deepEqual(nodeEnv(dir, { current: '24.1.0', exists: has24, pathVar: '/usr/bin' }), {})
  assert.deepEqual(nodeEnv(dir, { current: '22.23.5', exists: () => false, pathVar: '/usr/bin' }), {})
  assert.deepEqual(nodeEnv(path.join(dir, 'absent'), { current: '22.23.5', exists: has24 }), {})
})
