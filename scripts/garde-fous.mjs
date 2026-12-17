// Job « garde-fous » (D.5 bis point 2 du plan) : la CI échoue si une PR affaiblit une règle de qualité
// ou change un fichier protégé, sauf si un humain a posé `humain:ok` à la main après le dernier push.
// Lancement en CI : node scripts/garde-fous.mjs (variables : GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER, HEAD_REF, HEAD_REPO, HEAD_SHA).
// Tests : node --test scripts/garde-fous.test.mjs
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

const PROTECTED = [
  /^\.github\//,
  /^\.claude\//,
  /^scripts\//,
  /(^|\/)CODEOWNERS$/,
  /(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?)$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)vi(test|te)\.config\.[cm]?[jt]s$/,
  /(^|\/)jest\.config\.[cm]?[jt]s$/,
  /(^|\/)(commitlint\.config\.[cm]?[jt]s|\.commitlintrc(\.[a-z]+)?)$/,
];
const TEST_FILE = /(\.(spec|test|e2e-spec)\.[cm]?[jt]sx?$)|(^|\/)e2e\//;
const CODE_FILE = /\.(vue|[cm]?[jt]sx?)$/;
const WEAKENED = [
  [/\.(skip|only|fixme)\b/, '.skip / .only / .fixme'],
  [/\b(xit|xdescribe|xtest|fit|fdescribe)\s*\(/, 'test désactivé (xit, fit…)'],
  [/eslint-disable/, 'eslint-disable'],
  [/\/\*\s*eslint\s/, 'règle ESLint changée en ligne'],
  [/@ts-(ignore|expect-error|nocheck)/, '@ts-ignore / @ts-expect-error / @ts-nocheck'],
  [/\b(istanbul|c8|v8)\s+ignore\b/, 'code exclu de la couverture'],
];
// Clés de package.json qui règlent les tests et le lint.
const PACKAGE_KEYS = ['jest', 'scripts', 'eslintConfig'];

/** Lit la sortie de `git diff --name-status -M -z` : [{ status, a, b? }]. */
export function parseNameStatus(z) {
  const parts = z.split('\0').filter(Boolean);
  const out = [];
  for (let i = 0; i < parts.length; ) {
    const status = parts[i++];
    const a = parts[i++];
    const b = /^[RC]/.test(status) ? parts[i++] : undefined;
    out.push({ status, a, b });
  }
  return out;
}

export function checkFiles(entries) {
  const out = [];
  for (const { status, a, b } of entries) {
    const paths = b ? [a, b] : [a];
    for (const p of paths) if (PROTECTED.some((r) => r.test(p))) out.push(`fichier protégé modifié : ${p}`);
    if (status === 'D' && TEST_FILE.test(a)) out.push(`test supprimé : ${a}`);
    if (status.startsWith('R') && TEST_FILE.test(a) && !TEST_FILE.test(b)) out.push(`test supprimé (renommé) : ${a} -> ${b}`);
  }
  return [...new Set(out)];
}

/** diff : sortie de `git diff -U0` d'UN fichier. Les en-têtes s'arrêtent au premier `@@` : une ligne de code ne peut pas changer de fichier. */
export function checkAddedLines(file, diff) {
  if (!CODE_FILE.test(file)) return [];
  const out = [];
  let body = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('@@')) body = true;
    if (!body || !line.startsWith('+')) continue;
    for (const [re, label] of WEAKENED) if (re.test(line)) out.push(`${label} ajouté dans ${file} : ${line.slice(1).trim()}`);
  }
  return out;
}

/** La config Jest et les scripts vivent dans package.json : on compare ces clés avant et après. */
export function checkPackageJson(path, before, after) {
  try {
    const pick = (txt) => (txt ? PACKAGE_KEYS.map((k) => JSON.parse(txt)[k]) : []);
    return isDeepStrictEqual(pick(before), pick(after)) ? [] : [`clé ${PACKAGE_KEYS.join(', ')} modifiée : ${path}`];
  } catch {
    return [`package.json illisible : ${path}`];
  }
}

/**
 * `humain:ok` compte seulement si son dernier événement est `labeled`, posé à la main
 * (pas de `performed_via_github_app`, donc pas par une session Claude) et après le dernier push.
 */
export function humanOk(events, lastPushAt) {
  const last = events.filter((e) => (e.event === 'labeled' || e.event === 'unlabeled') && e.label?.name === 'humain:ok').at(-1);
  if (!last || last.event !== 'labeled') return { ok: false, why: 'label humain:ok absent' };
  if (last.performed_via_github_app) return { ok: false, why: `humain:ok posé par une app (${last.performed_via_github_app.slug ?? '?'}), pas à la main` };
  if (!lastPushAt || new Date(last.created_at) <= new Date(lastPushAt)) return { ok: false, why: 'humain:ok posé avant le dernier push : le reposer' };
  return { ok: true, why: `humain:ok posé à la main par ${last.actor?.login ?? '?'} le ${last.created_at}` };
}

const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=false', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const gitShow = (rev, path) => {
  try {
    return git('show', `${rev}:${path}`);
  } catch {
    return undefined; // fichier absent de ce côté
  }
};

async function api(path) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub ${path} : ${res.status}`);
  return res.json();
}

async function lastPush() {
  const { HEAD_REF, HEAD_REPO, GITHUB_REPOSITORY, HEAD_SHA } = process.env;
  if (HEAD_REPO === GITHUB_REPOSITORY) {
    const [act] = await api(`activity?ref=${encodeURIComponent(`refs/heads/${HEAD_REF}`)}&per_page=1`);
    if (act) return act.timestamp;
  }
  // shortcut: une PR depuis un fork n'a pas l'historique des pushes ; date du commit (falsifiable), à revoir si on accepte des forks.
  return (await api(`commits/${HEAD_SHA}`)).commit.committer.date;
}

async function main() {
  // Le checkout d'une PR est le commit de fusion : HEAD^1 = base, HEAD = base + PR.
  const range = ['HEAD^1', 'HEAD'];
  const entries = parseNameStatus(git('diff', '--name-status', '-M', '-z', ...range));
  const violations = checkFiles(entries);
  for (const { status, a, b } of entries) {
    const file = b ?? a;
    if (status !== 'D') violations.push(...checkAddedLines(file, git('diff', '-U0', '--no-color', '-M', ...range, '--', ...(b ? [a, b] : [a]))));
    if (/(^|\/)package\.json$/.test(file)) violations.push(...checkPackageJson(file, gitShow(range[0], a), gitShow(range[1], file)));
  }
  if (violations.length === 0) return console.log('Garde-fous : aucune règle affaiblie, aucun fichier protégé modifié.');
  console.log(`Garde-fous : ${violations.length} point(s) demandent la relecture d'un humain :`);
  // Retours à la ligne retirés : un nom de fichier ne peut pas injecter de commande dans le journal du runner.
  for (const v of violations) console.log(`- ${v.replace(/[\r\n]+/g, ' ')}`);

  const events = [];
  for (let page = 1; ; page++) {
    const batch = await api(`issues/${process.env.PR_NUMBER}/timeline?per_page=100&page=${page}`);
    events.push(...batch);
    if (batch.length < 100) break;
  }
  const verdict = humanOk(events, await lastPush());
  console.log(verdict.ok ? `Accepté : ${verdict.why}.` : `Refusé : ${verdict.why}. Un humain relit le diff puis pose humain:ok à la main.`);
  if (!verdict.ok) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
