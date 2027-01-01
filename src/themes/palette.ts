import type { ArticleDesign } from '@/themes/typography'

export const roles = {
  primary: ['主题', '--article-primary'],
  headingColor: ['标题', '--article-heading'],
  text: ['正文', '--article-text'],
  strong: ['强调', '--article-strong'],
  quoteColor: ['引用', '--article-quote'],
  highlight: ['高亮', '--article-highlight'],
  paper: ['纸张', '--article-paper'],
} as const
export type ColorRole = keyof typeof roles
export const colorRoles = Object.keys(roles) as ColorRole[]
export const variable = (role: ColorRole) => 'var(' + roles[role][1] + ')'
export function hexColor(value: string) {
  const c = value.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(c)) return '#' + c.replace(/./g, '$&$&').toLowerCase()
  if (/^[0-9a-f]{6}$/i.test(c)) return '#' + c.toLowerCase()
}
export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const x = luminance(a) + 0.05,
    y = luminance(b) + 0.05
  return Math.max(x / y, y / x)
}

export function alphaColor(hex: string, alpha: number) {
  if (hex.startsWith('var(--article-'))
    return `color-mix(in srgb, ${hex} ${Math.round(alpha * 1000) / 10}%, transparent)`
  return 'rgba(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ') + ', ' + alpha + ')'
}

// A heading can inherit ink or accent until the author gives it a separate color.
export function headingInk(d: ArticleDesign, refs: boolean, style = d.section) {
  if (d.headingColor) return d.headingColor
  switch (style) {
    case 'ink':
    case 'journal':
    case 'serif':
    case 'centerSong':
    case 'rule':
    case 'news':
      return refs ? variable('text') : d.text
    case 'strip':
      return '#fffef8'
    case 'label':
      return luminance(d.primary) < 0.184 ? '#ffffff' : '#101510'
    case 'moyu':
      return '#111827'
    case 'report':
      return '#1c1917'
    case 'watermark':
      return '#27272a'
    case 'zen':
      return '#2b2b2b'
    case 'ticket':
      return '#1a1a1a'
    default:
      return refs ? variable('primary') : d.primary
  }
}
export function paletteValue(d: ArticleDesign, role: ColorRole, refs = false) {
  if (role === 'headingColor') return headingInk(d, refs)
  return d[role] ?? '#ffffff'
}
export function paletteDeclarations(d: ArticleDesign) {
  return colorRoles.map((k) => roles[k][1] + ':' + paletteValue(d, k, true) + ';').join('')
}
export function variableDesign(d: ArticleDesign): ArticleDesign {
  return {
    ...d,
    primary: variable('primary'),
    text: variable('text'),
    paper: variable('paper'),
    strong: variable('strong'),
    quoteColor: variable('quoteColor'),
    highlight: variable('highlight'),
    headingColor: d.headingColor ? variable('headingColor') : undefined,
  }
}
export function pickColor(d: ArticleDesign, role: ColorRole, value: string): Partial<ArticleDesign> {
  const hex = hexColor(value)
  if (!hex) return {}
  return {
    [role]: hex,
    ...(role === 'strong' && d.emphasis === 'bold' ? { emphasis: 'color' as const } : {}),
  }
}

export function resetColors(d: ArticleDesign, base: ArticleDesign, only?: ColorRole) {
  const result: Partial<ArticleDesign> = {}
  for (const key of colorRoles) {
    if (only && only !== key) continue
    result[key] = base[key]
    if (key === 'strong' && d.strong !== base.strong && base.emphasis === 'bold' && d.emphasis === 'color')
      result.emphasis = base.emphasis
  }
  return result
}

// Expand only our own vocabulary. Any remaining CSS must pass the existing
// declaration validator before the writer or clipboard sees it.
export function resolveMix(value: string) {
  return value.replace(
    /color-mix\(\s*in srgb,\s*(#[a-f0-9]{6})\s+(\d+(?:\.\d+)?)%,\s*transparent\s*\)/gi,
    (_, hex, percent) => alphaColor(hex, Number(percent) / 100)
  )
}
export function resolvePalette(source: string | undefined, d: ArticleDesign) {
  if (!source) return ''
  return resolveMix(
    source.replace(/var\(\s*(--article-[a-z]+)\s*\)/g, (full, name) => {
      const role = paletteNames.get(name)
      return role ? paletteValue(d, role) : full
    })
  )
}

// Only article-level declarations are editable tokens. The last declaration wins,
// including when a later rule deliberately restores the original value.
const rootRule = (selectors: string) =>
  selectors.split(',').some((s) => /^(?:\.markdown-body|#write|:root|article|body)$/.test(s.trim()))
const paletteNames = new Map<string, ColorRole>(colorRoles.map((role) => [roles[role][1], role]))
export function extractPalette(source: string, initial: ArticleDesign) {
  const design = { ...initial }
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const declarations = new Map<ColorRole, string>()
  for (const match of clean.matchAll(/(?:^|(?<=\}))([^{}]+)\{([^{}]*)\}/g)) {
    if (!rootRule(match[1])) continue
    for (const declaration of match[2].split(';')) {
      const sep = declaration.indexOf(':')
      if (sep < 1) continue
      const role = paletteNames.get(declaration.slice(0, sep).trim())
      if (role) declarations.set(role, declaration.slice(sep + 1).trim())
    }
  }
  for (const [role, value] of declarations) {
    if (value === paletteValue(initial, role, true)) continue
    if (role === 'headingColor' && value === headingInk({ ...initial, headingColor: undefined }, true)) {
      design.headingColor = undefined
      continue
    }
    if (!hexColor(value))
      return { design: initial, error: '请为「' + roles[role][0] + '」填写 #RGB 或 #RRGGBB 色值。' }
    Object.assign(design, pickColor(design, role, value))
  }
  return { design, error: '' }
}

export function stripPaletteDeclarations(source: string) {
  if (!/--article-[a-z]+\s*:/.test(source)) return source
  const names = colorRoles.map((k) => roles[k][1]).join('|')
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?:^|(?<=\}))([^{}]+)\{([^{}]*)\}/g, (full, selectors, body) => {
      if (!rootRule(selectors)) return full
      const clean = body.replace(new RegExp('(?:^|(?<=;))\\s*(?:' + names + ')\\s*:[^;]*;?', 'g'), '')
      return clean.trim() ? selectors + '{' + clean + '}' : ''
    })
    .trim()
}
