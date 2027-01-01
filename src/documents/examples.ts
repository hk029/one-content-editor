import { makeDraft } from '@/documents/documents'
import { builtins } from '@/themes/typography'

const figures = { welcome: 'snow.png', markdown: 'map.png' } as const

export async function loadExample(kind: 'welcome' | 'markdown') {
  const figure = figures[kind]
  const [doc, photo] = await Promise.all([fetch(`/examples/${kind}.md`), fetch(`/examples/${figure}`)])
  if (
    !doc.ok ||
    doc.headers.get('content-type')?.includes('text/html') ||
    !photo.ok ||
    !photo.headers.get('content-type')?.startsWith('image/png')
  ) {
    throw Error('无法载入示例，请检查 examples 目录。')
  }
  const [text, image] = await Promise.all([doc.text(), photo.blob()])
  const draft = makeDraft(text, kind === 'markdown' ? 'Markdown 排版测试' : '', { [figure]: image })
  // This sample has its own cover and typography. Leave the user's default for new documents alone.
  const ink = kind === 'welcome' && builtins.find((design) => design.id === 'ink')
  if (ink) draft.settings.articleDesign = ink
  return draft
}
