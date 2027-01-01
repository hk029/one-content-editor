import { pictureLabel, sizeSuffix, type PictureSize } from '@/media/pictureSizing'
import { plainTitle } from '@/cover/coverDesign'
import { mdParser } from '@/editor/inline'
export { mdParser } from '@/editor/inline'
import { strToU8, zipSync } from 'fflate'

export type Media = Record<string, Blob>
export type MediaURLs = Record<string, string>
export type Picture = {
  from: number
  to: number
  src: string
  alt: string
  title: string
  wiki: boolean
  size?: PictureSize
}
export const imageTypes = 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp'
export const imageFile = (f: File) =>
  imageTypes.split(',').includes(f.type) || (!f.type && /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(f.name))
export const markdownFile = (f: File) => /\.(md|markdown|mdown|txt)$/i.test(f.name)
export const decodePath = (src: string) => {
  try {
    return decodeURIComponent(src).normalize('NFC')
  } catch {
    return src
  }
}
export const assetName = (src: string) =>
  decodePath(src)
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
const filename = (src: string) => assetName(src).split('/').pop() || 'image'
const cleanText = (s: string) => s.replace(/\\([[\]"\\()])/g, '$1')
export const isRemote = (src: string) => /^(https?:|data:image\/|blob:|\/)/i.test(src)
export function displaySrc(src: string, urls: MediaURLs) {
  const key = assetName(src)
  const local = Object.hasOwn(urls, key) ? urls[key] : null
  if (local) return local
  // Unknown relative files get a relink action, never a request to arbitrary local paths.
  return /^(https?:\/\/|data:image\/(?:jpeg|jpg|png|webp|gif|avif|bmp);base64,|\/(?!\/))/i.test(src)
    ? src
    : ''
}
export function parsePicture(raw: string, from = 0): Picture | null {
  const wiki = /^!\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]$/.exec(raw)
  if (wiki) {
    const label = pictureLabel(wiki[1] + (wiki[2] ? '|' + wiki[2] : ''))
    return {
      from,
      to: from + raw.length,
      src: wiki[1],
      alt: label.alt.slice(wiki[1].length + 1) || filename(wiki[1]),
      size: label.size,
      title: '',
      wiki: true,
    }
  }
  const match =
    /^!\[((?:\\.|[^\]\\])*)\]\(\s*(?:<([^>\n]+)>|(\S+?))(?:\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\([^)]*\)))?\s*\)$/.exec(
      raw
    )
  if (!match) return null
  const label = pictureLabel(match[1])
  return {
    from,
    to: from + raw.length,
    src: cleanText(match[2] || match[3]),
    alt: cleanText(label.alt),
    size: label.size,
    title: cleanText(match[4]?.slice(1, -1) ?? ''),
    wiki: false,
  }
}
export function headingsOf(source: string, offset = 0) {
  const out: Array<{ pos: number; level: number; label: string; marked: string }> = []
  mdParser.parse(source).iterate({
    enter({ name, from, to }) {
      if (name === 'FencedCode' || name === 'CodeBlock') return false
      if (!name.startsWith('ATXHeading') && !name.startsWith('SetextHeading')) return
      const raw = source.slice(from, to).split('\n')[0]
      const marked = raw
        .replace(/^#{1,6}\s+/, '')
        .replace(/\s+#+$/, '')
        .trim()
      const label = plainTitle(marked)
      if (label) out.push({ pos: from + offset, level: Number(name.at(-1)), label, marked })
      return false
    },
  })
  return out
}

export function pictures(source: string): Picture[] {
  if (!source.includes('![')) return []
  const out: Picture[] = []
  mdParser.parse(source).iterate({
    enter(n) {
      if (n.name !== 'Image') return
      const image = parsePicture(source.slice(n.from, n.to), n.from)
      if (image) out.push(image)
      return false
    },
  })
  return out
}
export function pictureText(img: Pick<Picture, 'src' | 'alt' | 'title' | 'size'>) {
  const alt = img.alt.replace(/[\r\n]+/g, ' ').replace(/[\\[\]]/g, '\\$&')
  const title = img.title.replace(/[\r\n]+/g, ' ').replace(/["\\]/g, '\\$&')
  const path = /[\s()]/.test(img.src) ? '<' + img.src.replaceAll('>', '%3E') + '>' : img.src
  return '!' + '[' + alt + sizeSuffix(img.size) + '](' + path + (title ? ' "' + title + '"' : '') + ')'
}
export function normalizeWikilinks(md: string) {
  if (!md.includes('![[')) return md
  for (const p of pictures(md).reverse())
    if (p.wiki) md = md.slice(0, p.from) + pictureText(p) + md.slice(p.to)
  return md
}
export function linkFiles(md: string, files: File[]) {
  const found: Media = {}
  for (const { src } of pictures(md)) {
    if (isRemote(src)) continue
    const key = assetName(src)
    const exact = files.filter((f) => ('/' + assetName(f.webkitRelativePath || f.name)).endsWith('/' + key))
    const matches = exact.length ? exact : files.filter((f) => filename(f.name) === filename(key))
    if (matches.length === 1 && !['__proto__', 'constructor', 'prototype'].includes(key))
      found[key] = matches[0]
  }
  return found
}
export function storePicture(file: File) {
  // A new path on replacement lets undo restore the old bytes even for same-named files.
  const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || file.name.split('.').pop() || 'png'
  const stem =
    file.name
      .replace(/\.[^./]+$/, '')
      .replace(/[^\p{L}\p{N}_-]/gu, '-')
      .slice(0, 40) || 'image'
  return `配图/${stem}-${crypto.randomUUID().slice(0, 8)}.${ext}`
}
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const node = document.createElement('a')
  node.download = filename
  node.href = url
  node.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function cleanFileName(name: string) {
  return (
    name
      .replace(/[\u0000-\u001f\\/:*?"<>|]/g, '-')
      .trim()
      .slice(0, 100) || '未命名文稿'
  )
}
export async function markdownPackage(name: string, source: string, assets: Media) {
  const output: Record<string, Uint8Array> = Object.create(null)
  const pics = pictures(source)
  for (const p of pics.reverse()) {
    if (/^https?:\/\//i.test(p.src)) continue
    const path = assetName(p.src)
    const file = Object.hasOwn(assets, path) ? assets[path] : null
    if (!file) continue
    let safe = path
    if (/^(?:\/|[a-z]+:)|(?:^|\/)\.\.?(?:\/|$)|[\x00-\x1f]/i.test(path)) {
      safe = '配图/' + p.from + '-' + cleanFileName(filename(path))
      source = source.slice(0, p.from) + pictureText({ ...p, src: safe }) + source.slice(p.to)
    }
    if (!Object.hasOwn(output, safe)) output[safe] = new Uint8Array(await file.arrayBuffer())
  }
  output[cleanFileName(name) + '.md'] = strToU8(source)
  return new Blob([new Uint8Array(zipSync(output, { level: 0 }))], { type: 'application/zip' })
}
