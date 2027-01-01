import { dimensions, sourceRect } from '@/cover/crop'
import { coverWidth as w, coverHeight as h, type CoverModel } from '@/cover/coverDesign'
import { typefaces } from '@/themes/typography'
import { coverLines } from '@/cover/coverLines'
export { coverLines } from '@/cover/coverLines'

type Context = CanvasRenderingContext2D

function drawArt(ctx: Context, image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight)
  const dw = scale * image.naturalWidth,
    dh = scale * image.naturalHeight
  const where = 0.5
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, width, height)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, x + (width - dw) * where, y + (height - dh) * where, dw, dh)
  ctx.restore()
}
function fit(
  ctx: Context,
  text: string,
  face: string,
  weight: number,
  initial: number,
  min: number,
  limit: number,
  height: number,
  gap: number
) {
  let size = initial
  for (; ; size -= 2) {
    const font = `${weight} ${size}px ${face}`
    ctx.font = font
    const measure = (s: string) => ctx.measureText(s).width
    const lines = coverLines(text, limit, measure)
    const step = Math.round(size * gap)
    const fits = lines.length * step <= height && lines.every((s) => measure(s) <= limit + 0.5)
    if (fits || size <= min) return { lines, step, font, fits }
  }
}

// Draw the visible preview and both PNG resolutions with one set of 900 × 383
// coordinates. UI, editor decorations and article text never enter the image.
export function paintCover(
  canvas: HTMLCanvasElement,
  m: CoverModel,
  image: HTMLImageElement | null,
  scale: number
) {
  const { width, height } = dimensions(m.full ? m.crop : undefined, scale)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (m.full && !image) return true
  if (m.full && image) {
    const r = sourceRect(image.naturalWidth, image.naturalHeight, m.crop)
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = m.style.bg
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, r.x, r.y, r.w, r.h, 0, 0, width, height)
    return true
  }
  ctx.scale(canvas.width / w, canvas.height / h)
  const { bg, ink, accent, preset, face, size } = m.style
  const rule = (x: number, y: number, width: number, height: number, color: string, opacity = 1) => {
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.fillStyle = color
    ctx.fillRect(x, y, width, height)
    ctx.restore()
  }
  const dot = (x: number, y: number, r: number, color: string, opacity = 1) => {
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  const diamond = (x: number, y: number, r: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = accent
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(0, 0)
      ctx.lineTo(0, -r)
      ctx.quadraticCurveTo(1, -1, r, 0)
      ctx.lineTo(0, 0)
      ctx.fill()
      ctx.rotate(Math.PI / 2)
    }
    ctx.restore()
  }
  rule(0, 0, w, h, bg)
  const side = !!image,
    center = !side && (preset === 'minimal' || preset === 'ink')
  const left = preset === 'ink' ? 83 : 56
  const x = center ? w / 2 : left,
    limit = side ? 520 - (left - 56) : w - left * 2 - 20
  const top = 31
  if (preset === 'coast') {
    dot(774, 23, 210, accent, 0.17)
    dot(929, 421, 172, accent, 0.26)
    diamond(621, 54, 18)
    diamond(656, 37, 7)
    diamond(850, 284, 11)
  } else if (preset === 'tech') {
    for (let a = 24; a < w; a += 34) rule(a, 0, 1, h, accent, 0.075)
    for (let b = 20; b < h; b += 34) rule(0, b, w, 1, accent, 0.075)
    for (let i = 0; i < 3; i++) dot(w - 68 + i * 15, 37, 3.8, accent, 1 - 0.22 * i)
    rule(left, h - 27, 42, 3, accent)
    rule(left + 52, h - 27, 12, 3, accent, 0.45)
    if (side) dot(728, 199, 133, accent, 0.08)
  } else if (preset === 'column') {
    rule(0, 0, 12, h, ink)
    rule(17, 0, 2, h, accent, 0.75)
    rule(left, 32, w - 2 * left, 1.5, accent, 0.5)
    rule(left, h - 32, w - 2 * left, 1.5, accent, 0.5)
    rule(left, 31, 52, 3, accent)
  } else if (preset === 'ink') {
    rule(26, 26, 1, h - 52, accent, 0.45)
    rule(w - 27, 26, 1, h - 52, accent, 0.45)
    rule(26, 26, w - 52, 1, accent, 0.45)
    rule(26, h - 27, w - 52, 1, accent, 0.45)
    rule(w - 67, 50, 18, 24, accent)
    rule(w - 63, 55, 10, 2, bg)
    rule(w - 63, 61, 10, 2, bg)
    rule(w - 60, 55, 2, 15, bg)
  } else {
    dot(x, 47, 5, accent)
    if (center) {
      rule(x - 51, 46, 32, 1.6, accent, 0.6)
      rule(x + 19, 46, 32, 1.6, accent, 0.6)
    }
  }
  if (side) drawArt(ctx, image, 580, 46, 282, 291)
  ctx.textAlign = center ? 'center' : 'left'
  ctx.textBaseline = 'middle'
  const secondary = typefaces.sans.css
  const byline = m.author.replaceAll('\n', ' ')
  const sub = fit(ctx, m.subtitle.slice(0, 190), secondary, 450, 24, 16, limit, 67, 1.34)
  const author = fit(ctx, byline.slice(0, 75), secondary, 600, 21, 14, limit - 50, 33, 1.15)
  const byHeight = byline ? 44 : 0
  const subHeight = sub.lines.length ? sub.lines.length * sub.step + 16 : 0
  const budget = h - (preset === 'coast' ? top * 2 : 96) - byHeight - subHeight
  const heading = fit(ctx, m.title.slice(0, 220), typefaces[face].css, 750, size, 24, limit, budget, 1.23)
  const fits =
    heading.fits &&
    sub.fits &&
    author.fits &&
    m.title.length <= 220 &&
    m.subtitle.length <= 190 &&
    byline.length <= 75
  const group = heading.lines.length * heading.step + byHeight + subHeight
  let y = Math.max(30, (h - group) / 2)
  if (byline) {
    const stampY = y + 13
    ctx.font = author.font
    ctx.fillStyle = ink
    if (!center) {
      if (preset === 'coast') {
        dot(x + 12, stampY, 11, accent)
        dot(x + 12, stampY, 4, bg)
      } else if (preset === 'tech') {
        rule(x, stampY - 10, 4, 20, accent)
        rule(x + 8, stampY - 10, 4, 20, accent, 0.55)
      } else rule(x, stampY - 1, 28, 3, accent)
    }
    ctx.fillText(byline, center ? x : x + 38, stampY + 1, limit - 45)
    y += byHeight
  }
  ctx.font = heading.font
  ctx.fillStyle = ink
  for (const line of heading.lines) {
    ctx.fillText(line, x, y + heading.step / 2, limit)
    y += heading.step
  }
  if (sub.lines.length) {
    y += 16
    ctx.font = sub.font
    ctx.globalAlpha = 0.81
    for (const line of sub.lines) {
      ctx.fillText(line, x, y + sub.step / 2, limit)
      y += sub.step
    }
  }
  ctx.globalAlpha = 1
  return fits
}
