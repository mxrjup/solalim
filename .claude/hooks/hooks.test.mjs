// Tests des hooks : "node --test .claude/hooks/"
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { cloudSetup } from './cloud-setup.mjs'
import { checkCommand } from './guard-rules.mjs'
import { baseRef, changedFiles, parseReview } from './lib.mjs'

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
  fake('uv', `[ "$2" = dir ] && echo "${uvBin}"; [ "$2" = install ] && printf '#!/bin/sh\\nexit 0\\n' > "${uvBin}/graphify" && chmod +x "${uvBin}/graphify"; exit 0`)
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

    Object.assign(process.env, { CLAUDE_CODE_REMOTE: 'true', CLAUDE_ENV_FILE: envFile, PATH: `${bin}:${process.env.PATH}` })
    const lines = await cloudSetup(dir)
    assert.equal(lines.length, 3)
    assert.ok(lines.every((l) => /ok$/.test(l)), lines.join('\n'))
    assert.match(readFileSync(envFile, 'utf8'), new RegExp(`export PATH="${uvBin}:\\$PATH"`))
    // 2e démarrage (resume) : les dépendances sont à jour, npm ci ne tourne pas.
    const npmCalls = () => readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('npm ci')).length
    assert.equal(npmCalls(), 2)
    await cloudSetup(dir)
    assert.equal(npmCalls(), 2)
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
  }
})
