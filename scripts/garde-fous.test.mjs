import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAddedLines, checkFiles, checkJestConfig, humanOk } from './garde-fous.mjs';

test('un .skip ajouté dans un test = rouge', () => {
  const diff = ['+++ b/front/src/App.spec.ts', "+  it.skip('ouvre le menu', () => {})"].join('\n');
  assert.equal(checkAddedLines(diff).length, 1);
});

test('eslint-disable, @ts-ignore et .only ajoutés = rouge ; lignes retirées ou docs = vert', () => {
  const diff = [
    '+++ b/back/src/a.ts',
    '+// eslint-disable-next-line',
    '+// @ts-ignore',
    "+describe.only('x', () => {})",
    "-it.skip('retiré', () => {})",
    '+++ b/docs/plan/README.md',
    '+le job refuse eslint-disable et .skip(',
  ].join('\n');
  assert.equal(checkAddedLines(diff).length, 3);
});

test('fichiers protégés et test supprimé = rouge ; code normal = vert', () => {
  const out = checkFiles(
    [
      'M\t.github/workflows/ci.yml',
      'M\tfront/eslint.config.ts',
      'M\tback/tsconfig.json',
      'M\tfront/vitest.config.ts',
      'M\tfront/commitlint.config.cjs',
      'M\t.claude/settings.json',
      'D\tfront/src/App.spec.ts',
      'R100\tback/src/a.spec.ts\tback/src/a.ts',
      'M\tfront/src/App.vue',
      'A\tfront/src/new.spec.ts',
    ].join('\n'),
  );
  assert.equal(out.length, 8);
  assert.ok(!out.some((v) => v.includes('App.vue') || v.includes('new.spec')));
});

test('config Jest de package.json : seule la clé jest compte', () => {
  const before = JSON.stringify({ dependencies: { a: '1' }, jest: { rootDir: 'src' } });
  assert.deepEqual(checkJestConfig('back/package.json', before, JSON.stringify({ dependencies: { a: '2' }, jest: { rootDir: 'src' } })), []);
  assert.equal(checkJestConfig('back/package.json', before, JSON.stringify({ jest: { rootDir: 'src', coverageThreshold: {} } })).length, 1);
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
