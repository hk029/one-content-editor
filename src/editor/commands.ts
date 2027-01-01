import { formatsAt, type MarkFormat } from '@/editor/inline'
import { sizeSuffix, type PictureSize } from '@/media/pictureSizing'
import { Text, EditorSelection, type EditorState, type ChangeSpec, Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { insertNewlineContinueMarkup } from '@codemirror/lang-markdown'
import { isolateHistory } from '@codemirror/commands'
import { mdParser, pictureText, type Picture } from '@/media/media'
import { readFrontmatter } from '@/markdown/frontmatter'

export type BlockFormat =
  'paragraph' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'quote' | 'bullet' | 'order' | 'task'
export type { MarkFormat } from '@/editor/inline'
export function linesOf(state: EditorState) {
  const { from, to } = state.selection.main
  return {
    first: state.doc.lineAt(from),
    last: state.doc.lineAt(to > from && state.doc.lineAt(to).from === to ? to - 1 : to),
  }
}
export function currentBlock(state: EditorState): BlockFormat {
  const { text } = state.doc.lineAt(state.selection.main.head)
  const title = text.match(/^(#{1,6})\s/)
  if (title) return ('h' + title[1].length) as BlockFormat
  if (/^\s*>/.test(text)) return 'quote'
  if (/^\s*[-*+] \[[ xX]\]/.test(text)) return 'task'
  if (/^\s*[-*+] /.test(text)) return 'bullet'
  if (/^\s*\d+[.)] /.test(text)) return 'order'
  return 'paragraph'
}
const marker = /^(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/
export function blockFormat(view: EditorView, kind: BlockFormat) {
  const { state } = view
  const { first, last } = linesOf(state)
  const toggleOff = currentBlock(state) === kind
  const changes: ChangeSpec[] = []
  let order = 1
  for (let lineNo = first.number; lineNo <= last.number; lineNo++) {
    const line = state.doc.line(lineNo)
    if (!line.text && first.number !== last.number) continue
    const prefix = line.text.match(marker)?.[0] || ''
    const heading = kind.startsWith('h') ? '#'.repeat(Number(kind[1])) + ' ' : ''
    const insert = toggleOff
      ? ''
      : heading ||
        (
          { quote: '> ', bullet: '- ', task: '- [ ] ', order: String(order) + '. ' } as Partial<
            Record<BlockFormat, string>
          >
        )[kind] ||
        ''
    order++
    changes.push({ from: line.from, to: line.from + prefix.length, insert })
  }
  view.dispatch({ changes, scrollIntoView: true, annotations: isolateHistory.of('full') })
  view.focus()
  return true
}
export function markFormat(view: EditorView, mark: MarkFormat) {
  const { state } = view
  if (state.readOnly || view.composing) return false
  const { from, to, anchor } = state.selection.main
  const edit = markSelection(state.sliceDoc.bind(state), from, to, mark, state.doc)
  if (edit.skip) return true
  const range = edit.selection
  view.dispatch({
    // Leave the interior alone so any style anchors inside a nested mark survive.
    changes: edit.pieces ?? edit.changes,
    selection: anchor === from ? range : { anchor: range.head, head: range.anchor },
    scrollIntoView: true,
    annotations: isolateHistory.of('full'),
  })
  view.focus()
  return true
}

type MarkEdit = {
  changes: { from: number; to: number; insert: string }
  selection: { anchor: number; head: number }
  pieces?: ChangeSpec[]
  skip?: boolean
}

// The cover title uses the same toggle as the document, with a plain string
// replacement. CodeMirror can additionally remove just the delimiter ranges.
export function markSelection(
  slice: (from: number, to: number) => string,
  from: number,
  to: number,
  mark: MarkFormat,
  doc: Text = Text.of(slice(0, Infinity).split('\n'))
): MarkEdit {
  const size = mark.length
  let start = from,
    end = to
  const text = slice(from, to)
  if (text.trim()) {
    start += text.length - text.trimStart().length
    end -= text.length - text.trimEnd().length
  }
  const active = formatsAt(doc, start, end)
  const span = active[mark]
  if (span) {
    const map = (pos: number) =>
      pos -
      Math.max(0, Math.min(pos, span.start) - span.from) -
      Math.max(0, Math.min(pos, span.to) - span.end)
    return {
      changes: { from: span.from, to: span.to, insert: slice(span.start, span.end) },
      pieces: [
        { from: span.from, to: span.start },
        { from: span.end, to: span.to },
      ],
      selection: { anchor: map(from), head: map(to) },
    }
  }
  if (active['`']) {
    return { changes: { from, to, insert: text }, selection: { anchor: from, head: to }, skip: true }
  }
  const part = slice(start, end)
  const around = start >= size && slice(start - size, start) === mark && slice(end, end + size) === mark
  const inside = part.length > size * 2 && part.startsWith(mark) && part.endsWith(mark)
  const triple =
    mark === '*' &&
    start >= 2 &&
    slice(start - 2, start) === '**' &&
    slice(Math.max(0, start - 3), start) !== '***'
  let insert = part,
    lo = start,
    hi = end,
    anchor = start,
    head = end
  if (around && !triple) {
    lo -= size
    hi += size
    anchor -= size
    head -= size
  } else if (inside) {
    insert = part.slice(size, -size)
    head -= 2 * size
  } else if (part.includes('\n')) {
    const lines = part.split('\n')
    const remove = lines.every((l) => !l.trim() || (l.startsWith(mark) && l.endsWith(mark)))
    insert = lines.map((l) => (!l.trim() ? l : remove ? l.slice(size, -size) : mark + l + mark)).join('\n')
    head = start + insert.length
  } else {
    insert = mark + part + mark
    anchor += size
    head += size
  }
  return {
    changes: { from: lo, to: hi, insert },
    selection: { anchor, head },
  }
}
export function insertBlock(
  view: EditorView,
  value: string,
  from = view.state.selection.main.from,
  to = view.state.selection.main.to,
  select?: string
) {
  const doc = view.state.doc
  const before = doc.sliceString(Math.max(0, from - 2), from)
  const after = doc.sliceString(to, to + 2)
  const pre = from === 0 || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const post = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  const place = from + pre.length + (select ? Math.max(0, value.indexOf(select)) : value.length + 2)
  view.dispatch({
    changes: { from, to, insert: pre + value + post },
    selection: EditorSelection.single(place, place + (select?.length ?? 0)),
    scrollIntoView: true,
    annotations: isolateHistory.of('full'),
  })
  view.focus()
}
export function codeBlock(view: EditorView, language: string) {
  const { state } = view
  const { from, to } = state.selection.main
  const text = state.sliceDoc(from, to)
  const fence = '`'.repeat(Math.max(3, ...Array.from(text.matchAll(/`+/g), (m) => m[0].length + 1)))
  const opening = fence + language + '\n'
  const before = state.sliceDoc(Math.max(0, from - 2), from)
  const after = state.sliceDoc(to, to + 2)
  const pre = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const post = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  const anchor = from + pre.length + opening.length
  const insert = pre + opening + text + '\n' + fence + post
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor, head: anchor + text.length },
    annotations: isolateHistory.of('full'),
    scrollIntoView: true,
  })
  view.focus()
}

// Only edit the dimension suffix, preserving the exact link, title quoting and escaped alt text.
export function resizePicture(view: EditorView, picture: Picture, size?: PictureSize) {
  const { state } = view
  if (state.readOnly || view.composing || picture.to > state.doc.length) return
  const raw = state.sliceDoc(picture.from, picture.to)
  const end = picture.wiki ? raw.length - 2 : raw.match(/^!\[(?:\\.|[^\]\\])*(?=\]\()/)?.[0].length
  if (!end) return
  const insert = sizeSuffix(size)
  const previous = sizeSuffix(picture.size)
  if (insert === previous || !raw.slice(0, end).endsWith(previous)) return
  const to = picture.from + end
  view.dispatch({
    changes: { from: to - previous.length, to, insert },
    selection: EditorSelection.single(picture.from, picture.to + insert.length - previous.length),
    annotations: isolateHistory.of('full'),
  })
  view.focus()
}

export function changePicture(view: EditorView, picture: Picture, next: Picture | null) {
  let { from, to } = picture
  const { doc } = view.state
  const full = doc.lineAt(from)
  if (!next && full.from === from && full.to === to) {
    const after = doc.sliceString(to, to + 2)
    if (after.startsWith('\n\n')) to += 2
    else if (doc.sliceString(Math.max(0, from - 2), from) === '\n\n') from -= 2
    else if (after.startsWith('\n')) to++
  }
  const insert = next ? pictureText(next) : ''
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.single(from, from + insert.length),
    annotations: isolateHistory.of('full'),
  })
  view.focus()
}
export function insertLink(view: EditorView, label: string, href: string) {
  const { from, to } = view.state.selection.main
  const link =
    '[' +
    label.replace(/[\\[\]]/g, '\\$&') +
    '](' +
    href.replaceAll(' ', '%20').replaceAll('(', '%28').replaceAll(')', '%29') +
    ')'
  view.dispatch({
    changes: { from, to, insert: link },
    selection: { anchor: from + link.length },
    annotations: isolateHistory.of('full'),
  })
  view.focus()
}
export function paragraphBreak(view: EditorView) {
  if (view.composing) return false
  const { state } = view
  const { from, to } = state.selection.main
  const line = state.doc.lineAt(from)
  if (!line.text.trim() || from !== to) return false
  if (insertNewlineContinueMarkup(view)) return true
  const md = state.doc.toString()
  if (from < md.length - readFrontmatter(md).body.length) return false
  for (let n = mdParser.parse(md).resolveInner(from, -1); n.parent; n = n.parent) {
    if (['FencedCode', 'CodeBlock', 'Table', 'Blockquote', 'ListItem'].includes(n.name)) return false
  }
  view.dispatch({
    changes: { from, to, insert: '\n\n' },
    selection: { anchor: from + 2 },
    scrollIntoView: true,
    annotations: Transaction.userEvent.of('input.type'),
  })
  return true
}
