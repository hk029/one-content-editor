import { GFM, parser, type InlineContext } from '@lezer/markdown'
import type { Text } from '@codemirror/state'

// Scan pairs from left to right once per inline context. A normal closing ** can
// otherwise be mistaken for the opener of a new phrase ending at the next **.
const cjkPairs = new WeakMap<InlineContext, Map<number, number>>()
function chineseStrongEnd(cx: InlineContext, pos: number) {
  let pairs = cjkPairs.get(cx)
  if (!pairs) {
    pairs = new Map()
    cjkPairs.set(cx, pairs)
    const pattern =
      /`+[^`\n]*`+|(?<![\\*])\*\*(?!\*)(?=\S)([^*\n]*?[^*\s])\*\*(?!\*)|(?<![\\_])__(?!_)(?=\S)([^_\n]*?[^_\s])__(?!_)/gu
    for (const match of cx.text.matchAll(pattern)) {
      const text = match[1] ?? match[2]
      if (!text || !/[\p{L}\p{N}]/u.test(text)) continue
      if (match[1] && !/[\p{P}\p{S}]$/u.test(text)) continue
      const end = match.index! + match[0].length
      if (/\p{Script=Han}/u.test(cx.text.slice(end, end + 1))) {
        pairs.set(cx.offset + match.index!, cx.offset + end - 2)
      }
    }
  }
  return pairs.get(pos)
}

const highlight = { resolve: 'Highlight', mark: 'HighlightMark' }
export const mdParser = parser.configure([
  GFM,
  {
    defineNodes: ['Highlight', 'HighlightMark'],
    parseInline: [
      {
        name: 'Highlight',
        parse(cx, next, pos) {
          if (next !== 61 || cx.char(pos + 1) !== 61 || cx.char(pos - 1) === 61 || cx.char(pos + 2) === 61)
            return -1
          const before = cx.slice(pos - 1, pos)
          const after = cx.slice(pos + 2, pos + 3)
          return cx.addDelimiter(highlight, pos, pos + 2, /\S/.test(after), /\S/.test(before))
        },
      },
      {
        // A full stop before the closing stars, immediately followed by Han text, is
        // common in Chinese. Match the same pair as the WeChat renderer without
        // inserting a space into the user's document or shifting source positions.
        name: 'ChineseStrong',
        before: 'Emphasis',
        parse(cx, next, pos) {
          if (
            (next !== 42 && next !== 95) ||
            cx.char(pos + 1) !== next ||
            cx.char(pos - 1) === next ||
            cx.char(pos + 2) === next
          )
            return -1
          const end = chineseStrongEnd(cx, pos)
          if (end === undefined) return -1
          const text = cx.slice(pos + 2, end)
          return cx.addElement(
            cx.elt('StrongEmphasis', pos, end + 2, [
              cx.elt('EmphasisMark', pos, pos + 2),
              ...cx.parser.parseInline(text, pos + 2),
              cx.elt('EmphasisMark', end, end + 2),
            ])
          )
        },
      },
    ],
  },
])

export const componentKinds = {
  StrongEmphasis: 'strong',
  Highlight: 'mark',
  InlineCode: 'inlineCode',
} as const
export type InlineKind = (typeof componentKinds)[keyof typeof componentKinds]
export function inlineKind(name: string): InlineKind | undefined {
  return Object.hasOwn(componentKinds, name) ? componentKinds[name as keyof typeof componentKinds] : undefined
}
export function isInlineKind(kind: string): kind is InlineKind {
  return kind === 'mark' || kind === 'strong' || kind === 'inlineCode'
}

type Tree = ReturnType<typeof mdParser.parse>
const trees = new WeakMap<Text, Tree>()
export function treeFor(doc: Text) {
  let tree = trees.get(doc)
  if (!tree) {
    tree = mdParser.parse(doc.toString())
    trees.set(doc, tree)
  }
  return tree
}

export function inlineBlocks(tree: Tree, offset = 0) {
  const spans: { kind: InlineKind; from: number; to: number }[] = []
  tree.iterate({
    enter({ name, from, to }) {
      if (name === 'Image' || name === 'FencedCode' || name === 'CodeBlock') return false
      const kind = inlineKind(name)
      if (kind) spans.push({ kind, from: from + offset, to: to + offset })
    },
  })
  return spans
}

const formats = {
  StrongEmphasis: '**',
  Emphasis: '*',
  Strikethrough: '~~',
  InlineCode: '`',
  Highlight: '==',
} as const
export type MarkFormat = (typeof formats)[keyof typeof formats]
type Bounds = { from: number; start: number; end: number; to: number }

// Delimiters come from the parsed Markdown, not from a search for the nearest
// stars. This keeps nested marks, code literals and adjacent spans separate.
export function formatsAt(doc: Text, from: number, to: number) {
  const active: Partial<Record<MarkFormat, Bounds>> = {}
  for (let node = treeFor(doc).resolveInner(from, 1); node.parent; node = node.parent) {
    if (!Object.hasOwn(formats, node.name) || node.to < to) continue
    const mark = formats[node.name as keyof typeof formats]
    const first = node.firstChild,
      last = node.lastChild
    if (first && last && first.to <= last.from && (from !== to || (from >= first.to && to <= last.from)))
      active[mark] ??= { from: node.from, to: node.to, start: first.to, end: last.from }
  }
  return active
}
