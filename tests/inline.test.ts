// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { ChangeSet, Text } from '@codemirror/state'
import { readFrontmatter } from '@/markdown/frontmatter'
import { renderMarkdown } from '@/markdown/markdown'
import { createWechatArticle } from '@/wechat/wechat'
import {
  articleBlocks,
  forVariant,
  layouts,
  moveChoices,
  type BlockChoice,
  type BlockKind,
} from '@/editor/blocks'
import { formatsAt, isInlineKind } from '@/editor/inline'
import { markSelection } from '@/editor/commands'
import { articleRules, builtins, normalizeDesign, reading } from '@/themes/typography'
import { writingTheme } from '@/editor/writingTheme'
import { pictureText, pictures } from '@/media/media'

const md = [
  '---',
  'title: 局部样式',
  '---',
  '',
  '**一样**和**一样**，==同词==与==同词==，`foo` 及 `foo`。',
  '',
  '上一行',
  '![图|360x210](a.png "图注")',
  '下一行 **一样**，另一个 ==同词==。',
  '第二行有 `foo`，依然是**一样**。',
  '',
  '> 引文里的**一样**和==同词==。',
  '',
  '- 一条含 `foo` 的列表。',
  '',
  '| 栏目 | 标签 |',
  '| --- | --- |',
  '| **一样** | ==同词== / `foo` |',
  '',
  '```md',
  '**一样**、==同词==、`foo`',
  '```',
].join('\n')

function choose(source: string, kind: BlockKind, n: number, variant: string): BlockChoice {
  const target = articleBlocks(source, true).filter((b) => b.kind === kind)[n]
  if (!target) throw Error(`missing ${kind} at ${n}`)
  return { ...target, variant }
}
function output(source: string, items: BlockChoice[]) {
  const { body } = readFrontmatter(source)
  const raw = renderMarkdown(body, false, undefined, { offset: source.length - body.length, items })
  const root = document.createElement('div')
  root.innerHTML = createWechatArticle(raw, { design: reading }).html
  return root
}

describe('Inline components in the writer and WeChat', () => {
  it('keeps each occurrence separate when the paragraph, its first token and repeated words are styled', () => {
    const root = output(md, [
      choose(md, 'strong', 0, 'label'),
      choose(md, 'strong', 1, 'bold'),
      choose(md, 'p', 0, 'indent'),
      choose(md, 'mark', 1, 'pill'),
      choose(md, 'inlineCode', 1, 'dark'),
      choose(md, 'strong', 3, 'tint'),
      choose(md, 'inlineCode', 2, 'outline'),
    ])
    const paragraph = root.querySelector('p')!
    const strong = root.querySelectorAll<HTMLElement>('.layout-wechat-emphasis')
    const marks = root.querySelectorAll('mark')
    const code = root.querySelectorAll('code')
    expect(paragraph.style.textIndent).toBe('2em')
    expect(strong[0].style.backgroundColor).not.toBe('')
    expect(strong[1].style.backgroundColor).toBe('')
    expect(strong[2].style.backgroundColor).toBe('')
    expect(strong[3].style.backgroundColor).not.toBe('')
    expect(marks[0].style.borderRadius).toBe('3px')
    expect(marks[1].style.borderRadius).toBe('20px')
    expect(marks[2].style.borderRadius).toBe('3px')
    expect(code[0].style.backgroundColor).not.toBe(code[1].style.backgroundColor)
    expect(code[1].style.backgroundColor).toBe('rgb(41, 52, 63)')
    expect(code[2].style.border).toContain('1px')
    expect(root.querySelector('pre code')!.getAttribute('style')).toContain('background:transparent')
    expect(root.querySelector('[data-at],[data-module],[data-inline],[data-picture-size]')).toBeNull()
    const image = root.querySelector('img')!
    expect(image.alt).toBe('图')
    expect(image.style.width).toBe('360px')
    expect(image.style.aspectRatio).toBe('360 / 210')
    expect(image.style.height).toBe('auto')
    expect(image.style.maxWidth).toBe('100%')
    expect(root.querySelector('figcaption')?.textContent).toBe('图注')
  })
  it('uses the exact source position in lists, quotes, cells and lines after images', () => {
    const targets = articleBlocks(md, true).filter((b) => isInlineKind(b.kind))
    expect(targets).toHaveLength(16)
    const calls: Record<string, string> = { strong: 'label', mark: 'pill', inlineCode: 'dark' }
    const root = output(
      md,
      targets.map((t) => ({ ...t, variant: calls[t.kind] }))
    )
    expect(
      root.querySelector<HTMLElement>('blockquote .layout-wechat-emphasis')?.style.backgroundColor
    ).not.toBe('')
    expect(root.querySelector<HTMLElement>('blockquote mark')?.style.borderRadius).toBe('20px')
    expect(root.querySelector<HTMLElement>('li code')?.style.backgroundColor).toBe('rgb(41, 52, 63)')
    expect(root.querySelector<HTMLElement>('table mark')?.style.borderRadius).toBe('20px')
    expect(root.querySelector<HTMLElement>('table code')?.style.backgroundColor).toBe('rgb(41, 52, 63)')
    expect(root.querySelector('pre mark,pre .layout-wechat-emphasis')).toBeNull()
    const image = pictures(md)[0]
    expect(pictureText(image)).toBe(md.slice(image.from, image.to))
  })
  it('maps a paragraph and its first word independently and never passes a removed highlight to its neighbour', () => {
    const original = '**开头** 和 ==同词== 及 ==同词=='
    const first = choose(original, 'strong', 0, 'label')
    const p = choose(original, 'p', 0, 'indent')
    const high = choose(original, 'mark', 0, 'pill')
    const shift = ChangeSet.of({ from: 0, insert: '标题\n\n' }, original.length)
    const updated = '标题\n\n' + original
    const moved = moveChoices([p, first, high], shift, updated)
    expect(moved).toEqual([p, first, high].map((b) => ({ ...b, from: b.from + 4, to: b.to + 4 })))
    const pos = moved[2]
    const next = updated.slice(0, pos.from) + updated.slice(pos.to)
    const survivors = moveChoices(moved, ChangeSet.of({ from: pos.from, to: pos.to }, updated.length), next)
    expect(survivors.map((b) => b.kind)).toEqual(['p', 'strong'])
    expect(output(next, survivors).querySelector('mark')?.style.borderRadius).toBe('3px')
  })
  it('uses the template defaults for old designs, and supports each inline variant without underlines', () => {
    for (const d of builtins) {
      const base = normalizeDesign({ ...d, markStyle: undefined, inlineCodeStyle: undefined })
      expect(base.markStyle).toBe('soft')
      expect(base.inlineCodeStyle).toBe('soft')
    }
    for (const kind of ['strong', 'mark', 'inlineCode'] as const) {
      for (const variant of Object.keys(layouts[kind])) {
        const style = normalizeDesign(forVariant(reading, kind, variant))
        expect(articleRules(style)[kind]).not.toContain('underline')
        expect(writingTheme(style)).toContain(articleRules(style, true)[kind])
      }
    }
  })
})

describe('Positions in Markdown', () => {
  it('finds the first and last content boundaries, including backwards selections and markers', () => {
    const text = '前**加粗文字**后'
    const doc = Text.of([text])
    for (let i = 3; i <= 7; i++)
      expect(formatsAt(doc, i, i)['**']).toEqual({ from: 1, start: 3, end: 7, to: 9 })
    expect(formatsAt(doc, 1, 1)['**']).toBeUndefined()
    expect(formatsAt(doc, 9, 9)['**']).toBeUndefined()
    const edit = markSelection(text.slice.bind(text), 5, 5, '**')
    expect(edit.changes).toEqual({ from: 1, to: 9, insert: '加粗文字' })
    expect(edit.selection).toEqual({ anchor: 3, head: 3 })
  })
  it('ignores literal Markdown and escaped delimiters', () => {
    const str = '`**不要**` / \\*\\*文字\\*\\* / ==标记==\n\n```js\n**原样**\n```'
    expect(
      articleBlocks(str, true)
        .filter((b) => isInlineKind(b.kind))
        .map((b) => b.kind)
    ).toEqual(['inlineCode', 'mark'])
    const doc = Text.of(str.split('\n'))
    for (const word of ['不要', '文字', '原样']) {
      const pos = str.indexOf(word) + 1
      expect(formatsAt(doc, pos, pos)['**']).toBeUndefined()
    }
  })
  it.each([
    ['前**第一处。**后**第二处**结束', ['第一处。', '第二处']],
    ['**第一处**，再来。**第二处**结束', ['第一处', '第二处']],
    ['**第一处**再来。**第二处**结束', ['第一处', '第二处']],
    ['**第一处**和**第二处。**结束', ['第一处', '第二处。']],
    ['**第一处**及==第二处==', ['第一处', '第二处']],
  ])('does not join distinct CJK spans in %s', (source, expected) => {
    const spans = articleBlocks(source, true).filter((b) => isInlineKind(b.kind))
    expect(spans.map((b) => source.slice(b.from + 2, b.to - 2))).toEqual(expected)
  })
})
