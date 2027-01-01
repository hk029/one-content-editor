import { setImageSize } from '@/media/pictureSizing'
import { resolvePalette } from '@/themes/palette'
import { compileArticleCss, inlineOverrides } from '@/themes/articleCss'
import { type BlockKind, forVariant, validVariant } from '@/editor/blocks'
import {
  articleRules,
  badgeNumber,
  chapterText,
  normalizeDesign,
  rgba,
  type ArticleDesign,
} from '@/themes/typography'
export interface WechatStyleOptions {
  design?: ArticleDesign
  fontSize?: number
  lineHeight?: number
  textColor?: string
  primaryColor?: string
  accentColor?: string
  typography?: 'standard' | 'reading'
}

const defaults: Required<Omit<WechatStyleOptions, 'design'>> = {
  fontSize: 16,
  lineHeight: 1.85,
  textColor: '#24332f',
  primaryColor: '#1f5f50',
  accentColor: '#d6a54a',
  typography: 'standard',
}

function setStyle(elements: ArrayLike<Element>, style: string) {
  for (let index = 0; index < elements.length; index += 1) {
    elements[index].setAttribute('style', style)
  }
}

function hexToRgba(hex: string, alpha: number) {
  const matched = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (!matched) return hex
  const [, red, green, blue] = matched
  return `rgba(${Number.parseInt(red, 16)}, ${Number.parseInt(green, 16)}, ${Number.parseInt(blue, 16)}, ${alpha})`
}

function appendListInlineNode(node: Node, target: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    target.appendChild(node.cloneNode())
    return
  }
  if (!(node instanceof HTMLElement)) return
  if (['P', 'DIV'].includes(node.tagName)) {
    Array.from(node.childNodes).forEach((child) => appendListInlineNode(child, target))
    return
  }
  const clone = node.cloneNode(false) as HTMLElement
  Array.from(node.childNodes).forEach((child) => appendListInlineNode(child, clone))
  target.appendChild(clone)
}

function sizedImages(root: HTMLElement) {
  root.querySelectorAll<HTMLImageElement>('img[data-picture-size]').forEach((img) => {
    const width = Number(img.getAttribute('width')),
      height = Number(img.getAttribute('height'))
    if (width > 0 && height > 0 && width <= 16384 && height <= 16384) setImageSize(img, { width, height })
    delete img.dataset.pictureSize
  })
  return root
}

function normalizeInlineContent(root: HTMLElement) {
  root.querySelectorAll('strong, b').forEach((emphasis) => {
    const span = document.createElement('span')
    span.className = ['layout-wechat-emphasis', emphasis.className].filter(Boolean).join(' ')
    if (emphasis.hasAttribute('data-module')) span.dataset.module = emphasis.getAttribute('data-module')!
    while (emphasis.firstChild) span.appendChild(emphasis.firstChild)
    emphasis.replaceWith(span)
  })
  root.querySelectorAll('li').forEach((item) => {
    const nestedLists: HTMLElement[] = []
    const fragment = document.createDocumentFragment()
    Array.from(item.childNodes).forEach((child) => {
      if (child instanceof HTMLElement && ['UL', 'OL'].includes(child.tagName)) nestedLists.push(child)
      else appendListInlineNode(child, fragment)
    })
    item.replaceChildren(fragment, ...nestedLists)
  })
}

function removeLinks(root: HTMLElement) {
  root.querySelectorAll('a').forEach((link) => link.replaceWith(...link.childNodes))
}

function bilingualHeading(heading: HTMLElement, index: number) {
  const { label: english, title: chinese } = chapterText(heading.textContent || '')
  const number = String(index + 1).padStart(2, '0')
  const titleBlock = document.createElement('section')
  titleBlock.className = 'layout-wechat-section-heading'

  const numberNode = document.createElement('span')
  numberNode.className = 'layout-wechat-section-number'
  numberNode.textContent = number
  const englishNode = document.createElement('span')
  englishNode.className = 'layout-wechat-section-en'
  englishNode.textContent = english.toUpperCase()
  const chineseNode = document.createElement('span')
  chineseNode.className = 'layout-wechat-section-zh'
  chineseNode.textContent = chinese
  const titleStack = document.createElement('span')
  titleStack.className = 'layout-wechat-section-title'
  titleStack.append(englishNode, chineseNode)
  titleBlock.append(numberNode, titleStack)
  heading.replaceWith(titleBlock)
}

function styleReadingQuotes(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('blockquote:not(.markdown-callout)').forEach((quote) => {
    const text = quote.textContent ?? ''
    const latin = /[a-z]/i.test(text) && !/\p{Script=Han}/u.test(text)
    const face = latin
      ? 'font: italic 400 1.25em/1.55 Georgia, "Times New Roman", serif; letter-spacing: 0;'
      : 'font: normal 600 1.125em/1.75 "Songti SC", STSong, "Noto Serif CJK SC", "Source Han Serif SC", SimSun, serif; letter-spacing: 0.055em;'
    quote.style.cssText =
      'margin: 18px 0; padding: 0; background: none; border: 0; color: #194f45; text-align: center; break-inside: avoid; ' +
      face
    quote.querySelectorAll(':scope > p').forEach((paragraph, index) => {
      paragraph.setAttribute(
        'style',
        'margin: ' + (index ? '10px 0 0' : '0') + '; text-align: center; text-wrap: balance;'
      )
    })
  })
}

// Template-free callers (including the existing card presets) keep the legacy
// adapter. The writer and rich clipboard share these design rules.
function applyArticleDesign(root: HTMLElement, d: ArticleDesign) {
  const r = articleRules(d)
  const apply = (selector: string, style: string) => setStyle(root.querySelectorAll(selector), style)
  root.setAttribute('style', 'max-width:100%;margin:0 auto;padding:8px 0;overflow-wrap:anywhere;' + r.body)
  const rulesFor = (element: Element, kind: BlockKind) => {
    const value = element.getAttribute('data-module')
    return validVariant(kind, value) ? articleRules(forVariant(d, kind, value)) : r
  }
  root.querySelectorAll('p').forEach((p) => {
    p.setAttribute(
      'style',
      `margin:0 0 ${r.gap}px;` + (p.parentNode === root ? rulesFor(p, 'p').paragraph : '')
    )
  })
  for (const level of ['h1', 'h2', 'h3'] as const) {
    root.querySelectorAll<HTMLElement>(level).forEach((h, i) => {
      const plan = rulesFor(h, level).heads[level]
      if (plan.numbered) return bilingualHeading(h, i)
      h.setAttribute(
        'style',
        plan.css +
          `margin:${level === 'h3' ? r.gap + 10 : r.top}px ${plan.style === 'label' ? 'auto' : '0'} ${r.gap}px;`
      )
      const lead = plan.lead
      if (!lead) return
      if (!lead.stacked)
        h.setAttribute('style', h.getAttribute('style') + 'display:table;table-layout:fixed;width:100%;')
      const aside = document.createElement('span')
      aside.setAttribute('style', `display:table-cell;width:${lead.width}px;vertical-align:top;`)
      const mark = document.createElement('span')
      mark.setAttribute('style', lead.css)
      {
        const text = h.firstChild
        const { number, skip } = badgeNumber(
          text?.nodeType === Node.TEXT_NODE ? text.textContent || '' : '',
          i + 1
        )
        if (skip && text) text.textContent = text.textContent!.slice(skip)
        mark.textContent = number
        mark.setAttribute('leaf', '')
      }
      if (lead.stacked) {
        h.prepend(mark)
        return
      }
      const words = document.createElement('span')
      words.setAttribute('style', 'display:table-cell;vertical-align:top;white-space:normal;')
      words.append(...Array.from(h.childNodes))
      aside.append(mark)
      h.append(aside, words)
    })
  }
  const bilingual = d.section === 'numbered' ? r : articleRules({ ...d, section: 'numbered' })
  apply(
    '.layout-wechat-section-heading',
    bilingual.section + `display:table;width:100%;table-layout:fixed;margin:${r.top}px 0 ${r.gap}px;`
  )
  apply('.layout-wechat-section-number', r.number + 'display:table-cell;vertical-align:bottom;')
  apply('.layout-wechat-section-title', 'display:table-cell;vertical-align:bottom;white-space:normal;')
  apply('.layout-wechat-section-en', r.label + 'display:block;margin:0 0 6px;')
  apply('.layout-wechat-section-zh', `display:block;font-size:${d.headingSize}px;line-height:1.4;`)
  apply('h4, h5, h6', r.small + `margin:${r.gap + 6}px 0 ${r.gap}px;`)
  const first = root.firstElementChild as HTMLElement | null
  if (first?.matches('h1,h2,h3,h4,h5,h6,.layout-wechat-section-heading')) first.style.marginTop = '0'
  for (const [kind, selector] of [
    ['strong', '.layout-wechat-emphasis'],
    ['mark', 'mark'],
    ['inlineCode', 'kbd,code'],
  ] as const) {
    root.querySelectorAll(selector).forEach((el) => el.setAttribute('style', rulesFor(el, kind)[kind]))
  }
  apply('em,i', r.italic)
  apply('s,del', 'text-decoration:line-through;color:#738278;')
  apply('ins', 'text-decoration:underline;text-underline-offset:3px;')
  apply('sub,sup', 'font-size:.76em;line-height:0;')
  apply('abbr', 'text-decoration:underline dotted;text-underline-offset:3px;')

  apply('pre code', 'font:inherit;color:inherit;padding:0;background:transparent;white-space:inherit;')
  root.querySelectorAll('pre').forEach((pre) => {
    const r = rulesFor(pre, 'code')
    pre.setAttribute('style', r.pre + `margin:${r.gap}px 0;padding:14px 17px;border-radius:8px;`)
    for (const [selector, style] of r.codeTokens) setStyle(pre.querySelectorAll(selector), style)
  })
  apply('ul,ol', `margin:0 0 ${r.gap}px;padding-left:1.45em;`)
  apply('li', r.listSpacing + 'margin:0;')
  apply('li ul,li ol', 'margin:1.5px 0 -1.5px;padding-left:1.45em;')
  apply('li.task-list-item', r.listSpacing + 'list-style:none;margin:0 0 0 -1.45em;')
  apply('li.task-list-item input[type="checkbox"]', r.checkbox)
  apply('hr', r.hr + `margin:${r.gap + 12}px 0;`)
  apply('table', r.table + `margin:${r.gap}px 0;`)
  root.querySelectorAll<HTMLElement>('th,td').forEach((cell) => {
    const r = rulesFor(cell.closest('table') || cell, 'table')
    const align = cell.style.textAlign
    cell.setAttribute(
      'style',
      r.cell +
        (cell.tagName === 'TH' ? r.th : '') +
        (cell.matches('tbody tr:nth-child(even) td') ? r.altRow : '') +
        (cell.matches('tbody tr:last-child td') ? r.lastRow : '') +
        'text-align:' +
        (['left', 'center', 'right'].includes(align) ? align : 'left') +
        ';'
    )
  })
  apply('figure', `margin:${r.gap}px auto;text-align:center;`)
  root
    .querySelectorAll('img')
    .forEach((img) =>
      img.setAttribute(
        'style',
        rulesFor(img.closest('figure') || img, 'image').image + 'display:block;width:auto;margin:0 auto;'
      )
    )
  apply('figcaption', r.caption)
  apply('dl', `margin:${r.gap}px 0;`)
  apply('dt', `color:${d.strong};font-weight:600;`)
  apply('dd', 'margin:0 0 0 1.4em;')
  apply(
    '.footnotes',
    `margin-top:20px;padding-top:12px;border-top:1px solid ${rgba(d.primary, 0.2)};font-size:13px;color:${rgba(d.text, 0.74)};`
  )
  root.querySelectorAll<HTMLElement>('blockquote').forEach((q) => {
    const r = rulesFor(q, 'quote')
    const text = q.textContent || ''
    const en = /[a-z]/i.test(text) && !/\p{Script=Han}/u.test(text)
    const callout = q.classList.contains('markdown-callout')
    const face = callout
      ? `color:${d.quoteColor};padding:10px 15px;border-radius:6px;background:${rgba(d.primary, 0.08)};`
      : en
        ? r.quoteEnglish
        : r.quoteChinese
    q.setAttribute('style', face + `margin:${r.quoteGap}px 0;`)
    q.querySelectorAll(':scope > p').forEach((p, i) =>
      p.setAttribute('style', 'margin:' + (i ? '10px 0 0' : '0') + ';')
    )
  })
  apply(
    '.markdown-callout-label',
    `font-size:12px;display:block;letter-spacing:.06em;color:${d.strong};font-weight:700;`
  )
}

function buildWechatContent(renderedHtml: string, options: WechatStyleOptions = {}) {
  const style = { ...defaults, ...options }
  const root = document.createElement('section')
  root.className = 'wechat-article'
  root.innerHTML = renderedHtml
  root
    .querySelectorAll('script, style, .frontmatter, .metadata-container, .copy-code-button, pre button')
    .forEach((element) => element.remove())
  if (
    compileArticleCss(
      options.design ? resolvePalette(options.design.customCss, normalizeDesign(options.design)) : undefined
    ).rules.some((rule) => rule.target === 'a')
  ) {
    root.querySelectorAll('a').forEach((a) => {
      const span = document.createElement('span')
      span.className = 'article-link'
      span.append(...a.childNodes)
      a.replaceWith(span)
    })
  } else removeLinks(root)
  normalizeInlineContent(root)
  if (!options.design) root.querySelectorAll('h2').forEach(bilingualHeading)
  if (options.design) {
    const design = normalizeDesign(options.design)
    applyArticleDesign(root, design)
    inlineOverrides(root, resolvePalette(design.customCss, design))
    root.querySelectorAll('[data-module]').forEach((node) => node.removeAttribute('data-module'))
    return sizedImages(root)
  }

  root.setAttribute(
    'style',
    `max-width: 100%; margin: 0 auto; padding: 8px 0; color: ${style.textColor}; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: ${style.fontSize}px; line-height: ${style.lineHeight}; letter-spacing: 0.02em;`
  )
  setStyle(
    root.querySelectorAll('h1'),
    `margin: 36px 0 20px; color: ${style.primaryColor}; font-size: 28px; line-height: 1.35; font-weight: 700; letter-spacing: 0.01em;`
  )
  setStyle(
    root.querySelectorAll('.layout-wechat-section-heading'),
    `display: table; width: 100%; margin: 42px 0 18px; padding: 0 0 12px; color: ${style.primaryColor}; border: 0; border-bottom: 1px solid ${hexToRgba(style.primaryColor, 0.2)}; line-height: 1.2; font-weight: 700; table-layout: fixed;`
  )
  setStyle(
    root.querySelectorAll('.layout-wechat-section-number'),
    `display: table-cell; width: 50px; margin: 0; padding: 0; color: ${style.primaryColor}; font-family: Georgia, Times New Roman, serif; font-size: 34px; line-height: 1; font-weight: 800; letter-spacing: -0.03em; vertical-align: bottom;`
  )
  setStyle(
    root.querySelectorAll('.layout-wechat-section-title'),
    'display: table-cell; margin: 0; padding: 0; white-space: normal; vertical-align: bottom;'
  )
  setStyle(
    root.querySelectorAll('.layout-wechat-section-en'),
    `display: block; margin: 0 0 6px; color: ${hexToRgba(style.primaryColor, 0.72)}; font-size: 11px; line-height: 1; font-weight: 700; letter-spacing: 0.18em;`
  )
  setStyle(
    root.querySelectorAll('.layout-wechat-section-zh'),
    `display: block; margin: 0; color: ${style.primaryColor}; font-size: 22px; line-height: 1.4; font-weight: 700; letter-spacing: 0.02em;`
  )
  setStyle(
    root.querySelectorAll('h3'),
    `margin: 26px 0 12px; color: ${style.primaryColor}; font-size: 18px; line-height: 1.5; font-weight: 700;`
  )
  setStyle(
    root.querySelectorAll('h4, h5, h6'),
    `margin: 22px 0 10px; color: ${style.textColor}; font-size: 16px; line-height: 1.5; font-weight: 700;`
  )
  setStyle(root.querySelectorAll('p'), 'margin: 0 0 18px;')
  setStyle(
    root.querySelectorAll('.layout-wechat-emphasis'),
    style.typography === 'reading'
      ? 'color: #157a5c; font-weight: 700; text-decoration: none;'
      : `color: ${style.primaryColor}; border-bottom: 2px solid ${style.accentColor}; font-weight: 700;`
  )
  setStyle(
    root.querySelectorAll('em, i'),
    `color: ${hexToRgba(style.primaryColor, 0.82)}; text-decoration: none;`
  )
  setStyle(
    root.querySelectorAll('mark'),
    `padding: 1px 4px; color: ${style.textColor}; background: ${hexToRgba(style.accentColor, 0.18)}; border-radius: 3px;`
  )
  setStyle(
    root.querySelectorAll('ins'),
    `text-decoration-color: ${style.accentColor}; text-decoration-thickness: 2px; text-underline-offset: 3px;`
  )
  setStyle(root.querySelectorAll('sub, sup'), 'font-size: 0.72em; line-height: 0;')
  setStyle(root.querySelectorAll('abbr'), 'text-decoration: underline dotted; text-underline-offset: 3px;')
  setStyle(
    root.querySelectorAll('blockquote'),
    `margin: 24px 0; padding: 16px 18px; color: ${style.textColor}; background: ${hexToRgba(style.primaryColor, 0.07)}; border: 1px solid ${hexToRgba(style.primaryColor, 0.18)}; border-left: 4px solid ${style.primaryColor}; border-radius: 8px; line-height: 1.8;`
  )
  setStyle(root.querySelectorAll('blockquote p'), 'margin: 0;')
  if (style.typography === 'reading') {
    styleReadingQuotes(root)
    // Balance stand-alone highlights without reflowing ordinary paragraphs with an emphasized phrase.
    root.querySelectorAll('p > .layout-wechat-emphasis:only-child').forEach((span) => {
      const paragraph = span.parentElement
      if (paragraph && paragraph.textContent?.trim() === span.textContent?.trim()) {
        paragraph.style.setProperty('text-wrap', 'balance')
      }
    })
  }
  setStyle(root.querySelectorAll('ul, ol'), 'margin: 0 0 18px; padding-left: 1.5em;')
  setStyle(root.querySelectorAll('li'), 'margin: 7px 0;')
  setStyle(
    root.querySelectorAll('hr'),
    `height: 1px; margin: 30px 0; border: 0; border-top: 1px solid ${hexToRgba(style.primaryColor, 0.2)};`
  )
  setStyle(
    root.querySelectorAll('code'),
    `padding: 0; color: ${style.primaryColor}; border: 0; border-radius: 0; font-family: SFMono-Regular, Consolas, monospace; font-size: 1em; font-weight: 700;`
  )
  setStyle(
    root.querySelectorAll('pre'),
    'margin: 22px 0; padding: 18px 20px; overflow-x: auto; color: #dfeee5; background: #173c35; border: 0; border-radius: 8px; line-height: 1.7;'
  )
  setStyle(
    root.querySelectorAll('pre code'),
    'padding: 0; color: #dfeee5; border: 0; font-size: 13px; font-weight: 400;'
  )
  setStyle(root.querySelectorAll('.hljs-keyword, .hljs-selector-tag, .hljs-literal'), 'color: #f0a86b;')
  setStyle(root.querySelectorAll('.hljs-string, .hljs-attr'), 'color: #9fcf9f;')
  setStyle(root.querySelectorAll('.hljs-number, .hljs-symbol'), 'color: #d8bd79;')
  setStyle(root.querySelectorAll('.hljs-title, .hljs-function'), 'color: #89b9e5;')
  setStyle(root.querySelectorAll('.hljs-comment'), 'color: #b0c7be; font-style: italic;')
  setStyle(
    root.querySelectorAll('.hljs-section, .hljs-name, .hljs-link, .hljs-built_in, .hljs-selector-class'),
    'color: #97cbff;'
  )
  setStyle(
    root.querySelectorAll('.hljs-bullet, .hljs-meta, .hljs-tag, .hljs-attribute, .hljs-variable, .hljs-type'),
    'color: #f8bf83;'
  )
  setStyle(root.querySelectorAll('.hljs-quote, .hljs-code, .hljs-regexp'), 'color: #a6dfb6;')
  setStyle(root.querySelectorAll('.hljs-strong'), 'color: #ffabc8; font-weight: bold;')
  setStyle(root.querySelectorAll('.hljs-emphasis'), 'color: #deb7ff; font-style: italic;')
  setStyle(root.querySelectorAll('.hljs-deletion'), 'color: #ffc6ca; background-color: #602b34;')
  setStyle(root.querySelectorAll('.hljs-addition'), 'color: #aeefc4; background-color: #154f34;')
  setStyle(
    root.querySelectorAll('table'),
    'width: 100%; margin: 22px 0; border-collapse: collapse; font-size: 14px;'
  )
  setStyle(
    root.querySelectorAll('th'),
    `padding: 9px 10px; color: ${style.primaryColor}; border: 1px solid ${hexToRgba(style.primaryColor, 0.2)}; text-align: left; font-weight: 700;`
  )
  setStyle(
    root.querySelectorAll('td'),
    `padding: 9px 10px; border: 1px solid ${hexToRgba(style.primaryColor, 0.2)}; vertical-align: top;`
  )
  setStyle(
    root.querySelectorAll('img'),
    'display: block; width: auto; max-width: 100%; height: auto; margin: 22px auto; border-radius: 6px;'
  )
  setStyle(root.querySelectorAll('figure'), 'margin: 22px 0; text-align: center;')
  setStyle(
    root.querySelectorAll('figure img'),
    'display: block; width: auto; max-width: 100%; height: auto; margin: 0 auto; border-radius: 6px;'
  )
  setStyle(
    root.querySelectorAll('figcaption'),
    `margin-top: 8px; color: ${hexToRgba(style.textColor, 0.68)}; font-size: 13px; line-height: 1.5;`
  )
  setStyle(root.querySelectorAll('dl'), 'margin: 18px 0;')
  setStyle(root.querySelectorAll('dt'), `margin-top: 10px; color: ${style.primaryColor}; font-weight: 700;`)
  setStyle(root.querySelectorAll('dd'), `margin: 4px 0 10px 20px; color: ${hexToRgba(style.textColor, 0.8)};`)
  setStyle(
    root.querySelectorAll('.footnotes'),
    `margin-top: 28px; padding-top: 12px; color: ${hexToRgba(style.textColor, 0.68)}; border-top: 1px solid ${hexToRgba(style.primaryColor, 0.2)}; font-size: 13px;`
  )
  setStyle(
    root.querySelectorAll('.markdown-callout-label'),
    `display: block; margin-bottom: 6px; color: ${style.primaryColor}; font-size: 12px; letter-spacing: 0.12em;`
  )
  setStyle(
    root.querySelectorAll('kbd'),
    `padding: 1px 5px; border: 1px solid ${hexToRgba(style.primaryColor, 0.32)}; border-bottom-width: 2px; border-radius: 4px; font-family: SFMono-Regular, Consolas, monospace; font-size: 0.82em;`
  )
  return sizedImages(root)
}

export function createWechatContent(renderedHtml: string, options: WechatStyleOptions = {}) {
  const root = buildWechatContent(renderedHtml, options)
  return { html: root.innerHTML, text: root.textContent ?? '' }
}

export function createWechatArticle(renderedHtml: string, options: WechatStyleOptions = {}) {
  const root = buildWechatContent(renderedHtml, options)
  return { html: root.outerHTML, text: root.textContent ?? '' }
}

export async function copyWechatArticle(
  renderedHtml: string | Promise<string>,
  options: WechatStyleOptions = {}
) {
  // Start the clipboard request inside the click. Reading local images first
  // can consume the browser's transient user activation, especially in Safari.
  const article = Promise.resolve(renderedHtml).then((html) => createWechatArticle(html, options))
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': article.then(({ html }) => new Blob([html], { type: 'text/html' })),
        'text/plain': article.then(({ text }) => new Blob([text], { type: 'text/plain' })),
      }),
    ])
    return 'html'
  }
  // The plain-text API cannot transfer inline styles. Tell the caller which
  // format was actually written instead of reporting a successful rich copy.
  const { text } = await article
  if (!navigator.clipboard?.writeText) throw new Error('浏览器无法访问剪贴板，请在本机地址或 HTTPS 下打开。')
  await navigator.clipboard.writeText(text)
  return 'text'
}
