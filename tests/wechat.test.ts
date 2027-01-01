// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createWechatArticle, createWechatContent } from '@/wechat/wechat'

describe('WeChat article adapter', () => {
  it('typesets reading quotes and emphasis inline without editing the words or other articles', () => {
    const fragment =
      '<blockquote><p>One <em>more</em> word.</p></blockquote><blockquote><p>当时只道是寻常。</p></blockquote><p><strong>一手信息</strong></p>'
    const normal = createWechatArticle(fragment)
    const reading = createWechatArticle(fragment, { typography: 'reading' })
    expect(reading.text).toBe(normal.text)
    expect(normal.html).not.toContain('layout-wechat-quote-mark')
    expect(normal.html).toContain('border-bottom: 2px solid')
    const host = document.createElement('div')
    host.innerHTML = reading.html
    const quotes = host.querySelectorAll('blockquote')
    expect(quotes).toHaveLength(2)
    expect(host.querySelector('blockquote .layout-wechat-quote-mark')).toBeNull()
    expect(Array.from(quotes, (quote) => quote.firstElementChild?.tagName)).toEqual(['P', 'P'])
    expect(quotes[0].style.textAlign).toBe('center')
    expect(quotes[0].getAttribute('style')).toContain('Georgia')
    expect(quotes[1].getAttribute('style')).toContain('Songti SC')
    expect(quotes[0].querySelector('em')?.textContent).toBe('more')
    const emphasis = host.querySelector('.layout-wechat-emphasis')!
    expect(emphasis.getAttribute('style')).not.toMatch(/border-bottom|underline/)
    expect(emphasis.getAttribute('style')).toContain('font-weight: 700')
    expect(emphasis.parentElement?.getAttribute('style')).toContain('text-wrap: balance')
    const mixed = createWechatArticle('<p>正文中的<strong>局部重点</strong>。</p>', { typography: 'reading' })
    expect(mixed.html).not.toContain('text-wrap: balance')
    const note = '<blockquote class="markdown-callout"><p>说明</p></blockquote>'
    expect(createWechatArticle(note, { typography: 'reading' }).html).toBe(createWechatArticle(note).html)
  })

  it('creates inline-styled rich HTML from rendered Markdown', () => {
    const article = createWechatArticle(
      '<h2>FIELD TEST / 现场实测</h2><p>一段<strong>重点</strong>文字。</p><a href="https://example.com">链接</a>'
    )
    expect(article.html).toContain('layout-wechat-section-number')
    expect(article.html).toContain('layout-wechat-section-title')
    expect(article.html).toContain('layout-wechat-section-heading')
    expect(article.html).toContain('display: table-cell')
    expect(article.html).toContain('vertical-align: bottom')
    expect(article.html).toContain('>01</span>')
    expect(article.html).toContain('>FIELD TEST</span>')
    expect(article.html).toContain('>现场实测</span>')
    expect(article.html).toContain('layout-wechat-emphasis')
    expect(article.html).not.toContain('href=')
    expect(article.text).toContain('重点')
  })

  it('applies configurable body typography', () => {
    const article = createWechatArticle('<p>正文</p>', { fontSize: 18, lineHeight: 2 })
    expect(article.html).toContain('font-size: 18px')
    expect(article.html).toContain('line-height: 2')
  })

  it('adds a PART label when a heading only has Chinese text', () => {
    const article = createWechatArticle('<h2>我的判断</h2><h2>下一步</h2>')
    expect(article.html).toContain('>PART</span>')
    expect(article.html).toContain('>02</span>')
    expect(article.html).toContain('>下一步</span>')
  })

  it('provides the same styled inner content for paginated cards', () => {
    const source = '<h2>LESSON / 我的教训</h2><p>正文<strong>重点</strong></p>'
    const options = { primaryColor: '#5A8A6E' }
    const article = createWechatArticle(source, options)
    const card = createWechatContent(source, options)
    expect(article.html).toContain(card.html)
    expect(card.html).toContain('layout-wechat-section-number')
    expect(card.html).toContain('color: #5A8A6E')
    expect(card.html).toContain('layout-wechat-emphasis')
    expect(card.html).not.toContain('wechat-article')
  })

  it('uses the active palette for quote and annotation blocks', () => {
    const card = createWechatContent('<blockquote><p>复盘注释</p></blockquote>', {
      textColor: '#3B3326',
      primaryColor: '#B57A2A',
      accentColor: '#C96F54',
    })
    expect(card.html).toContain('color: #3B3326')
    expect(card.html).toContain('background: rgba(181, 122, 42, 0.07)')
    expect(card.html).toContain('border-left: 4px solid #B57A2A')
  })

  it('uses the active palette for every heading level and semantic accent', () => {
    const card = createWechatContent(
      `
      <h1>一级标题</h1>
      <h2>TAKEAWAY / 写在最后</h2>
      <h3>三级标题</h3>
      <h4>四级标题</h4><h5>五级标题</h5><h6>六级标题</h6>
      <p><em>斜体</em><mark>高亮</mark><code>inline</code></p><hr>
      <table><thead><tr><th>表头</th></tr></thead><tbody><tr><td>内容</td></tr></tbody></table>
    `,
      {
        textColor: '#3B3326',
        primaryColor: '#B57A2A',
        accentColor: '#A94432',
      }
    )

    expect(card.html).toContain('color: #B57A2A; font-size: 18px')
    expect(card.html).toContain('color: #3B3326; font-size: 16px')
    expect(card.html).toContain('color: rgba(181, 122, 42, 0.72)')
    expect(card.html).toContain('border-bottom: 1px solid rgba(181, 122, 42, 0.2)')
    expect(card.html).toContain('background: rgba(169, 68, 50, 0.18)')
    expect(card.html).not.toContain('#7a9189')
    expect(card.html).not.toContain('#2f7d68')
    expect(card.html).not.toContain('#33433f')
  })
})
