import { resolveMix } from '@/themes/palette'
// The left column is the only selector vocabulary accepted from a document.
// Both destinations are fixed here. No input selector ever reaches the app DOM.
const targets = {
  article: ['.cm-content', ''],
  h1: ['.md-h1,.doc-meta h1', 'h1'],
  h2: ['.md-h2', 'h2,.layout-wechat-section-heading'],
  h3: ['.md-h3', 'h3'],
  h4: ['.md-h4', 'h4'],
  h5: ['.md-h5', 'h5'],
  h6: ['.md-h6', 'h6'],
  p: ['.cm-line[data-kind="p"]', ':scope > p'],
  strong: ['.md-strong,.md-rendered strong', '.layout-wechat-emphasis'],
  em: ['.md-italic,.md-rendered em', 'em,i'],
  del: ['.md-strike', 's,del'],
  mark: ['.md-highlight,.md-rendered mark', 'mark'],
  a: ['.md-link', '.article-link'],
  blockquote: ['.md-quote,.md-rendered .markdown-callout', 'blockquote'],
  'blockquote p': ['.md-quote,.md-rendered .markdown-callout p', 'blockquote > p'],
  'blockquote strong': ['.md-quote .md-strong', 'blockquote .layout-wechat-emphasis'],
  pre: ['.md-code-line', 'pre'],
  'pre code': ['.md-code-line', 'pre code'],
  code: ['.md-code,.md-rendered code', 'code:not(pre code),kbd'],
  li: ['.md-list-row', 'li'],
  ul: ['.md-list-row:not(.md-ordered)', 'ul'],
  ol: ['.md-ordered', 'ol'],
  hr: ['.md-rule', 'hr'],
  figure: ['.writing-picture', 'figure'],
  img: ['.writing-picture .picture-frame img', 'img'],
  figcaption: ['.picture-title', 'figcaption'],
  table: ['.md-rendered table', 'table'],
  th: ['.md-rendered th', 'th'],
  td: ['.md-rendered td', 'td'],
  tr: ['.md-rendered tr', 'tr'],
  'tbody tr:nth-child(even) td': ['.md-rendered tbody tr:nth-child(even) td', 'tbody tr:nth-child(even) td'],
} as const
export type CssTarget = keyof typeof targets
export type Sheet = Partial<Record<CssTarget, string>>
type Entry = { target: CssTarget; declarations: string }
export type CssResult = { rules: Entry[]; error?: string; skipped: string[] }
export const cssLimit = 96000

function targetName(selector: string): CssTarget | null {
  const name = selector
    .trim()
    .toLowerCase()
    .replace(/\s*>\s*|\s+/g, ' ')
    .replace(
      /^(?:(?:html|body|article|:root|#write|#nice|#js_content|\.markdown-body|\.markdown-section|\.wechat-article|\.markdown-preview)(?: |$))+/,
      ''
    )
    .replace(/^table (th|td|tr|tbody .*)$/, '$1')
    .replace(/^(?:p|li) (strong|em|mark|code|a)$/, '$1')
  if (!name) return selector.trim() ? 'article' : null
  const alias = name === 'b' ? 'strong' : name === 'i' ? 'em' : name === 's' ? 'del' : name
  return Object.hasOwn(targets, alias) ? (alias as CssTarget) : null
}

const properties =
  /^(?:color|background(?:-color)?|font(?:-family|-size|-style|-weight|-variant|-stretch|-feature-settings)?|letter-spacing|line-height|word-spacing|text-(?:align|indent|decoration(?:-color|-style|-line|-thickness)?|shadow|transform|underline-offset|wrap)|white-space|break-inside|word-break|overflow-wrap|vertical-align|tab-size|box-shadow|box-sizing|list-style-type|border(?:-(?:top|left|right|bottom|block|inline))?(?:-(?:color|width|style|radius|collapse|spacing))?|(?:margin|padding)(?:-(?:top|bottom|left|right|inline|block)(?:-start|-end)?)?|(?:max-|min-)?width|height)$/
const forbidden =
  /[\\<>@{}\u0000-\u0008]|(?:url|image(?:-set)?|expression|element|paint|src|attr|cross-fade)\s*\(/i

// A small, deliberately flat CSS subset. Use a detached CSS declaration for
// value validation, never a live <style> or a stylesheet with network imports.
function parse(source: string, partial = false, preservePalette = false): CssResult {
  const skipped = new Set<string>()
  const rules: Entry[] = []
  const fail = (error: string): CssResult => ({ rules: [], error, skipped: [] })
  if (source.length > cssLimit) return fail('样式过长，请将文件缩减到 96,000 个字符以内。')
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '').trim()
  if (!clean) return { rules: [], skipped: [] }
  if (clean.includes('/*')) return fail('注释还没有结束，请补上 */。')
  if (!partial && /@(?:import|font-face)|(?:url|image-set|expression)\s*\(/i.test(clean))
    return fail('不能引入外部资源。请去掉 @import、@font-face 和 url()。')
  if (!partial && clean.includes('@')) return fail('请保留文章样式，去掉 @media 等嵌套规则。')
  const blocks: { selectors: CssTarget[]; lines: [string, string][] }[] = []
  const variables = new Map<string, string>()
  let end = 0
  for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/gy)) {
    if (match.index !== end) return fail('请检查花括号，暂不支持嵌套规则。')
    end += match[0].length
    const selectors = new Set<CssTarget>()
    for (const part of match[1].split(',')) {
      const key = targetName(part)
      if (key) selectors.add(key)
      else skipped.add(part.trim().slice(0, 42) || '空选择器')
    }
    if (!selectors.size) continue
    const lines: [string, string][] = []
    for (const line of match[2].split(';')) {
      if (!line.trim()) continue
      const colon = line.indexOf(':')
      const key = line.slice(0, colon).trim()
      const value = line.slice(colon + 1).trim()
      if (partial && (colon < 1 || !value || forbidden.test(value))) {
        skipped.add(key)
        continue
      }
      if (colon < 1 || !value) return fail('声明不完整，请检查「' + line.trim().slice(0, 32) + '」。')
      if (forbidden.test(value)) return fail('请检查「' + key + '」的值，只能使用本地排版属性。')
      if (/^--[\w-]+$/.test(key) && selectors.has('article')) variables.set(key, value)
      else if (properties.test(key.toLowerCase())) lines.push([key.toLowerCase(), value])
      else skipped.add(key.slice(0, 42))
    }
    blocks.push({ selectors: [...selectors], lines })
  }
  if (end !== clean.length) return fail('请补全 CSS 规则，检查花括号是否成对。')
  const test = document.createElement('span').style
  for (const { selectors, lines } of blocks) {
    let declarations = ''
    for (const [key, raw] of lines) {
      let value = raw.replace(/\s*!\s*important\s*$/i, '').trim()
      for (let depth = 0; depth < 6 && /var\(/i.test(value); depth++) {
        value = value.replace(
          /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]+))?\)/gi,
          (_, id, fallback) => variables.get(id) ?? fallback ?? ''
        )
        if (value.length > 2048) return fail('CSS 变量展开过长，请简化定义。')
      }
      value = resolveMix(value)
      if (!value || /var\(/i.test(value) || forbidden.test(value)) {
        if (partial) {
          skipped.add(key)
          continue
        }
        return fail('「' + key + '」引用的变量无效，请在 :root 中定义它。')
      }
      test.cssText = ''
      test.setProperty(key, value)
      if (!test.length && !/^(?:inherit|initial|unset|revert|revert-layer)$/i.test(value)) {
        if (partial) {
          skipped.add(key)
          continue
        }
        return fail('「' + key + '」的值不正确，请检查「' + value.slice(0, 40) + '」。')
      }
      // #write or body dimensions would otherwise resize the editor and its cover.
      if (selectors.includes('article') && /^(?:height|(?:max-|min-)?width|margin|padding)/.test(key)) {
        skipped.add('正文容器 ' + key)
        continue
      }
      // Diff the actual var() expressions, not their current RGB values. This
      // also keeps edits such as h1 { color: var(--article-primary) } linked.
      const tokenized = preservePalette && /var\(/.test(raw) && !/var\(\s*(?!--article-)/.test(raw)
      declarations += key + ':' + (tokenized ? raw.replace(/\s*!\s*important\s*$/i, '').trim() : value) + ';'
      if (declarations.length > cssLimit) return fail('样式过长，请简化变量。')
    }
    if (declarations) for (const target of selectors) rules.push({ target, declarations })
  }
  if (!rules.length && skipped.size) return fail('没有可用的文章样式，请使用 h1、p、blockquote 等选择器。')
  return { rules, skipped: [...skipped] }
}

// Parse foreign files on an inert sheet. Keep only simple article rules.
// @import cannot be loaded inside a media rule, and this sheet is never adopted.
export function adaptExternalSheet(source: string, primary: string, fontSize: number) {
  if (source.length > cssLimit) return
  const skipped = new Set<string>()
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@(charset|include-when-export|import)\b[^;]*;/gi, (_, name) => {
      skipped.add('@' + name)
      return ''
    })
  if (!stripped.includes('{') || stripped.match(/{/g)?.length !== stripped.match(/}/g)?.length) return
  try {
    const sheet = new CSSStyleSheet()
    sheet.insertRule('@media all {' + stripped + '}', 0)
    const lines = [`:root{--md-primary-color:${primary};--md-font-size:${fontSize}px;--md-block-spacing:1;}`]
    for (const r of Array.from((sheet.cssRules[0] as CSSMediaRule).cssRules)) {
      if (!('selectorText' in r)) {
        skipped.add(r.cssText.split(/[\s{]/)[0] || '嵌套规则')
        continue
      }
      const rule = r as CSSStyleRule
      const declarations = rule.style.cssText
      if (/[{}]/.test(declarations) || /[{}]/.test(rule.selectorText)) {
        skipped.add('嵌套规则')
        continue
      }
      lines.push(rule.selectorText + '{' + declarations + '}')
    }
    const result = parse(lines.join('\n'), true)
    if (result.error || !result.rules.length) return
    const css = result.rules
      .map(
        ({ target, declarations }) =>
          target +
          ' {\n  ' +
          declarations
            .split(';')
            .filter(Boolean)
            .map((line) => line.replace(':', ': '))
            .join(';\n  ') +
          ';\n}'
      )
      .join('\n\n')
    if (compileArticleCss(css).error) return
    return { css, skipped: [...new Set([...skipped, ...result.skipped])] }
  } catch {
    return
  }
}

let previous: { source: string; output: CssResult; preservePalette: boolean } | undefined
export function compileArticleCss(source = '', preservePalette = false): CssResult {
  if (!source) return { rules: [], skipped: [] }
  if (previous?.source === source && previous.preservePalette === preservePalette) return previous.output
  try {
    const output = parse(source, false, preservePalette)
    previous = { source, output, preservePalette }
    return output
  } catch {
    return { rules: [], skipped: [], error: '无法读取 CSS，请检查格式。' }
  }
}

export function writerOverrides(source: string | undefined, prefix: string) {
  const out: string[] = []
  for (const { target, declarations } of compileArticleCss(source).rules) {
    const selectors = targets[target][0].split(',')
    const style = declarations.replaceAll(';', '!important;')
    // Preformatted blocks are represented by a sequence of editor lines.
    // Vertical padding/borders only belong on the first and last line.
    for (const selector of selectors) {
      const full = prefix + ' ' + selector
      out.push(full + '{' + style + '}')
      if (target === 'p' && /(?:^|;)margin(?:-bottom|-block|-block-end)?:/.test(declarations)) {
        out.push(full + ':not(.block-end){margin-bottom:0!important;}')
        out.push(full + '.block-end + .md-gap{line-height:0!important;font-size:0!important;}')
      }
      if (target === 'p' && /(?:^|;)margin(?:-top|-block|-block-start)?:/.test(declarations))
        out.push(full + ':not(.block-start){margin-top:0!important;}')
      if (selector === '.md-code-line' || selector === '.md-quote') {
        const pre = selector === '.md-code-line'
        const afterFirst = pre ? full + ':not(.md-code-first)' : full + ' + .md-quote'
        const beforeLast = pre ? full + ':not(.md-code-last)' : full + ':has(+ .md-quote)'
        out.push(
          afterFirst +
            '{margin-top:0!important;padding-top:0!important;border-top:0!important;border-top-left-radius:0!important;border-top-right-radius:0!important;}'
        )
        out.push(
          beforeLast +
            '{margin-bottom:0!important;padding-bottom:0!important;border-bottom:0!important;border-bottom-left-radius:0!important;border-bottom-right-radius:0!important;}'
        )
      }
    }
  }
  return out.join('\n')
}

export function inlineOverrides(root: HTMLElement, source?: string) {
  for (const { target, declarations } of compileArticleCss(source).rules) {
    const selector = targets[target][1]
    const apply = (element: Element) =>
      element.setAttribute('style', (element.getAttribute('style') || '') + declarations)
    if (selector) root.querySelectorAll(selector).forEach(apply)
    else apply(root)
    if (target === 'h2')
      root.querySelectorAll<HTMLElement>('.layout-wechat-section-zh').forEach((node) => {
        node.style.fontSize = 'inherit'
        node.style.lineHeight = 'inherit'
      })
  }
}
