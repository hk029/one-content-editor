import { inlineKind, treeFor } from '@/editor/inline'
import { EditorSelection, StateEffect, StateField, type EditorState, type Range } from '@codemirror/state'
import { BlockWrapper, Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { renderMarkdown } from '@/markdown/markdown'
import { codeTokens } from '@/markdown/code'
import { readFrontmatter } from '@/markdown/frontmatter'
import { mdParser, isRemote, displaySrc, parsePicture, type MediaURLs, type Picture } from '@/media/media'
import { changePicture, resizePicture } from '@/editor/commands'
import { pictureAction, pictureHandles } from '@/media/pictureHandles'
import { setImageSize } from '@/media/pictureSizing'
import { badgeNumber, chapterText } from '@/themes/typography'
import {
  articleBlocks,
  hasChapterNumber,
  type BlockRef,
  type BlockChoice,
  type BlockKind,
} from '@/editor/blocks'

export interface LiveOptions {
  source: boolean
  recipe?: Record<BlockKind, string>
  choices?: BlockChoice[]
  picking?: boolean
  storage?: 'draft' | 'folder' | 'upload'
  urls: MediaURLs
  html: boolean
}
export const updateLive = StateEffect.define<LiveOptions>()
export interface LiveActions {
  editMeta: () => void
  replace: (p: Picture) => void
  archive?: (p: Picture) => void
  caption: (p: Picture) => void
}
const button = (name: string, click: () => void) => {
  const el = document.createElement('button')
  el.type = 'button'
  el.title = name
  el.textContent = name
  el.addEventListener('mousedown', (e) => e.preventDefault())
  el.addEventListener('click', (e) => {
    e.stopPropagation()
    click()
  })
  return el
}
class Meta extends WidgetType {
  constructor(
    readonly title: string,
    readonly author: string,
    readonly variant: string | undefined,
    readonly actions: LiveActions
  ) {
    super()
  }
  eq(other: Meta) {
    return this.title === other.title && this.author === other.author && this.variant === other.variant
  }
  toDOM() {
    const wrap = document.createElement('div')
    wrap.className = 'doc-meta'
    const title = document.createElement('h1')
    const text = this.title.replaceAll('**', '')
    const badge = badgeNumber(text, 1)
    title.dataset.at = '0'
    title.dataset.kind = 'h1'
    title.dataset.chapter = badge.number
    title.textContent = this.variant === 'badge' ? text.slice(badge.skip) : text
    if (title.textContent) wrap.append(title)
    const line = document.createElement('div')
    if (this.author) {
      const author = document.createElement('span')
      author.textContent = this.author
      line.append(author)
    }
    line.append(button('文稿属性', this.actions.editMeta))
    wrap.append(line)
    title.ondblclick = this.actions.editMeta
    return wrap
  }
}
class ImageWidget extends WidgetType {
  constructor(
    readonly pic: Picture,
    readonly url: string,
    readonly isBlock: boolean,
    readonly selected: boolean,
    readonly storage: LiveOptions['storage'],
    readonly actions: LiveActions
  ) {
    super()
  }
  eq(w: ImageWidget) {
    return (
      this.pic.from === w.pic.from &&
      this.pic.to === w.pic.to &&
      this.pic.src === w.pic.src &&
      this.pic.title === w.pic.title &&
      this.pic.alt === w.pic.alt &&
      this.pic.size?.width === w.pic.size?.width &&
      this.pic.size?.height === w.pic.size?.height &&
      this.url === w.url &&
      this.selected === w.selected &&
      this.storage === w.storage &&
      this.isBlock === w.isBlock
    )
  }
  toDOM(view: EditorView) {
    const p = this.pic
    const wrap = document.createElement(this.isBlock ? 'figure' : 'span')
    wrap.className =
      'writing-picture' +
      (this.isBlock ? ' block-picture' : ' inline-picture') +
      (this.selected ? ' is-selected' : '')
    if (this.isBlock) {
      wrap.dataset.at = String(p.from)
      wrap.dataset.kind = 'image'
    }
    const frame = document.createElement('span')
    frame.className = 'picture-frame'
    const img = document.createElement('img')
    img.alt = p.alt
    img.draggable = false
    img.tabIndex = 0
    if (p.size) setImageSize(img, p.size)
    img.title = this.selected ? '拖四角等比缩放，拖边调整宽高' : '点击调整尺寸，可粘贴替换或按退格键移除'
    const select = () => {
      view.dispatch({ selection: EditorSelection.single(p.from, p.to) })
      view.focus()
    }
    img.onmousedown = (e) => {
      e.preventDefault()
    }
    img.onclick = select
    img.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        select()
      }
    }
    const missing = () => {
      img.hidden = true
      const notice = document.createElement('span')
      notice.textContent = '找不到图片 · ' + (p.alt || p.src.split('/').pop()?.slice(0, 64))
      notice.className = 'picture-missing'
      notice.onclick = () => this.actions.replace(p)
      frame.prepend(notice)
      view.requestMeasure()
    }
    img.onerror = missing
    img.onload = () => view.requestMeasure()
    frame.append(img)
    if (this.url) img.src = this.url
    else missing()
    const controls = document.createElement('span')
    controls.className = 'picture-controls'
    const menu = document.createElement('span')
    menu.className = 'picture-actions'
    menu.setAttribute('role', 'group')
    menu.setAttribute('aria-label', '图片操作')
    menu.append(
      pictureAction(
        button('替换图片', () => this.actions.replace(p)),
        'replace'
      ),
      pictureAction(
        button('图注', () => this.actions.caption(p)),
        'caption'
      )
    )
    if (p.size)
      menu.append(
        pictureAction(
          button('恢复原尺寸', () => resizePicture(view, p)),
          'reset'
        )
      )
    if (this.actions.archive && this.url && !isRemote(p.src) && this.storage && this.storage !== 'draft') {
      const name = this.storage === 'folder' ? '存到目录' : '上传图床'
      menu.append(
        pictureAction(
          button(name, () => this.actions.archive!(p)),
          'save'
        )
      )
    }
    menu.append(
      pictureAction(
        button('删除图片', () => changePicture(view, p, null)),
        'remove'
      )
    )
    controls.append(menu)
    frame.append(controls)
    if (this.selected && this.url) pictureHandles(view, p, frame, img, this.isBlock)
    wrap.append(frame)
    if (p.title) {
      const caption = document.createElement(this.isBlock ? 'figcaption' : 'span')
      caption.className = 'picture-title'
      caption.textContent = p.title
      caption.title = '编辑图注'
      caption.onclick = () => this.actions.caption(p)
      wrap.append(caption)
    }
    return wrap
  }
}
class CheckWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly at: number
  ) {
    super()
  }
  eq(w: CheckWidget) {
    return this.checked === w.checked && this.at === w.at
  }
  toDOM(view: EditorView) {
    const el = document.createElement('input')
    el.type = 'checkbox'
    el.checked = this.checked
    el.setAttribute('aria-label', '任务完成状态')
    el.className = 'md-check'
    el.onchange = () => {
      view.dispatch({ changes: { from: this.at, to: this.at + 3, insert: el.checked ? '[x]' : '[ ]' } })
    }
    return el
  }
}
class Rendered extends WidgetType {
  constructor(
    readonly source: string,
    readonly at: number,
    readonly inline = false
  ) {
    super()
  }
  eq(other: Rendered) {
    return this.source === other.source && this.at === other.at
  }
  toDOM(view: EditorView) {
    const box = document.createElement(this.inline ? 'span' : 'div')
    box.className = this.inline ? 'md-formula' : 'md-rendered'
    box.title = '点击编辑 Markdown'
    box.innerHTML = renderMarkdown(
      this.source,
      false,
      undefined,
      this.inline ? undefined : { offset: this.at, items: [], editorAnchors: true }
    ).trim()
    if (!this.inline) {
      box
        .querySelectorAll('strong:not(.markdown-callout-label)')
        .forEach((el) => el.classList.add('md-strong'))
      box.querySelectorAll('mark').forEach((el) => el.classList.add('md-highlight'))
      box.querySelectorAll('code:not(pre code)').forEach((el) => el.classList.add('md-code'))
    }
    if (!this.inline && box.querySelector('table')) {
      box.dataset.at = String(this.at)
      box.dataset.kind = 'table'
    }
    box.onmousedown = (e) => {
      e.preventDefault()
      const cell = (e.target as Element).closest('td,th') as HTMLTableCellElement | null
      let anchor = this.at + 1
      if (cell) {
        const row = (cell.parentElement as HTMLTableRowElement).rowIndex
        const line = this.source.split('\n')[row ? row + 1 : 0]
        if (line) {
          const column = cell.cellIndex + (line.trimStart().startsWith('|') ? 1 : 0)
          const bars = Array.from(line.matchAll(/(?<!\\)\|/g), (m) => m.index!)
          const left = column === 0 ? 0 : (bars[column - 1] ?? line.length - 1) + 1
          const start = left + line.slice(left).length - line.slice(left).trimStart().length
          const tableLine = view.state.doc.lineAt(this.at).number
          anchor =
            view.state.doc.line(tableLine + (row ? row + 1 : 0)).from +
            Math.min(start, bars[column] ?? line.length)
        }
      }
      view.dispatch({ selection: { anchor } })
      view.focus()
    }
    return box
  }
}
class ListMarker extends WidgetType {
  constructor(readonly text: string) {
    super()
  }
  eq(other: ListMarker) {
    return other.text === this.text
  }
  toDOM() {
    const bullet = document.createElement('span')
    bullet.textContent = this.text
    bullet.className = 'md-list-marker'
    return bullet
  }
}
class NoteNumber extends WidgetType {
  constructor(readonly number: number) {
    super()
  }
  eq(other: NoteNumber) {
    return other.number === this.number
  }
  toDOM() {
    const note = document.createElement('sup')
    note.className = 'md-note-id'
    note.textContent = '[' + this.number + ']'
    return note
  }
}
class Rule extends WidgetType {
  toDOM() {
    const hr = document.createElement('span')
    hr.className = 'md-rule'
    return hr
  }
}
// CodeMirror measures the boxes of its lines but not their CSS margins.
// Keep the space above a heading inside a measured wrapper. Otherwise each
// preceding heading shifts mouse hit testing farther down the document.
const headingBox = BlockWrapper.create({ tagName: 'div', attributes: { class: 'md-heading-box' } })
type Display = {
  decorations: DecorationSet
  atomic: DecorationSet
  boxes: ReturnType<typeof BlockWrapper.set>
  options: LiveOptions
}
const referenceKey = (label: string) => label.trim().replace(/\s+/g, ' ').toLowerCase()
const abbreviation = /^\*\[([^\]\n]+)\]:[ \t]*(\S.*)$/

// Resolve forward references once per edit. Fenced examples and frontmatter are not definitions.
function referenceIndex(tree: ReturnType<typeof mdParser.parse>, md: string, prefix: number) {
  const urls = new Map<string, string>()
  const terms = new Map<string, string>()
  if (md.includes(']:')) {
    tree.iterate({
      enter(n) {
        if (n.to <= prefix || n.name === 'FencedCode' || n.name === 'CodeBlock') return false
        if (n.from < prefix) return
        if (n.name === 'LinkReference') {
          const label = n.node.getChild('LinkLabel')
          const url = n.node.getChild('URL')
          if (label && url && md[label.from + 1] !== '^') {
            const key = referenceKey(md.slice(label.from + 1, label.to - 1))
            if (!urls.has(key)) urls.set(key, md.slice(url.from, url.to).replace(/^<(.+)>$/, '$1'))
          }
          return false
        }
        if (n.name === 'Paragraph' && md.startsWith('*[', n.from)) {
          const entry = abbreviation.exec(md.slice(n.from, n.to))
          if (entry && !terms.has(entry[1])) terms.set(entry[1], entry[2])
        }
      },
    })
  }
  return { urls, terms }
}

export function liveMarkdown(initial: LiveOptions, actions: LiveActions) {
  let cachedCode = new Map<string, ReturnType<typeof codeTokens>>()
  let cachedDoc: EditorState['doc'] | undefined
  let blocks: BlockRef[] = []
  let tree: ReturnType<typeof mdParser.parse>
  let refs: ReturnType<typeof referenceIndex>
  function build(state: EditorState, options: LiveOptions): Display {
    const nextCode = new Map<string, ReturnType<typeof codeTokens>>()
    const doc = state.doc
    const md = doc.toString()
    const meta = readFrontmatter(md)
    const prefix = md.length - meta.body.length
    if (doc !== cachedDoc) {
      cachedDoc = doc
      tree = treeFor(doc)
      blocks = articleBlocks(md)
      refs = referenceIndex(tree, md, prefix)
    }
    const { from, to, head, empty } = options.picking
      ? { from: -1, to: -1, head: -1, empty: false }
      : state.selection.main
    const choices = new Map((options.choices || []).map((c) => [c.kind + ':' + c.from, c.variant]))
    const variant = (at: number, kind: BlockKind) => choices.get(kind + ':' + at) ?? options.recipe?.[kind]
    const inside = (a: number, b: number) => empty && head >= a && head <= b
    const deco: Range<Decoration>[] = [],
      atomic: Range<Decoration>[] = []
    const boxes: Range<BlockWrapper>[] = []
    const chapters = { h1: 0, h2: 0, h3: 0 }
    const lineClass = (pos: number, cls: string, attributes?: Record<string, string>) =>
      deco.push(Decoration.line({ class: cls, attributes }).range(doc.lineAt(pos).from))
    const mark = (a: number, b: number, cls: string, attrs?: Record<string, string>) => {
      if (b > a) deco.push(Decoration.mark({ class: cls, attributes: attrs }).range(a, b))
    }
    const hide = (a: number, b: number, widget?: WidgetType, block = false, atom = true) => {
      if (b <= a) return
      const range = Decoration.replace({ widget, block, inclusive: block }).range(a, b)
      deco.push(range)
      if (atom) atomic.push(range)
    }
    const syntax = (a: number, b: number, show: boolean) => (show ? mark(a, b, 'md-syntax') : hide(a, b))
    if (!options.source)
      for (const block of blocks) {
        if (block.from < prefix || block.kind === 'table' || block.kind === 'image') continue
        const first = doc.lineAt(block.from).number,
          last = doc.lineAt(block.to).number
        for (let i = first; i <= last; i++) {
          lineClass(
            doc.line(i).from,
            'article-block' + (i === first ? ' block-start' : '') + (i === last ? ' block-end' : ''),
            { 'data-at': String(block.from), 'data-kind': block.kind }
          )
        }
      }
    if (prefix && !options.source) {
      const end = prefix - (md[prefix - 1] === '\n' ? 1 : 0)
      hide(0, end, new Meta(meta.title || '', meta.author || '', variant(0, 'h1'), actions), true)
    }
    const occupied = new Set<number>()
    const skip = new Set<number>()
    const noteNumbers = new Map<string, number>()
    const guarded: Array<[number, number]> = []
    const inline: Record<string, string> = {
      StrongEmphasis: 'md-strong',
      Highlight: 'md-highlight',
      Emphasis: 'md-italic',
      Strikethrough: 'md-strike',
      InlineCode: 'md-code',
    }
    tree.iterate({
      enter(n) {
        if (n.name === 'Document') return
        if (n.to <= prefix) return false
        if (n.from < prefix) return
        const { from: a, to: b, name } = n
        const line = doc.lineAt(a)
        if (name === 'FencedCode' || name === 'CodeBlock') {
          const last = doc.lineAt(b).number
          const info = n.node.getChild('CodeInfo')
          const lang = info ? md.slice(info.from, info.to) : ''
          const fences = n.node.getChildren('CodeMark')
          const closing = fences[1] && doc.lineAt(fences[1].from).number
          for (let i = line.number; i <= last; i++) {
            skip.add(i)
            const current = doc.line(i)
            const opening = Boolean(fences[0]) && i === line.number
            const classNames = ['md-code-line']
            if (i === line.number) classNames.push('md-code-first')
            if (i === last) classNames.push('md-code-last')
            if (opening || closing === i) classNames.push('md-fence')
            lineClass(current.from, classNames.join(' '))
          }
          if (info) mark(info.from, info.to, 'md-code-language')
          for (const fence of fences) {
            if (!options.source && !inside(a, b)) hide(fence.from, fence.to)
            else mark(fence.from, fence.to, 'md-fence-ticks')
          }
          const start = fences.length ? line.to + 1 : line.from
          const end = closing ? doc.line(closing).from : b
          if (lang && end > start) {
            const code = md.slice(start, end),
              key = lang + '\n' + code
            const tokens = cachedCode.get(key) ?? codeTokens(code, lang)
            nextCode.set(key, tokens)
            for (const token of tokens) mark(start + token.from, start + token.to, token.cls)
          }
          return false
        }
        if (options.source) {
          if (name.endsWith('Mark')) mark(a, b, 'md-syntax')
          else if (name === 'URL') mark(a, b, 'md-link')
          else if (name.startsWith('ATXHeading')) mark(a, b, 'md-source-heading')
          else if (inline[name]) mark(a, b, inline[name])
          return
        }
        const raw = md.slice(a, b)
        const math = name === 'Paragraph' && /^\$\$[\s\S]+\$\$$/.test(raw)
        const definition = name === 'Paragraph' && /^[^\n]+\n: +\S/.test(raw)
        const tip = name === 'Blockquote' && /^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i.test(raw)
        if ((math || definition || tip) && a === line.from) {
          for (let i = line.number; i <= doc.lineAt(b).number; i++) skip.add(i)
          if (!(from <= b && to >= a)) hide(a, b, new Rendered(raw, a), true, false)
          else
            for (let i = line.number; i <= doc.lineAt(b).number; i++)
              lineClass(doc.line(i).from, 'md-raw-block')
          return false
        }
        if (name === 'Link' || name === 'LinkReference') {
          const footnote = raw.match(/^\[\^([^\]\s]+)\]/)
          if (footnote) {
            const id = footnote[1]
            if (!noteNumbers.has(id)) noteNumbers.set(id, noteNumbers.size + 1)
            if (name === 'LinkReference') lineClass(a, 'md-note')
            if (!inside(a, a + footnote[0].length))
              hide(a, a + footnote[0].length, new NoteNumber(noteNumbers.get(id)!))
            return false
          }
        }
        if (name === 'HardBreak') {
          // Keep the actual line break; only the Markdown marker should disappear.
          if (raw.startsWith('\\')) syntax(a, a + 1, inside(a, a + 1))
          return false
        }
        const term = name === 'Paragraph' && md[a] === '*' && abbreviation.exec(raw)
        if (name === 'LinkReference' || term) {
          lineClass(a, 'md-note')
          const label = name === 'LinkReference' ? n.node.getChild('LinkLabel') : null
          const end = term ? a + 2 + term[1].length : label && label.to - 1
          if (end && !inside(a, b)) {
            hide(a, a + (term ? 2 : 1))
            hide(end, end + 1)
          }
          guarded.push([a, b])
          return false
        }
        if (name === 'Autolink') {
          mark(a + 1, b - 1, 'md-link', { title: raw.slice(1, -1) })
          syntax(a, a + 1, inside(a, b))
          syntax(b - 1, b, inside(a, b))
          guarded.push([a, b])
          return false
        }
        if (name === 'Escape' && !inside(a, b)) {
          hide(a, a + 1)
          return false
        }
        if (name === 'InlineCode' || name === 'Link' || name === 'Image' || name === 'Escape')
          guarded.push([a, b])
        if (name === 'Image') {
          const pic = parsePicture(md.slice(a, b), a)
          if (!pic) return false
          const own = line.from === a && line.to === b
          hide(
            a,
            b,
            new ImageWidget(
              pic,
              displaySrc(pic.src, options.urls),
              own,
              from === a && to === b,
              options.storage,
              actions
            ),
            own
          )
          occupied.add(line.number)
          return false
        }
        if (name === 'Table') {
          const last = doc.lineAt(b).number
          for (let i = line.number; i <= last; i++) skip.add(i)
          if (!(from <= b && to >= a) && a === line.from && b === doc.lineAt(b).to) {
            hide(a, b, new Rendered(md.slice(a, b), a), true, false)
          } else {
            for (let i = line.number; i <= last; i++) lineClass(doc.line(i).from, 'md-raw-block')
          }
          return false
        }
        const kind = ('h' + name.at(-1)) as 'h1' | 'h2' | 'h3'
        if (/^(ATX|Setext)Heading[1-6]$/.test(name)) boxes.push(headingBox.range(line.from, line.to))
        const isTitle = /^(ATX|Setext)Heading[123]$/.test(name)
        const layout = isTitle ? variant(a, kind) : undefined
        const chapter = isTitle ? ++chapters[kind] : 0
        if (isTitle && (layout === 'numbered' || hasChapterNumber(layout))) {
          const atx = name.startsWith('ATX')
          const mark = n.node.getChild('HeaderMark')
          const start = atx && mark ? mark.to + (md[mark.to] === ' ' ? 1 : 0) : a
          const title = md.slice(start, line.to)
          const isBadge = hasChapterNumber(layout)
          const index = badgeNumber(title, chapter)
          lineClass(
            a,
            'md-head md-' + kind,
            isBadge
              ? { 'data-chapter': index.number }
              : {
                  'data-chapter': String(chapter).padStart(2, '0'),
                  'data-kicker': chapterText(title.replaceAll('**', '')).label.toUpperCase(),
                }
          )
          const match = title.match(/^(?:\d{1,2}[.、\s_-]+)?(?:[A-Z][A-Z0-9 &+._-]{1,30}\s*(?:\/|\||·)\s*)?/)
          const stop = start + (isBadge ? index.skip : match?.[0].length || 0)
          syntax(a, stop, inside(a, stop - 1))
          if (!atx && mark && !inside(mark.from, b)) {
            lineClass(mark.from, 'md-gap')
            hide(mark.from, b)
          }
          return
        }
        if (name.startsWith('SetextHeading')) {
          lineClass(a, 'md-head md-h' + name.at(-1))
          const underline = n.node.getChild('HeaderMark')
          if (underline && !inside(underline.from, b)) {
            lineClass(underline.from, 'md-gap')
            hide(underline.from, b)
          }
          return
        }
        if (name.startsWith('ATXHeading')) {
          lineClass(a, 'md-head md-h' + name.at(-1))
          const cut = n.node.getChild('HeaderMark')?.to
          if (cut) syntax(a, cut + (md[cut] === ' ' ? 1 : 0), inside(a, cut))
        }
        if (name === 'QuoteMark') {
          const end = b + (md.slice(b, line.to).match(/^[ \t]*/)?.[0].length ?? 0)
          const parent = n.node.parent
          const quote = parent?.name === 'Blockquote' ? md.slice(parent.from, parent.to) : line.text
          const isEnglish = /[a-z]/i.test(quote) && !/\p{Script=Han}/u.test(quote)
          lineClass(
            a,
            'md-quote' + (isEnglish ? ' is-english' : '') + (end === line.to ? ' md-quote-gap' : '')
          )
          syntax(a, end, inside(a, b))
        }
        if (name === 'ListMark') {
          const numbered = /^\d/.test(raw)
          const task = /^\s*\[[ xX]\]\s/.test(md.slice(b, line.to))
          const indent = line.text.match(/^\s*/)?.[0].length ?? 0
          const depth = Math.min(Math.floor(indent / 2), 8)
          const start = a === line.from + indent ? line.from : a
          const end = b + (md[b] === ' ' ? 1 : 0)
          const editing = inside(start, b)
          lineClass(
            a,
            'md-list-row' +
              (numbered ? ' md-ordered' : '') +
              (editing ? ' is-editing' : '') +
              (task ? ' md-task-row' : ''),
            {
              style: '--nest:' + depth,
            }
          )
          if (editing) mark(a, b, 'md-list-mark')
          else hide(start, end, task ? undefined : new ListMarker(numbered ? raw : depth ? '◦' : '•'))
        }
        if (name === 'TaskMarker') {
          hide(a, b, new CheckWidget(md[a + 1] !== ' ', a))
          return false
        }
        if (inline[name]) {
          const first = n.node.firstChild,
            last = n.node.lastChild
          if (first && last && first.to <= last.from) {
            const reveal = inside(a, b)
            syntax(first.from, first.to, reveal)
            syntax(last.from, last.to, reveal)
            const kind = inlineKind(name)
            mark(
              first.to,
              last.from,
              inline[name],
              kind ? { 'data-at': String(a), 'data-kind': kind, 'data-inline': 'true' } : undefined
            )
            if (name === 'InlineCode') return false
          }
        }
        if (name === 'HorizontalRule' && !inside(a, b)) {
          hide(a, b, new Rule())
          return false
        }
        if (name === 'Link') {
          const url = n.node.getChild('URL')
          const label = n.node.getChild('LinkLabel')
          const close = n.node.getChildren('LinkMark')[1]?.from
          if (close === undefined) return
          const key = (label && md.slice(label.from + 1, label.to - 1)) || md.slice(a + 1, close)
          const target = url ? md.slice(url.from, url.to) : refs.urls.get(referenceKey(key))
          if (target) {
            mark(a + 1, close, 'md-link', { title: target })
            syntax(a, a + 1, inside(a, b))
            syntax(close, b, inside(a, b))
          }
        }
      },
    })
    cachedCode = nextCode
    if (!options.source)
      for (let i = 1; i <= doc.lines; i++) {
        const line = doc.line(i)
        if (line.from < prefix || occupied.has(i) || skip.has(i)) continue
        if (!line.text) {
          lineClass(line.from, 'md-gap')
          continue
        }
        if (refs.terms.size) {
          for (const match of line.text.matchAll(/[\p{L}\p{N}_.+-]+/gu)) {
            const title = refs.terms.get(match[0])
            if (!title) continue
            const start = line.from + match.index!
            const end = start + match[0].length
            if (!guarded.some(([lo, hi]) => start < hi && end > lo)) mark(start, end, 'md-abbr', { title })
          }
        }
        for (const match of line.text.matchAll(
          /\$([^$\n]+)\$|\+\+([^+\n]+)\+\+|(?<!~)~([^~\s]+)~(?!~)|\^([^\^\s]+)\^/g
        )) {
          const a = line.from + (match.index || 0),
            b = a + match[0].length
          if (guarded.some(([lo, hi]) => a < hi && b > lo)) continue
          if (match[1]) {
            if (!inside(a, b) && !/^\s/.test(match[1]))
              hide(a, b, new Rendered(match[0], a, true), false, false)
            continue
          }
          const width = match[2] ? 2 : 1
          syntax(a, a + width, inside(a, b))
          syntax(b - width, b, inside(a, b))
          mark(a + width, b - width, match[2] ? 'md-ins' : match[3] ? 'md-sub' : 'md-sup')
        }
      }
    return {
      decorations: Decoration.set(deco, true),
      atomic: Decoration.set(atomic, true),
      boxes: BlockWrapper.set(boxes, true),
      options,
    }
  }
  const field = StateField.define<Display>({
    create: (state) => build(state, initial),
    update(prev, tr) {
      const effect = tr.effects.find((e) => e.is(updateLive))
      if (!effect && !tr.docChanged && !tr.selection) return prev
      return build(tr.state, effect?.value ?? prev.options)
    },
    provide: (f) => [
      EditorView.decorations.from(f, (v) => v.decorations),
      EditorView.blockWrappers.from(f, (v) => v.boxes),
      EditorView.atomicRanges.of((view) => view.state.field(f).atomic),
    ],
  })
  return field
}
