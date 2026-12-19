import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAddedLines, checkFiles, checkPackageJson, humanOk, parseNameStatus } from './garde-fous.mjs';

test('un .skip ajouté dans un test = rouge', () => {
  const diff = ['+++ b/front/src/App.spec.ts', '@@ -1,0 +2 @@', "+  it.skip('ouvre le menu', () => {})"].join('\n');
  assert.equal(checkAddedLines('front/src/App.spec.ts', diff).length, 1);
});

test('eslint-disable, @ts-ignore et .only ajoutés = rouge ; lignes retirées ou docs = vert', () => {
  const diff = [
    '+++ b/back/src/a.ts',
    '@@ -1,0 +1,4 @@',
    '+// eslint-disable-next-line',
    '+// @ts-ignore',
    "+describe.skip.each([1])('x', () => {})",
    '+++ b/x.md',
    '+/* istanbul ignore next */',
    "-it.skip('retiré', () => {})",
  ].join('\n');
  assert.equal(checkAddedLines('back/src/a.ts', diff).length, 4);
  assert.deepEqual(checkAddedLines('docs/plan/README.md', '@@ -1 +1 @@\n+le job refuse eslint-disable'), []);
});

test('fichiers protégés et test supprimé = rouge ; code normal = vert', () => {
  const z = [
    ['M', '.github/workflows/é.yml'],
    ['M', 'front/eslint.config.ts'],
    ['M', 'back/tsconfig.json'],
    ['M', 'front/vite.config.ts'],
    ['M', 'front/commitlint.config.cjs'],
    ['M', '.claude/settings.json'],
    ['D', 'front/src/App.spec.ts'],
    ['R100', 'back/src/a.spec.ts', 'back/src/a.ts'],
    ['M', 'front/src/App.vue'],
    ['A', 'front/src/new spec.spec.ts'],
  ]
    .flat()
    .join('\0');
  const out = checkFiles(parseNameStatus(z));
  assert.equal(out.length, 8);
  assert.ok(!out.some((v) => v.includes('App.vue') || v.includes('new.spec')));
});

test('package.json : seules les clés jest, scripts et eslintConfig comptent', () => {
  const before = JSON.stringify({ dependencies: { a: '1' }, jest: { rootDir: 'src' }, scripts: { test: 'jest' } });
  const p = 'back/package.json';
  assert.deepEqual(checkPackageJson(p, before, JSON.stringify({ dependencies: { a: '2' }, jest: { rootDir: 'src' }, scripts: { test: 'jest' } })), []);
  assert.equal(checkPackageJson(p, before, JSON.stringify({ jest: { rootDir: 'src', coverageThreshold: {} }, scripts: { test: 'jest' } })).length, 1);
  assert.equal(checkPackageJson(p, before, JSON.stringify({ jest: { rootDir: 'src' }, scripts: { test: 'jest || true' } })).length, 1);
  assert.equal(checkPackageJson(p, before, '{ cassé').length, 1);
});

const label = (event, created_at, app = null) => ({ event, created_at, label: { name: 'humain:ok' }, performed_via_github_app: app, actor: { login: 'wassim-png' } });
const push = '2026-12-17T10:00:00Z';

test('humain:ok posé par l\'app claude = rouge', () => {
  assert.equal(humanOk([label('labeled', '2026-12-17T11:00:00Z', { slug: 'claude' })], push).ok, false);
});

test('humain:ok posé à la main après le dernier push = vert', () => {
  assert.equal(humanOk([label('labeled', '2026-12-17T11:00:00Z')], push).ok, true);
});

test('humain:ok posé avant le dernier push, retiré ou absent = rouge', () => {
  assert.equal(humanOk([label('labeled', '2026-12-17T09:00:00Z')], push).ok, false);
  assert.equal(humanOk([label('labeled', '2026-12-17T11:00:00Z'), label('unlabeled', '2026-12-17T12:00:00Z')], push).ok, false);
  assert.equal(humanOk([{ event: 'labeled', created_at: '2026-12-17T11:00:00Z', label: { name: 'humain' } }], push).ok, false);
});
