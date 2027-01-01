import { toBlob } from 'html-to-image'
import { zipSync } from 'fflate'
import { LOGICAL_WIDTH } from '@/app/defaults'
import type { PageSize } from '@/app/types'

export async function capturePage(node: HTMLElement, size: PageSize) {
  await document.fonts.ready
  await Promise.all(
    [...node.querySelectorAll('img')].map(async (image) => {
      if (!image.getAttribute('src')) throw Error('请先关联本页配图。')
      if (!image.complete || !image.naturalWidth) await image.decode()
    })
  )
  // Do not silently omit cross-origin media if canvas embedding is blocked.
  for (const image of node.querySelectorAll('img')) {
    if (!/^https?:/.test(image.currentSrc) || new URL(image.currentSrc).origin === location.origin) continue
    try {
      const reply = await fetch(image.currentSrc, { credentials: 'omit', mode: 'cors' })
      if (!reply.ok || !reply.headers.get('content-type')?.startsWith('image/')) throw Error()
    } catch {
      throw Error('远程图片无法读取，请先替换为本地图片。')
    }
  }
  const content = node.querySelector<HTMLElement>('.card-content,.card-cover')
  if (
    content &&
    (content.scrollHeight > content.clientHeight + 2 || content.scrollWidth > content.clientWidth + 2)
  )
    throw Error('本页内容超出画布，请调整字号、图片宽度或图片比例。')
  const blob = await toBlob(node, {
    pixelRatio: 1,
    canvasWidth: size.width,
    canvasHeight: size.height,
    width: LOGICAL_WIDTH,
    height: Math.round((LOGICAL_WIDTH * size.height) / size.width),
    style: { borderRadius: '0', boxShadow: 'none', transform: 'none' },
  })
  if (!blob) throw Error('无法生成图片，请确认图片来源允许读取。')
  return blob
}

export function packPages(files: Record<string, Uint8Array>) {
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' })
}
