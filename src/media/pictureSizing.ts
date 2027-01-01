export interface PictureSize {
  width: number
  height: number
}

export const handles = {
  nw: '左上角等比缩放',
  n: '上边调节高度',
  ne: '右上角等比缩放',
  e: '右边调节宽度',
  se: '右下角等比缩放',
  s: '下边调节高度',
  sw: '左下角等比缩放',
  w: '左边调节宽度',
}
export type Handle = keyof typeof handles
const limit = 16384
const minimum = 48

// Obsidian-compatible image dimensions. Leave plain alt text (including unrelated pipes) alone.
export function pictureLabel(raw: string) {
  const match = /(?<!\\)\|([1-9]\d{0,4})x([1-9]\d{0,4})$/.exec(raw)
  if (!match || Number(match[1]) > limit || Number(match[2]) > limit) return { alt: raw }
  return { alt: raw.slice(0, match.index), size: { width: Number(match[1]), height: Number(match[2]) } }
}

export function sizeSuffix(size?: PictureSize) {
  return size ? `|${size.width}x${size.height}` : ''
}

export function setImageSize(img: HTMLImageElement, size: PictureSize) {
  // The display width can shrink on narrow screens while retaining the chosen (possibly custom) ratio.
  img.width = size.width
  img.height = size.height
  img.style.width = size.width + 'px'
  img.style.height = 'auto'
  img.style.aspectRatio = `${size.width} / ${size.height}`
  img.style.objectFit = 'fill'
}

// Deltas point outwards. Use the larger relative change for diagonal handles so either axis can drive them.
export function resizeBy(start: PictureSize, handle: Handle, dx: number, dy: number, maxWidth: number) {
  const { width, height } = start
  const dw = handle.includes('w') ? -dx : handle.includes('e') ? dx : 0
  const dh = handle.includes('n') ? -dy : handle.includes('s') ? dy : 0
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
  let w: number, h: number
  if (handle.length === 2) {
    const delta = Math.abs(dw / width) > Math.abs(dh / height) ? dw / width : dh / height
    const scale = clamp(
      1 + delta,
      Math.min(1, minimum / Math.min(width, height)),
      Math.min(maxWidth / width, limit / height)
    )
    w = width * scale
    h = height * scale
  } else {
    w = clamp(width + dw, Math.min(width, minimum), maxWidth)
    h = clamp(height + dh, Math.min(height, minimum), limit)
  }
  return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }
}
