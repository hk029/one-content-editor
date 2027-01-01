import type { ArticleDesign } from '@/themes/typography'
import { assetName, isRemote, pictures, type Media } from '@/media/media'

export type Workspace = { workspace: string; root: string }
export type Target = { workspace: string; path: string }
export type Link = Target & { version: string; base: string }
export type StyleLink = Link & { templateId: string; source: ArticleDesign; twoWay: boolean }
export type Links = { md?: Link; css?: StyleLink }
export type Kind = keyof Links
export type Row = { name: string; kind: Kind | 'folder'; size?: number; updated?: number }
type Listing = { path: string; entries: Row[]; truncated: boolean }
type Read = { path: string; version: string; content: string }
type Written = { path: string; version: string; eol: '\n' | '\r\n' }
export const lf = (value: string) => value.replace(/\r\n?/g, '\n')
export const basename = (path: string) => path.split('/').at(-1)!
export const parent = (path: string) => path.split('/').slice(0, -1).join('/')
export const joinPath = (folder: string, name: string) => (folder ? folder + '/' + name : name)
export const targetOf = ({ workspace, path }: Target) => ({ workspace, path })
export const sameFile = (a: Target | undefined, b: Target) =>
  a?.workspace === b.workspace && a.path === b.path

export class FileServiceError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}
async function request(action: string, payload: unknown, image?: Blob, headers?: Record<string, string>) {
  const signal = AbortSignal.timeout(image || action === 'image' ? 30000 : 10000)
  const res = await fetch('/__studio/files/' + action, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal,
    headers: { 'Content-Type': image?.type || 'application/json', 'X-Studio-Files': '1', ...headers },
    body: image || JSON.stringify(payload),
  }).catch(() => {
    throw new FileServiceError('无法连接本机服务，已保留浏览器草稿。', 0)
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new FileServiceError(data.error || '本地文件服务不可用。', res.status)
  }
  return res
}
async function json<T>(action: string, payload: unknown): Promise<T> {
  const res = await request(action, payload)
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw new FileServiceError('未发现本机文件服务。', 404)
  return res.json()
}
export const info = () => json<Workspace>('info', {})
export const list = (workspace: string, path = '') => json<Listing>('list', { workspace, path })
export const read = (target: Target) => json<Read>('read', targetOf(target))
export const poll = (target: Link) =>
  json<Read | { version: string; unchanged: true }>('read', { ...targetOf(target), version: target.version })
export const write = (target: Target, content: string, version: string | null) =>
  json<Written>('write', { ...targetOf(target), content, version })

export function imagePaths(source: string) {
  return [
    ...new Set(
      pictures(source)
        .filter(({ src }) => !isRemote(src))
        .map(({ src }) => assetName(src))
    ),
  ].filter(
    (path) =>
      /\.(png|jpe?g|gif|bmp|webp|avif)$/i.test(path) && !path.split('/').some((p) => !p || p.startsWith('.'))
  )
}
export async function readImages(target: Target, source: string, cached: Media) {
  const media: Media = {}
  let size = 0
  for (const path of imagePaths(source)
    .filter((p) => !Object.hasOwn(cached, p))
    .slice(0, 64)) {
    try {
      const r = await request('image', {
        workspace: target.workspace,
        path: joinPath(parent(target.path), path),
      })
      const blob = await r.blob()
      size += blob.size
      if (size > 96 * 1024 * 1024) break
      if (blob.type.startsWith('image/')) media[path] = blob
    } catch {
      /* Keep missing files visible in the editor for manual relinking. */
    }
  }
  return media
}
// Write only new relative pictures. Never replace a changed file or resurrect
// a picture removed on disk just because an old draft still has its bytes.
export async function storeImages(target: Target, source: string, assets: Media, previous = '') {
  const known = new Set(imagePaths(previous))
  for (const path of imagePaths(source)) {
    if (known.has(path) || !Object.hasOwn(assets, path)) continue
    await request('put-image', null, assets[path], {
      'X-Studio-Workspace': target.workspace,
      'X-Studio-Path': encodeURIComponent(joinPath(parent(target.path), path)),
    })
  }
}
