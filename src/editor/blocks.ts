import { inlineBlocks, isInlineKind } from '@/editor/inline'
import type { ChangeDesc } from '@codemirror/state'
import { readFrontmatter } from '@/markdown/frontmatter'
import { mdParser, parsePicture } from '@/media/media'
import type { ArticleDesign } from '@/themes/typography'

const headingStyles = {
  plain: '简洁标题',
  serif: '书刊宋体',
  journal: '手记宋体',
  bar: '左侧色条',
  center: '居中标题',
  badge: '色块编号',
  ink: '杂志黑体',
  rule: '文档标题',
  news: '报刊题头',
  centerSong: '居中宋体',
  strip: '深色刊头',
  label: '居中色签',
  glow: '浅底浮影',
}
export const chapterStyles = {
  moyu: '翠绿章号',
  report: '红刊章号',
  watermark: '水印编号',
  ticket: '票根编号',
  olive: '内刊编号',
}
export function hasChapterNumber(variant?: string) {
  return variant === 'badge' || (!!variant && Object.hasOwn(chapterStyles, variant))
}
export const sectionStyles = { ...headingStyles, numbered: '编号与双语', ...chapterStyles, zen: '留白章节' }
export const quoteStyles = {
  center: '居中引文',
  line: '左侧竖线',
  soft: '浅色底',
  plain: '纯文字',
  note: '提示卡',
  editorial: '观点卡',
  rules: '上下细线',
  zen: '居中留白',
  ticket: '票据卡',
  memo: '内刊批注',
  muted: '文档引用',
  news: '报刊摘录',
  fine: '书页摘录',
  glow: '浮影引文',
}
export const codeStyles = { light: '浅灰', forest: '墨绿', midnight: '深蓝', graphite: '石墨', paper: '暖纸' }
export const layouts = {
  h1: headingStyles,
  h2: sectionStyles,
  h3: headingStyles,
  p: { plain: '自然段落', indent: '首行缩进', lead: '导语', center: '居中金句' },
  strong: { color: '彩色加粗', tint: '底色加粗', bold: '正文加粗', label: '反白加粗' },
  mark: { soft: '浅色标记', vivid: '荧光笔', accent: '主题底色', pill: '圆角标签', outline: '细框标记' },
  inlineCode: {
    soft: '主题浅底',
    dark: '深色代码',
    plain: '简洁等宽',
    outline: '细框代码',
    gray: '中性浅灰',
  },
  quote: quoteStyles,
  code: codeStyles,
  image: { plain: '原图', border: '细边框', photo: '相纸', inset: '窄幅居中' },
  table: { grid: '网格', lines: '三线表', stripe: '斑马纹' },
}
export const blockNames = {
  h1: '一级标题',
  h2: '二级标题',
  h3: '三级标题',
  p: '正文',
  strong: '加粗',
  mark: '高亮',
  inlineCode: '行内代码',
  quote: '引用',
  code: '代码块',
  image: '图片',
  table: '表格',
}
export type BlockKind = keyof typeof layouts
export type BlockRef = { from: number; to: number; kind: BlockKind }
export type BlockChoice = BlockRef & { variant: string }
export function validVariant(kind: BlockKind, variant: unknown): variant is string {
  return Object.hasOwn(layouts, kind) && typeof variant === 'string' && Object.hasOwn(layouts[kind], variant)
}
// The original h2, quote and code fields remain readable by existing local templates.
export const moduleFields = {
  h1: 'titleStyle',
  h2: 'section',
  h3: 'minorStyle',
  p: 'paragraph',
  strong: 'emphasis',
  mark: 'markStyle',
  inlineCode: 'inlineCodeStyle',
  quote: 'quote',
  code: 'code',
  image: 'frame',
  table: 'tableStyle',
} as const
export function recipe(d: ArticleDesign) {
  return Object.fromEntries(Object.entries(moduleFields).map(([k, f]) => [k, d[f]])) as Record<
    BlockKind,
    string
  >
}
export function forVariant(d: ArticleDesign, kind: BlockKind, variant: string) {
  return validVariant(kind, variant) ? { ...d, [moduleFields[kind]]: variant } : d
}

export function articleBlocks(source: string, includeInline = false): BlockRef[] {
  const { body, title } = readFrontmatter(source)
  const offset = source.length - body.length
  const out: BlockRef[] = []
  if (offset && title) out.push({ from: 0, to: offset - 1, kind: 'h1' })
  const push = (kind: BlockKind, from: number, to: number) => {
    out.push({ kind, from: from + offset, to: to + offset })
  }
  // A fence and a quotation each occupy one selectable block, even with blank lines.
  const tree = mdParser.parse(body)
  for (let n = tree.topNode.firstChild; n; n = n.nextSibling) {
    const { name, from, to } = n
    if (/^(ATX|Setext)Heading[123]$/.test(name)) push(('h' + name.at(-1)) as BlockKind, from, to)
    else if (name === 'FencedCode' || name === 'CodeBlock') push('code', from, to)
    else if (name === 'Blockquote') push('quote', from, to)
    else if (name === 'Table') push('table', from, to)
    else if (name === 'Paragraph') {
      let start = from
      // The Markdown renderer separates standalone images even without blank lines.
      for (const child of n.getChildren('Image')) {
        const left = body.lastIndexOf('\n', child.from - 1) + 1,
          right = body.indexOf('\n', child.to)
        if (
          body.slice(left, child.from).trim() ||
          body.slice(child.to, right < 0 ? to : right).trim() ||
          !parsePicture(body.slice(child.from, child.to))
        )
          continue
        if (start < left && body.slice(start, left).trim()) push('p', start, left - 1)
        push('image', child.from, child.to)
        start = right < 0 ? to : right + 1
      }
      if (start < to && body.slice(start, to).trim()) push('p', start, to)
    }
  }
  if (includeInline) out.push(...inlineBlocks(tree, offset))
  return out
}

// Anchors live beside the document. An insertion above a styled paragraph moves its range;
// deleting a block must not transfer its style to the next paragraph.
export function moveChoices(items: BlockChoice[], changes: ChangeDesc, source: string): BlockChoice[] {
  if (!items.length || changes.empty) return items
  const next = articleBlocks(
    source,
    items.some((item) => isInlineKind(item.kind))
  )
  const result = new Map<string, BlockChoice>()
  for (const item of items) {
    if (item.from < 0 || item.to > changes.length) continue
    let from = changes.mapPos(item.from, 1),
      to = changes.mapPos(item.to, -1)
    if (from === to) continue
    if (to < from) [from, to] = [to, from]
    const match = next.find((b) => b.kind === item.kind && b.from < to && b.to > from)
    if (!match) continue
    const key = match.kind + ':' + match.from
    if (!result.has(key)) result.set(key, { ...match, variant: item.variant })
  }
  return Array.from(result.values())
}
