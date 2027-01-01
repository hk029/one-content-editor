// @vitest-environment node
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { firstDocument } from '@/documents/Notebook'
import { getDraft, getRecent, lastKey, makeDraft, saveDraft, sourceText } from '@/documents/documents'
import {
  coverKey,
  illustrationKey,
  coverSources,
  replaceCoverAsset,
  coverStyle,
  templateSource,
  templatePicture,
  defaultPicture,
  coverText,
  folderCover,
} from '@/cover/coverDesign'
import { cropRatios, dimensions, normalizedCrop, panImage, sourceRect, type CropRatio } from '@/cover/crop'
import {
  defaults,
  deliverImage,
  exampleProfile,
  importProfile,
  preferences,
  savedStorage,
  validateStorage,
} from '@/media/imageStorage'

afterEach(() => vi.unstubAllGlobals())

it('prefers explicit IDs, pins an opened draft before editing and resumes without an extra copy', async () => {
  const state = new Map<string, string>()
  const location = { href: 'http://127.0.0.1:4176/' }
  vi.stubGlobal('window', {
    location,
    history: {
      replaceState: (_s: unknown, _unused: string, url: URL) => {
        location.href = url.href
      },
    },
  })
  vi.stubGlobal('localStorage', {
    setItem: (k: string, v: string) => state.set(k, v),
    getItem: (k: string) => state.get(k),
  })
  const page = { hidden: false }
  vi.stubGlobal('document', page)
  const load = vi.fn(async (path: string) => {
    if (path === '/examples/welcome.md') return new Response('# 欢迎使用\n\n![测试](snow.png)')
    if (path === '/examples/snow.png') return new Response(new Blob(['sample'], { type: 'image/png' }))
    throw Error('unexpected resource')
  })
  vi.stubGlobal('fetch', load)
  const original = await firstDocument()
  expect(original.markdown).toContain('# 欢迎使用')
  expect(await original.assets['snow.png'].text()).toBe('sample')
  expect(load).toHaveBeenCalledTimes(2)
  expect(location.href).toContain('?doc=' + original.id)
  const other = makeDraft('第二篇')
  expect(other.id).not.toBe(original.id)
  await saveDraft(other)
  location.href = 'http://127.0.0.1:4176/?doc=' + other.id
  expect((await firstDocument()).markdown).toBe('第二篇')
  expect(state.get(lastKey)).toBe(other.id)
  const count = (await getRecent()).length
  location.href = 'http://127.0.0.1:4176/'
  expect((await firstDocument()).id).toBe(other.id)
  expect(location.href).toContain('?doc=' + other.id)
  expect((await getRecent()).length).toBe(count)
  expect(load).toHaveBeenCalledTimes(2)
  page.hidden = true
  location.href = 'http://127.0.0.1:4176/?doc=' + original.id
  expect((await firstDocument()).id).toBe(original.id)
  expect(state.get(lastKey)).toBe(other.id)
  location.href = 'http://127.0.0.1:4176/?doc=missing'
  await expect(firstDocument()).rejects.toThrow(/未保存/)
  expect(state.get(lastKey)).toBe(other.id)
})

describe('cover and original document', () => {
  it('uses each template’s default art and respects old text-only drafts', () => {
    const plain = coverStyle({ preset: 'ink' })
    const classic = coverStyle({ preset: 'column' })
    expect(templatePicture({}, classic, 'default')).toEqual({ enabled: true, url: 'default' })
    expect(templatePicture({}, plain, 'default')).toEqual({ enabled: false, url: '' })
    expect(templatePicture({ image: 'none' }, classic, 'default')).toEqual({ enabled: false, url: '' })
    expect(templatePicture({ image: 'none', useImage: true }, classic, 'default').url).toBe('default')
    expect(templatePicture({ useImage: true }, plain, 'default').enabled).toBe(true)
  })
  it('restores the current preset image policy without changing cover text or crop', () => {
    const custom = { image: 'sticker' as const, useImage: true, title: '原来的标题', resolution: 2 as const }
    const restored = { ...custom, ...defaultPicture() }
    expect(restored).toMatchObject({ title: '原来的标题', resolution: 2, image: 'preset' })
    expect(templatePicture(restored, coverStyle({ preset: 'column' }), 'default', 'mine').url).toBe('default')
    expect(templatePicture(restored, coverStyle({ preset: 'ink' }), 'default', 'mine').enabled).toBe(false)
  })
  it('hides only the template artwork and restores the uploaded file after save and reopen', async () => {
    const file = new Blob(['private draft image'], { type: 'image/png' })
    const draft = makeDraft('# 保留正文', '文档', { [illustrationKey]: file })
    const art = {
      image: 'sticker' as const,
      useImage: false,
      title: '原来的标题',
      crop: normalizedCrop({ ratio: 'square', zoom: 1.4 }),
    }
    draft.settings.articleCover = art
    await saveDraft(draft)
    const restored = (await getDraft(draft.id))!
    const value = restored.settings.articleCover!
    expect(value).toEqual(art)
    expect(restored.markdown).toBe(draft.markdown)
    expect(await restored.assets[illustrationKey].text()).toBe('private draft image')
    const theme = coverStyle({ preset: 'coast' })
    expect(templatePicture(value, theme, 'default', 'custom')).toEqual({ enabled: false, url: '' })
    expect(templatePicture({ ...value, useImage: true }, theme, 'default', 'custom')).toEqual({
      enabled: true,
      url: 'custom',
    })
  })
  it('keeps the template illustration when the entire cover is changed more than once', () => {
    const prior = { image: 'sticker' as const, useImage: true }
    const full = { ...prior, image: 'full' as const, templateImage: templateSource(prior) }
    const olderUpload = new Blob(['old template picture'])
    const picture = new Blob(['entire cover'])
    const updated = replaceCoverAsset({ [coverKey]: olderUpload }, full, 'full', picture)
    expect(updated[illustrationKey]).toBe(olderUpload)
    expect(updated[coverKey]).toBe(picture)
    expect(templateSource(full)).toBe('sticker')
    expect(templateSource({ image: 'full' })).toBe('preset')
    expect(templatePicture({ ...full, useImage: false }, coverStyle(), 'default', 'custom').url).toBe('')
  })
  it('keeps a legacy single image usable in either role without migrating the old draft on open', () => {
    const urls = { [coverKey]: 'original' }
    expect(coverSources(urls)).toEqual({ photo: 'original', illustration: 'original' })
    expect(Object.keys(urls)).toEqual([coverKey])
    const sticker = new Blob(['legacy sticker'])
    const full = new Blob(['new photo'])
    expect(replaceCoverAsset({ [coverKey]: sticker }, { image: 'sticker' }, 'full', full)).toEqual({
      [coverKey]: full,
      [illustrationKey]: sticker,
    })
  })
  it('stores the cover and template illustration separately and keeps the existing crop across a reload', async () => {
    const draft = makeDraft('# 封面\n\n我的文章')
    const original = new Blob(['first cover'])
    const sticker = new Blob(['custom art'])
    const crop = normalizedCrop({ ratio: 'portrait', x: 0.35, zoom: 1.6 })
    const settings = { image: 'full' as const, crop }
    const assets = replaceCoverAsset({ [coverKey]: original }, settings, 'sticker', sticker)
    expect(assets[coverKey]).toBe(original)
    draft.assets = assets
    draft.settings.articleCover = { ...settings, image: 'sticker' }
    await saveDraft(draft)
    const saved = (await getDraft(draft.id))!
    expect(saved.settings.articleCover?.crop).toEqual(crop)
    expect(await saved.assets[coverKey].text()).toBe('first cover')
    expect(await saved.assets[illustrationKey].text()).toBe('custom art')
    const replaced = replaceCoverAsset(
      saved.assets,
      saved.settings.articleCover,
      'full',
      new Blob(['second cover'])
    )
    expect(await replaced[illustrationKey].text()).toBe('custom art')
    expect(await replaced[coverKey].text()).toBe('second cover')
    expect(coverSources({ [coverKey]: 'photo', [illustrationKey]: 'art' })).toEqual({
      photo: 'photo',
      illustration: 'art',
    })
  })
  it('preserves an illustration previously cropped as the full cover when picking fresh template art', () => {
    const first = new Blob(['previous'])
    const fresh = new Blob(['new'])
    const assets = replaceCoverAsset(
      { [illustrationKey]: first },
      { image: 'full', crop: normalizedCrop() },
      'sticker',
      fresh
    )
    expect(assets[coverKey]).toBe(first)
    expect(assets[illustrationKey]).toBe(fresh)
  })
  it('keeps the original blob and crop settings separate from body Markdown and other drafts', async () => {
    const source = '# 正文标题\r\n\r\n**正文内容**'
    const file = new File(['unmodified'], '公众号横封面.png', { type: 'image/png' })
    const draft = makeDraft(source, '同名稿', { [coverKey]: file })
    draft.settings.articleCover = {
      title: '封面标题',
      image: 'full',
      crop: normalizedCrop({ ratio: 'portrait', zoom: 2 }),
    }
    const other = makeDraft(source, '同名稿')
    await saveDraft(draft)
    await saveDraft(other)
    const loaded = (await getDraft(draft.id))!
    expect(await loaded.assets[coverKey].text()).toBe('unmodified')
    expect(loaded.settings.articleCover).toEqual(draft.settings.articleCover)
    expect(sourceText(loaded)).toBe(source)
    expect((await getDraft(other.id))?.assets[coverKey]).toBeUndefined()
    expect((await getDraft(other.id))?.settings.articleCover).toBeUndefined()
  })
  it('only auto-selects a single, clearly named cover next to the Markdown', () => {
    const withPath = (path: string) =>
      Object.assign(new File([], path.split('/').at(-1)!), { webkitRelativePath: path })
    const doc = withPath('稿/内容.md'),
      cover = withPath('稿/公众号横封面.png'),
      other = withPath('稿/图/cover.png')
    expect(folderCover(doc, [cover, other])).toBe(cover)
    expect(folderCover(doc, [other])).toBeUndefined()
    expect(folderCover(doc, [cover, withPath('稿/封面.jpg')])).toBeUndefined()
  })
  it('follows the document until a custom cover field is set', () => {
    const defaults = { title: '**原题**', subtitle: '副标题', author: '署名' }
    expect(coverText({}, defaults)).toEqual({ ...defaults, title: '原题' })
    expect(coverText({ title: '只用封面标题', subtitle: '' }, defaults)).toEqual({
      title: '只用封面标题',
      subtitle: '',
      author: '署名',
    })
    expect(coverStyle({ ink: 'url(unsafe)', size: 200 }, 'tech')).toMatchObject({
      ink: '#f3f9ff',
      size: 84,
      preset: 'tech',
    })
  })
  it.each(Object.keys(cropRatios) as CropRatio[])('keeps every crop inside source bounds for %s', (ratio) => {
    for (const [iw, ih] of [
      [120, 4000],
      [997, 903],
      [3800, 118],
      [1800, 766],
    ]) {
      const value = normalizedCrop({ ratio, zoom: 2.5 })
      const output = dimensions(value, 2)
      for (const [dx, dy] of [
        [0, 0],
        [2, -4],
        [-50, 60],
      ]) {
        const r = sourceRect(iw, ih, panImage(iw, ih, value, dx, dy))
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.y).toBeGreaterThanOrEqual(0)
        expect(r.x + r.w).toBeLessThanOrEqual(iw + 1e-8)
        expect(r.y + r.h).toBeLessThanOrEqual(ih + 1e-8)
        expect(r.w / r.h).toBeCloseTo(output.width / output.height, 7)
      }
    }
  })
  it('uses exact WeChat dimensions, preserving the uncropped original for future aspect changes', () => {
    expect(dimensions(undefined)).toEqual({ width: 900, height: 383 })
    expect(dimensions(undefined, 2)).toEqual({ width: 1800, height: 766 })
    expect(sourceRect(1800, 766, normalizedCrop())).toEqual({ x: 0, y: 0, w: 1800, h: 766 })
  })
})

describe('local image settings and opt-in uploads', () => {
  it('keeps tokens out of raw preferences, restoring only an explicitly remembered credential', async () => {
    const user = { ...importProfile(exampleProfile('custom')), token: 'test-only-key' }
    expect(savedStorage(user)).toMatchObject({ mode: 'draft', token: '', rememberUpload: false })
    await preferences(validateStorage(user))
    expect((await preferences()).token).toBe('')
    const remembered = validateStorage({ ...user, rememberUpload: true })
    expect(savedStorage(remembered).token).toBe('')
    await preferences(remembered)
    expect(await preferences()).toMatchObject({ provider: 'custom', mode: 'upload', token: user.token })
    await preferences(validateStorage({ ...remembered, rememberUpload: false }))
    expect((await preferences(undefined, 'custom')).token).toBe('')
  })
  it('only accepts intentional, valid providers and relative paths', () => {
    expect(() => importProfile('{"provider":"picgo"}')).toThrow()
    expect(() => validateStorage({ ...defaults, mode: 'folder', folder: '../other' })).toThrow()
    expect(() =>
      validateStorage({ ...importProfile(exampleProfile('custom')), endpoint: 'http://example.org/foo' })
    ).toThrow()
    expect(() => validateStorage({ ...importProfile(exampleProfile('qiniu')), token: '' })).toThrow()
  })
  it('verifies Qiniu, Lsky and custom response mapping without network calls', async () => {
    const file = new File(['demo'], 'a.jpg', { type: 'image/jpeg' })
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const response = (data: object) => fetcher.mockResolvedValueOnce(Response.json(data))
    const host = (p: 'qiniu' | 'lsky' | 'custom') =>
      validateStorage({ ...importProfile(exampleProfile(p)), token: 'example-only-key' })
    response({ key: 'articles/a.jpg' })
    expect(await deliverImage(host('qiniu'), file, 'a.jpg')).toBe('https://cdn.example.com/articles/a.jpg')
    response({ data: { links: { url: 'https://images.example.org/lsky.jpg' } } })
    expect(await deliverImage(host('lsky'), file, 'a.jpg')).toBe('https://images.example.org/lsky.jpg')
    response({ data: { url: 'https://images.example.org/user.jpg' } })
    expect(await deliverImage(host('custom'), file, 'a.jpg')).toBe('https://images.example.org/user.jpg')
    response({ data: { url: 'https://images.example.org/file?token=example-only-key' } })
    await expect(deliverImage(host('custom'), file, 'a.jpg')).rejects.toThrow(/凭证/)
    expect(
      fetcher.mock.calls.every(([, init]) => init.credentials === 'omit' && init.redirect === 'error')
    ).toBe(true)
  })
})
