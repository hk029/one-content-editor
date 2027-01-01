import { storePicture } from '@/media/media'

export const providers = { picgo: 'PicGo', qiniu: '七牛云 Kodo', lsky: '兰空图床', custom: '自定义 HTTP' }
export const regions = {
  'upload.qiniup.com': '华东 (z0)',
  'upload-z1.qiniup.com': '华北 (z1)',
  'upload-z2.qiniup.com': '华南 (z2)',
  'upload-na0.qiniup.com': '北美 (na0)',
  'upload-as0.qiniup.com': '东南亚 (as0)',
}
export type LocalDirectory = FileSystemDirectoryHandle & {
  queryPermission: (mode: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission: (mode: { mode: 'readwrite' }) => Promise<PermissionState>
}
export interface StoragePrefs {
  mode: 'draft' | 'folder' | 'upload'
  directory?: LocalDirectory
  folder: string
  provider: keyof typeof providers
  region: keyof typeof regions
  cdn: string
  prefix: string
  lsky: string
  endpoint: string
  field: string
  responsePath: string
  rememberUpload: boolean
  enabled: boolean
  token: string
}
export const defaults: StoragePrefs = {
  mode: 'draft',
  enabled: false,
  folder: '配图',
  provider: 'picgo',
  region: 'upload.qiniup.com',
  prefix: 'articles',
  cdn: '',
  lsky: '',
  endpoint: '',
  field: 'file',
  responsePath: 'data.url',
  token: '',
  rememberUpload: false,
}
export function destination(p: StoragePrefs) {
  return p.mode === 'draft' ? '仅草稿' : p.mode === 'folder' ? '本机目录' : providers[p.provider]
}
export function folderName(input: string) {
  const key = input.trim().replace(/\/+$/, '')
  if (!key && !input.trim()) return ''
  const parts = key.split('/')
  if (parts.length > 6 || parts.some((s) => !/^[\p{L}\p{N}_ -]{1,60}$/u.test(s) || s !== s.trim()))
    throw Error('请用相对目录名，可用 / 分隔子目录，最多六层。')
  return key.normalize('NFC')
}
export function imagePath(f: File, p: StoragePrefs) {
  const generated = storePicture(f)
  if (p.mode !== 'folder') return generated
  return [folderName(p.folder), generated.split('/').pop()].filter(Boolean).join('/')
}
function urlFor(value: string, upload = false) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw Error(upload ? '请填写完整的 HTTPS 地址。' : '图床没有返回有效的图片网址。')
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (
    url.username ||
    url.password ||
    !['https:', 'http:'].includes(url.protocol) ||
    /[\r\n\\]/.test(value) ||
    (upload && ((url.protocol !== 'https:' && !loopback) || url.search || url.hash))
  )
    throw Error(
      upload ? '上传地址请使用 HTTPS，不要在地址中填写密钥或参数。' : '图床没有返回安全的图片网址。'
    )
  return url.href
}
export function validateStorage(input: StoragePrefs): StoragePrefs {
  const p = { ...input }
  if (!['draft', 'folder', 'upload'].includes(p.mode) || !Object.hasOwn(providers, p.provider))
    throw Error('请选择保存方式。')
  if (p.mode === 'folder') p.folder = folderName(p.folder)
  if (p.mode !== 'upload' || p.provider === 'picgo') p.token = ''
  p.token = p.token.trim()
  if (p.mode === 'upload') {
    if (p.provider === 'qiniu') {
      if (!Object.hasOwn(regions, p.region)) throw Error('请选择七牛存储区域。')
      p.cdn = urlFor(p.cdn, true).replace(/\/+$/, '')
      p.prefix = folderName(p.prefix)
      if (!p.token) throw Error('请填写临时上传凭证，不要填写 AccessKey 或 SecretKey。')
    } else if (p.provider === 'lsky') {
      p.lsky = urlFor(p.lsky, true)
        .replace(/\/+$/, '')
        .replace(/\/api\/v1\/upload$/, '')
      if (!p.token) throw Error('请填写兰空图床 API 令牌。')
    } else if (p.provider === 'custom') {
      p.endpoint = urlFor(p.endpoint, true)
      if (!/^[\w.[\]-]{1,60}$/.test(p.field)) throw Error('请填写图片表单字段名。')
      if (!/^[\w-]+(\.[\w-]+)*$/.test(p.responsePath))
        throw Error('请填写返回图片网址的字段路径，如 data.url。')
    }
  }
  if (p.mode !== 'upload') p.rememberUpload = false
  p.enabled = p.mode === 'upload'
  return p
}

// Persist credentials only if explicitly requested, scoped to this origin and service.
// Neither the preferences nor the access token belong in articles, templates or ZIP files.
export function savedStorage(p: StoragePrefs): StoragePrefs {
  const clean = validateStorage(p)
  for (const key of ['lsky', 'endpoint', 'cdn'] as const) {
    if (clean[key])
      try {
        clean[key] = urlFor(clean[key], true)
      } catch {
        clean[key] = ''
      }
  }
  clean.token = ''
  if (clean.mode === 'upload' && !clean.rememberUpload) {
    clean.enabled = false
    clean.mode = 'draft'
  }
  return clean
}
type SavedHost = { prefs: StoragePrefs; key?: CryptoKey; iv?: Uint8Array<ArrayBuffer>; cipher?: ArrayBuffer }
const edition = 'workstation'
const binding = (p: StoragePrefs) =>
  new TextEncoder().encode([edition, p.provider, p.region, p.cdn, p.lsky, p.endpoint].join('|'))
async function savedHost(p: StoragePrefs): Promise<SavedHost> {
  const prefs = savedStorage(p)
  if (!p.token || !prefs.rememberUpload) return { prefs }
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: binding(prefs) },
    key,
    new TextEncoder().encode(p.token)
  )
  return { prefs, key, iv, cipher }
}
async function loadHost(row?: SavedHost): Promise<StoragePrefs> {
  if (!row) return { ...defaults }
  const { key, cipher, iv } = row
  const p = { ...defaults, ...row.prefs, token: '' }
  if (!p.enabled && p.mode === 'upload') return p
  try {
    if (key && cipher && iv) {
      p.token = new TextDecoder().decode(
        await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: binding(p) }, key, cipher)
      )
    }
    return validateStorage(p)
  } catch {
    return { ...defaults, provider: p.provider }
  }
}
export async function preferences(
  write?: StoragePrefs,
  profile?: StoragePrefs['provider']
): Promise<StoragePrefs> {
  const record = write ? await savedHost(write) : undefined
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('workbench-community-image-preferences', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('preferences')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    const row = await new Promise<SavedHost | undefined>((resolve, reject) => {
      const tx = db.transaction('preferences', record ? 'readwrite' : 'readonly')
      const store = tx.objectStore('preferences')
      const request = record
        ? store.put(record, edition)
        : store.get(profile ? edition + '/' + profile : edition)
      if (record && write?.mode === 'upload') store.put(record, edition + '/' + write.provider)
      tx.oncomplete = () => resolve(record ? undefined : (request.result as SavedHost | undefined))
      tx.onabort = () => reject(tx.error)
    })
    return write || (await loadHost(row))
  } finally {
    db.close()
  }
}

export const cloudFields = {
  qiniu: ['region', 'cdn', 'prefix'],
  lsky: ['lsky'],
  custom: ['endpoint', 'field', 'responsePath'],
} as const
export function importProfile(json: string): StoragePrefs {
  const data = JSON.parse(json)
  if (!data || typeof data.provider !== 'string' || !Object.hasOwn(cloudFields, data.provider))
    throw Error('请按图床配置示例填写 provider。')
  const provider = data.provider as keyof typeof cloudFields
  const p = {
    ...defaults,
    mode: 'upload' as const,
    provider,
    token: typeof data.token === 'string' ? data.token : '',
  }
  for (const f of cloudFields[provider]) {
    if (typeof data[f] === 'string') Object.assign(p, { [f]: data[f] })
  }
  if (!Object.hasOwn(regions, p.region)) throw Error('请选择有效的七牛区域。')
  return p
}
export function exampleProfile(provider: StoragePrefs['provider']) {
  const sample = {
    qiniu: { region: 'upload.qiniup.com', cdn: 'https://cdn.example.com', prefix: 'articles' },
    lsky: { lsky: 'https://img.example.com' },
    custom: { endpoint: 'https://img.example.com/upload', field: 'file', responsePath: 'data.url' },
  }
  const name = provider === 'picgo' ? 'custom' : provider
  return JSON.stringify({ provider: name, ...sample[name], token: '' }, null, 2)
}
const dirOptions = { mode: 'readwrite' } as const
export const directoryPicker = () =>
  (window as Window & { showDirectoryPicker?: (opts: { mode: 'readwrite' }) => Promise<LocalDirectory> })
    .showDirectoryPicker
export async function chooseDirectory() {
  const pick = directoryPicker()
  if (!pick) throw Error('此浏览器未提供文件夹选择器，可用工作台目录。')
  return pick.call(window, dirOptions)
}
async function writeToDirectory(root: LocalDirectory, path: string, file: File) {
  if ((await root.queryPermission(dirOptions)) !== 'granted')
    throw Error('目录权限已失效，请打开图片设置重新授权。')
  const segments = path.split('/')
  const name = segments.pop()!
  let target: FileSystemDirectoryHandle = root
  for (const sub of segments) target = await target.getDirectoryHandle(sub, { create: true })
  try {
    await target.getFileHandle(name)
    throw Error('目录里已有同名图片，已保留原文件。')
  } catch (e) {
    if ((e as Error).name !== 'NotFoundError') throw e
  }
  const entry = await target.getFileHandle(name, { create: true })
  const stream = await entry.createWritable()
  try {
    await stream.write(file)
    await stream.close()
  } catch (e) {
    await stream.abort().catch(() => {})
    throw e
  }
}

type Json = Record<string, unknown>
async function post(url: string, body: BodyInit | null, headers: Record<string, string>, local = false) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), local ? 65000 : 60000)
  try {
    const response = await fetch(url, {
      method: 'POST',
      body,
      headers,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    const data = (await response.json().catch(() => null)) as Json | null
    if (!response.ok || !data || data.success === false || data.status === false) {
      if (local && typeof data?.error === 'string') throw Error(data.error)
      if (local) throw Error('请用本机工作台服务打开此页。')
      throw Error('图床未确认上传成功，请检查接口和凭证（HTTP ' + response.status + '）。')
    }
    return data
  } catch (e) {
    if (controller.signal.aborted) throw Error('请求超时，请检查服务后重试。')
    if (e instanceof TypeError)
      throw Error(local ? '本机图片服务未连接。' : '无法连接图床，请检查地址、网络和跨域设置。')
    throw e
  } finally {
    clearTimeout(timeout)
  }
}
const headers = { 'X-Studio-Images': '1' }
export async function albumInfo() {
  const info = await post('/__studio/images/info', null, headers, true)
  if (typeof info.album !== 'string' || typeof info.port !== 'number') throw Error('本机图片服务未连接。')
  return { album: info.album, port: info.port }
}
function urlResult(data: Json, path: string) {
  let item: unknown = data
  for (const k of path.split('.')) {
    if (typeof item !== 'object' || !item || !Object.hasOwn(item, k)) return undefined
    item = (item as Json)[k]
  }
  return item
}
function returnedUrl(value: unknown, token: string) {
  if (typeof value !== 'string' || !value.trim()) throw Error('未找到图片网址，请检查图床的返回字段。')
  if (token && (value.includes(token) || value.includes(encodeURIComponent(token))))
    throw Error('返回网址中含有上传凭证，未写入文稿。')
  return urlFor(value.trim())
}
export async function deliverImage(input: StoragePrefs, file: File, path: string) {
  const p = validateStorage(input)
  if (p.mode === 'draft') return path
  const name = path.split('/').at(-1)!
  if (!/^[\p{L}\p{N}_-]{1,54}\.(png|jpg|jpeg|gif|webp|bmp|avif)$/iu.test(name))
    throw Error('图片文件名无效。')
  const type = file.type || 'image/' + name.split('.').at(-1)!.toLowerCase().replace(/^jpg$/, 'jpeg')
  if (p.mode === 'folder') {
    if ([p.folder, name].filter(Boolean).join('/') !== path) throw Error('图片目录已更改，请重新保存。')
    if (p.directory) await writeToDirectory(p.directory, path, file)
    else {
      const data = await post(
        '/__studio/images/folder',
        file,
        { ...headers, 'Content-Type': type, 'X-Studio-Path': encodeURIComponent(path) },
        true
      )
      if (data.path !== path) throw Error('本机目录写入没有得到确认。')
    }
    return path
  }
  if (p.provider === 'picgo') {
    const result = await post('/__studio/images/picgo', file, { ...headers, 'Content-Type': type }, true)
    return returnedUrl(result.url, '')
  }
  const form = new FormData()
  if (p.provider === 'qiniu') {
    const key = [p.prefix, name].filter(Boolean).join('/')
    form.set('token', p.token)
    form.set('key', key)
    form.set('file', file, name)
    const data = await post('https://' + p.region, form, {})
    if (
      typeof data.key !== 'string' ||
      !data.key ||
      data.key.split('/').some((part) => !part || part === '.' || part === '..')
    )
      throw Error('七牛未返回图片的对象名，请检查上传凭证。')
    return returnedUrl(p.cdn + '/' + data.key.split('/').map(encodeURIComponent).join('/'), p.token)
  }
  const lsky = p.provider === 'lsky'
  form.set(lsky ? 'file' : p.field, file, name)
  const data = await post(
    lsky ? p.lsky + '/api/v1/upload' : p.endpoint,
    form,
    p.token ? { Authorization: 'Bearer ' + p.token.replace(/^Bearer\s+/i, '') } : {}
  )
  return returnedUrl(urlResult(data, lsky ? 'data.links.url' : p.responsePath), p.token)
}
