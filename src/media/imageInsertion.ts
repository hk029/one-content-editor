import { isolateHistory } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import {
  assetName,
  imageFile,
  isRemote,
  pictures,
  pictureText,
  type Picture,
  type Media,
} from '@/media/media'
import { deliverImage, destination, imagePath, type StoragePrefs } from '@/media/imageStorage'

export type ImageInput = { file?: File; src?: string; alt: string; title: string }

export function clipboardPictures(html: string): ImageInput[] {
  const template = document.createElement('template')
  template.innerHTML = html
  const result: ImageInput[] = []
  for (const el of template.content.querySelectorAll('img')) {
    const src = el.getAttribute('src') || ''
    if (/^https?:\/\//i.test(src)) {
      result.push({ src, alt: el.alt, title: el.title })
      continue
    }
    const data = src.match(/^data:image\/(jpeg|png|webp|gif|avif|bmp);base64,([\s\S]+)$/i)
    if (!data) continue
    try {
      const type = data[1].toLowerCase()
      const bytes = Uint8Array.from(atob(data[2]), (c) => c.charCodeAt(0))
      const file = new File([bytes], '粘贴图片.' + type.replace('jpeg', 'jpg'), { type: 'image/' + type })
      result.push({ file, alt: el.alt || '粘贴图片', title: el.title })
    } catch {
      /* Invalid clipboard payloads should fall back to the plain text paste. */
    }
  }
  return result
}

export type Transfer = { source: string; path: string; file: File; at?: number }
export function prepareImages(inputs: ImageInput[], prefs: StoragePrefs) {
  const assets: Media = {}
  const pending: Transfer[] = []
  const images = inputs.map(({ file, src, alt, title }) => {
    if (file) {
      const path = imagePath(file, prefs)
      assets[path] = file
      if (prefs.mode !== 'draft') pending.push({ source: path, path, file })
      return { src: path, alt, title }
    }
    return { src: src!, alt, title }
  })
  return { assets, pending, images }
}
export function manualTransfer(p: Picture, assets: Media, prefs: StoragePrefs): Transfer | null {
  if (isRemote(p.src) || prefs.mode === 'draft') return null
  const bytes = assets[assetName(p.src)]
  if (!(bytes instanceof Blob)) return null
  const file = new File([bytes], assetName(p.src).split('/').pop() || '配图.png', { type: bytes.type })
  return imageFile(file) ? { file, source: p.src, at: p.from, path: imagePath(file, prefs) } : null
}

// Resolve against the latest document, never an old selection. Editing during upload,
// replacing the image, or deleting it must not overwrite text or reinsert the image.
export function applyLocation(view: EditorView, job: Transfer, src: string) {
  const matches = pictures(view.state.doc.toString()).filter((p) => p.src === job.source)
  const current = matches.length === 1 ? matches[0] : matches.find((p) => p.from === job.at)
  if (!current) return false
  if (src !== job.source) {
    const insert = pictureText({ ...current, src })
    view.dispatch({
      changes: { from: current.from, to: current.to, insert },
      annotations: isolateHistory.of('full'),
    })
  }
  return true
}

type Callbacks = {
  active: () => boolean
  onMedia: (newAssets: Media) => void
  notify: (message: string) => void
  pending: (delta: number) => void
}

export async function transferImages(
  view: EditorView,
  jobs: Transfer[],
  prefs: StoragePrefs,
  callbacks: Callbacks
) {
  if (!jobs.length || prefs.mode === 'draft') return
  let saved = 0,
    failures = 0,
    message = ''
  callbacks.pending(jobs.length)
  // PicGo and some token-based services handle one upload at a time.
  for (const job of jobs) {
    if (!callbacks.active()) return
    try {
      if (!pictures(view.state.doc.toString()).some((p) => p.src === job.source)) continue
      const src = await deliverImage(prefs, job.file, job.path)
      if (!callbacks.active()) return
      if (applyLocation(view, job, src)) {
        // Cache a local preview for offline writing and canvas export. Rich text
        // and the Markdown source keep the public URL for hosted images.
        if (src !== job.source) callbacks.onMedia({ [assetName(src)]: job.file })
        saved++
      }
    } catch (e) {
      failures++
      message = e instanceof Error ? e.message : '图片处理失败。'
    } finally {
      if (callbacks.active()) callbacks.pending(-1)
    }
  }
  if (!callbacks.active()) return
  if (failures) callbacks.notify(message + ' ' + failures + ' 张图片仍在草稿中，可点击图片重试。')
  else if (saved)
    callbacks.notify(
      prefs.mode === 'folder'
        ? `已将 ${saved} 张图片保存到本机目录。`
        : `已通过 ${destination(prefs)} 上传 ${saved} 张图片并更新链接。`
    )
}
