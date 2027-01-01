// @vitest-environment jsdom
import { act, StrictMode, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StyleSettings } from '@/app/types'
import { makeDraft } from '@/documents/documents'
import { ComponentShelf } from '@/themes/ComponentShelf'
import { CurrentTheme } from '@/themes/CurrentTheme'
import { useArticlePanel } from '@/editor/useArticlePanel'
import { useArticleTheme, type ArticleTheme } from '@/themes/useArticleTheme'
import {
  availableThemeName,
  builtins,
  defaultDesign,
  normalizeDesign,
  personalTemplates,
  reading,
  saveTemplate,
  type ArticleDesign,
} from '@/themes/typography'
import { coverStyle } from '@/cover/coverDesign'
import { type BlockRef } from '@/editor/blocks'

describe('read-only presets and editable personal themes', () => {
  let root: Root, host: HTMLDivElement
  let current: ArticleTheme
  let state: Partial<StyleSettings>
  let mount = 0
  const notify = vi.fn()
  function Editor({
    doc,
    start,
    selected,
  }: {
    doc: string
    start: Partial<StyleSettings>
    selected?: BlockRef
  }) {
    const [settings, setSettings] = useState(start)
    state = settings
    const patch = (next: Partial<StyleSettings>) => setSettings((old) => ({ ...old, ...next }))
    const panel = useArticlePanel(true)
    const theme = useArticleTheme(
      doc,
      normalizeDesign(settings.articleDesign),
      settings.articleThemeEdit,
      patch,
      notify
    )
    current = theme
    return (
      <>
        <CurrentTheme key={theme.design.id} theme={theme} />
        {selected && (
          <ComponentShelf
            panel={{ ...panel, selected }}
            kind={selected.kind}
            design={theme.design}
            onKind={vi.fn()}
            notify={notify}
            choices={settings.articleBlocks ?? []}
            onChoices={(articleBlocks) => patch({ articleBlocks })}
            onChange={theme.change}
          />
        )}
      </>
    )
  }
  function open(
    start: Partial<StyleSettings> = { articleDesign: reading },
    doc = 'original',
    selected?: BlockRef
  ) {
    act(() =>
      root.render(
        <StrictMode>
          <Editor key={++mount} doc={doc} start={start} selected={selected} />
        </StrictMode>
      )
    )
  }
  function edit(change: Partial<ArticleDesign>) {
    act(() => current.change({ ...current.design, ...change }))
  }
  function click(label: string) {
    const button = Array.from(host.querySelectorAll('button')).find(
      (b) => b.getAttribute('aria-label') === label || b.textContent === label
    )
    expect(button).toBeDefined()
    act(() => button!.click())
  }
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    host = document.body.appendChild(document.createElement('div'))
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    notify.mockClear()
    localStorage.clear()
  })

  it('only forks on a real style edit, then edits that copy across rename and reopening', () => {
    open()
    edit({ fontSize: reading.fontSize })
    act(() => current.select(builtins[1]))
    act(() => current.select(reading))
    expect(personalTemplates()).toHaveLength(0)
    edit({ primary: '#315348' })
    const id = current.design.id
    expect(current.design.name).toBe('阅读手记 副本')
    expect(id).toMatch(/^local-/)
    for (const fontSize of [17, 18, 19]) edit({ fontSize })
    expect(() => current.rename('   ')).toThrow()
    expect(() => current.rename('绿金专栏')).toThrow()
    act(() => current.rename('  日常读书  '))
    open(JSON.parse(JSON.stringify(state)))
    edit({ gap: 17 })
    expect(personalTemplates()).toEqual([current.design])
    expect(current.design).toMatchObject({ id, name: '日常读书', primary: '#315348', gap: 17, fontSize: 19 })
    expect(current.base).toEqual(normalizeDesign(reading))
    expect(defaultDesign()).toEqual(reading)
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('promotes a picked highlight to the theme and preserves other pinned blocks only in the draft', () => {
    const fixed = [{ from: 22, to: 28, kind: 'mark' as const, variant: 'outline' }]
    open({ articleDesign: reading, articleBlocks: fixed }, 'original', { from: 2, to: 8, kind: 'mark' })
    click('浅色标记')
    expect(personalTemplates()).toHaveLength(0)
    click('圆角标签')
    expect(personalTemplates()[0].markStyle).toBe('pill')
    expect(state.articleBlocks).toEqual(fixed)
    expect(state.articleThemeEdit?.base.markStyle).toBe('soft')
    click('固定此处')
    expect(state.articleBlocks).toHaveLength(2)
    click('荧光笔')
    expect(state.articleBlocks?.[1].variant).toBe('vivid')
    expect(personalTemplates()).toHaveLength(1)
    expect(personalTemplates()[0]).not.toHaveProperty('articleBlocks')
    click('恢复此处')
    expect(state.articleBlocks).toEqual(fixed)
    act(() => current.makeDefault())
    const fresh = makeDraft('==另一份文稿==')
    expect(fresh.settings.articleDesign?.markStyle).toBe('vivid')
    expect(fresh.settings.articleBlocks).toBeUndefined()
    expect(fresh.settings.articleThemeEdit).toBeUndefined()
    edit({ fontSize: 20 })
    expect(defaultDesign().fontSize).toBe(20)
    expect(personalTemplates()).toHaveLength(1)
    expect(fresh.settings.articleDesign?.fontSize).toBe(reading.fontSize)
    expect(makeDraft().settings.articleDesign?.fontSize).toBe(20)
  })

  it('recognizes a real change on a previously pinned component even when returning to the family default', () => {
    const selected = { from: 2, to: 8, kind: 'mark' as const }
    open(
      { articleDesign: reading, articleBlocks: [{ ...selected, variant: 'outline' }] },
      'original',
      selected
    )
    click('细框标记')
    expect(personalTemplates()).toHaveLength(0)
    click('浅色标记')
    expect(personalTemplates()).toHaveLength(1)
    expect(personalTemplates()[0].markStyle).toBe('soft')
    expect(state.articleBlocks?.[0].variant).toBe('soft')
    expect(state).not.toHaveProperty('picked')
  })

  it('saves to the same personal template after switching themes, reopening or changing drafts', () => {
    const original = saveTemplate(reading, '个人笔记', true)
    open({ articleDesign: original })
    edit({ inlineCodeStyle: 'dark' })
    expect(current.design).toMatchObject({ id: original.id, name: original.name, inlineCodeStyle: 'dark' })
    const oldDoc = state
    open(JSON.parse(JSON.stringify(state)), 'duplicate')
    edit({ quote: 'line' })
    expect(oldDoc.articleDesign?.quote).toBe('center')
    expect(personalTemplates()).toEqual([current.design])
    act(() => current.select(builtins[1]))
    const saved = personalTemplates()[0]
    act(() => current.select(saved))
    edit({ titleSize: 31 })
    expect(personalTemplates()).toEqual([current.design])
    expect(current.design).toMatchObject({
      id: original.id,
      name: original.name,
      inlineCodeStyle: 'dark',
      quote: 'line',
      titleSize: 31,
    })
    expect(notify).not.toHaveBeenCalled()
  })

  it('copies on request only, activates the independent copy and preserves the default and local pins', () => {
    const original = saveTemplate(
      { ...reading, cover: coverStyle({ preset: 'ink' }), customCss: 'h1 { color: blue; }' },
      '个人笔记',
      true
    )
    const pin = [{ kind: 'mark' as const, from: 4, to: 10, variant: 'pill' }]
    open({ articleDesign: original, articleBlocks: pin, articleCover: { title: '文稿标题' } })
    act(() => current.makeDefault())
    expect(host.textContent).toContain('自动保存')
    click('复制当前模板')
    const copy = current.design
    expect(copy.id).not.toBe(original.id)
    expect(copy).toEqual({ ...original, id: copy.id, name: '个人笔记 副本' })
    expect(state.articleBlocks).toEqual(pin)
    expect(state.articleCover?.title).toBe('文稿标题')
    expect(personalTemplates()).toEqual([copy, original])
    expect(defaultDesign()).toEqual(original)
    edit({ titleSize: 31 })
    expect(personalTemplates()[0]).toMatchObject({ id: copy.id, titleSize: 31 })
    expect(personalTemplates()[1]).toEqual(original)
    act(() => current.restore())
    expect(current.design).toEqual(original)
    click('复制当前模板')
    expect(current.design.name).toBe('个人笔记 副本 2')
    act(() => current.rename('周末读书'))
    edit({ gap: 18 })
    expect(personalTemplates()).toHaveLength(3)
    expect(personalTemplates()[0]).toMatchObject({ name: '周末读书', gap: 18 })
  })

  it('copies another template from the list without mixing in the active layout or changing list order on edit', () => {
    const other = saveTemplate({ ...reading, gap: 23 }, '长文版', true)
    const active = saveTemplate({ ...reading, primary: '#114477' }, '蓝色版', true)
    open({ articleDesign: active })
    act(() => current.copy(other))
    const copy = current.design
    expect(copy).toEqual({ ...other, id: copy.id, name: '长文版 副本' })
    act(() => current.select(other))
    edit({ fontSize: 19 })
    expect(personalTemplates().map((t) => t.id)).toEqual([copy.id, active.id, other.id])
    expect(personalTemplates()[2].fontSize).toBe(19)
    act(() => current.restore())
    expect(personalTemplates()).toEqual([copy, active, other])
  })

  it('keeps both the original and current document intact when explicit copying fails', () => {
    const original = saveTemplate(reading, '个人笔记', true)
    open({ articleDesign: original })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    click('复制当前模板')
    expect(current.design).toEqual(original)
    expect(personalTemplates()).toEqual([original])
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('复制失败'))
  })

  it('merges only the touched fields into a newer version of a custom theme', () => {
    open()
    edit({ gap: 21 })
    const elsewhere = saveTemplate(
      { ...current.design, gap: 29, cover: coverStyle({ preset: 'tech' }) },
      '另一窗口的模板',
      false
    )
    expect(() => current.rename('冲突')).toThrow()
    edit({ fontSize: 17 })
    expect(personalTemplates()).toEqual([{ ...elsewhere, fontSize: 17 }])
    expect(current.design).toMatchObject({ id: elsewhere.id, name: elsewhere.name, gap: 21, fontSize: 17 })
    expect(current.modified).toBe(true)
    act(() => current.restore())
    expect(current.design).toEqual(personalTemplates()[0])
    expect(current.modified).toBe(false)
  })

  it('saves component, CSS and cover changes to the same manually created template', () => {
    const personal = saveTemplate(reading, '手动建立', true)
    open({ articleDesign: personal }, 'next', { kind: 'mark', from: 3, to: 9 })
    click('圆角标签')
    const saved = personalTemplates()[0]
    expect(saved).toMatchObject({ id: personal.id, markStyle: 'pill' })
    edit({ id: builtins[1].id, name: '其他模板', customCss: 'p { font-weight: 600; }' })
    edit({ cover: coverStyle({ preset: 'minimal' }) })
    expect(personalTemplates()).toEqual([current.design])
    expect(current.design).toMatchObject({
      id: personal.id,
      name: '手动建立',
      cover: { preset: 'minimal' },
      markStyle: 'pill',
      customCss: 'p { font-weight: 600; }',
    })
  })

  it('treats an imported CSS identity as a style and leaves text, uploads and cover data out', () => {
    open({ articleDesign: reading, articleCover: { title: '仅本文标题', image: 'full' } })
    edit({ ...builtins[1], cover: reading.cover, customCss: 'p { font-weight: 600; }' })
    expect(current.design.name).toBe('阅读手记 副本')
    expect(current.design.primary).toBe(builtins[1].primary)
    edit({ cover: coverStyle({ preset: 'ink' }) })
    expect(personalTemplates()).toHaveLength(1)
    expect(personalTemplates()[0].cover?.preset).toBe('ink')
    expect(current.design.customCss).toContain('font-weight')
    expect(JSON.stringify(personalTemplates())).not.toContain('仅本文标题')
    expect(state.articleCover?.title).toBe('仅本文标题')
    act(() => current.select(current.base))
    expect(current.design).toEqual(normalizeDesign(reading))
    expect(personalTemplates()).toHaveLength(1)
  })

  it('keeps the draft usable when storage is full without overwriting an original', () => {
    const original = saveTemplate(reading, '个人笔记', true)
    open({ articleDesign: original })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    edit({ primary: '#444444' })
    expect(current.modified).toBe(true)
    expect(current.design.primary).toBe('#444444')
    expect(state.articleThemeEdit?.unsavedFrom).toEqual(original)
    expect(personalTemplates()).toEqual([original])
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('仅应用到本文'))
    open(JSON.parse(JSON.stringify(state)))
    edit({ fontSize: 17 })
    expect(personalTemplates()).toHaveLength(1)
    expect(personalTemplates()[0]).toMatchObject({ id: original.id, primary: '#444444', fontSize: 17 })
    expect(state.articleThemeEdit?.unsavedFrom).toBeUndefined()
  })

  it('handles long titles and leaves damaged template data untouched', () => {
    const title = '长'.repeat(24) + '🎨长笔记'
    const a = saveTemplate(reading, availableThemeName(title), true)
    expect(a.name).toBe('长'.repeat(24) + ' 副本')
    expect(availableThemeName(title)).toBe('长'.repeat(23) + ' 副本 2')
    const key = localStorage.key(0)!
    localStorage.setItem(key, 'incomplete')
    open()
    edit({ gap: 24 })
    expect(localStorage.getItem(key)).toBe('incomplete')
    expect(current.modified).toBe(true)
  })
})
