import type { Links, Target } from '@/workspace/files'
import { defaultDesign, reading, restoreHeadings } from '@/themes/typography'
import { coverToday, defaultSettings, themes } from '@/app/defaults'
import { plainTitle, titleMarkup } from '@/cover/coverDesign'
import { readFrontmatter } from '@/markdown/frontmatter'
import type { StyleSettings, ThemeName } from '@/app/types'
import { headingsOf, type Media } from '@/media/media'
import type { ImageLayoutAdjustment } from '@/markdown/markdown'

export type CoverOptions = {
  imageLayouts: Record<string, ImageLayoutAdjustment>
}
export type Draft = {
  id: string
  name: string
  markdown: string
  assets: Media
  settings: StyleSettings
  updated: number
  revision: number
  files?: Links
  options?: CoverOptions
  eol: '\n' | '\r\n'
}
export type Entry = Pick<Draft, 'name' | 'updated' | 'id'> & { file?: Target }
export function markedTitle({ body, title }: ReturnType<typeof readFrontmatter>) {
  const header = titleMarkup(title || '')
  if (header && (header.includes('**') || !/(\*\*|__)/.test(body))) return header
  const h1 = titleMarkup(headingsOf(body).find((h) => h.level === 1)?.marked || '')
  return !header || plainTitle(h1) === header ? h1 : header
}
export function documentTitle(md: string) {
  return plainTitle(markedTitle(readFrontmatter(md)))
}
export function labelOf(d: Pick<Draft, 'name' | 'markdown'>) {
  return (
    d.name ||
    documentTitle(d.markdown) ||
    readFrontmatter(d.markdown)
      .body.split('\n')
      .find((l) => /[\p{L}\p{N}]/u.test(l) && !l.trimStart().startsWith('!['))
      ?.replace(/^[#> *-]+|\*\*/g, '')
      .trim()
      .slice(0, 36) ||
    '未命名文稿'
  )
}
export function themeStyle(theme: ThemeName): Partial<StyleSettings> {
  const palette = themes[theme]
  return { theme, background: palette.background, color: palette.color }
}
export function makeDraft(
  source = '',
  name = '',
  assets: Media = {},
  overrides: Partial<StyleSettings> = {}
): Draft {
  const markdown = source.replace(/\r\n?/g, '\n')
  const meta = readFrontmatter(markdown)
  const theme = overrides.theme || meta.theme || defaultSettings.theme
  const design = meta.wechatTypography === 'reading' ? reading : defaultDesign()
  const settings: StyleSettings = {
    ...defaultSettings,
    ...themeStyle(theme),
    coverTitle: meta.coverTitle || plainTitle(markedTitle(meta)) || name,
    coverSubtitle: meta.subtitle ?? '',
    coverAuthor: meta.author ?? '',
    coverDate: meta.date || coverToday(),
    articleDesign: design,
    ...overrides,
  }
  return {
    id: crypto.randomUUID(),
    name,
    markdown,
    assets,
    settings,
    updated: 0,
    revision: 0,
    eol: source.includes('\r\n') ? '\r\n' : '\n',
  }
}
export function sourceText(d: Pick<Draft, 'markdown' | 'eol'>) {
  return d.eol === '\n' ? d.markdown : d.markdown.replace(/\n/g, '\r\n')
}
export function importURL(url: URL) {
  const raw = new URLSearchParams(url.hash.slice(1)).get('layoutDraft')
  if (!raw) return null
  if (raw.length > 128 * 1024) throw Error('导入内容过长，请直接打开 Markdown 文件。')
  const data = JSON.parse(raw)
  if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.markdown !== 'string')
    throw Error('无法读取导入的草稿')
  const fields: Partial<StyleSettings> = {}
  for (const k of ['coverTitle', 'coverSubtitle', 'coverAuthor', 'coverDate'] as const)
    if (typeof data[k] === 'string') fields[k] = data[k]
  if (typeof data.theme === 'string' && Object.hasOwn(themes, data.theme)) fields.theme = data.theme
  return makeDraft(data.markdown, '', {}, fields)
}

export const lastKey = 'workbench-community-recent-v1'
let connection: Promise<IDBDatabase> | undefined
function library() {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('workbench-community-writing', 1)
      open.onupgradeneeded = () => {
        for (const key of ['drafts', 'media', 'recent']) open.result.createObjectStore(key)
      }
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => {
        connection = undefined
        reject(open.error)
      }
    })
  return connection
}
export class ConflictError extends Error {}

// Two renders of the same draft can have different wrapper objects. Check
// Markdown and media first to keep normal text edits off the comparison path.
export function sameDraft(a: Draft, b: Draft) {
  if (a === b) return true
  if (
    a.id !== b.id ||
    a.name !== b.name ||
    a.eol !== b.eol ||
    a.markdown !== b.markdown ||
    a.files !== b.files ||
    a.assets !== b.assets
  )
    return false
  const sameSettings =
    a.settings === b.settings ||
    JSON.stringify({ ...a.settings, mode: 'write' }) === JSON.stringify({ ...b.settings, mode: 'write' })
  return sameSettings && (a.options === b.options || JSON.stringify(a.options) === JSON.stringify(b.options))
}

// Keep a byte copy in IndexedDB even when the user later moves a file on disk.
const cachedMedia = new WeakMap<File, Blob>()
async function standaloneMedia(media: Media): Promise<Media> {
  const copied = await Promise.all(
    Object.entries(media).map(async ([key, file]) => {
      if (!(file instanceof File)) return [key, file] as const
      const bytes = cachedMedia.get(file) || new Blob([await file.arrayBuffer()], { type: file.type })
      cachedMedia.set(file, bytes)
      return [key, bytes] as const
    })
  )
  return Object.fromEntries(copied)
}
// Write body, settings, new attachments and the recent-list entry in a single transaction.
export async function saveDraft(draft: Draft, saveAssets = true) {
  const db = await library()
  const { assets, ...record } = draft
  const detached = saveAssets || !record.revision ? await standaloneMedia(assets) : null
  const updated = Date.now(),
    revision = draft.revision + 1
  return new Promise<{ updated: number; revision: number }>((resolve, reject) => {
    const tx = db.transaction(['drafts', 'media', 'recent'], 'readwrite')
    const docs = tx.objectStore('drafts')
    const req = docs.get(record.id)
    req.onsuccess = () => {
      if ((req.result?.revision ?? 0) !== record.revision) {
        reject(new ConflictError('其他窗口已更新这篇文稿。请另存一份以保留两版。'))
        tx.abort()
        return
      }
      docs.put({ ...record, updated, revision }, record.id)
      if (detached) tx.objectStore('media').put(detached, record.id)
      const link = record.files?.md
      const entry: Entry = { id: record.id, name: labelOf(record), updated }
      if (link) entry.file = { workspace: link.workspace, path: link.path }
      tx.objectStore('recent').put(entry, record.id)
    }
    tx.oncomplete = () => resolve({ updated, revision })
    tx.onabort = () => reject(tx.error || Error('保存中断'))
  })
}
export async function getDraft(id: string) {
  const db = await library()
  return new Promise<Draft | undefined>((resolve, reject) => {
    const tx = db.transaction(['drafts', 'media'], 'readonly')
    const entry = tx.objectStore('drafts').get(id)
    const files = tx.objectStore('media').get(id)
    tx.oncomplete = () =>
      resolve(
        entry.result
          ? {
              ...entry.result,
              assets: files.result || {},
              settings: {
                ...entry.result.settings,
                mode: 'write',
                articleDesign: restoreHeadings(entry.result.settings.articleDesign),
              },
            }
          : undefined
      )
    tx.onabort = () => reject(tx.error)
  })
}
export async function getRecent() {
  const db = await library()
  return new Promise<Entry[]>((resolve, reject) => {
    const req = db.transaction('recent').objectStore('recent').getAll()
    req.onsuccess = () => resolve((req.result as Entry[]).sort((a, b) => b.updated - a.updated))
    req.onerror = () => reject(req.error)
  })
}
export function pinCurrent(id: string) {
  try {
    localStorage.setItem(lastKey, id)
  } catch {
    /* Private browsing may disable the last-document shortcut. */
  }
}
export function rememberDocument(id: string) {
  if (!document.hidden) pinCurrent(id)
  const url = new URL(window.location.href)
  url.searchParams.set('doc', id)
  url.searchParams.delete('example')
  if (new URLSearchParams(url.hash.slice(1)).has('layoutDraft')) url.hash = ''
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
}
