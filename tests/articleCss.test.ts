// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  articleRules,
  builtins,
  normalizeDesign,
  reading,
  personalTemplates,
  saveTemplate,
} from '@/themes/typography'
import { writingTheme } from '@/editor/writingTheme'
import { createWechatArticle } from '@/wechat/wechat'
import { compileArticleCss, cssLimit } from '@/themes/articleCss'
import {
  baseArticleCss,
  editArticleCss,
  editableCss,
  exportArticleCss,
  importArticleCss,
} from '@/themes/articleCssFile'
import { collectionOf, collections, presetNote } from '@/themes/presetLibrary'
import { sampleExcerpt } from '@/themes/DesignPicker'

describe('theme collections', () => {
  it('ships six different presets grouped by look, each with a description', () => {
    const grouped = Object.keys(collections).map((k) => builtins.filter((p) => collectionOf(p.id) === k))
    expect(grouped.map((list) => list.length)).toEqual([2, 2, 1, 1])
    expect(new Set(grouped.flat().map((p) => p.id))).toEqual(
      new Set(['reading', 'column', 'tech', 'minimal', 'ink', 'sunrise'])
    )
    expect(builtins.every((p) => presetNote(p.id).length > 0)).toBe(true)
    expect(new Set(builtins.map((p) => articleRules(p).section)).size).toBe(6)
    expect(new Set(builtins.map((p) => articleRules(p).quoteChinese)).size).toBe(6)
  })
  it('stops at a sentence boundary or keeps the whole percentage', () => {
    const first = '今年二月，我想先找个稳妥的去处。'
    const long = sampleExcerpt(first + '我把能查到的利率记在纸上。'.repeat(4))
    expect(long).toContain('<p>' + first + '我把能查到的利率记在纸上。我把能查到的利率记在纸上。</p>')
    const rate = sampleExcerpt('一'.repeat(49) + '1.25%以后再考虑')
    expect(rate).toContain('1.25%…')
  })
  it('previews text only and never inserts user HTML or fetches an image for the gallery', () => {
    const html = sampleExcerpt('## 标题 <img src=x>\n\n正文 **内容**\n\n> 引用\n\n![test](x.png)')
    expect(html).not.toContain('<img')
    expect(html).toContain('正文 内容')
    expect(html).toContain('引用')
  })
  it('numbers only the selected layouts, once, without hiding the English text', () => {
    for (const section of ['moyu', 'report', 'watermark', 'zen', 'ticket', 'olive'] as const) {
      const design = { ...reading, section }
      const div = document.createElement('div')
      div.innerHTML = createWechatArticle('<h2>08、BEGINNING / 我的起点</h2>', { design }).html
      expect(div.querySelector('h2')?.textContent).toContain('BEGINNING / 我的起点')
      expect(div.querySelector('h2')?.textContent?.match(/08/g)).toHaveLength(1)
      expect(div.querySelector('h2 [leaf]')?.textContent).toBe(design.section === 'zen' ? undefined : '08')
    }
  })
})
describe('CSS for articles', () => {
  it.each(builtins)('round trips $name without pasted text, assets or cover settings', (theme) => {
    const design = normalizeDesign({ ...theme, customCss: 'h2 { color: #213546; }' })
    const file = exportArticleCss(design)
    expect(file).toContain('#write h2, .markdown-body h2')
    expect(file.includes('h2::before')).toBe(Boolean(articleRules(design).lead))
    expect(file).not.toContain('"cover"')
    const restored = importArticleCss(reading, file)
    expect(restored.error).toBeUndefined()
    expect(restored.design).toEqual({ ...design, cover: reading.cover })
    const result = compileArticleCss(baseArticleCss(design))
    expect(result.error).toBeUndefined()
    expect(result.skipped).toEqual([])
  })
  it('only freezes edited declarations from the CSS file and preserves other controls', () => {
    const edited = exportArticleCss(reading).replace('font-size: 22px', 'font-size: 26px')
    const restored = importArticleCss(reading, edited)
    expect(restored.error).toBeUndefined()
    expect(restored.design.customCss).toBe('.markdown-body h2 {\n  font-size: 26px;\n}')
    const next = editArticleCss(
      reading,
      editableCss(reading).replace('--article-text: #20211f', '--article-text: #123456')
    )
    expect(next.design.text).toBe('#123456')
    expect(next.design.customCss).toBeUndefined()
  })
  it('can drop an original property, edit an override and keep the exported scope local', () => {
    const typed = 'h2, strong { color: #3b6c58; }'
    const f = exportArticleCss({ ...reading, customCss: typed })
    expect(f).toContain(':is(#write, .markdown-body) h2, :is(#write, .markdown-body) strong')
    expect(importArticleCss(reading, f).design.customCss).toBe(typed)
    const edited = editArticleCss(reading, editableCss(reading).replace('  letter-spacing: 0.02em;', ''))
    expect(edited.design.customCss).toContain('letter-spacing: unset')
  })
  it('uses the same mapped properties for editor, WeChat and stored personal templates', () => {
    const file =
      ':root{--c:#763ab2;} #write h2, .markdown-body h1 {color:var(--c);font-size:25px} blockquote {border-left:3px solid #123456} strong{color:red} pre{background:#123456} td{padding:12px} img{border-radius:13px} a{color:green}'
    const { design, error } = importArticleCss(reading, file)
    expect(error).toBeUndefined()
    const css = writingTheme(design)
    expect(css).toContain('.md-h2{color:#763ab2!important;font-size:25px!important;')
    expect(css).toContain('border-radius:13px!important')
    expect(css).not.toContain('var(--c)')
    const html = createWechatArticle(
      '<h1>标题</h1><h2>章节</h2><p><strong>重点</strong><a href="/x">链接</a></p><blockquote>引用</blockquote><pre>diff</pre><table><tr><td>单元格</td></tr></table><img>',
      { design }
    ).html
    const div = document.createElement('div')
    div.innerHTML = html
    const style = (key: string) => div.querySelector<HTMLElement>(key)!.style
    expect(style('h2').fontSize).toBe('25px')
    expect(style('h1').color).toBe('rgb(118, 58, 178)')
    expect(style('blockquote').borderLeftWidth).toBe('3px')
    expect(style('.layout-wechat-emphasis').color).toBe('red')
    expect(style('pre').backgroundColor).toBe('rgb(18, 52, 86)')
    expect(style('td').padding).toBe('12px')
    expect(style('img').borderRadius).toBe('13px')
    expect(style('.article-link').color).toBe('green')
    expect(html).not.toContain('href=')
    expect(html).not.toContain('<style')
    saveTemplate(design, 'CSS 测试版', true)
    expect(personalTemplates()[0].customCss).toBe(file)
    localStorage.clear()
  })
  it('imports the usable part of a third-party theme without its fonts, controls or print styles', () => {
    const file =
      '@import url(https://example.org/font.css); @font-face{font-family: Test;src:url(x.woff)} #write {max-width:960px;color:#543210} #write h2{ font-size:24px;background:url(pic.png) } .toolbar { color:red } @media print {h2 {color:blue}}'
    const edit = importArticleCss(reading, file)
    expect(edit.error).toBeUndefined()
    expect(edit.skipped).toContain('@import')
    expect(edit.design.customCss).toContain('font-size: 24px')
    // CSSOM can serialize the same color as hex or rgb. Check what the reader gets.
    const host = document.createElement('div')
    host.innerHTML = createWechatArticle('<p>正文</p>', { design: edit.design }).html
    expect(host.querySelector<HTMLElement>('.wechat-article')?.style.color).toBe('rgb(84, 50, 16)')
    expect(edit.design.customCss).not.toMatch(/url|@import|toolbar|blue|960px|Test/)
  })
  it('keeps global UI selectors out, warns for partial support and rejects invalid or external resources', () => {
    const safe = compileArticleCss('.studio button {color:red;} p { color: blue; position: fixed; }')
    expect(safe.skipped).toEqual(['.studio button', 'position'])
    expect(safe.rules).toEqual([{ target: 'p', declarations: 'color:blue;' }])
    for (const text of [
      'h2 {',
      'h2{color:}',
      'h2{ color: nonsense }',
      '@import "theme.css";',
      'p{background:url(https://example.com/one.png)}',
      'p{color:var(--a)}',
      '.studio {display:none}',
      'x'.repeat(cssLimit + 1),
    ]) {
      expect(compileArticleCss(text).error, text.slice(0, 22)).toBeTruthy()
      expect(writingTheme({ ...reading, customCss: text })).toBe(writingTheme(reading) + '\n')
    }
  })
})
