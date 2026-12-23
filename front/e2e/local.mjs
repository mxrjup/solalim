// npm run e2e:local: runs the end-to-end tests without Docker (for developers and agents).
// It starts a throw-away PostgreSQL, builds and starts the back, builds the front and serves it
// with a small proxy (the job of nginx), runs Playwright, then stops everything.
// E2E_PARITY=false npm run e2e:local builds the stack with the parity flag off (the MVP as delivered).
// Needs: PostgreSQL 16+ binaries (initdb, pg_ctl), Node 24 for the back. Never used for a recette.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync, createReadStream, statSync } from 'node:fs'
import { chmodSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
// The flag of the stack; also read by playwright.config.ts to choose the tests.
const PARITY = process.env.E2E_PARITY === 'false' ? 'false' : 'true'
const PG_PORT = '55432'
const BACK_PORT = '3001'
const WEB_PORT = '4173'
const tmp = mkdtempSync(join(tmpdir(), 'solalim-e2e-'))
const pgData = join(tmp, 'pg')
const images = join(tmp, 'images')
const isRoot = process.getuid?.() === 0
const children = []
let pgStarted = false

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', ...options })
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')} a échoué`)
}

// PostgreSQL refuses to run as root (a cloud session): it then runs as the "postgres" user.
const asPg = (cmd, args) => (isRoot ? ['runuser', ['-u', 'postgres', '--', cmd, ...args]] : [cmd, args])

function pgBin(name) {
  const dirs = [process.env.PG_BIN, '/usr/lib/postgresql']
  for (const d of dirs.filter(Boolean)) {
    const candidates = d.endsWith('postgresql')
      ? existsSync(d)
        ? readdirSync(d).sort().reverse().map((v) => join(d, v, 'bin'))
        : []
      : [d]
    for (const c of candidates) if (existsSync(join(c, name))) return join(c, name)
  }
  return name // from the PATH
}

function cleanup() {
  for (const c of children) c.kill()
  if (pgStarted) {
    const [cmd, args] = asPg(pgBin('pg_ctl'), ['-D', pgData, '-m', 'immediate', 'stop'])
    spawnSync(cmd, args, { stdio: 'ignore' })
  }
  rmSync(tmp, { recursive: true, force: true })
}

async function waitFor(url, label) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`${label} ne répond pas (${url})`)
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' }

// What nginx does: static front with the SPA fallback, /api/ to the back, /image/ from the fake storage.
function serve(dist) {
  const send = (res, file) => {
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  }
  return createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0])
    if (path.startsWith('/api/')) {
      const proxied = request(
        { host: 'localhost', port: BACK_PORT, path: req.url.slice(4), method: req.method, headers: req.headers },
        (up) => {
          res.writeHead(up.statusCode ?? 502, up.headers)
          up.pipe(res)
        },
      )
      proxied.on('error', () => res.writeHead(502).end())
      req.pipe(proxied)
      return
    }
    const base = path.startsWith('/image/') ? images : dist
    const file = resolve(base, '.' + (path.startsWith('/image/') ? path.slice(6) : path))
    if (!file.startsWith(base)) return res.writeHead(403).end()
    if (existsSync(file) && statSync(file).isFile()) return send(res, file)
    if (path.startsWith('/image/') || path.startsWith('/assets/')) return res.writeHead(404).end()
    send(res, join(dist, 'index.html'))
  }).listen(Number(WEB_PORT))
}

let code = 1
try {
  // 1. Database
  if (isRoot) {
    spawnSync('chown', ['postgres', tmp])
  }
  chmodSync(tmp, 0o755)
  let [cmd, args] = asPg(pgBin('initdb'), ['-D', pgData, '-U', 'e2e', '--auth=trust', '-E', 'UTF8'])
  run(cmd, args, { stdio: 'ignore' })
  ;[cmd, args] = asPg(pgBin('pg_ctl'), ['-D', pgData, '-o', `-p ${PG_PORT} -k ${tmp}`, '-w', 'start'])
  run(cmd, args, { stdio: 'ignore' })
  pgStarted = true
  ;[cmd, args] = asPg(pgBin('createdb'), ['-h', tmp, '-p', PG_PORT, '-U', 'e2e', 'solalim'])
  run(cmd, args)

  // 2. Back
  const env = {
    ...process.env,
    NODE_ENV: 'development',
    BACK_PORT,
    APP_ORIGIN: `http://localhost:${WEB_PORT}`,
    POSTGRES_HOST: 'localhost',
    POSTGRES_PORT: PG_PORT,
    POSTGRES_USER: 'e2e',
    POSTGRES_PASSWORD: 'e2e',
    POSTGRES_NAME: 'solalim',
    // MinIO is not started: images go to a folder (E2E_FAKE_STORAGE_DIR), served as /image/.
    MINIO_HOST: 'localhost',
    MINIO_PORT_S3: '9000',
    MINIO_USE_SSL: 'false',
    MINIO_ROOT_USER: 'e2e',
    MINIO_ROOT_PASSWORD: 'e2e-password',
    MINIO_BUCKET: 'network',
    MINIO_PUBLIC_URL: '/image',
    E2E_FAKE_STORAGE_DIR: images,
    SEED_PASSWORD: 'ci-seed-password-12',
    UV_THREADPOOL_SIZE: '8',
    // Parity routes on by default, as in the e2e job of ci.yml (parity.e2e.ts).
    FEATURE_PARITE: PARITY,
  }
  const back = { cwd: join(root, 'back'), env }
  run('npx', ['prisma', 'generate'], { ...back, stdio: 'ignore' })
  run('npm', ['run', 'build'], { ...back, stdio: 'ignore' })
  run('npx', ['prisma', 'migrate', 'deploy'], { ...back, stdio: 'ignore' })
  run('node', ['dist/src/communes/import-communes.js'], { ...back, stdio: 'ignore' })
  run('node', ['dist/src/seed/seed.js'], { ...back, stdio: 'ignore' })
  children.push(spawn('node', ['dist/src/main.js'], { ...back, stdio: ['ignore', 'ignore', 'inherit'] }))
  await waitFor(`http://localhost:${BACK_PORT}/health`, 'Le back')

  // 3. Front and Playwright
  const front = {
    cwd: join(root, 'front'),
    env: { ...process.env, VITE_API_BASE_URL: '/api', VITE_FEATURE_PARITE: PARITY },
  }
  run('npm', ['run', 'build'], { ...front, stdio: 'ignore' })
  const server = serve(join(front.cwd, 'dist'))
  // Not spawnSync: it would freeze the server above, which runs in this process.
  const test = spawn('npx', ['playwright', 'test', ...process.argv.slice(2)], {
    cwd: front.cwd,
    stdio: 'inherit',
    env: { ...process.env, E2E_BASE_URL: `http://localhost:${WEB_PORT}`, E2E_PARITY: PARITY },
  })
  const status = await new Promise((done) => test.on('exit', (c) => done(c ?? 1)))
  server.close()
  code = status
} catch (e) {
  console.error(e.message)
} finally {
  cleanup()
}
process.exit(code)
