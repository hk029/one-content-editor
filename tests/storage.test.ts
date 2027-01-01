// @vitest-environment node
// fake-indexeddb uses structuredClone. Use native Blob/File so the clone preserves their bytes.
import 'fake-indexeddb/auto'
import { it, expect, describe } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { markdownPackage } from '@/media/media'
import { sameDraft, saveDraft, getDraft, makeDraft, getRecent, ConflictError } from '@/documents/documents'

describe('Local drafts and downloads', () => {
  it('does not treat opening the card preview or an equivalent re-render as an edit', () => {
    const a = makeDraft('保持原稿')
    const view = { ...a, settings: { ...a.settings, mode: 'cards' as const } }
    expect(sameDraft(a, view)).toBe(true)
    expect(sameDraft(a, { ...view, markdown: '改过的内容' })).toBe(false)
    expect(
      sameDraft(a, {
        ...view,
        settings: { ...view.settings, articleDesign: { ...a.settings.articleDesign!, gap: 9 } },
      })
    ).toBe(false)
    expect(sameDraft(a, { ...view, assets: { 'image.png': new Blob(['图']) } })).toBe(false)
  })
  it('opens a legacy article-mode draft for writing with its original text, style and images', async () => {
    const source = '# 保留原稿\n\n![图](a.png)'
    const original = makeDraft(source, '旧稿', { 'a.png': new Blob(['png']) })
    // Represent a pre-migration record without allowing new views to use the removed mode.
    Object.assign(original.settings, { mode: 'article' })
    original.settings.articleDesign = { ...original.settings.articleDesign!, fontSize: 19 }
    const saved = await saveDraft(original)
    const loaded = await getDraft(original.id)
    expect(loaded?.settings.mode).toBe('write')
    expect(loaded?.markdown).toBe(source)
    expect(loaded?.settings.articleDesign).toEqual(original.settings.articleDesign)
    expect(await loaded?.assets['a.png'].text()).toBe('png')
    expect(loaded?.revision).toBe(saved.revision)
  })
  it('refuses to overwrite a newer edit in a second tab and reopens in writing mode', async () => {
    const d = makeDraft('# 初稿')
    d.settings.mode = 'cards'
    const snapshot = { ...d, ...(await saveDraft(d)) }
    const edit = { ...snapshot, markdown: '# 新的一版' }
    await saveDraft(edit, false)
    await expect(saveDraft({ ...snapshot, markdown: '# 另一窗口的旧稿' })).rejects.toBeInstanceOf(
      ConflictError
    )
    const loaded = await getDraft(d.id)
    expect(loaded?.markdown).toBe(edit.markdown)
    expect(loaded?.settings.mode).toBe('write')
    expect((await getRecent()).find((x) => x.id === d.id)?.name).toBe('新的一版')
  })
  it('archives the original source and only used assets, never a parent directory', async () => {
    const files = {
      '配图/图.png': new Blob(['used']),
      '旧图.png': new Blob(['old']),
      '../tmp/out.png': new Blob(['safe']),
    }
    const md = '我的内容\r\n\r\n![新图](配图/图.png)\r\n'
    const archive = async (source: string) =>
      unzipSync(new Uint8Array(await (await markdownPackage('文章', source, files)).arrayBuffer()))
    const out = await archive(md)
    expect(Object.keys(out).sort()).toEqual(['文章.md', '配图/图.png'])
    expect(strFromU8(out['文章.md'])).toBe(md)
    expect(strFromU8(out['配图/图.png'])).toBe('used')
    const other = await archive('![](../tmp/out.png)')
    expect(Object.keys(other).some((k) => k.includes('..'))).toBe(false)
  })
})
