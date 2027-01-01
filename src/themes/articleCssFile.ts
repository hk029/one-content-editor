import {
  paletteDeclarations,
  resolvePalette,
  extractPalette,
  stripPaletteDeclarations,
} from '@/themes/palette'
import { articleRules, builtins, normalizeDesign, reading, type ArticleDesign } from '@/themes/typography'
import { adaptExternalSheet, compileArticleCss, type CssTarget, type Sheet } from '@/themes/articleCss'

const separator = '/* 自定义 CSS */'
const signature = 'layout-workbench-v1'
const scope = (key: string) => '.markdown-body' + (key === 'article' ? '' : ' ' + key)
const counters = '/* 自动章号 · 供其他 Markdown 编辑器使用 */'

const writingScope = ':is(#write, .markdown-body) '

// Plain element rules must outrank the exported base and must not affect an
// editor's own toolbar. The prefix is reversible for plain imported CSS.
function portableOverrides(d: ArticleDesign) {
  const source = d.customCss ?? ''
  const parsed = compileArticleCss(resolvePalette(source, d))
  if (parsed.error) return ''
  if (parsed.skipped.length)
    return parsed.rules
      .map(({ target, declarations }) =>
        rule(target, declarations).replace(/^\.markdown-body/, writingScope.trimEnd())
      )
      .join('\n\n')
  return source.replace(
    /([^{}]+)\{/g,
    (_, names: string) =>
      names
        .split(',')
        .map((selector) =>
          selector.replace(
            /^(\s*(?:\/\*[\s\S]*?\*\/\s*)*)(?=(?:h[1-6]|p|blockquote|em|b|strong|del|i|s|mark|a|pre|code|li|ul|ol|hr|figure|img|figcaption|table|th|td|tr|tbody)\b)/i,
            '$1' + writingScope
          )
        )
        .join(',') + '{'
  )
}

function portableNumbers(design: ArticleDesign) {
  const { heads } = articleRules(design, true)
  const css: string[] = []
  for (const level of ['h1', 'h2', 'h3'] as const) {
    const lead = heads[level].lead
    if (!lead) continue
    const name = 'chapter-' + level
    css.push(`#write ${level}, .markdown-body ${level} { counter-increment: ${name}; }`)
    css.push(`#write ${level}::before, .markdown-body ${level}::before {
  content: counter(${name}, decimal-leading-zero);
  ${lead.css}
  ${lead.stacked ? '' : 'display: inline-block; margin-right: .54em; vertical-align: top;'}
}`)
  }
  if (!css.length) return ''
  return (
    '\n' +
    counters +
    '\n#write, .markdown-body { counter-reset: chapter-h1 chapter-h2 chapter-h3; }\n' +
    css.join('\n') +
    '\n'
  )
}

function properties(style: string) {
  const entries = new Map<string, string>()
  for (const line of style.split(';')) {
    const colon = line.indexOf(':')
    if (colon > 0) entries.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim())
  }
  return entries
}
function rule(key: string, style: string) {
  const lines = Array.from(properties(style), ([name, value]) => '  ' + name + ': ' + value + ';')
  return scope(key) + ' {\n' + lines.join('\n') + '\n}'
}

// Keep ordinary CSS readable and usable outside the workbench too. Visual
// metadata in a comment restores e.g. automatic numbers on re-import.
export function baseArticleCss(d: ArticleDesign, variables = true) {
  const r = articleRules(d, variables)
  const heading = `margin: ${r.top}px 0 ${d.gap}px;`
  const sheet: Sheet = {
    article: (variables ? paletteDeclarations(d) : '') + r.body,
    p: r.paragraph + `margin:0 0 ${d.gap}px;`,
    h1: heading + r.h1,
    h2: heading + r.section,
    h3: `margin:${r.gap + 10}px 0 ${r.gap}px;` + r.h3,
    h4: r.small,
    h5: r.small,
    h6: r.small,
    strong: r.strong,
    em: r.italic,
    mark: r.mark,
    blockquote: `margin:${r.quoteGap}px 0;` + r.quoteChinese,
    li: r.listSpacing,
    pre: r.pre + `margin:${r.gap}px 0;padding:14px 17px;border-radius:8px;`,
    code: r.inlineCode,
    'pre code': 'font:inherit;color:inherit;padding:0;background:transparent;white-space:inherit;',
    figure: `margin:${r.gap}px auto;text-align:center;`,
    img: r.image,
    figcaption: r.caption,
    table: r.table,
    th: r.cell + r.th,
    td: r.cell,
    'tbody tr:nth-child(even) td': r.altRow,
    hr: r.hr,
  }
  return Object.entries(sheet)
    .filter(([, style]) => style)
    .map(([key, style]) => rule(key, style))
    .join('\n\n')
}
export function editableCss(d: ArticleDesign) {
  return baseArticleCss(d) + '\n\n' + separator + '\n' + (d.customCss || '') + '\n'
}
export function exportArticleCss(d: ArticleDesign) {
  const { id, name: _name, cover: _cover, customCss: _css, ...look } = normalizeDesign(d)
  const meta = { ...look, id: builtins.find((t) => t.id === id)?.id }
  const normal = baseArticleCss(d).replace(/^\.markdown-body([^{}\n]*) \{/gm, '#write$1, .markdown-body$1 {')
  // The raw CSS is restored from the file on import. Scope it to the writing
  // surface when used directly in Typora and other Markdown readers.
  return (
    `/* ${signature} ${JSON.stringify(meta)} */\n` +
    normal +
    '\n\n' +
    separator +
    '\n' +
    portableOverrides(d) +
    '\n' +
    portableNumbers(d)
  )
}

function diffs(base: string, next: string) {
  const previous = new Map<CssTarget, Map<string, string>>()
  for (const { target, declarations } of compileArticleCss(base, true).rules)
    previous.set(target, properties(declarations))
  const result = compileArticleCss(next, true)
  if (result.error) return { ...result, text: '' }
  const counts = new Map<CssTarget, number>()
  for (const { target } of result.rules) counts.set(target, (counts.get(target) ?? 0) + 1)
  const text = result.rules
    .map(({ target, declarations }) => {
      const before = previous.get(target)
      const after = properties(declarations)
      const edits: string[] = []
      for (const [name, value] of after) if (before?.get(name) !== value) edits.push(name + ':' + value + ';')
      if (before && counts.get(target) === 1)
        for (const name of before.keys()) if (!after.has(name)) edits.push(name + ':unset;')
      return edits.length ? rule(target, edits.join('')) : ''
    })
    .filter(Boolean)
    .join('\n\n')
  return { ...result, text }
}

export type CssEdit = { design: ArticleDesign; error?: string; skipped: string[] }
// Save just the edited declarations, so the sliders and block presets keep
// controlling every untouched property. A plain CSS file is an override.
export function editArticleCss(d: ArticleDesign, text: string, baseline = baseArticleCss(d)): CssEdit {
  const index = text.indexOf(separator)
  const parsed = extractPalette(text, d)
  if (parsed.error) return { design: d, error: parsed.error, skipped: [] }
  const next = parsed.design
  let overrides = text.trim()
  let skipped: string[] = []
  if (index !== -1) {
    const base = text.slice(0, index).trim()
    overrides = text.slice(index + separator.length).trim()
    if (base !== baseline) {
      const diff = diffs(baseline, base)
      if (diff.error) return { design: d, error: diff.error, skipped: [] }
      skipped = diff.skipped
      overrides = [diff.text, overrides].filter(Boolean).join('\n\n')
    }
  }
  overrides = stripPaletteDeclarations(overrides)
  const result = compileArticleCss(resolvePalette(overrides, next))
  return {
    design: result.error ? d : normalizeDesign({ ...next, customCss: overrides || undefined }),
    error: result.error,
    skipped: [...new Set([...skipped, ...result.skipped])],
  }
}

export function importArticleCss(current: ArticleDesign, file: string): CssEdit {
  const content = file
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
  if (!content) return { design: current, error: '文件是空的，请选择包含排版规则的 CSS 文件。', skipped: [] }
  const header = /^\/\* layout-workbench-v1 (.*?) \*\//.exec(content)
  if (!header) {
    const strict = editArticleCss(current, content)
    if (strict.error || strict.skipped.length) {
      const converted = adaptExternalSheet(content, current.primary, current.fontSize)
      if (converted) return { ...editArticleCss(current, converted.css), skipped: converted.skipped }
    }
    return strict
  }
  try {
    const data = JSON.parse(header[1])
    const theme = builtins.find((p) => p.id === data.id) ?? reading
    const base = normalizeDesign({
      ...theme,
      ...data,
      name: theme.name,
      id: theme.id,
      cover: current.cover,
      customCss: undefined,
    })
    const body = content.slice(header[0].length).split(counters, 1)[0].trim()
    const restored = body.replace(/^#write([^{}\n]*?), \.markdown-body\1 \{/gm, '.markdown-body$1 {')
    // Earlier V1 exports wrote literal colors. Comparing those against the new
    // var() sheet would incorrectly turn every token into a hard-coded override.
    const modern = /--article-primary\s*:/.test(restored.split(separator, 1)[0])
    return editArticleCss(base, restored.replaceAll(writingScope, ''), baseArticleCss(base, modern))
  } catch {
    return {
      design: current,
      error: '模板信息不完整。可以移除文件首行的模板注释，按普通 CSS 导入。',
      skipped: [],
    }
  }
}
