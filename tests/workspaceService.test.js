// @vitest-environment node
import { beforeAll, afterAll, it, expect, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import {
  mkdtemp,
  readFile,
  mkdir,
  rm,
  stat,
  readdir,
  rename,
  writeFile,
  symlink,
  link,
} from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { workspaceMiddleware } from '../server/workspace.mjs'
import { defaultDirectory, localPlugins } from '../server/localPaths.mjs'
import { parseStyle } from '@/workspace/sync'
import { reading } from '@/themes/typography'

let temp, root, server, origin, workspace
const cli = fileURLToPath(
  new URL('../skills/one-content-editor-skill/scripts/one-content-editor.mjs', import.meta.url)
)
const execute = promisify(execFile)
const ai = async (...args) =>
  (
    await execute(process.execPath, [cli, ...args], {
      cwd: temp,
      env: { ...process.env, WORKBENCH_PORT: String(server.address().port) },
    })
  ).stdout

function send(action, data = {}, extra = {}, binary) {
  return fetch(origin + '/__studio/files/' + action, {
    method: 'POST',
    body: binary ?? JSON.stringify({ workspace, ...data }),
    headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Studio-Files': '1', ...extra },
  })
}
async function ok(action, data = {}) {
  const res = await send(action, data)
  const value = await res.json()
  expect(res.status, value.error).toBe(200)
  expect(res.headers.get('cache-control')).toBe('no-store')
  return value
}

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'workbench-files-'))
  root = join(temp, '工作目录')
  const service = workspaceMiddleware({ root })
  const disabled = workspaceMiddleware({ root, enabled: false })
  server = createServer((req, res) =>
    (req.headers['x-test-off'] ? disabled : service)(req, res, () => res.writeHead(404).end())
  )
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = 'http://127.0.0.1:' + server.address().port
  workspace = (await ok('info')).workspace
})
afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  if (temp) await rm(temp, { recursive: true, force: true })
})

it.each(['Documents', 'Pictures'])('preserves existing %s links when the new folder is absent', async (kind) => {
  const home = await mkdtemp(join(tmpdir(), 'one-content-editor-home-'))
  try {
    const current = join(home, kind, 'OneContent Editor')
    const previous = join(home, kind, '内容排版工作台')
    expect(defaultDirectory(kind, home)).toBe(current)
    expect(await readdir(home)).toEqual([])
    await mkdir(previous, { recursive: true })
    expect(defaultDirectory(kind, home)).toBe(previous)
    await mkdir(current)
    expect(defaultDirectory(kind, home)).toBe(current)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

it('does not create the workspace on a read and permits an opt-out', async () => {
  expect((await ok('list')).entries).toEqual([])
  expect(await readdir(temp)).toEqual([])
  expect((await send('info', {}, { 'X-Test-Off': '1' })).status).toBe(404)
  expect((await send('info', {}, { 'X-Studio-Files': '0' })).status).toBe(403)
  expect((await send('info', {}, { Origin: 'https://example.org' })).status).toBe(403)
  expect((await fetch(origin + '/__studio/files/info')).status).toBe(403)
  expect((await send('list', { workspace: 'another' })).status).toBe(409)
  expect((await send('list', {}, { 'Content-Type': 'text/plain' })).status).toBe(415)
  expect((await send('delete')).status).toBe(404)
})

it('creates exclusively, checks file versions and preserves BOM, CRLF and permissions', async () => {
  const path = '旅行/初春.md'
  const saved = await ok('write', { path, version: null, content: '\uFEFF# 标题\r\n\r\n第一段\r\n' })
  expect((await send('write', { path, version: null, content: '不该覆盖' })).status).toBe(409)
  expect((await send('write', { path, content: '没有校验' })).status).toBe(400)
  expect((await ok('read', saved)).unchanged).toBe(true)
  const disk = await ok('read', { path })
  expect(disk.content).toBe('# 标题\r\n\r\n第一段\r\n')
  await ok('write', { path, version: disk.version, content: '# 标题\n\n第二段\n' })
  expect(await readFile(join(root, path), 'utf8')).toBe('\uFEFF# 标题\r\n\r\n第二段\r\n')
  if (process.platform !== 'win32') expect((await stat(join(root, path))).mode & 0o777).toBe(0o600)
  expect((await send('write', { path, version: disk.version, content: '旧稿' })).status).toBe(409)
  expect(await readdir(join(root, '旅行'))).toEqual(['初春.md'])
})

it('serializes simultaneous saves, handles atomic editor replacement and never re-creates a moved file', async () => {
  const path = 'keep.markdown'
  const target = await ok('write', { path, version: null, content: 'first' })
  const responses = await Promise.all(['one', 'two'].map((content) => send('write', { ...target, content })))
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409])
  const before = await ok('read', { path })
  await writeFile(join(root, 'next.md'), '第三版')
  await rename(join(root, 'next.md'), join(root, path))
  expect((await send('write', { ...before, content: 'four' })).status).toBe(409)
  expect((await ok('read', before)).content).toBe('第三版')
  await rename(join(root, path), join(root, 'moved.md'))
  expect((await send('write', before)).status).toBe(404)
  expect(await readdir(root)).not.toContain(path)
})

it('lists just visible documents, styles and directories', async () => {
  await mkdir(join(root, '主题'))
  await mkdir(join(root, '主题', '.hidden'))
  for (const name of ['a.css', 'b.md', 'c.markdown', 'file.js', 'photo.jpg', '.secret.md'])
    await writeFile(join(root, '主题', name), '# hello')
  const data = await ok('list', { path: '主题' })
  expect(data.entries.map((entry) => entry.name)).toEqual(['a.css', 'b.md', 'c.markdown'])
  expect(data.entries.map((entry) => entry.kind)).toEqual(['css', 'md', 'md'])
})

it('enforces relative paths, extension, text encoding and size limits', async () => {
  for (const path of [
    '../other.md',
    '/tmp/foo.md',
    'folder/../foo.css',
    '..\\tmp.md',
    '.private/a.md',
    'a.json',
    'bad\u0000.md',
    'test.jpg',
    'folder//x.css',
    'x/.md',
    'C:/work.md',
    'node_modules/lib/foo.md',
  ]) {
    expect((await send('write', { path, version: null, content: 'bad' })).status, path).toBe(400)
  }
  await writeFile(join(root, 'invalid.md'), Buffer.from([0xff, 0x12]))
  expect((await send('read', { path: 'invalid.md' })).status).toBe(415)
  expect((await send('write', { path: 'huge.md', version: null, content: 'x'.repeat(2097153) })).status).toBe(
    413
  )
  await writeFile(join(root, 'huge.md'), Buffer.alloc(2097153))
  expect((await send('read', { path: 'huge.md' })).status).toBe(413)
})
it.skipIf(process.platform === 'win32')(
  'does not follow links inside the directory or overwrite hard links',
  async () => {
    const outside = join(temp, 'elsewhere')
    await mkdir(outside)
    await writeFile(join(outside, 'note.md'), 'keep')
    await symlink(outside, join(root, 'pointer'))
    await symlink(join(outside, 'note.md'), join(root, 'soft.md'))
    await link(join(outside, 'note.md'), join(root, 'hard.md'))
    for (const path of ['pointer/note.md', 'soft.md', 'hard.md'])
      expect((await send('read', { path })).status).toBe(400)
    expect((await send('write', { path: 'pointer/new.md', version: null, content: 'bad' })).status).toBe(400)
    expect(await readdir(outside)).toEqual(['note.md'])
    expect((await ok('list')).entries.map((x) => x.name)).not.toContain('hard.md')
  }
)

it('writes only new image bytes under the workspace and validates MIME', async () => {
  const bytes = await readFile(new URL('../public/examples/map.png', import.meta.url))
  const path = '旅行/配图/map.png'
  const put = (name, data = bytes) =>
    send(
      'put-image',
      {},
      {
        'Content-Type': 'image/png',
        'X-Studio-Path': encodeURIComponent(name),
        'X-Studio-Workspace': workspace,
      },
      data
    )
  expect((await put(path)).status).toBe(200)
  expect((await put(path)).status).toBe(200)
  expect((await put(path, Buffer.concat([bytes, Buffer.from('different')]))).status).toBe(409)
  expect((await put('../outside.png')).status).toBe(400)
  expect((await put('picture.bmp')).status).toBe(415)
  expect((await send('image', { path: '旅行/初春.md' })).status).toBe(400)
  const image = await send('image', { path })
  expect(image.headers.get('content-type')).toBe('image/png')
  expect(Buffer.from(await image.arrayBuffer())).toEqual(bytes)
})

it('lets the standalone Skill place Markdown and change only one unambiguous phrase', async () => {
  const source = '第一段\n\n第二段\n\n第一段\n'
  await writeFile(join(temp, '草稿.md'), source)
  const path = 'notes/文章.md'
  const file = JSON.parse(await ai('create', path, '--from', '草稿.md'))
  expect(new URL(file.open).searchParams.get('file')).toBe(path)
  expect(await ai('read', path)).toBe(source)
  await expect(ai('patch', path, '第一段', '禁止')).rejects.toThrow('恰好出现一次')
  await expect(ai('create', path, '--from', '草稿.md')).rejects.toThrow('已存在')
  await ai('patch', path, '第二段', '改后 $&', '--version', file.version)
  expect(await ai('read', path)).toBe('第一段\n\n改后 $&\n\n第一段\n')
  await expect(ai('write', path, '--version', file.version, '--from', '草稿.md')).rejects.toThrow('改动')
  const newer = JSON.parse(await ai('read', path, '--json'))
  await ai('write', path, '--version', newer.version, '--from', '草稿.md')
  expect(await ai('read', path)).toBe(source)
}, 20000)

it('generates an importable theme and patches just one token with no unrelated formatting changes', async () => {
  const path = 'columns/书信.css'
  await ai('theme', path, '--paper', '#fffef8', '--primary', '#135542')
  const before = await ai('read', path)
  await ai('color', path, 'quote', '#645041')
  const after = await ai('read', path)
  expect(after).toBe(before.replace(/(--article-quote: )#[\da-f]+/, '$1#645041'))
  const view = new JSDOM('')
  vi.stubGlobal('document', view.window.document)
  try {
    expect(parseStyle(reading, after)).toMatchObject({
      primary: '#135542',
      quoteColor: '#645041',
      paper: '#fffef8',
    })
  } finally {
    vi.unstubAllGlobals()
    view.window.close()
  }
  await expect(ai('color', path, 'quote', 'invalid')).rejects.toThrow('色值')
  await expect(ai('theme', path)).rejects.toThrow('已存在')
  const demo = JSON.parse(await ai('demo'))
  expect((await ok('read', { path: demo.md.path })).content).toContain('雪夜的两个「更」')
  expect(new URL(demo.css.open).searchParams.get('file')).toBe(demo.css.path)
}, 20000)

it('loads an optional local entry only when no explicit plugin setting was given', async () => {
  const project = join(temp, 'sample editor')
  expect(localPlugins(project)).toBe('')
  const entry = join(project, '.private', 'plugins.ts')
  await mkdir(join(project, '.private'), { recursive: true })
  await writeFile(entry, 'export default []')
  expect(await readFile(localPlugins(project), 'utf8')).toBe('export default []')
  expect(localPlugins(project, '')).toBe('')
  expect(localPlugins(project, 'explicit.ts')).toBe('explicit.ts')
})
