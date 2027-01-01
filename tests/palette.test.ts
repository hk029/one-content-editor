// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import {
  builtins,
  normalizeDesign,
  reading,
  personalTemplates,
  saveTemplate,
  articleRules,
} from '@/themes/typography'
import {
  colorRoles,
  contrast,
  hexColor,
  paletteValue,
  pickColor,
  resetColors,
  roles,
  resolvePalette,
  type ColorRole,
} from '@/themes/palette'
import {
  baseArticleCss,
  editArticleCss,
  editableCss,
  exportArticleCss,
  importArticleCss,
} from '@/themes/articleCssFile'
import { writingTheme } from '@/editor/writingTheme'
import { createWechatArticle } from '@/wechat/wechat'

const shades: Record<ColorRole, string> = {
  primary: '#6463ae',
  headingColor: '#803a35',
  text: '#132f41',
  strong: '#186753',
  quoteColor: '#094790',
  highlight: '#ffdb82',
  paper: '#f8efe0',
}
const sample =
  '<h1>近岸</h1><h2>灯塔</h2><h3>坐标</h3><p>早上<strong>六点</strong>，船在<mark>入港</mark>。</p><blockquote><p>请稍等。</p></blockquote>'
afterEach(() => localStorage.clear())
describe('article palettes', () => {
  it.each(builtins)('links the editable CSS, article preview and WeChat for $name', (preset) => {
    const initial = normalizeDesign(preset)
    let draft = initial
    let source = editableCss(initial)
    for (const role of colorRoles) {
      const name = roles[role][1]
      const old = name + ': ' + paletteValue(initial, role, true) + ';'
      expect(source).toContain(old)
      source = source.replace(old, name + ': ' + shades[role] + ';')
      draft = normalizeDesign({ ...draft, ...pickColor(draft, role, shades[role]) })
    }
    const result = editArticleCss(initial, source)
    expect(result.error).toBeUndefined()
    expect(result.skipped).toEqual([])
    expect(result.design).toEqual(draft)
    expect(result.design.customCss).toBeUndefined()
    expect(importArticleCss(initial, exportArticleCss(draft)).design).toEqual(draft)
    expect(normalizeDesign({ ...draft, ...resetColors(draft, initial) })).toEqual(initial)
    const writer = writingTheme(draft)
    expect(writer).toContain('var(--article-heading)')
    expect(writer).toContain('var(--article-highlight)')
    const concrete = resolvePalette(writer, draft)
    const inline = createWechatArticle(sample, { design: draft }).html
    expect(inline).not.toMatch(/--article-|color-mix\(|var\(/)
    const style = articleRules(draft)
    for (const css of [style.section, style.strong, style.mark, style.quoteChinese]) {
      expect(concrete).toContain(css)
      expect(inline).toContain(css)
    }
    const el = document.createElement('div')
    el.innerHTML = inline
    for (const h of el.querySelectorAll<HTMLElement>('h1,h2,h3')) {
      expect(h.style.color).toBe('rgb(128, 58, 53)')
    }
    expect(el.querySelector<HTMLElement>('.wechat-article')!.style.backgroundColor).toBe('rgb(248, 239, 224)')
  })
  it('only restores a single token and keeps fonts, spacing, cover and extra rules', () => {
    const initial = normalizeDesign({
      ...reading,
      gap: 19,
      fontSize: 18,
      customCss: 'p {text-align:justify}',
    })
    const next = { ...initial, ...shades }
    const after = { ...next, ...resetColors(next, reading, 'headingColor') }
    expect(paletteValue(after, 'headingColor')).toBe(shades.text)
    expect(after.primary).toBe(shades.primary)
    expect(normalizeDesign({ ...next, ...resetColors(next, reading) })).toEqual(initial)
    const saved = saveTemplate(next, '个人配色', true)
    expect(personalTemplates()).toEqual([saved])
    expect({ ...saved, ...resetColors(saved, reading) }).toEqual({
      ...initial,
      id: saved.id,
      name: saved.name,
    })
    expect(reading.text).toBe('#20211f')
  })
  it('retains token expressions after a direct property edit and a second palette change', () => {
    const source = editableCss(reading)
    const edited = source
      .replace(/(\.markdown-body h1 \{[^}]*?color:) [^;]*/, '$1 var(--article-primary)')
      .replace('--article-primary: #29ad80', '--article-primary: #abc')
    const result = editArticleCss(reading, edited)
    expect(result.error).toBeUndefined()
    expect(result.design.primary).toBe('#aabbcc')
    expect(result.design.customCss).toBe('.markdown-body h1 {\n  color: var(--article-primary);\n}')
    const updated = { ...result.design, primary: '#852a45' }
    expect(writingTheme(updated)).toContain('color:#852a45!important')
    const el = document.createElement('div')
    el.innerHTML = createWechatArticle(sample, { design: updated }).html
    expect(el.querySelector('h1')!.style.color).toBe('rgb(133, 42, 69)')
    expect(importArticleCss(reading, exportArticleCss(updated)).design).toEqual(updated)
  })
  it('imports root colors without freezing the token into custom CSS or modifying the cover', () => {
    const out = importArticleCss(
      reading,
      '/*:root{ --article-text:#ff0 }*/ :root { --article-primary:#A45; --article-paper: #FEF7ED; } p{color:var(--article-primary)}'
    )
    expect(out.error).toBeUndefined()
    expect(out.design).toMatchObject({
      primary: '#aa4455',
      paper: '#fef7ed',
      text: reading.text,
      cover: reading.cover,
      customCss: 'p{color:var(--article-primary)}',
    })
    expect(
      importArticleCss(reading, ':root {--article-primary:#f00;} .markdown-body {--article-primary:#29ad80}')
        .design.primary
    ).toBe(reading.primary)
    const neither = editArticleCss(reading, 'p { --article-text:#123; color:blue }')
    expect(neither.design.text).toBe(reading.text)
    expect(neither.skipped).toContain('--article-text')
    expect(baseArticleCss(out.design)).toContain('--article-primary: #aa4455;')
  })
  it('keeps pre-palette V1 exports editable without locking in the old colors', () => {
    const header = exportArticleCss(reading).split('\n', 1)[0]
    const legacy = header + '\n' + baseArticleCss(reading, false) + '\n\n/* 自定义 CSS */\n'
    const result = importArticleCss(builtins[1], legacy)
    expect(result.error).toBeUndefined()
    expect(result.design.customCss).toBeUndefined()
    expect(result.design.cover).toEqual(builtins[1].cover)
    const edited = importArticleCss(reading, legacy.replace('font-size: 22px', 'font-size: 26px'))
    expect(edited.design.customCss).toBe('.markdown-body h2 {\n  font-size: 26px;\n}')
  })
  it('rejects bad color values, accepts shorthand and warns on low contrast', () => {
    for (const c of ['#12345', '#zz11aa', 'url(bad)', 'var(--invalid)', 'red', ';']) {
      expect(pickColor(reading, 'primary', c)).toEqual({})
      const out = editArticleCss(reading, ':root{--article-primary:' + c + '}')
      expect(out.error).toBeTruthy()
      expect(out.design).toBe(reading)
    }
    expect(hexColor(' F0D ')).toBe('#ff00dd')
    expect(contrast('#000000', '#ffffff')).toBe(21)
    expect(contrast('#ffffcc', '#ffffff')).toBeLessThan(4.5)
  })
})
