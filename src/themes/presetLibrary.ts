import type { ArticleDesign } from '@/themes/typography'
import type { Collection } from '@/extensions/api'
import { registerThemes } from '@/extensions/registry'
import plugins from '@workbench-plugins'
export { collections, type Collection } from '@/extensions/api'

const core = new Map<string, { group: Collection; note: string }>([
  ['reading', { group: 'books', note: '宋体标题、居中引文，适合长文和读书笔记' }],
  ['column', { group: 'press', note: '绿金章号、细线表格，适合专栏和分析' }],
  ['tech', { group: 'clean', note: '蓝色小标题、深色代码，适合技术教程' }],
  ['minimal', { group: 'clean', note: '黑白标题、紧凑段距，适合产品更新' }],
  ['ink', { group: 'books', note: '宋体正文、朱红重点，适合散文和人物故事' }],
])
const extra = registerThemes(plugins, [...core.keys()])
export function collectionOf(id: string): Collection {
  return (core.get(id) ?? extra.get(id))?.group ?? 'books'
}
export function presetNote(id: string) {
  return (core.get(id) ?? extra.get(id))?.note ?? ''
}
export function libraryDesigns(base: ArticleDesign): ArticleDesign[] {
  return [...extra.values()].map(({ design }) => ({ ...base, ...design }))
}
