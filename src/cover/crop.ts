export const cropRatios = {
  wechat: { name: '公众号', ratio: '2.35:1', width: 900, height: 383 },
  square: { name: '方图', ratio: '1:1', width: 540, height: 540 },
  wide: { name: '横图', ratio: '16:9', width: 960, height: 540 },
  standard: { name: '横图', ratio: '4:3', width: 720, height: 540 },
  portrait: { name: '竖图', ratio: '3:4', width: 540, height: 720 },
  tall: { name: '竖图', ratio: '4:5', width: 540, height: 675 },
  story: { name: '竖屏', ratio: '9:16', width: 540, height: 960 },
} as const
export type CropRatio = keyof typeof cropRatios
export type Crop = { ratio: CropRatio; x: number; y: number; zoom: number }
const bounded = (value: number | undefined, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

export function normalizedCrop(value?: Partial<Crop>): Crop {
  const ratio = value?.ratio && Object.hasOwn(cropRatios, value.ratio) ? value.ratio : 'wechat'
  return {
    ratio,
    x: bounded(value?.x, 0, 1, 0.5),
    y: bounded(value?.y, 0, 1, 0.5),
    zoom: bounded(value?.zoom, 1, 4, 1),
  }
}
export function dimensions(crop: Crop | undefined, scale = 1) {
  const size = cropRatios[crop?.ratio ?? 'wechat']
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) }
}
// The focal point uses original-image coordinates. Both the dialog and the
// exported PNG sample the exact same source rectangle even on a resized window.
export function sourceRect(iw: number, ih: number, value: Crop) {
  const crop = normalizedCrop(value)
  const size = cropRatios[crop.ratio]
  const factor = Math.min(iw / size.width, ih / size.height) / crop.zoom
  const w = Math.min(iw, size.width * factor),
    h = Math.min(ih, size.height * factor)
  const x = bounded(crop.x * iw - w / 2, 0, iw - w, 0)
  const y = bounded(crop.y * ih - h / 2, 0, ih - h, 0)
  return { x, y, w, h }
}
export function panImage(iw: number, ih: number, value: Crop, dx: number, dy: number) {
  const rect = sourceRect(iw, ih, value)
  const x = bounded(rect.x - dx * rect.w, 0, iw - rect.w, 0)
  const y = bounded(rect.y - dy * rect.h, 0, ih - rect.h, 0)
  return { ...value, x: (x + rect.w / 2) / iw, y: (y + rect.h / 2) / ih }
}
