import { isolateHistory } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import type { ArticleDesign } from '@/themes/typography'
import { exportArticleCss, importArticleCss } from '@/themes/articleCssFile'
import type { Link } from './files'

// Compare both sides with the last acknowledged version. Arrival order must
// never decide which author's changes to keep.
export function syncAction(file: Link, local: string, remote?: string, writeBack = true) {
  if (remote === undefined) return local === file.base || !writeBack ? 'idle' : 'write'
  if (remote === local) return 'ack'
  if (file.base === local) return 'apply'
  if (remote === file.base) return 'rebase'
  return 'conflict'
}

export function styleSource(design: ArticleDesign) {
  // A template ID is local to a browser. A file tracks the article styling,
  // independently of renames, the selected cover and storage IDs.
  return exportArticleCss({ ...design, id: 'local-linked' })
}
export function parseStyle(source: ArticleDesign, content: string) {
  // A short handwritten file may change a single component. Keep any
  // existing custom rules outside that component when applying the override.
  if (!content.trim()) throw Error('CSS 文件暂时为空，已保留上一次的样式。')
  const full = /^\s*\/\* layout-workbench-v1 /.test(content)
  const result = importArticleCss(
    source,
    !full && source.customCss ? source.customCss + '\n' + content : content
  )
  if (result.error) throw Error(result.error)
  if (result.skipped.length)
    throw Error('存在未支持的规则，已保留原样式。请检查 ' + result.skipped.slice(0, 3).join('、'))
  return result.design
}

export function textChange(old: string, next: string) {
  let from = 0,
    end = old.length,
    after = next.length
  while (from < end && from < after && old[from] === next[from]) from++
  while (end > from && after > from && old[end - 1] === next[after - 1]) {
    end--
    after--
  }
  return { from, to: end, insert: next.slice(from, after) }
}

export function applyText(view: EditorView | undefined, expected: string, next: string) {
  if (!view || view.composing || view.state.doc.toString() !== expected) return false
  if (expected !== next)
    view.dispatch({ changes: textChange(expected, next), annotations: isolateHistory.of('full') })
  return true
}
