import { parseDocument } from 'yaml'
import { themes } from '@/app/defaults'
import type { ThemeName } from '@/app/types'

export function resolveLayoutTheme(value: unknown): ThemeName | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return (Object.keys(themes) as ThemeName[]).find((name) => name === text || themes[name].label === text)
}

export function readFrontmatter(markdown: string): {
  body: string
  author?: string
  account?: string
  date?: string
  title?: string
  coverTitle?: string
  subtitle?: string
  theme?: ThemeName
  wechatTypography?: 'reading'
} {
  const match = markdown.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)
  if (!match) return { body: markdown }
  const document = parseDocument(match[1], { uniqueKeys: true })
  if (document.errors.length) return { body: markdown }
  let data: unknown
  try {
    data = document.toJS()
  } catch {
    return { body: markdown }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { body: markdown }
  const fields = data as Record<string, unknown>
  // A cover headline never replaces the document name or the first heading.
  const layout =
    fields.layout && typeof fields.layout === 'object' ? (fields.layout as Record<string, unknown>) : {}
  const theme = resolveLayoutTheme(fields.layout_preset) ?? resolveLayoutTheme(layout.theme)
  const coverTitle = fields.coverTitle ?? layout.coverTitle
  const author = fields.author ?? layout.coverAuthor
  const subtitle = fields.subtitle ?? layout.coverSubtitle
  const account = fields.account ?? fields.wechat_account ?? fields.公众号
  const date = fields.date ?? fields.日期 ?? layout.coverDate
  return {
    body: markdown.slice(match[0].length),
    ...(typeof account === 'string' ? { account } : {}),
    ...(typeof date === 'string' || typeof date === 'number' ? { date: String(date) } : {}),
    ...(typeof author === 'string' ? { author } : {}),
    ...(typeof coverTitle === 'string' ? { coverTitle } : {}),
    ...(typeof fields.title === 'string' ? { title: fields.title } : {}),
    ...(typeof subtitle === 'string' ? { subtitle } : {}),
    ...(fields.wechat_typography === 'reading' ? { wechatTypography: fields.wechat_typography } : {}),
    ...(theme ? { theme } : {}),
  }
}
