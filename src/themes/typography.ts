import { alphaColor as rgba, headingInk, luminance, variableDesign, variable } from '@/themes/palette'
export { alphaColor as rgba } from '@/themes/palette'
import { libraryDesigns } from '@/themes/presetLibrary'
import { coverStyle, type CoverStyle } from '@/cover/coverDesign'
import { layouts, sectionStyles, quoteStyles, codeStyles, hasChapterNumber } from '@/editor/blocks'
export { sectionStyles, quoteStyles, codeStyles } from '@/editor/blocks'
export const typefaces = {
  sans: {
    name: '系统黑体',
    css: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif",
  },
  song: {
    name: '宋体',
    css: "'Songti SC', STSong, 'Noto Serif CJK SC', 'Source Han Serif SC', SimSun, serif",
  },
  kai: { name: '楷体', css: "'Kaiti SC', STKaiti, KaiTi, 'Noto Serif CJK SC', serif" },
  hei: { name: '冬青黑体', css: "'Hiragino Sans GB', 'PingFang SC', sans-serif" },
  mono: { name: '等宽字体', css: "'SFMono-Regular', Menlo, Consolas, 'PingFang SC', monospace" },
}
export const emphasisStyles = layouts.strong
export interface ArticleDesign {
  cover?: CoverStyle
  headingColor?: string
  paper?: string
  customCss?: string
  headingVersion?: 2
  id: string
  name: string
  face: keyof typeof typefaces
  fontSize: number
  lineHeight: number
  gap: number
  tracking: number
  text: string
  primary: string
  strong: string
  highlight: string
  quoteColor: string
  headingSize: number
  titleSize: number
  minorSize: number
  titleStyle: keyof typeof layouts.h1
  minorStyle: keyof typeof layouts.h3
  paragraph: keyof typeof layouts.p
  frame: keyof typeof layouts.image
  tableStyle: keyof typeof layouts.table
  section: keyof typeof sectionStyles
  quote: keyof typeof quoteStyles
  emphasis: keyof typeof emphasisStyles
  markStyle: keyof typeof layouts.mark
  inlineCodeStyle: keyof typeof layouts.inlineCode
  code: keyof typeof codeStyles
  radius: number
}

export const reading: ArticleDesign = {
  id: 'reading',
  cover: coverStyle(undefined, 'reading'),
  headingVersion: 2,
  name: '阅读手记',
  face: 'sans',
  fontSize: 16,
  lineHeight: 1.8,
  gap: 12,
  tracking: 0.02,
  text: '#20211f',
  primary: '#29ad80',
  strong: '#157a5c',
  highlight: '#f6ce55',
  quoteColor: '#194f45',
  headingSize: 22,
  titleSize: 28,
  minorSize: 18,
  titleStyle: 'serif',
  minorStyle: 'plain',
  paragraph: 'plain',
  frame: 'plain',
  tableStyle: 'grid',
  section: 'journal',
  quote: 'center',
  emphasis: 'color',
  markStyle: 'soft',
  inlineCodeStyle: 'soft',
  code: 'forest',
  radius: 6,
}
export const builtins: ArticleDesign[] = [
  reading,
  {
    ...reading,
    id: 'column',
    cover: coverStyle(undefined, 'column'),
    name: '绿金专栏',
    titleStyle: 'plain',
    minorStyle: 'bar',
    frame: 'border',
    tableStyle: 'lines',
    section: 'badge',
    text: '#24332f',
    primary: '#1f5f50',
    strong: '#215845',
    highlight: '#e7ba5c',
    quoteColor: '#34574f',
    quote: 'line',
    emphasis: 'tint',
    gap: 14,
  },
  {
    ...reading,
    id: 'tech',
    cover: coverStyle(undefined, 'tech'),
    name: '技术笔记',
    titleStyle: 'plain',
    titleSize: 27,
    minorSize: 17,
    tableStyle: 'stripe',
    primary: '#285ba5',
    text: '#242f42',
    strong: '#2158a5',
    highlight: '#8ec8ff',
    quoteColor: '#344c6d',
    section: 'bar',
    quote: 'soft',
    code: 'midnight',
    tracking: 0,
    headingSize: 21,
    lineHeight: 1.75,
    radius: 8,
  },
  {
    ...reading,
    id: 'minimal',
    cover: coverStyle(undefined, 'minimal'),
    name: '简白纪事',
    titleStyle: 'plain',
    titleSize: 27,
    minorSize: 17,
    tableStyle: 'lines',
    text: '#303336',
    primary: '#1e2628',
    strong: '#2f5253',
    highlight: '#f4cb47',
    quoteColor: '#545e65',
    section: 'plain',
    quote: 'line',
    emphasis: 'bold',
    code: 'light',
    tracking: 0,
    headingSize: 21,
    lineHeight: 1.75,
    gap: 10,
    radius: 3,
  },
  {
    ...reading,
    id: 'ink',
    cover: coverStyle(undefined, 'ink'),
    name: '墨色随笔',
    titleStyle: 'center',
    minorStyle: 'serif',
    frame: 'inset',
    text: '#302c28',
    face: 'song',
    fontSize: 17,
    lineHeight: 1.9,
    gap: 16,
    primary: '#873e32',
    strong: '#953c32',
    highlight: '#eac184',
    quoteColor: '#724538',
    section: 'center',
    quote: 'plain',
    code: 'light',
    radius: 0,
  },
  ...libraryDesigns(reading),
]
const libraryKey = 'workbench-community-article-designs-v1'
const defaultKey = 'workbench-community-default-design-v1'
const oneOf = <T extends Record<string, unknown>>(values: T, key: keyof T, backup: keyof T): keyof T =>
  Object.hasOwn(values, key) ? key : backup
const amount = (value: number, fallback: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(value, max)) : fallback
const color = (value: string, fallback: string) =>
  typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback
// Keep user CSS separate. It must pass the article-only compiler before rendering.
export function normalizeDesign(value?: Partial<ArticleDesign> | null): ArticleDesign {
  const base = builtins.find((t) => t.id === value?.id) ?? reading
  const d = { ...base, ...value }
  return {
    id: typeof d.id === 'string' ? d.id : reading.id,
    cover: coverStyle(d.cover, d.id),
    headingColor: d.headingColor ? color(d.headingColor, base.text) : undefined,
    paper: d.paper ? color(d.paper, '#ffffff') : undefined,
    customCss:
      typeof d.customCss === 'string' && d.customCss.trim() && d.customCss.length <= 96000
        ? d.customCss.trim()
        : undefined,
    name: typeof d.name === 'string' ? d.name.slice(0, 28) : reading.name,
    face: oneOf(typefaces, d.face, 'sans'),
    headingVersion: 2,
    titleSize: amount(d.titleSize, base.titleSize, 18, 42),
    minorSize: amount(d.minorSize, base.minorSize, 14, 28),
    titleStyle: oneOf(layouts.h1, d.titleStyle, base.titleStyle),
    minorStyle: oneOf(layouts.h3, d.minorStyle, base.minorStyle),
    paragraph: oneOf(layouts.p, d.paragraph, base.paragraph),
    frame: oneOf(layouts.image, d.frame, base.frame),
    tableStyle: oneOf(layouts.table, d.tableStyle, base.tableStyle),
    section: oneOf(sectionStyles, d.section, reading.section),
    quote: oneOf(quoteStyles, d.quote, 'center'),
    emphasis: oneOf(emphasisStyles, d.emphasis, 'color'),
    markStyle: oneOf(layouts.mark, d.markStyle, 'soft'),
    inlineCodeStyle: oneOf(layouts.inlineCode, d.inlineCodeStyle, 'soft'),
    code: oneOf(codeStyles, d.code, 'forest'),
    fontSize: amount(d.fontSize, 16, 13, 22),
    lineHeight: amount(d.lineHeight, 1.8, 1.4, 2.4),
    gap: amount(d.gap, 12, 4, 32),
    tracking: amount(d.tracking, 0.02, 0, 0.12),
    headingSize: amount(d.headingSize, 22, 17, 30),
    radius: amount(d.radius, 6, 0, 24),
    text: color(d.text, reading.text),
    primary: color(d.primary, reading.primary),
    strong: color(d.strong, reading.strong),
    highlight: color(d.highlight, reading.highlight),
    quoteColor: color(d.quoteColor, reading.quoteColor),
  }
}
// Only the original built-in snapshots shared the automatic PART heading.
// A deliberate switch back to bilingual headings, or a personal template, stays as saved.
export function restoreHeadings(d?: ArticleDesign) {
  if (!d || d.headingVersion || d.section !== 'numbered') return d
  const preset = builtins.find((t) => t.id === d.id)
  if (!preset || (d.id !== 'reading' && d.id !== 'column')) return d
  return { ...d, section: preset.section, headingVersion: 2 as const }
}
function readTemplates(writing = false): ArticleDesign[] {
  const list: unknown = JSON.parse(localStorage.getItem(libraryKey) ?? '[]')
  const valid = Array.isArray(list)
    ? list.filter((t) => typeof t?.id === 'string' && t.id.startsWith('local-'))
    : []
  if (writing && (!Array.isArray(list) || valid.length !== list.length))
    throw Error('个人模板库无法读取，已保留原有数据。')
  return valid.map(normalizeDesign)
}
export function personalTemplates(): ArticleDesign[] {
  try {
    return readTemplates()
  } catch {
    return []
  }
}

// Leave room for the suffix even when the original title is already 28 characters long.
export function availableThemeName(name: string, copy = true) {
  const names = new Set([...builtins, ...personalTemplates()].map((t) => t.name))
  const stem = copy ? name.replace(/ 副本(?: \d+)?$/, '') : name
  for (let i = 1; ; i++) {
    const suffix = (copy ? ' 副本' : '') + (i > 1 ? ' ' + i : '')
    const candidate =
      stem
        .slice(0, 28 - suffix.length)
        .replace(/[\uD800-\uDBFF]$/, '')
        .trimEnd() + suffix
    if (!names.has(candidate)) return candidate
  }
}
export function saveTemplate(design: ArticleDesign, name: string, asNew: boolean) {
  // A read error must never turn an automatic edit into an overwrite of the whole library.
  const all = readTemplates(true)
  const id = asNew ? 'local-' + crypto.randomUUID() : design.id
  const next = normalizeDesign({ ...design, id, name: name.trim() })
  if (!next.name) throw Error('请给模板起一个名字。')
  if ([...builtins, ...all].some((t) => t.id !== id && t.name === next.name))
    throw Error('已有同名模板，请换一个名字。')
  if (!asNew && !all.some((t) => t.id === id)) throw Error('请选择另存为新模板。')
  // Only a new template moves to the front. Editing must not reorder the list under the pointer.
  const updated = asNew ? [next, ...all] : all.map((t) => (t.id === id ? next : t))
  localStorage.setItem(libraryKey, JSON.stringify(updated))
  return next
}
export function setDefaultDesign(id: string) {
  localStorage.setItem(defaultKey, id)
}
export function defaultDesign(templates = personalTemplates()) {
  try {
    const id = localStorage.getItem(defaultKey)
    return [...builtins, ...templates].find((t) => t.id === id) ?? reading
  } catch {
    return reading
  }
}

// Use explicit chapter numbers where present. Years and decimals are part of the title.
export function badgeNumber(text: string, index: number) {
  const prefix = text.match(/^(\d{1,2})(?:[、．]\s*|\.(?!\d)\s*|\s+[-/·]\s+|(?<=\d\d)\s+)(?=\S)/)
  return { number: (prefix?.[1] ?? String(index)).padStart(2, '0'), skip: prefix?.[0].length ?? 0 }
}
export function chapterText(text: string) {
  const original = text.trim().replace(/^\d{1,2}[.、\s_-]+/, '')
  const m = original.match(/^([A-Z][A-Z0-9 &+._-]{1,30})\s*(?:\/|\||·)\s*(.+)$/)
  return { label: m?.[1].trim() || 'PART', title: m?.[2]?.trim() || original }
}
export function tokenStyles(light: boolean): [string, string][] {
  return [
    [
      '.hljs-keyword, .hljs-selector-tag, .hljs-literal, .hljs-tag, .hljs-meta',
      'color: ' + (light ? '#8848a1' : '#fcc28b') + ';',
    ],
    [
      '.hljs-title, .hljs-section, .hljs-name, .hljs-link, .hljs-built_in, .hljs-selector-class, .hljs-function',
      'color: ' + (light ? '#185bad' : '#97cbff') + ';',
    ],
    [
      '.hljs-attr, .hljs-variable, .hljs-number, .hljs-type, .hljs-bullet, .hljs-attribute, .hljs-symbol',
      'color: ' + (light ? '#aa4c0c' : '#f1d492') + ';',
    ],
    [
      '.hljs-quote, .hljs-code, .hljs-string, .hljs-regexp',
      'color: ' + (light ? '#126446' : '#a6dfb6') + ';',
    ],
    ['.hljs-strong', 'color: ' + (light ? '#ad3266' : '#ffabc8') + ';font-weight:700;'],
    ['.hljs-emphasis', 'color: ' + (light ? '#7748a2' : '#deb7ff') + ';font-style:italic;'],
    ['.hljs-comment', 'color: ' + (light ? '#5c717d' : '#aec7be') + ';font-style:italic;'],
    [
      '.hljs-deletion',
      light ? 'color:#a12532;background-color:#ffe0e4;' : 'color:#ffc6ca;background-color:#602b34;',
    ],
    [
      '.hljs-addition',
      light ? 'color:#0c6333;background-color:#d1f3dc;' : 'color:#aeefc4;background-color:#154f34;',
    ],
  ]
}

export function badgeInk(d: ArticleDesign) {
  const base = luminance(d.primary) + 0.05
  const highlight = luminance(d.highlight) + 0.05
  if (Math.max(highlight / base, base / highlight) >= 4.5) return d.highlight
  // Lighten the highlight when it is close to the chosen background.
  const soft =
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(d.highlight.slice(i, i + 2), 16) * 0.65 + 255 * 0.35)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  if ((luminance(soft) + 0.05) / base >= 4.5) return soft
  return 1.05 / base >= 4.5 ? '#ffffff' : '#101510'
}
// A single source of typography for editable lines and the inline HTML copied to WeChat.
export function articleRules(source: ArticleDesign, variables = false, localHeading = false) {
  const d = variables ? variableDesign(source) : source
  const accent = d.primary,
    rule = rgba(accent, 0.2)
  const chapterSize = d.headingSize
  const gap = d.gap,
    quoteGap = Math.max(10, gap)
  const body =
    `color:${d.text};font-family:${typefaces[d.face].css};font-size:${d.fontSize}px;line-height:${d.lineHeight};letter-spacing:${d.tracking}em;` +
    (d.paper ? `background-color:${d.paper};` : '')
  function head(style: ArticleDesign['section'], chapterSize: number, isSection = false) {
    const center = ['center', 'centerSong', 'label'].includes(style)
    const numbered = style === 'numbered'
    const song = `font-family:${typefaces.song.css};`
    const ink = `font-family:${typefaces.sans.css};font-weight:800;letter-spacing:0;`
    const treatments: Record<ArticleDesign['section'], string> = {
      plain: '',
      center: '',
      badge: '',
      bar: `padding-left:12px;border-left:4px solid ${accent};`,
      numbered: `padding-bottom:10px;border-bottom:1px solid ${rule};`,
      journal: song + `font-weight:600;letter-spacing:.012em;`,
      serif: song + `letter-spacing:.045em;`,
      ink,
      centerSong: song + `font-weight:500;letter-spacing:.07em;`,
      rule: `font-weight:600;letter-spacing:0;border-bottom:1px solid ${rgba(d.text, 0.18)};padding-bottom:.3em;`,
      news: song + `font-weight:500;border-bottom:1px solid ${d.text};padding-bottom:.42em;`,
      strip: ink + `background-color:#23251d;padding:.38em .66em;border-left:5px solid ${d.highlight};`,
      label: `background-color:${accent};padding:.12em .6em;width:fit-content;max-width:100%;margin-inline:auto;`,
      glow: `background-color:${rgba(accent, 0.075)};padding:.38em .8em;border-radius:8px;box-shadow:0 3px 6px ${rgba(accent, 0.13)};`,
      moyu: ink,
      report: ink + `padding-bottom:12px;border-bottom:3px solid ${accent};`,
      watermark: ink + `padding-bottom:14px;border-bottom:1px solid ${rule};`,
      zen: song + 'font-weight:600;letter-spacing:.06em;padding-block:8px;',
      ticket: ink + 'letter-spacing:.045em;padding-bottom:11px;border-bottom:2px solid #1a1a1a;',
      olive: ink + `letter-spacing:.025em;`,
    }
    const headingColor =
      variables && (source.headingColor || (isSection && !localHeading))
        ? variable('headingColor')
        : headingInk(source, variables, style)
    const section =
      `color:${headingColor};font-size:${chapterSize}px;font-weight:700;letter-spacing:.02em;line-height:1.4;text-align:${center ? 'center' : 'left'};` +
      treatments[style]
    const stacked = style === 'watermark'
    const bare = stacked || style === 'moyu' || style === 'olive'
    const width = Math.round(chapterSize * (stacked ? 3.4 : style === 'report' ? 2.24 : 1.8))
    const height = Math.round(chapterSize * (stacked ? 2.1 : bare ? 1.4 : 1.23))
    const size = Math.round(chapterSize * (stacked ? 2.2 : bare ? 1.3 : style === 'ticket' ? 0.7 : 0.83))
    const tileColor = style === 'ticket' && source.primary === '#059669' ? '#047857' : accent
    const tileInk =
      style === 'badge'
        ? variables && badgeInk(source) === source.highlight
          ? d.highlight
          : badgeInk(source)
        : luminance(tileColor === accent ? source.primary : tileColor) < 0.184
          ? '#ffffff'
          : '#101510'
    const lead = hasChapterNumber(style)
      ? {
          stacked,
          height,
          width: width + Math.round(chapterSize * (bare ? 0.34 : 0.54)),
          css:
            `display:block;width:${width}px;height:${height}px;margin-top:${Math.max(0, Math.round((chapterSize * 1.4 - height) / 2))}px;line-height:${height}px;font-size:${size}px;font-weight:800;text-align:${bare ? 'left' : 'center'};` +
            (bare
              ? `font-family:${typefaces.sans.css};letter-spacing:-.055em;color:${stacked ? rgba(accent, 0.19) : accent};` +
                (style === 'olive' ? `border-right:2px solid ${d.highlight};` : '')
              : `background-color:${tileColor};border-radius:${style === 'report' ? 6 : style === 'ticket' ? 0 : 3}px;font-family:${style === 'badge' ? 'Georgia,serif' : typefaces.sans.css};letter-spacing:${style === 'ticket' ? '.08em' : '0'};color:${tileInk};`),
        }
      : null
    return { css: section, lead, numbered, style }
  }
  const title = head(d.titleStyle, d.titleSize),
    chapter = head(d.section, chapterSize, true),
    minor = head(d.minorStyle, d.minorSize)
  const { numbered, lead, css: section } = chapter
  const quoteBase = `color:${d.quoteColor};break-inside:avoid;text-align:${['center', 'zen'].includes(d.quote) ? 'center' : 'left'};`
  const quotes: Record<ArticleDesign['quote'], string> = {
    soft: `padding:12px 16px;background:${rgba(accent, 0.08)};border-radius:7px;`,
    line: `padding:4px 0 4px 14px;border-left:3px solid ${accent};`,
    plain: 'padding:4px 12px;font-style:italic;',
    center: 'padding:0;text-wrap:balance;',
    note: `padding:14px 16px;border-left:4px solid ${accent};background-color:${rgba(accent, 0.07)};border-radius:0 8px 8px 0;`,
    editorial: `padding:17px 19px;background-color:#fff;border:1px solid ${rgba(accent, 0.15)};border-radius:8px;box-shadow:0 4px 15px ${rgba(accent, 0.08)};font-weight:600;`,
    rules: `border-top:1px solid ${rule};border-bottom:1px solid ${rule};padding:18px 4px;font-weight:500;`,
    zen: `font-family:${typefaces.song.css};font-size:1.15em;line-height:2;letter-spacing:.08em;padding:12px 16px;text-wrap:balance;`,
    ticket: `padding:15px 17px;border:1.5px dashed #23251d;box-shadow:3px 3px 0 #23251d;background-color:${rgba(accent, 0.055)};font-weight:600;`,
    memo: `padding:15px 16px;background-color:${rgba(accent, 0.055)};border-left:3px solid ${d.highlight};`,
    muted: 'border-left:4px solid #d1d9e0;padding:0 1em;',
    news: `padding:.6em 1.1em;font-style:italic;border-left:5px solid ${rgba(d.quoteColor, 0.7)};`,
    fine: 'padding:.25em 1em;border-left:1px solid #d7d6d2;',
    glow: `padding:1em 1.25em;border-left:4px solid ${accent};border-radius:6px;box-shadow:0 4px 7px ${rgba(accent, 0.08)};font-style:italic;`,
  }
  const quote = quoteBase + quotes[d.quote]
  const light = d.code === 'light' || d.code === 'paper'
  const background = {
    light: '#f4f6f8',
    paper: '#fbf5ea',
    forest: '#173c35',
    midnight: '#17263c',
    graphite: '#292b32',
  }[d.code]
  const ink = light ? '#273646' : '#dfeee5'
  const size = Math.max(13, d.fontSize - 2)
  const pre = `color:${ink};font-family:${typefaces.mono.css};font-size:${size}px;line-height:${Math.round(size * 1.68)}px;letter-spacing:0;background:${background};white-space:pre-wrap;overflow-wrap:anywhere;tab-size:2;font-weight:400;`
  return {
    body,
    gap,
    quoteGap,
    numbered,
    lead,
    section,
    pre,
    background,
    listSpacing: 'padding-top:1.5px;padding-bottom:1.5px;',
    top: Math.round(gap + chapterSize * 0.8),
    h1: title.css,
    h3: minor.css,
    heads: { h1: title, h2: chapter, h3: minor },
    paragraph: {
      plain: '',
      indent: 'text-indent:2em;',
      lead: `font-size:${d.fontSize + 1}px;color:${d.strong};font-weight:600;letter-spacing:.035em;`,
      center: `font-family:${typefaces.song.css};font-size:${d.fontSize + 2}px;text-align:center;letter-spacing:.04em;color:${d.strong};`,
    }[d.paragraph],
    small: `font-size:${d.fontSize}px;font-weight:700;line-height:1.5;color:${d.text};letter-spacing:.01em;`,
    number: `width:50px;color:${accent};font-family:Georgia, 'Times New Roman', serif;font-size:${chapterSize + 12}px;line-height:1;font-weight:800;letter-spacing:-.03em;`,
    label: `color:${rgba(accent, 0.8)};font-size:11px;line-height:1;font-weight:700;letter-spacing:.18em;`,
    strong:
      d.emphasis === 'label'
        ? `color:${luminance(source.strong) > 0.18 ? '#101510' : '#ffffff'};background-color:${d.strong};font-weight:700;padding:1px 5px;border-radius:4px;text-decoration:none;`
        : `color:${d.emphasis === 'bold' ? d.text : d.strong};font-weight:700;text-decoration:none;border:0;` +
          (d.emphasis === 'tint' ? `background-color:${rgba(d.highlight, 0.35)};border-radius:3px;` : ''),
    mark: {
      soft: `padding:1px 4px;color:${d.text};background-color:${rgba(d.highlight, 0.37)};border-radius:3px;text-decoration:none;`,
      vivid: `padding:1px 3px;color:${luminance(source.highlight) < 0.14 ? '#ffffff' : d.text};background-color:${rgba(d.highlight, 0.86)};border-radius:2px;text-decoration:none;`,
      accent: `padding:1px 4px;color:${d.strong};background-color:${rgba(accent, 0.12)};border-radius:3px;text-decoration:none;`,
      pill: `padding:2px 9px;color:${d.strong};background-color:${rgba(accent, 0.1)};border-radius:20px;font-weight:600;text-decoration:none;`,
      outline: `padding:1px 5px;color:${d.strong};background:transparent;border:1px solid ${rgba(accent, 0.55)};border-radius:4px;text-decoration:none;`,
    }[d.markStyle],
    italic: `color:${rgba(accent, 0.9)};font-style:italic;text-decoration:none;`,
    quoteChinese:
      quote +
      (d.quote === 'center' ? `font:600 1.125em/1.75 ${typefaces.song.css};letter-spacing:.055em;` : ''),
    quoteEnglish:
      quote +
      (d.quote === 'center'
        ? 'font:italic 400 1.25em/1.55 Georgia, "Times New Roman", serif;letter-spacing:0;'
        : ''),
    inlineCode:
      `font-family:${typefaces.mono.css};font-size:.91em;font-weight:500;` +
      {
        soft: `color:${d.strong};background:${rgba(accent, 0.08)};padding:2px 4px;border-radius:4px;`,
        dark: 'color:#f1f6f8;background:#29343f;padding:2px 6px;border-radius:4px;',
        plain: `color:${d.strong};background:transparent;padding:0;border-radius:0;`,
        outline: `color:${d.strong};background:transparent;border:1px solid ${rgba(accent, 0.38)};padding:1px 5px;border-radius:5px;`,
        gray: 'color:#444950;background:#eef0f2;padding:2px 5px;border-radius:4px;',
      }[d.inlineCodeStyle],
    checkbox: `accent-color:${d.primary};width:15px;height:15px;margin:0 3px 0 2px;vertical-align:-1px;`,
    codeTokens: tokenStyles(light),
    caption: `color:${rgba(d.text, 0.68)};font-size:13px;line-height:1.5;text-align:center;margin-top:8px;`,
    image:
      `border-radius:${d.radius}px;max-width:${d.frame === 'inset' ? '76%' : '100%'};height:auto;box-sizing:border-box;` +
      {
        plain: '',
        inset: '',
        border: `border:1px solid ${rgba(accent, 0.26)};`,
        photo: `padding:7px 7px 18px;background:#fff;border:1px solid #e2e7e4;box-shadow:0 3px 10px rgba(25,46,36,.1);`,
      }[d.frame],
    table: `border-collapse:collapse;width:100%;font-size:${Math.max(13, d.fontSize - 2)}px;line-height:1.6;`,
    cell:
      (d.tableStyle === 'grid' ? `border:1px solid ${rule};` : 'border:0;') +
      'padding:8px 10px;vertical-align:top;',
    th:
      `color:${d.strong};font-weight:700;` +
      (d.tableStyle === 'lines'
        ? `border-top:2px solid ${accent};border-bottom:1px solid ${rule};background:transparent;`
        : `background-color:${rgba(accent, 0.07)};`),
    altRow: d.tableStyle === 'stripe' ? `background-color:${rgba(accent, 0.045)};` : '',
    lastRow: d.tableStyle === 'lines' ? `border-bottom:2px solid ${accent};` : '',
    hr: `height:1px;border:0;border-top:1px solid ${rule};`,
  }
}
