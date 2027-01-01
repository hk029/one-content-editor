// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import enabled from '@/extensions/enabled'
import { registerThemes } from '@/extensions/registry'
import { builtins, reading, articleRules } from '@/themes/typography'
import { importArticleCss } from '@/themes/articleCssFile'
import { contrast, headingInk } from '@/themes/palette'
import { readFrontmatter, resolveLayoutTheme } from '@/markdown/frontmatter'
import { renderMarkdown } from '@/markdown/markdown'
import { pictures } from '@/media/media'
import { createWechatArticle } from '@/wechat/wechat'
import { readFileSync } from 'node:fs'
import demo from '../docs/examples/extension'

describe('community entry and optional plugin entry', () => {
  const extras = registerThemes(enabled, ['reading', 'column', 'tech', 'minimal', 'ink'])
  it('keeps the teaching example out of the default entry', () => {
    expect([...extras.keys()]).toEqual(['sunrise'])
    expect([...registerThemes(demo, []).keys()]).toEqual(['sunrise', 'example-seaside'])
    expect(builtins.map((d) => d.id)).not.toContain('example-seaside')
  })
  it('rejects duplicated plugins and existing themes', () => {
    expect(() => registerThemes([...enabled, ...enabled], [])).toThrow(/插件/)
    expect(() => registerThemes(enabled, ['sunrise'])).toThrow(/模板/)
    expect(() => registerThemes([...enabled, { ...enabled[0], id: 'different' }], [])).toThrow(/模板/)
  })
  it.each(['local-copy', '..', 'BadName', 'has spaces', 'a'.repeat(65)])(
    'rejects reserved or malformed id %s',
    (id) => {
      const theme = enabled[0].themes[0]
      expect(() =>
        registerThemes([{ id: 'demo', themes: [{ ...theme, design: { ...theme.design, id } }] }], [])
      ).toThrow(/模板/)
    }
  )
  it('keeps badge text readable and compiles the same color for the clipboard', () => {
    const sunrise = builtins.find((t) => t.id === 'sunrise')!
    const ink = headingInk(sunrise, false, sunrise.titleStyle)
    expect(contrast(ink, sunrise.primary)).toBeGreaterThanOrEqual(4.5)
    expect(articleRules(sunrise).heads.h1.css).toContain('color:' + ink)
    const content = createWechatArticle('<h1>题签</h1>', { design: sunrise })
    expect(content.html).toContain('题签')
    expect(content.html).not.toContain('var(--article')
  })
  it('accepts the CSS file shipped with the guide', () => {
    const coastal = readFileSync('docs/examples/coastal.css', 'utf8')
    const result = importArticleCss(reading, coastal)
    expect(result.error).toBeUndefined()
    expect(result.skipped).toEqual([])
    expect(result.design).toMatchObject({ primary: '#116b57', quoteColor: '#245447', paper: '#fffdf8' })
    expect(createWechatArticle('<p>文字</p>', { design: result.design }).html).not.toContain('var(--article')
  })
})
describe('portable documents', () => {
  it('imports a cover headline and card colors independently from the article title', () => {
    const metadata = readFrontmatter(
      '---\ntitle: 标题\ncoverTitle: |-\n  甲\n  乙\nlayout_preset: 暖纸\n---\n正文'
    )
    expect(metadata).toMatchObject({ body: '正文', title: '标题', coverTitle: '甲\n乙', theme: 'paper' })
    expect(resolveLayoutTheme('constructor')).toBeUndefined()
  })
  it('preserves imperfect metadata as source text', () => {
    const broken = '---\ntitle: a\ntitle: b\n---\n正文'
    expect(readFrontmatter(broken).body).toBe(broken)
  })
  it('preserves the caption and ignores a markdown image inside a code fence', () => {
    const md = '![路线](map.png "散步路线")\n\n```markdown\n![示例](other.png)\n```'
    expect(pictures(md).map((p) => p.src)).toEqual(['map.png'])
    expect(renderMarkdown(md, false, { 'map.png': 'blob:example' })).toContain(
      '<figcaption>散步路线</figcaption>'
    )
  })
})

describe('published examples', () => {
  it.each([
    ['welcome', 'snow.png'],
    ['markdown', 'map.png'],
  ])('renders the full %s proof from the shipped file', (name, image) => {
    const { body, title } = readFrontmatter(readFileSync('public/examples/' + name + '.md', 'utf8'))
    expect(title).toBeTruthy()
    expect(pictures(body).map((p) => p.src)).toEqual([image])
    const html = renderMarkdown(body, false, { [image]: 'blob:illustration' })
    const page = document.createElement('div')
    page.innerHTML = html
    const selectors = [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'br', 'strong', 'em', 's', 'ins', 'mark',
      'sub', 'sup', 'abbr', 'a[href^="https:"]', 'blockquote blockquote', '.markdown-callout',
      'ol', 'ul', 'li ul', '.task-list-item', 'dl dd', 'table tbody', 'figure figcaption',
      'p code', 'pre .hljs-section', '.hljs-deletion', '.hljs-addition', '.hljs-keyword',
      '.footnotes', '.katex', '.katex-display',
    ]
    expect(selectors.filter((selector) => !page.querySelector(selector))).toEqual([])
    expect(page.querySelectorAll('img')).toHaveLength(1)
    expect(page.querySelector('img')?.getAttribute('src')).toBe('blob:illustration')
    expect(page.querySelector('.katex-error')).toBeNull()
    page.innerHTML = createWechatArticle(html, { design: reading }).html
    expect(page.querySelectorAll('img')).toHaveLength(1)
    for (const selector of ['table', 'pre', 'blockquote', '.layout-wechat-emphasis']) {
      expect(page.querySelector(selector)?.getAttribute('style'), selector).toBeTruthy()
    }
  })
})
