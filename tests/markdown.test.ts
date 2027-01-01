// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  applyImageLayouts,
  createAtomicBlocks,
  createPaginationBlocks,
  paginateBlocks,
  paginateLayoutBlocks,
  renderMarkdown,
} from '@/markdown/markdown'

describe('Markdown rendering and block preparation', () => {
  it('preserves formatted labels inside task lists without repeating the raw Markdown', () => {
    const el = document.createElement('div')
    el.innerHTML = renderMarkdown('- [x] **复核**[出处](https://example.org/)和 `alt`', false)
    const item = el.querySelector('.task-list-item')!
    expect(item.querySelector('input[checked]')).toBeTruthy()
    expect(item.querySelector('a')?.textContent).toBe('出处')
    expect(item.querySelector('strong')?.textContent).toBe('复核')
    expect(item.textContent?.trim()).toBe('复核出处和 alt')
  })

  it('renders tables, task lists and math', () => {
    const html = renderMarkdown('- [x] done\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n$Y = D/P$', false)
    expect(html).toContain('task-list-item')
    expect(html).toContain('<table>')
    expect(html).toContain('katex')
  })

  it('renders the extended Markdown syntax set', () => {
    const source = [
      '++inserted++ ==marked== H~2~O x^2^',
      '',
      'Term',
      ': Definition',
      '',
      '*[HTML]: HyperText Markup Language',
      '',
      'HTML with a footnote[^1].',
      '',
      '[^1]: Footnote text.',
    ].join('\n')
    const html = renderMarkdown(source, false)
    expect(html).toContain('<ins>inserted</ins>')
    expect(html).toContain('<mark>marked</mark>')
    expect(html).toContain('<sub>2</sub>')
    expect(html).toContain('<sup>2</sup>')
    expect(html).toContain('<dl>')
    expect(html).toContain('<abbr title="HyperText Markup Language">HTML</abbr>')
    expect(html).toContain('class="footnotes"')
  })

  it('renders images, aligned tables and highlighted fenced code', () => {
    const source = [
      '![Alt](/sample.png "Caption")',
      '',
      '| Left | Center | Right |',
      '| :--- | :---: | ---: |',
      '| A | B | C |',
      '',
      '```typescript',
      'const answer: number = 42',
      '```',
    ].join('\n')
    const html = renderMarkdown(source, false)
    expect(html).toContain('class="markdown-figure"')
    expect(html).toContain('<figcaption>Caption</figcaption>')
    expect(html).toContain('text-align:center')
    expect(html).toContain('text-align:right')
    expect(html).toContain('class="hljs-keyword"')
  })

  it('keeps raw HTML opt-in and sanitized', () => {
    const source = '<kbd>Command</kbd><script>alert(1)</script>'
    expect(renderMarkdown(source, false)).not.toContain('<kbd>')
    const html = renderMarkdown(source, true)
    expect(html).toContain('<kbd>Command</kbd>')
    expect(html).not.toContain('<script>')
  })

  it('keeps safe article markup and drops interactive attributes when HTML is enabled', () => {
    const source = [
      '<figure><img src="snow.png" alt="雪夜"><figcaption>湖心亭</figcaption></figure>',
      '',
      '按 <kbd onclick="print()">Enter</kbd>，阅读 [原文](https://example.org/)。',
      '',
      '<iframe title="preview"></iframe>',
    ].join('\n')
    const root = document.createElement('div')
    root.innerHTML = renderMarkdown(source, true)
    expect(root.querySelector('figure img')?.getAttribute('alt')).toBe('雪夜')
    expect(root.querySelector('figcaption')?.textContent).toBe('湖心亭')
    expect(root.querySelector('kbd')?.textContent).toBe('Enter')
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://example.org/')
    expect(root.querySelector('iframe, [onclick]')).toBeNull()
  })

  it('supports bold text immediately followed by Chinese text', () => {
    const html = renderMarkdown(
      '**真正应该买的时候我怂了，不该买的时候反而特别勇敢。**如果当时能严格执行计划。',
      false
    )
    expect(html).toContain(
      '<strong>真正应该买的时候我怂了，不该买的时候反而特别勇敢。</strong>如果当时能严格执行计划。'
    )
  })

  it('keeps multiple bold spans independent in the same paragraph', () => {
    const source = '我就想：**银行存款才这么点利息** 于是目标是：**不求暴富，每年稳定赚 5% 就行。**'
    const html = renderMarkdown(source, false)
    expect(html.match(/<strong>/g)).toHaveLength(2)
    expect(html).toContain('<strong>不求暴富，每年稳定赚 5% 就行。</strong>')
    expect(html).not.toContain('**')
  })

  it('renders multiple bold phrases separated by Chinese punctuation and text', () => {
    const source =
      '通信网络需要长期投入，**行业进入门槛高**；部分运营商也有较**明确的分红安排**，未来可能提高分红比例。'
    const html = renderMarkdown(source, false)
    expect(html).toContain(
      '<strong>行业进入门槛高</strong>；部分运营商也有较<strong>明确的分红安排</strong>，'
    )
    expect(html).not.toContain('**')
  })

  it('accepts inner spaces in bold markers without changing code', () => {
    const source = '** 不求暴富 **\n\n`** 行内代码 **`\n\n```markdown\n** 代码块 **\n```'
    const html = renderMarkdown(source, false)
    expect(html).toContain('<strong>不求暴富</strong>')
    expect(html).toContain('<code>** 行内代码 **</code>')
    expect(html).toContain('** 代码块 **')
  })

  it('keeps headings with their following block, splits list items, and keeps tables whole', () => {
    const html =
      '<h2>Title</h2><p>Paragraph</p><ul><li>A</li><li>B</li></ul><table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody></table>'
    const blocks = createAtomicBlocks(html)
    expect(blocks[0]).toContain('keep-with-next')
    expect(blocks.filter((block) => block.includes('split-list'))).toHaveLength(2)
    const tables = blocks.filter((block) => block.includes('<table>'))
    expect(tables).toHaveLength(1)
    expect(tables[0]).toContain('<thead>')
    expect(tables[0]).toContain('<td>1</td>')
    expect(tables[0]).toContain('<td>2</td>')
  })

  it('assigns stable controls to standalone image blocks', () => {
    const blocks = createPaginationBlocks(renderMarkdown('![Alt](/sample.png)', false))
    expect(blocks).toHaveLength(1)
    expect(blocks[0].imageIds).toEqual(['image-0'])
    expect(blocks[0].html).toContain('data-image-id="image-0"')
  })

  it('recognizes Obsidian image lines without surrounding blank lines', () => {
    const source = [
      'First paragraph.',
      '![First](/first.png)',
      'Second paragraph.',
      '## Heading',
      '![Second](/second.png)',
      'Third paragraph.',
    ].join('\n')
    const html = renderMarkdown(source, false)
    const blocks = createPaginationBlocks(html)
    const imageBlocks = blocks.filter((block) => block.imageIds.length)

    expect(html.match(/class="markdown-figure"/g)).toHaveLength(2)
    expect(imageBlocks.flatMap((block) => block.imageIds)).toEqual(['image-0', 'image-1'])
    expect(html).toContain('First paragraph.')
    expect(html).toContain('<p>Second paragraph.</p>')
    expect(html).toContain('<p>Third paragraph.</p>')
  })

  it('does not rewrite image-looking text inside fenced code', () => {
    const html = renderMarkdown('```markdown\n![Not an image](/sample.png)\n```', false)
    expect(html).not.toContain('markdown-figure')
    expect(html).toContain('Not an image')
  })

  it('applies per-image width and vertical spacing', () => {
    const blocks = createPaginationBlocks(renderMarkdown('![Alt](/sample.png)', false))
    const adjusted = applyImageLayouts(blocks, {
      'image-0': { width: 80, marginTop: 2, marginBottom: 4, movePrevious: false },
    })
    expect(adjusted[0].html).toContain('width: 80%')
    expect(adjusted[0].html).toContain('margin: 2px auto 4px')
  })

  it('packs whole blocks without splitting their markup', () => {
    const measure = document.createElement('div')
    Object.defineProperty(measure, 'clientHeight', { value: 100 })
    Object.defineProperty(measure, 'scrollHeight', {
      get() {
        return this.children.length * 60
      },
    })
    const pages = paginateBlocks(['<p>A</p>', '<p>B</p>', '<p>C</p>'], measure)
    expect(pages).toEqual(['<p>A</p>', '<p>B</p>', '<p>C</p>'])
  })

  it('keeps a full previous page instead of rebalancing blocks onto the final page', () => {
    const measure = document.createElement('div')
    Object.defineProperty(measure, 'clientHeight', { value: 100 })
    Object.defineProperty(measure, 'scrollHeight', {
      get() {
        const element = this as unknown as HTMLElement
        return Array.from(element.children).reduce<number>(
          (height, child) => height + Number(child.getAttribute('data-height')),
          0
        )
      },
    })
    const pages = paginateBlocks(
      ['<p data-height="45">A</p>', '<p data-height="45">B</p>', '<p data-height="25">C</p>'],
      measure
    )
    expect(pages).toEqual(['<p data-height="45">A</p><p data-height="45">B</p>', '<p data-height="25">C</p>'])
  })

  it('repaginates an image onto the previous page after compacting it', () => {
    const measure = document.createElement('div')
    Object.defineProperty(measure, 'clientHeight', { value: 100 })
    Object.defineProperty(measure, 'scrollHeight', {
      get() {
        const element = this as unknown as HTMLElement
        return Array.from(element.children).reduce<number>((height, child) => {
          if (child.matches('figure'))
            return height + (child.getAttribute('style')?.includes('width: 85%') ? 35 : 50)
          return height + Number(child.getAttribute('data-height'))
        }, 0)
      },
    })
    const blocks = [
      { id: 'block-0', html: '<p data-height="60">A</p>', imageIds: [] },
      {
        id: 'block-1',
        html: '<figure class="markdown-figure" data-image-id="image-0"></figure>',
        imageIds: ['image-0'],
      },
    ]
    expect(paginateLayoutBlocks(blocks, measure, {}).pages).toHaveLength(2)
    const result = paginateLayoutBlocks(blocks, measure, {
      'image-0': { width: 85, marginTop: 0, marginBottom: 0, movePrevious: true },
    })
    expect(result.pages).toHaveLength(1)
    expect(result.blockedImageIds).toEqual([])
  })
})
