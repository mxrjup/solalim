// Tests des hooks : "node --test .claude/hooks/"
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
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
