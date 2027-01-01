// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  builtins,
  defaultDesign,
  normalizeDesign,
  personalTemplates,
  reading,
  restoreHeadings,
  badgeNumber,
  saveTemplate,
  setDefaultDesign,
  articleRules,
  type ArticleDesign,
} from '@/themes/typography'
import { resolvePalette } from '@/themes/palette'
import { writingTheme } from '@/editor/writingTheme'
import { copyWechatArticle, createWechatArticle } from '@/wechat/wechat'
import { renderMarkdown } from '@/markdown/markdown'
import { makeDraft, sourceText, themeStyle } from '@/documents/documents'

const article =
  '# 正文\n\n## WHY / 为什么\n\n阅读**原句**，==做笔记==。\n\n> 持续阅读。\n\n> One more page.\n\n```diff\n-昨日\n+今天\n```\n\n| A | B |\n| --- | ---: |\n| 左 | 右 |\n\n- [x] 已读\n- [ ] 待读\n\n![图](/image.png "图注")'
function render(design: ArticleDesign) {
  const dom = document.createElement('div')
  dom.innerHTML = createWechatArticle(renderMarkdown(article, false), { design }).html
  return dom
}
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})
describe('Shared article design', () => {
  it.each(builtins)('applies the same rules to the writer and WeChat with $name', (design) => {
    const root = render(design)
    const style = articleRules(design)
    const css = resolvePalette(writingTheme(design), design)
    const select = (s: string) => root.querySelector<HTMLElement>(s)!
    expect(new Set(builtins.map((t) => t.id)).size).toBe(builtins.length)
    for (const [key, rule] of [
      ['.wechat-article', style.body],
      ['.layout-wechat-emphasis', style.strong],
      ['mark', style.mark],
      ['blockquote', style.quoteChinese],
      ['blockquote:nth-of-type(2)', style.quoteEnglish],
      ['pre', style.pre],
      ['.task-list-item input', style.checkbox],
      ['li', style.listSpacing],
      ['th', style.th],
      ['table', style.table],
      ['img', style.image],
      ['h1', style.h1],
      [style.numbered ? '.layout-wechat-section-heading' : 'h2', style.section],
    ]) {
      if (key === 'h1') expect(select(key).style.color).toBeTruthy()
      else expect(select(key).getAttribute('style')).toContain(rule)
      expect(css).toContain(rule)
    }
    expect(select('p').style.marginBottom).toBe(design.gap + 'px')
    expect(css).toContain('line-height:' + design.gap + 'px;')
    expect(select('.layout-wechat-emphasis').style.textDecoration).toBe('none')
    expect(select('td:last-child').style.textAlign).toBe('right')
    expect(select('.hljs-addition').style.color).not.toBe(select('.hljs-deletion').style.color)
    expect(select('figcaption').textContent).toBe('图注')
    expect(Boolean(root.querySelector('.layout-wechat-section-number'))).toBe(style.numbered)
  })
  it('keeps journal headings flush left without a leading dash and preserves badge numbers', () => {
    expect(new Set(builtins.slice(0, 5).map((d) => d.section)).size).toBe(5)
    const md = '## 第一章\n\n## 08、自己的编号\n\n## 3.14 与 2026 年\n\n## WHY / **保留英文**'
    for (const design of builtins.slice(0, 2)) {
      const root = document.createElement('div')
      root.innerHTML = createWechatArticle(renderMarkdown(md, false), { design }).html
      const chapters = Array.from(root.querySelectorAll('h2'))
      expect(chapters.map((h) => h.querySelector('span span')?.textContent)).toEqual(
        design === reading ? [undefined, undefined, undefined, undefined] : ['01', '08', '03', '04']
      )
      expect((chapters[1].lastElementChild || chapters[1]).textContent).toBe(
        design === reading ? '08、自己的编号' : '自己的编号'
      )
      expect((chapters[2].lastElementChild || chapters[2]).textContent).toBe('3.14 与 2026 年')
      expect(chapters[3].textContent).toContain('WHY / 保留英文')
      expect(chapters[3].querySelector('.layout-wechat-emphasis')).toBeTruthy()
      expect(root.innerHTML).not.toContain('PART')
      if (design === reading) {
        expect(articleRules(design).lead).toBeNull()
        expect(chapters[0].children).toHaveLength(0)
        expect(writingTheme(design)).not.toContain('.md-h2::before')
        continue
      }
      const marker = articleRules(design).lead!
      expect(root.querySelector('h2 span span')?.getAttribute('style')).toBe(marker.css)
      expect(resolvePalette(writingTheme(design), design)).toContain(marker.css)
    }
    expect(badgeNumber('2026 年', 2)).toEqual({ number: '02', skip: 0 })
  })
  it('only updates heading defaults from old built-in snapshots', () => {
    for (const d of builtins.slice(0, 2)) {
      const old: ArticleDesign = {
        ...d,
        headingVersion: undefined,
        section: 'numbered',
        gap: 9,
        primary: '#123456',
      }
      expect(restoreHeadings(old)).toMatchObject({ section: d.section, gap: 9, primary: '#123456' })
      expect(restoreHeadings({ ...old, id: 'local-old' })?.section).toBe('numbered')
      expect(restoreHeadings({ ...old, section: 'plain' })?.section).toBe('plain')
      const chosen = normalizeDesign({ ...d, section: 'numbered' })
      expect(restoreHeadings(chosen)).toEqual(chosen)
      expect(render(chosen).querySelector('.layout-wechat-section-en')?.textContent).toBe('WHY')
    }
  })
  it('copies exactly the inline HTML shown with a customized template', async () => {
    const design = normalizeDesign({
      ...reading,
      headingSize: 24,
      gap: 8,
      quote: 'line',
      primary: '#673e85',
      code: 'light',
    })
    const rendered = renderMarkdown(article, false)
    const preview = createWechatArticle(rendered, { design })
    const write = vi.fn(async (_items: { data: Record<string, Promise<Blob>> }[]) => {})
    vi.stubGlobal('navigator', { clipboard: { write } })
    vi.stubGlobal(
      'ClipboardItem',
      class {
        constructor(readonly data: Record<string, Promise<Blob>>) {}
      }
    )
    const textOf = (blob: Blob) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blob)
      })
    const copying = copyWechatArticle(Promise.resolve(rendered), { design })
    expect(write).toHaveBeenCalledOnce()
    expect(await copying).toBe('html')
    const copied = write.mock.calls[0][0][0].data
    expect(await textOf(await copied['text/html'])).toBe(preview.html)
    expect(await textOf(await copied['text/plain'])).toBe(preview.text)
  })
  it('reports the text-only clipboard fallback', async () => {
    const writeText = vi.fn()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    vi.stubGlobal('ClipboardItem', undefined)
    expect(await copyWechatArticle('<p>阅读</p>', { design: reading })).toBe('text')
    expect(writeText).toHaveBeenCalledWith('阅读')
  })
  it('reuses a personal design without modifying the current document or card preset', () => {
    const original = makeDraft(article)
    const saved = saveTemplate(
      { ...reading, fontSize: 18, gap: 11, quote: 'soft', primary: '#276a96' },
      '我的笔记',
      true
    )
    expect(personalTemplates()).toEqual([saved])
    expect(() => saveTemplate(reading, '我的笔记', true)).toThrow()
    setDefaultDesign(saved.id)
    const fresh = makeDraft()
    expect(fresh.settings.articleDesign).toMatchObject({ name: '我的笔记', gap: 11, fontSize: 18 })
    const updated = saveTemplate({ ...saved, gap: 14 }, saved.name, false)
    expect(defaultDesign()).toEqual(updated)
    expect(fresh.settings.articleDesign?.gap).toBe(11)
    Object.assign(original.settings, themeStyle('paper'))
    expect(original.settings.articleDesign).toEqual(reading)
    expect(sourceText(original)).toBe(article)
  })
  it('keeps raw CSS and invalid theme settings out of exported HTML', () => {
    const d = normalizeDesign({
      text: 'red;position:absolute',
      primary: '#256233',
      gap: -80,
      tracking: NaN,
      face: 'fake' as ArticleDesign['face'],
    })
    expect(d.text).toBe(reading.text)
    expect(d.gap).toBe(4)
    expect(d.tracking).toBe(0.02)
    expect(d.face).toBe('sans')
    expect(render(d).innerHTML).not.toContain('position:absolute')
  })
})
