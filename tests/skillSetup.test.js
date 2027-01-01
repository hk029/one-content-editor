// @vitest-environment node
import { it, expect, afterEach } from 'vitest'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { skillName } from '../scripts/archive.mjs'

const execute = promisify(execFile)
const setup = resolve('skills', skillName, 'scripts/setup.mjs')
const folders = []
const servers = []
async function sandbox() {
  const dir = await mkdtemp(join(tmpdir(), 'one-content-test-'))
  folders.push(dir)
  return dir
}
function invoke(cwd, args, port = 4176) {
  const env = { ...process.env, WORKBENCH_OPEN: 'off', WORKBENCH_PORT: String(port) }
  delete env.WORKBENCH_DIR
  delete env.WORKBENCH_PLUGINS
  return execute(process.execPath, [setup, ...args], { cwd, env, timeout: 12000 })
}
async function running(data) {
  const server = createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/__studio/files/info' || req.headers['x-studio-files'] !== '1')
      return res.writeHead(404).end()
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(data))
  })
  servers.push(server)
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  return server.address().port
}

afterEach(async () => {
  while (servers.length) {
    const server = servers.pop()
    await new Promise((ok) => server.close(ok))
  }
  while (folders.length) await rm(folders.pop(), { recursive: true, force: true })
})

it('reuses the active workspace and refuses to switch directories behind the editor', async () => {
  const dir = await sandbox()
  const root = join(dir, '文章 库')
  const workspace = createHash('sha256').update(root).digest('hex')
  const port = await running({ workspace, root })
  const args = ['--dir', 'unused', '--workspace', root]
  expect((await invoke(dir, args, port)).stdout).toContain('127.0.0.1:' + port)
  await expect(invoke(dir, ['--workspace', 'elsewhere'], port)).rejects.toThrow(/另一文稿目录/)
  expect(await readdir(dir)).toEqual([])
})

it('keeps unrelated applications and the selected port intact', async () => {
  const dir = await sandbox()
  const port = await running({ app: 'a different local server' })
  await expect(invoke(dir, ['--dir', 'unused'], port)).rejects.toThrow(/正在使用中/)
  expect(await readdir(dir)).toEqual([])
})

it('leaves unrelated non-empty folders untouched even if their package has the same name', async () => {
  const dir = await sandbox()
  const pkg = JSON.stringify({ name: 'one-content-editor' })
  await writeFile(join(dir, 'package.json'), pkg)
  await expect(invoke(dir, ['--prepare-only', '--dir', dir])).rejects.toThrow(/非空/)
  expect(await readdir(dir)).toEqual(['package.json'])
  expect(await readFile(join(dir, 'package.json'), 'utf8')).toBe(pkg)
})

it('builds an existing checkout with spaces without reinstalling dependencies or starting a service', async () => {
  const dir = await sandbox()
  const project = join(dir, '已有 project')
  for (const folder of ['scripts', 'src/app', 'node_modules/vite'])
    await mkdir(join(project, folder), { recursive: true })
  const pkg = {
    name: 'one-content-editor',
    scripts: { local: 'node scripts/local.mjs', build: 'node scripts/build.mjs' },
  }
  await writeFile(join(project, 'package.json'), JSON.stringify(pkg))
  await writeFile(join(project, 'package-lock.json'), '{}')
  await writeFile(join(project, 'node_modules/vite/package.json'), '{}')
  await writeFile(join(project, 'src/app/App.tsx'), '/* example */')
  await writeFile(join(project, 'scripts/local.mjs'), 'process.exit(1)')
  await writeFile(
    join(project, 'scripts/build.mjs'),
    "import { writeFileSync } from 'node:fs'; writeFileSync('built.txt', 'done')"
  )
  await invoke(dir, ['--dir', '已有 project', '--prepare-only'])
  expect(await readFile(join(project, 'built.txt'), 'utf8')).toBe('done')
  expect(await readFile(join(project, 'node_modules/vite/package.json'), 'utf8')).toBe('{}')
}, 15000)
