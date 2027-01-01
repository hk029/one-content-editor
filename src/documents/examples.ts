import { makeDraft } from '@/documents/documents'

export async function loadExample(kind: 'welcome' | 'markdown') {
  const [doc, photo] = await Promise.all([fetch(`/examples/${kind}.md`), fetch('/examples/map.png')])
  if (
    !doc.ok ||
    doc.headers.get('content-type')?.includes('text/html') ||
    !photo.ok ||
    !photo.headers.get('content-type')?.startsWith('image/png')
  ) {
    throw Error('无法载入示例，请检查 examples 目录。')
  }
  const [text, image] = await Promise.all([doc.text(), photo.blob()])
  return makeDraft(text, kind === 'markdown' ? 'Markdown 排版测试' : '', { 'map.png': image })
}
