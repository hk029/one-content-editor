import { resizeBy } from '@/media/pictureSizing'
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { history, undo, redo } from '@codemirror/commands'
import { codeTokens, highlighted } from '@/markdown/code'
import { renderMarkdown, createPaginationBlocks, paginateLayoutBlocks } from '@/markdown/markdown'
import { createWechatArticle } from '@/wechat/wechat'
import { liveMarkdown, updateLive } from '@/editor/live'
import { changePicture, codeBlock, insertBlock, markFormat, resizePicture } from '@/editor/commands'
import { documentTitle, importURL, makeDraft, sourceText, themeStyle } from '@/documents/documents'
import { headingsOf, linkFiles, pictures, pictureText, displaySrc, storePicture } from '@/media/media'

const config = { source: false, urls: { '配图/word.png': 'blob:word' }, html: false }
let editor: EditorView | undefined
function page(doc: string, anchor = 0) {
  editor = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: { anchor },
      extensions: [history(), liveMarkdown(config, { editMeta() {}, replace() {}, caption() {} })],
    }),
  })
  return editor
}
afterEach(() => {
  editor?.destroy()
  editor = undefined
})

describe('Writing and Markdown round trips', () => {
  it('shows metadata and keeps every byte when switching between source and writing', () => {
    const raw =
      '---\r\ntitle: 我的文章\r\nauthor: 林溪\r\nlayout_preset: coast\r\n---\r\n\r\n这句话**保留**。\r\n\r\n> 原话\r\n'
    const d = makeDraft(raw)
    expect(d.settings).toMatchObject({
      mode: 'write',
      theme: 'coast',
      coverTitle: '我的文章',
      coverAuthor: '林溪',
    })
    const view = page(d.markdown, d.markdown.indexOf('这句'))
    expect(view.dom.querySelector('.doc-meta h1')?.textContent).toBe('我的文章')
    expect(view.dom.querySelector('.md-strong')?.textContent).toBe('保留')
    expect(view.dom.querySelector('.md-quote')).toBeTruthy()
    for (const source of [true, false]) view.dispatch({ effects: updateLive.of({ ...config, source }) })
    Object.assign(d.settings, themeStyle('night'))
    expect(sourceText({ ...d, markdown: view.state.doc.toString() })).toBe(raw)
    expect(view.state.doc.toString()).toBe(d.markdown)
  })
  it('keeps reference links, abbreviations and hard breaks editable without showing delimiters', () => {
    const raw = [
      '开头', '', '参照[原文][Book]和[book][]。PNG 插图。\\', '下一行 <https://example.org/>',
      '', '[book]: https://example.org/book', '', '*[PNG]: Portable Network Graphics', '',
      '[不匹配][missing] 和 `PNG`', '', '```markdown', '[missing]: https://example.org/not-a-definition', '```',
    ].join('\n')
    const v = page(raw)
    const links = [...v.dom.querySelectorAll('.md-link')].map((el) => [el.textContent, el.getAttribute('title')])
    expect(links).toEqual([
      ['原文', 'https://example.org/book'],
      ['book', 'https://example.org/book'],
      ['https://example.org/', 'https://example.org/'],
    ])
    expect(v.dom.querySelectorAll('.md-abbr')).toHaveLength(1)
    expect(v.dom.querySelector('.md-abbr')?.getAttribute('title')).toBe('Portable Network Graphics')
    expect(v.dom.textContent).toContain('[不匹配][missing]')
    expect(v.dom.textContent).not.toMatch(/\\|\[Book\]|\*\[PNG\]/)
    for (const text of ['[原文][Book]', '[book]:', '*[PNG]:', '\\']) {
      v.dispatch({ selection: { anchor: raw.indexOf(text) + 1 } })
      expect(v.dom.textContent).toContain(text)
    }
    v.dispatch({ effects: updateLive.of({ ...config, source: true }) })
    expect(v.state.doc.toString()).toBe(raw)
    expect(v.dom.textContent).toContain('[原文][Book]')
  })

  it('supports undoable formatting on Chinese selections', () => {
    const v = page('选中加粗。')
    v.dispatch({ selection: { anchor: 2, head: 4 } })
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe('选中**加粗**。')
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe('选中加粗。')
    undo(v)
    expect(v.state.doc.toString()).toBe('选中**加粗**。')
  })
  it.each([
    ['前面**完整文字**后面', '**', '前面完整文字后面', 2],
    ['前面 **完整文字**，**完整文字**', '**', '前面 完整文字，**完整文字**', 2],
    ['开头 __完整文字__ 结尾', '**', '开头 完整文字 结尾', 2],
    ['***完整文字***', '**', '*完整文字*', 2],
    ['前面**完整文字。**后面', '**', '前面完整文字。后面', 2],
    ['==完整文字==', '==', '完整文字', 2],
    ['``完整文字`内容``', '`', '完整文字`内容', 2],
  ] as const)('unwraps the entire active span at the cursor in %s', (md, key, next, delta) => {
    const cursor = md.indexOf('文字')
    const v = page(md, cursor)
    markFormat(v, key)
    expect(v.state.doc.toString()).toBe(next)
    expect(v.state.selection.main.head).toBe(cursor - delta)
    undo(v)
    expect(v.state.doc.toString()).toBe(md)
    expect(v.state.selection.main.head).toBe(cursor)
  })
  it('keeps a backwards partial selection in the same place when unwrapping a whole mark', () => {
    const md = '前**整段加粗文字**后'
    const v = page(md)
    v.dispatch({ selection: { anchor: 7, head: 5 } })
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe('前整段加粗文字后')
    expect(v.state.selection.main).toMatchObject({ anchor: 5, head: 3 })
    undo(v)
    expect(v.state.doc.toString()).toBe(md)
  })
  it('uses only the selected occurrence, even when the literal text also occurs in code', () => {
    const md = '`**原句**` 和 **原句** 与 **原句**'
    const v = page(md, md.indexOf('原句') + 1)
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe(md)
    const start = md.lastIndexOf('**原句')
    v.dispatch({ selection: { anchor: start, head: start + 6 } })
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe('`**原句**` 和 **原句** 与 原句')
  })
  it('leaves markers editable on an empty cursor and lets the same key cancel them', () => {
    const v = page('第一段。', 3)
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe('第一段****。')
    markFormat(v, '**')
    expect(v.state.doc.toString()).toBe('第一段。')
  })
  it('inserts an editable fenced block without prematurely closing a nested fence', () => {
    const text = '```js\nconst x = 1\n```'
    const v = page(text)
    v.dispatch({ selection: { anchor: 0, head: text.length } })
    codeBlock(v, 'markdown')
    expect(v.state.doc.toString()).toBe('````markdown\n' + text + '\n````\n\n')
    undo(v)
    expect(v.state.doc.toString()).toBe(text)
  })
  it('renders an aligned table, inline math and display math in the same note', () => {
    const source = '表格\n\n| A | B |\n| :--- | ---: |\n| 你好 | 2 |\n\n行内 $x^2$。\n\n$$\nx^3\n$$\n'
    const v = page(source)
    const cell = v.dom.querySelectorAll('td')[1]
    expect(cell.style.textAlign).toBe('right')
    expect(v.dom.querySelectorAll('.katex').length).toBe(2)
    cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(v.state.selection.main.head).toBe(source.indexOf('2 |'))
    expect(v.state.doc.toString()).toBe(source)
  })
  it('accepts bounded fragment imports and starts a clean new document', () => {
    expect(makeDraft().settings.coverTitle).toBe('')
    expect(
      importURL(
        new URL(
          'https://example.org/#layoutDraft=' +
            encodeURIComponent(JSON.stringify({ theme: 'coast', markdown: '# 读书' }))
        )
      )?.settings
    ).toMatchObject({ theme: 'coast', mode: 'write' })
    expect(importURL(new URL('https://example.org/?layoutDraft=%7B%7D'))).toBeNull()
    expect(() => importURL(new URL('https://example.org/#layoutDraft=%7B%7D'))).toThrow()
    expect(() => importURL(new URL('https://example.org/#layoutDraft=' + 'x'.repeat(131073)))).toThrow(/过长/)
    expect(makeDraft('---\ntitle: *unfinished\n---\n原文').markdown).toContain('原文')
  })
})

const demo =
  '引言\n\n```markdown\n# 代码标题\n![示例](demo.png)\n**test**\n```\n\n```diff\n-之前\n+之后\n```\n\n## 真实段落\n'
describe('Shared syntax highlighting', () => {
  it('never counts literal image syntax or fake headings inside fenced code', () => {
    expect(headingsOf(demo).map((h) => h.label)).toEqual(['真实段落'])
    expect(documentTitle(demo)).toBe('')
    expect(pictures(demo)).toEqual([])
    const v = page(demo, demo.indexOf('之前'))
    for (const source of [false, true, false]) {
      v.dispatch({ effects: updateLive.of({ ...config, source }) })
      expect(v.dom.querySelector('.hljs-section')?.textContent).toBe('# 代码标题')
      expect(v.dom.querySelector('.hljs-addition')?.textContent).toBe('+之后')
      expect(v.dom.querySelector('.hljs-deletion')?.textContent).toBe('-之前')
      expect(v.state.doc.toString()).toBe(demo)
    }
  })
  it('escapes literal HTML, respects language aliases, Chinese and emoji offsets', () => {
    expect(highlighted('<img src=x onerror=test>', 'unknown')).not.toContain('<img')
    expect(highlighted('# abc', 'MD')).toContain('hljs-section')
    expect(highlighted('+ line', 'patch')).toContain('hljs-addition')
    const code = 'const text = "汉字😀<&>"'
    const token = codeTokens(code, 'ts').find((t) => t.cls === 'hljs-string')!
    expect(code.slice(token.from, token.to)).toBe('"汉字😀<&>"')
    const html = renderMarkdown(demo, false)
    expect(html).toContain('hljs-deletion')
    const article = createWechatArticle(html)
    expect(article.html).toContain('hljs-addition')
    expect(article.html).toContain('background-color: #154f34')
  })
})

describe('Local images', () => {
  it('links relative files, Obsidian embeds and captions without writing blob references into Markdown', () => {
    const text = '![word](配图/word.png "图注")\n\n![[配图/word.png|替代文字]]'
    const file = new File(['word'], 'word.png', { type: 'image/png' })
    expect(pictures(text)).toHaveLength(2)
    expect(pictures(text)[1].wiki).toBe(true)
    expect(linkFiles(text, [file])['配图/word.png']).toBe(file)
    expect(linkFiles(text, [file, file])).toEqual({})
    expect(renderMarkdown(text, false, config.urls)).toContain('src="blob:word"')
    expect(displaySrc('javascript:alert(1)', {})).toBe('')
    expect(displaySrc('file:///tmp/secret', {})).toBe('')
    expect(storePicture(file)).not.toBe(storePicture(file))
    expect(pictureText(pictures(text)[0])).toBe(text.split('\n')[0])
  })
  it('resizes sides independently and fits corners without changing the aspect ratio', () => {
    const start = { width: 400, height: 200 }
    expect(resizeBy(start, 'w', 80, -50, 600)).toEqual({ width: 320, height: 200 })
    expect(resizeBy(start, 's', 80, -50, 600)).toEqual({ width: 400, height: 150 })
    expect(resizeBy(start, 'n', 20, -50, 600)).toEqual({ width: 400, height: 250 })
    expect(resizeBy(start, 'se', 300, 20, 600)).toEqual({ width: 600, height: 300 })
    expect(resizeBy(start, 'nw', 0, 50, 600)).toEqual({ width: 300, height: 150 })
  })
  it.each([
    ['![原图](<配图/word.png>  "图注")', '![原图|320x165](<配图/word.png>  "图注")'],
    ["![原\\]图](配图/word.png '图注')", "![原\\]图|320x165](配图/word.png '图注')"],
    ['![[配图/word.png]]', '![[配图/word.png|320x165]]'],
    ['![[配图/word.png|图]]', '![[配图/word.png|图|320x165]]'],
  ])('changes only one size in %s and supports reset, undo and output', (original, sized) => {
    const raw = original + '\n\n' + original
    const v = page(raw)
    const first = pictures(raw)[0]
    resizePicture(v, first, { width: 320, height: 165 })
    const changed = v.state.doc.toString()
    expect(changed).toBe(sized + '\n\n' + original)
    expect(v.dom.querySelectorAll('.picture-handle')).toHaveLength(8)
    const updated = pictures(changed)[0]
    expect(updated).toMatchObject({
      size: { width: 320, height: 165 },
      alt: first.alt,
      src: first.src,
      title: first.title,
    })
    const out = createWechatArticle(renderMarkdown(changed, false, config.urls))
    const root = document.createElement('div')
    root.innerHTML = out.html
    const [a, b] = Array.from(root.querySelectorAll('img'))
    expect(a.style.width).toBe('320px')
    expect(a.height).toBe(165)
    expect(a.alt).toBe(first.alt)
    expect(a.style.maxWidth).toBe('100%')
    expect(b.hasAttribute('width')).toBe(false)
    expect(out.html).not.toContain('|320x165')
    resizePicture(v, updated)
    expect(v.state.doc.toString()).toBe(raw)
    undo(v)
    expect(v.state.doc.toString()).toBe(changed)
    undo(v)
    expect(v.state.doc.toString()).toBe(raw)
  })
  it('previews drags without editing, cancels with Escape and commits only on release', () => {
    const raw = '![word](配图/word.png "文字保留")'
    const v = page(raw)
    v.dispatch({ selection: { anchor: 0, head: raw.length } })
    const frame = v.dom.querySelector<HTMLElement>('.picture-frame')!
    const img = frame.querySelector('img')!
    const handle = frame.querySelector<HTMLButtonElement>('.handle-w')!
    const startStyle = img.getAttribute('style')
    Object.defineProperty(img, 'getBoundingClientRect', { value: () => ({ width: 500, height: 400 }) })
    Object.assign(handle, { setPointerCapture() {}, hasPointerCapture: () => false })
    const pointer = (type: string, x: number) => {
      const event = new MouseEvent('pointer' + type, { clientX: x, bubbles: true, cancelable: true })
      Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 4 } })
      handle.dispatchEvent(event)
    }
    pointer('down', 0)
    pointer('move', 65)
    expect(img.style.width).toBe('370px')
    expect(frame.querySelector('.picture-dimensions')!.textContent).toBe('370 × 400 px')
    expect(v.state.doc.toString()).toBe(raw)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    expect(img.getAttribute('style')).toBe(startStyle)
    expect(frame.classList.contains('is-resizing')).toBe(false)
    pointer('up', 80)
    expect(v.state.doc.toString()).toBe(raw)
    pointer('down', 0)
    pointer('move', 34)
    pointer('move', 68)
    pointer('cancel', 78)
    expect(v.state.doc.toString()).toBe(raw)
    expect(img.hasAttribute('width')).toBe(false)
    pointer('down', 0)
    pointer('move', 7)
    pointer('move', 46)
    pointer('up', 55)
    expect(v.state.doc.toString()).toBe('![word|390x400](配图/word.png "文字保留")')
    undo(v)
    expect(v.state.doc.toString()).toBe(raw)
  })
  it('inserts, replaces and removes one picture with separate undo and redo steps', () => {
    const v = page('首段\n\n尾段', 4)
    insertBlock(v, '![word](配图/word.png "图注")')
    const original = v.state.doc.toString()
    const pic = pictures(original)[0]
    changePicture(v, pic, { ...pic, src: '配图/new.png' })
    const replaced = v.state.doc.toString()
    expect(replaced).toContain('配图/new.png "图注"')
    changePicture(v, pictures(replaced)[0], null)
    expect(v.state.doc.toString()).toBe('首段\n\n尾段')
    undo(v)
    expect(v.state.doc.toString()).toBe(replaced)
    undo(v)
    expect(v.state.doc.toString()).toBe(original)
    redo(v)
    expect(v.state.doc.toString()).toBe(replaced)
  })
})

describe('Card pagination for technical articles', () => {
  it('carries syntax colors across pages without dropping or duplicating code', () => {
    const measure = document.createElement('div')
    Object.defineProperties(measure, {
      clientHeight: { value: 60 },
      scrollHeight: {
        get() {
          return this.querySelectorAll('pre').length * 10 + this.textContent.split('\n').length * 10
        },
      },
    })
    const code = Array.from({ length: 15 }, (_, i) => (i % 2 ? '-' : '+') + ' 第' + i + '行\n').join('')
    const blocks = createPaginationBlocks(renderMarkdown('```diff\n' + code + '```', false))
    const { pages } = paginateLayoutBlocks(blocks, measure, {})
    expect(pages.length).toBeGreaterThan(1)
    const rendered = document.createElement('div')
    rendered.innerHTML = pages
      .flat()
      .map((block) => block.html)
      .join('')
    expect(rendered.textContent).toBe(code)
    expect(rendered.querySelectorAll('.hljs-addition,.hljs-deletion')).toHaveLength(15)
  })
  it('repeats the table header on overflow and keeps each data row once', () => {
    const measure = document.createElement('div')
    Object.defineProperties(measure, {
      clientHeight: { value: 64 },
      scrollHeight: {
        get() {
          return this.querySelectorAll('tr').length * 20
        },
      },
    })
    const blocks = createPaginationBlocks(
      renderMarkdown('|表头|\n|---|\n|一|\n|二|\n|三|\n|四|\n|五|', false)
    )
    const { pages } = paginateLayoutBlocks(blocks, measure, {})
    expect(pages).toHaveLength(3)
    const rendered = document.createElement('div')
    rendered.innerHTML = pages
      .flat()
      .map((block) => block.html)
      .join('')
    expect(rendered.querySelectorAll('th')).toHaveLength(3)
    expect(Array.from(rendered.querySelectorAll('td'), (e) => e.textContent)).toEqual([
      '一',
      '二',
      '三',
      '四',
      '五',
    ])
  })
})
