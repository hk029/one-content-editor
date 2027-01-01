import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { link, lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, parse, resolve, sep } from 'node:path'
import { localRequest } from './loopback.mjs'
import { defaultDirectory } from './localPaths.mjs'
import { pictureFormat, readPicture } from './imageService.mjs'

const prefix = '/__studio/files/'
const textFile = /\.(md|markdown|css)$/iu
const imageFile = /\.(png|jpe?g|webp|gif|bmp|avif)$/iu
const textLimit = 2 * 1024 * 1024
const imageLimit = 32 * 1024 * 1024
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const versionPattern = /^[a-f0-9]{64}$/
class WorkspaceError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
const fail = (code, message) => {
  throw new WorkspaceError(code, message)
}
const conflict = () => fail(409, '磁盘上的文件有改动，请先检查两个版本。')
const forbidden = () => fail(400, '请使用工作目录内的相对路径，不支持隐藏文件、链接和上级目录。')
const validPart = (part) =>
  part &&
  part === part.trim() &&
  !part.startsWith('.') &&
  !part.endsWith('.') &&
  !/[\u0000-\u001f\u007f\\/:*?"<>|]/.test(part) &&
  !/^(?:node_modules|con|prn|aux|nul|(?:com|lpt)\d)(?:\.|$)/i.test(part) &&
  Buffer.byteLength(part) <= 240
function parts(path, allowed) {
  if (typeof path !== 'string' || path.length > 1500 || (allowed && !allowed.test(path))) forbidden()
  const names = !path && !allowed ? [] : path.split('/')
  if (names.length > 16 || !names.every(validPart)) forbidden()
  return names
}

async function body(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) fail(415, '请发送 JSON。')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > textLimit * 6 + 8192) fail(413, '文件过大。')
    chunks.push(chunk)
  }
  try {
    const obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj
  } catch {}
  fail(400, '无法读取请求。')
}

async function directory(root, names, create) {
  if (create) await mkdir(root, { recursive: true, mode: 0o700 })
  if (!(await lstat(root)).isDirectory()) forbidden()
  let dir = await realpath(root)
  for (const name of names) {
    dir = join(dir, name)
    if (create)
      await mkdir(dir, { mode: 0o700 }).catch((e) => {
        if (e.code !== 'EEXIST') throw e
      })
    // Check every component, including the parent of a newly created file.
    if (!(await lstat(dir)).isDirectory() || (await realpath(dir)) !== dir) forbidden()
  }
  return dir
}

async function locate(root, path, filter, create = false) {
  const names = parts(path, filter)
  const name = names.pop()
  return join(await directory(root, names, create), name)
}

async function bytesAt(target, limit) {
  const stat = await lstat(target)
  if (!stat.isFile() || stat.nlink !== 1) forbidden()
  if (stat.size > limit) fail(413, limit === textLimit ? '文稿或 CSS 超过 2 MB。' : '图片超过 32 MB。')
  const file = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
  try {
    const actual = await file.stat()
    if (actual.dev !== stat.dev || actual.ino !== stat.ino || actual.size !== stat.size) conflict()
    const bytes = Buffer.alloc(stat.size + 1)
    let used = 0
    while (used < bytes.length) {
      const { bytesRead } = await file.read(bytes, used, bytes.length - used)
      if (!bytesRead) break
      used += bytesRead
    }
    if (used !== stat.size || (await file.stat()).mtimeMs !== actual.mtimeMs) conflict()
    return { bytes: bytes.subarray(0, used), mode: stat.mode & 0o777 }
  } finally {
    await file.close()
  }
}

function decode(bytes) {
  if (bytes.includes(0)) fail(415, '只支持 UTF-8 文本。')
  try {
    // The BOM is part of the disk version. Readers edit plain text.
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    fail(415, '只支持 UTF-8 文本。')
  }
}
const bom = Buffer.from([0xef, 0xbb, 0xbf])

async function readVersion(target, expected) {
  const file = await bytesAt(target, textLimit)
  const version = hash(file.bytes)
  if (expected && version !== expected) conflict()
  return { ...file, version, content: decode(file.bytes) }
}

// Never truncate the original. Stage the new bytes in the same directory,
// recheck the expected version and then replace it. Creation is exclusive.
async function commit(target, bytes, before) {
  const tmp = join(dirname(target), '.workbench-' + randomUUID())
  const file = await open(tmp, 'wx', 0o600)
  try {
    try {
      await file.writeFile(bytes)
      if (before) await file.chmod(before.mode)
      await file.sync()
    } finally {
      await file.close()
    }
    if (before) {
      await readVersion(target, before.version)
      await rename(tmp, target)
    } else {
      await link(tmp, target)
    }
  } finally {
    await unlink(tmp).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  }
}

async function save(root, { path, version, content }) {
  if (version !== null && (typeof version !== 'string' || !versionPattern.test(version)))
    fail(400, '写入时请指定上次读取的版本，新建文件请传 null。')
  if (typeof content !== 'string' || content.includes('\0') || !content.isWellFormed())
    fail(400, '只支持 UTF-8 文本。')
  if (Buffer.byteLength(content) > textLimit) fail(413, '文稿或 CSS 超过 2 MB。')
  const target = await locate(root, path, textFile, version === null)
  const before = version === null ? null : await readVersion(target, version)
  const eol = before?.content.includes('\r\n')
    ? '\r\n'
    : before
      ? '\n'
      : content.includes('\r\n')
        ? '\r\n'
        : '\n'
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?|\n/g, eol)
  const keepBom = before ? before.bytes.subarray(0, 3).equals(bom) : content.startsWith('\uFEFF')
  const bytes = Buffer.from((keepBom ? '\uFEFF' : '') + text)
  if (bytes.length > textLimit) fail(413, '文稿或 CSS 超过 2 MB。')
  if (!before || !bytes.equals(before.bytes)) await commit(target, bytes, before)
  return { path, version: hash(bytes), eol }
}

async function listing(root, path) {
  const names = parts(path)
  const dir = await directory(root, names, false)
  const rows = []
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    if (!validPart(ent.name) || names.length >= 16) continue
    if (ent.isDirectory() && names.length < 15) rows.push({ name: ent.name, kind: 'folder' })
    if (ent.isFile() && textFile.test(ent.name)) {
      const stat = await lstat(join(dir, ent.name)).catch(() => null)
      if (stat?.isFile() && stat.nlink === 1)
        rows.push({
          name: ent.name,
          kind: /\.css$/i.test(ent.name) ? 'css' : 'md',
          size: stat.size,
          updated: stat.mtimeMs,
        })
    }
    if (rows.length > 2000) break
  }
  rows.sort(
    (a, b) =>
      Number(b.kind === 'folder') - Number(a.kind === 'folder') ||
      a.name.localeCompare(b.name, 'zh-CN', { numeric: true })
  )
  return { path, entries: rows.slice(0, 2000), truncated: rows.length > 2000 }
}

async function putImage(req, root, workspace) {
  if (req.headers['x-studio-workspace'] !== workspace) fail(409, '工作目录已切换。')
  let path
  try {
    path = decodeURIComponent(req.headers['x-studio-path'] || '')
  } catch {
    forbidden()
  }
  parts(path, imageFile)
  let image
  try {
    image = await readPicture(req)
  } catch {
    fail(415, '请检查图片格式与大小。')
  }
  if (
    !path
      .toLowerCase()
      .replace(/\.jpeg$/, '.jpg')
      .endsWith('.' + image.ext)
  )
    fail(415, '图片扩展名不匹配。')
  const target = await locate(root, path, imageFile, true)
  try {
    await commit(target, image.bytes, null)
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
    if (!(await bytesAt(target, imageLimit)).bytes.equals(image.bytes))
      fail(409, '同名配图内容不同，请重新命名配图。')
  }
  return { path }
}

export function workspaceMiddleware({
  root = process.env.WORKBENCH_DIR || defaultDirectory('Documents'),
  enabled = process.env.WORKBENCH_FILES !== 'off',
} = {}) {
  const base = resolve(root)
  if (enabled && (base === parse(base).root || base === homedir())) throw Error('请指定一个专用的工作目录。')
  const workspace = hash(base)
  const label = base.startsWith(homedir() + sep)
    ? '~/' +
      base
        .slice(homedir().length + 1)
        .split(sep)
        .join('/')
    : base
  // A single short queue also handles case-insensitive aliases on macOS.
  let writes = Promise.resolve()
  function serial(task) {
    const run = writes.then(task)
    writes = run.catch(() => {})
    return run
  }
  return async (req, res, next) => {
    if (!req.url?.startsWith(prefix)) return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const send = (status, obj) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(obj))
    }
    if (!enabled) return send(404, { error: '本机文件服务未启用。' })
    if (!localRequest(req, 'x-studio-files')) return send(403, { error: '请从本机工作台访问。' })
    const action = req.url.slice(prefix.length)
    try {
      if (action === 'put-image') return send(200, await serial(() => putImage(req, base, workspace)))
      const data = await body(req)
      if (action === 'info') return send(200, { workspace, root: label })
      if (data.workspace !== workspace) fail(409, '工作目录已切换，文件关联已暂停。')
      const path = data.path ?? ''
      if (action === 'list') {
        try {
          return send(200, await listing(base, path))
        } catch (e) {
          if (!path && e.code === 'ENOENT') return send(200, { path: '', entries: [], truncated: false })
          throw e
        }
      }
      if (action === 'read') {
        const file = await readVersion(await locate(base, path, textFile))
        return send(200, {
          path,
          version: file.version,
          ...(file.version === data.version ? { unchanged: true } : { content: file.content }),
        })
      }
      if (action === 'write') return send(200, await serial(() => save(base, data)))
      if (action === 'image') {
        const { bytes } = await bytesAt(await locate(base, path, imageFile), imageLimit)
        const format = pictureFormat(bytes)
        if (
          !format ||
          !path
            .toLowerCase()
            .replace(/\.jpg$/, '.jpeg')
            .endsWith('.' + format)
        )
          fail(415, '图片内容与扩展名不匹配。')
        res.setHeader('Content-Type', 'image/' + format)
        res.end(bytes)
        return
      }
      fail(404, '不支持的文件操作。')
    } catch (e) {
      if (e instanceof WorkspaceError) return send(e.status, { error: e.message })
      if (e.code === 'EEXIST') return send(409, { error: '文件已存在，未覆盖，请换一个名称。' })
      if (e.code === 'ENOENT') return send(404, { error: '找不到原文件或目录，浏览器中的文稿仍保留。' })
      send(400, { error: '无法访问工作目录，请检查文件名与读写权限。' })
    }
  }
}

function install(server) {
  server.middlewares.use(workspaceMiddleware())
}
export const workspaceService = {
  name: 'studio-local-files',
  configureServer: install,
  configurePreviewServer: install,
}
