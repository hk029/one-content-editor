import { localRequest } from './loopback.mjs'
import { defaultDirectory } from './localPaths.mjs'
import { lstat, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const prefix = '/__studio/images/'
const maxBytes = 32 * 1024 * 1024
const types = { png: 'png', jpeg: 'jpg', gif: 'gif', webp: 'webp', avif: 'avif', bmp: 'bmp' }
class ImageError extends Error {}

export async function readPicture(req) {
  const chunks = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > maxBytes) throw new ImageError('本机服务单张图片上限为 32 MB。')
    chunks.push(part)
  }
  const bytes = Buffer.concat(chunks)
  const kind = pictureFormat(bytes)
  if (!kind || req.headers['content-type'] !== 'image/' + kind) throw new ImageError('图片内容与格式不匹配。')
  return { bytes, ext: types[kind] }
}

export function pictureFormat(bytes) {
  const starts = (s, offset = 0) => bytes.subarray(offset, offset + s.length).toString('latin1') === s
  const kind = starts('\x89PNG\r\n\x1a\n')
    ? 'png'
    : starts('\xff\xd8\xff')
      ? 'jpeg'
      : starts('GIF89a') || starts('GIF87a')
        ? 'gif'
        : starts('RIFF') && starts('WEBP', 8)
          ? 'webp'
          : starts('BM')
            ? 'bmp'
            : starts('ftyp', 4) && (starts('avif', 8) || starts('avis', 8))
              ? 'avif'
              : ''
  return kind
}

// A browser can only create new image files in the configured album. Never accept
// an absolute path, read a supplied path, follow a nested symlink or overwrite a file.
async function storeInAlbum(root, encoded, { bytes, ext }) {
  const invalid = new ImageError('请使用不含特殊符号的相对目录和图片名称。')
  let key
  try {
    key = decodeURIComponent(encoded || '')
  } catch {
    throw invalid
  }
  const parts = key.split('/')
  const name = parts.pop()
  if (
    parts.length > 6 ||
    parts.some((p) => !/^[\p{L}\p{N}_ -]{1,60}$/u.test(p) || p !== p.trim()) ||
    !/^[\p{L}\p{N}_-]{1,54}\.(png|jpe?g|webp|gif|avif|bmp)$/iu.test(name) ||
    name.split('.').at(-1).toLowerCase().replace('jpeg', 'jpg') !== ext
  )
    throw invalid
  await mkdir(root, { recursive: true })
  let dir = await realpath(root)
  for (const part of parts) {
    dir = join(dir, part)
    try {
      await mkdir(dir)
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
    if (!(await lstat(dir)).isDirectory() || (await realpath(dir)).normalize('NFC') !== dir.normalize('NFC'))
      throw invalid
  }
  await writeFile(join(dir, name), bytes, { flag: 'wx', mode: 0o600 })
  return { path: key }
}

async function sendToPicGo(port, { bytes, ext }) {
  // PicGo accepts file paths. An empty list would upload unrelated clipboard data.
  const scratch = await mkdtemp(join(tmpdir(), 'studio-picgo-'))
  const image = join(scratch, randomUUID() + '.' + ext)
  try {
    await writeFile(image, bytes, { flag: 'wx', mode: 0o600 })
    const res = await fetch('http://127.0.0.1:' + port + '/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list: [image] }),
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    })
    const obj = await res.json()
    if (!res.ok || obj.success !== true || !Array.isArray(obj.result) || typeof obj.result[0] !== 'string') {
      throw new ImageError('PicGo 上传失败，请检查所选图床的配置。')
    }
    return { url: obj.result[0] }
  } catch (e) {
    if (e instanceof ImageError) throw e
    throw new ImageError('无法连接 PicGo，请确认已启动并开启 Server，端口 ' + port + '。')
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

export function imageMiddleware({
  root = process.env.STUDIO_IMAGE_DIR || defaultDirectory('Pictures'),
  port = Number(process.env.STUDIO_PICGO_PORT) || 36677,
} = {}) {
  const album = resolve(root)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid STUDIO_PICGO_PORT')
  return async (req, res, next) => {
    if (!req.url?.startsWith(prefix)) return next()
    const send = (status, data) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(data))
    }
    if (!localRequest(req)) return send(403, { error: '请用本机地址打开工作台。' })
    const action = req.url.slice(prefix.length)
    if (action === 'info') return send(200, { album: album.replace(homedir() + '/', '~/'), port })
    if (action !== 'folder' && action !== 'picgo') return send(404, { error: '不支持的图片去向。' })
    try {
      const input = await readPicture(req)
      const data =
        action === 'folder'
          ? await storeInAlbum(album, req.headers['x-studio-path'], input)
          : await sendToPicGo(port, input)
      send(200, data)
    } catch (e) {
      const msg =
        e instanceof ImageError
          ? e.message
          : e.code === 'EEXIST'
            ? '目录里已有同名图片，已保留原文件。'
            : '本机图片服务写入失败，请检查目录权限。'
      send(400, { error: msg })
    }
  }
}

const install = (server) => {
  server.middlewares.use(imageMiddleware())
}
export const imageService = {
  name: 'studio-local-images',
  configureServer: install,
  configurePreviewServer: install,
}
