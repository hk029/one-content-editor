import type { Crop } from '@/cover/crop'
// Visual values are reusable across articles. Text and uploaded files belong
// only to one draft, never to the template library or the Markdown body.
export const coverPresets = {
  coast: { name: '海岸手记', bg: '#f4f1e7', ink: '#143c38', accent: '#ed9a54', face: 'sans', size: 62 },
  column: { name: '绿金专栏', bg: '#f9f6eb', ink: '#163f34', accent: '#ae8039', face: 'song', size: 61 },
  tech: { name: '技术笔记', bg: '#122a42', ink: '#f3f9ff', accent: '#7ddfca', face: 'sans', size: 60 },
  minimal: { name: '简白纪事', bg: '#f4f8f6', ink: '#203832', accent: '#218466', face: 'sans', size: 60 },
  ink: { name: '墨色随笔', bg: '#f5f1e8', ink: '#322d29', accent: '#a44234', face: 'song', size: 62 },
} as const
export type CoverPreset = keyof typeof coverPresets
export type CoverStyle = {
  preset: CoverPreset
  bg: string
  ink: string
  accent: string
  face: 'sans' | 'song' | 'kai'
  size: number
}
type TemplateImage = 'preset' | 'sticker' | 'none'
export type ArticleCover = {
  visible?: boolean
  title?: string
  subtitle?: string
  author?: string
  image?: TemplateImage | 'full'
  // Keep image visibility independent of the source and of a full-photo cover.
  useImage?: boolean
  templateImage?: TemplateImage
  crop?: Crop
  resolution?: 1 | 2
}
export function templateSource(value: ArticleCover) {
  return value.image === 'full' ? (value.templateImage ?? 'preset') : (value.image ?? 'preset')
}

export function templatePicture(value: ArticleCover, style: CoverStyle, sticker: string, uploaded?: string) {
  const source = templateSource(value)
  const url = source === 'sticker' ? uploaded : presetImage(style, sticker)
  // Legacy "none" and text-only templates start unchecked. An explicit choice
  // survives template changes and toggling never removes the uploaded file.
  const enabled = value.useImage ?? (source === 'sticker' || (source !== 'none' && !!url))
  return { enabled, url: enabled ? url || '' : '' }
}
// Restore the template's own image policy, including its text-only default.
// No media is removed: the original full-photo cover stays available.
export function defaultPicture(): Partial<ArticleCover> {
  return { image: 'preset', useImage: undefined, templateImage: undefined }
}
export const coverKey = 'studio:wechat-cover'
export const illustrationKey = 'studio:wechat-cover-illustration'
export type CoverRole = 'full' | 'sticker'

// Older drafts used a single key for either purpose. Keep that source available
// until the user explicitly replaces it, without rewriting drafts on open.
export function coverSources(urls: Record<string, string>) {
  return {
    photo: urls[coverKey] || urls[illustrationKey],
    illustration: urls[illustrationKey] || urls[coverKey],
  }
}

export function replaceCoverAsset(
  assets: Record<string, Blob>,
  value: ArticleCover | undefined,
  role: CoverRole,
  file: Blob
) {
  const [target, other] = role === 'full' ? [coverKey, illustrationKey] : [illustrationKey, coverKey]
  const previous = assets[target]
  const preserve =
    previous &&
    !assets[other] &&
    (role === 'full'
      ? templateSource(value || {}) === 'sticker'
      : value?.image === 'full' || Boolean(value?.crop))
  return { ...assets, ...(preserve ? { [other]: previous } : {}), [target]: file }
}
export const coverWidth = 900,
  coverHeight = 383
export function coverStyle(value?: Partial<CoverStyle>, id?: string): CoverStyle {
  const preset =
    value?.preset && Object.hasOwn(coverPresets, value.preset)
      ? value.preset
      : id && Object.hasOwn(coverPresets, id)
        ? (id as CoverPreset)
        : 'coast'
  const base = coverPresets[preset]
  const color = (v: string | undefined, backup: string) => (v && /^#[\da-f]{6}$/i.test(v) ? v : backup)
  return {
    preset,
    bg: color(value?.bg, base.bg),
    ink: color(value?.ink, base.ink),
    accent: color(value?.accent, base.accent),
    face: value?.face === 'song' || value?.face === 'sans' || value?.face === 'kai' ? value.face : base.face,
    size:
      value?.size && Number.isFinite(value.size)
        ? Math.max(32, Math.min(84, Math.round(value.size)))
        : base.size,
  }
}
export function folderCover(doc: File, images: File[]) {
  const folder = (f: File) => f.webkitRelativePath?.split('/').slice(0, -1).join('/') || ''
  const candidates = images.filter(
    (f) =>
      folder(f) === folder(doc) &&
      /^(?:公众号横封面|公众号封面|公众号横版封面|封面|cover)\.(png|jpe?g|webp)$/i.test(f.name)
  )
  return candidates.length === 1 ? candidates[0] : undefined
}
export function titleMarkup(s: string) {
  return s
    .replace(/\r/g, '')
    .replace(/(?<![\w])__([^_\n]+?)__(?![\w])/g, '**$1**')
    .trim()
}
export const plainTitle = (s: string) => titleMarkup(s).replaceAll('**', '').trim()

export function coverText(
  value: ArticleCover,
  defaults: { title: string; subtitle: string; author: string }
) {
  const plain = (s: string) => s.replace(/\*\*/g, '').replace(/\r/g, '').trim()
  return {
    title: plainTitle(value.title?.trim() || defaults.title),
    subtitle: plain(value.subtitle ?? defaults.subtitle),
    author: plain(value.author ?? defaults.author),
  }
}
export type CoverModel = ReturnType<typeof coverText> & {
  style: CoverStyle
  imageUrl: string
  full: boolean
  crop: Crop
}
export function presetImage(style: CoverStyle, sticker: string) {
  switch (style.preset) {
    case 'coast':
      return '/art/lighthouse.svg'
    case 'column':
      return sticker
    case 'tech':
      return '/art/compass.svg'
    default:
      return ''
  }
}
