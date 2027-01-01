// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorState, type TransactionSpec } from '@codemirror/state'
import { history, undo, undoDepth } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { getDraft, getRecent, makeDraft, saveDraft, sameDraft } from '@/documents/documents'
import type { Notebook } from '@/documents/Notebook'
import { builtins, normalizeDesign, reading, saveTemplate } from '@/themes/typography'
import type { ArticleTheme } from '@/themes/useArticleTheme'
import { applyText, parseStyle, styleSource, syncAction } from '@/workspace/sync'
import { imagePaths, type Link, type Links, type StyleLink } from '@/workspace/files'
import { useFileSync } from '@/workspace/useFileSync'
import * as service from '@/workspace/files'

const file: Link = { workspace: 'current', path: '文稿/周末.md', version: 'v1', base: '周末' }
it('distinguishes a conflict from an acknowledged edit and a formatting-only change', () => {
  expect(syncAction(file, '周末')).toBe('idle')
  expect(syncAction(file, 'local')).toBe('write')
  expect(syncAction(file, 'local', undefined, false)).toBe('idle')
  expect(syncAction(file, '周末', 'disk')).toBe('apply')
  expect(syncAction(file, 'local', 'local')).toBe('ack')
  expect(syncAction(file, 'local', '周末')).toBe('rebase')
  expect(syncAction(file, 'local', 'disk')).toBe('conflict')
})

it('persists the binding in the draft, keeps content out of recent documents and supports detachment', async () => {
  const draft = makeDraft(file.base)
  const bound = { ...draft, files: { md: file } }
  expect(sameDraft(draft, bound)).toBe(false)
  const saved = await saveDraft(bound)
  const item = (await getRecent()).find((d) => d.id === draft.id)
  expect(item?.file).toEqual({ workspace: file.workspace, path: file.path })
  expect((await getDraft(draft.id))?.files).toEqual({ md: file })
  await saveDraft({ ...draft, ...saved })
  expect((await getRecent()).find((d) => d.id === draft.id)?.file).toBeUndefined()
})

it('filters remote, hidden and parent-relative images from the file proxy', () => {
  expect(
    imagePaths(
      '![a](./配图/a.png)\n![b](配图/a.png)\n![](https://example.org/b.jpg)\n![](.x/x.bmp)\n![](../y.gif)\n![](f.svg)'
    )
  ).toEqual(['配图/a.png'])
})

it('round-trips the six community styles, keeps unrelated rules and rejects invalid CSS', () => {
  for (const design of builtins) {
    const css = styleSource(design)
    const parsed = parseStyle(design, css)
    expect(styleSource(parsed), design.name).toBe(css)
  }
  const current = { ...reading, customCss: 'p { font-size: 18px; }' }
  const result = parseStyle(current, '#write blockquote { color: #654123; }')
  expect(result.customCss).toContain('font-size: 18px')
  expect(result.customCss).toContain('#654123')
  expect(() => parseStyle(current, '')).toThrow()
  expect(() => parseStyle(current, 'p{ color: ')).toThrow()
})

function editor(text: string, onChange?: (value: string) => void) {
  let state = EditorState.create({ doc: text, extensions: [history()] })
  return {
    composing: false,
    get state() {
      return state
    },
    dispatch(spec: TransactionSpec) {
      state = state.update(spec).state
      onChange?.(state.doc.toString())
    },
  } as unknown as EditorView
}

it('does not reset the cursor or merge external changes into a typing undo group', () => {
  const view = editor('周末的早晨')
  view.dispatch({ selection: { anchor: 1 }, changes: { from: view.state.doc.length, insert: '。' } })
  expect(applyText(view, '旧文稿', '新稿')).toBe(false)
  expect(applyText(view, '周末的早晨。', '周末的清晨。')).toBe(true)
  expect(view.state.selection.main.head).toBe(1)
  expect(undoDepth(view.state)).toBe(2)
  expect(undo(view)).toBe(true)
  expect(view.state.doc.toString()).toBe('周末的早晨。')
})

describe('file sync under concurrent edits', () => {
  let root: Root
  let sync: ReturnType<typeof useFileSync>
  let current: EditorView
  let links: Links | undefined
  const notify = vi.fn()
  const select = vi.fn()
  const start = makeDraft(file.base)
  function Session({
    initial,
    directory = 'current',
    text = file.base,
    design = reading,
  }: {
    initial: Links
    directory?: string
    text?: string
    design?: typeof reading
  }) {
    const [files, setFiles] = useState<Links | undefined>(initial)
    const [markdown, change] = useState(text)
    const point = useRef<EditorView>()
    const beforeSwitch = useRef<() => Promise<void>>()
    point.current ??= editor(text, change)
    current = point.current
    links = files
    sync = useFileSync(
      {
        draft: { ...start, markdown, files },
        editor: point,
        setFiles,
        jobs: 0,
        notify,
        addMedia: vi.fn(),
        book: { state: '已保存', beforeSwitch } as Notebook,
        theme: { design, refresh: vi.fn(), select } as unknown as ArticleTheme,
      },
      directory
    )
    return null
  }
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    root = createRoot(document.createElement('div'))
    vi.spyOn(service, 'write').mockResolvedValue({ path: file.path, version: 'v3', eol: '\n' })
    vi.spyOn(service, 'poll').mockResolvedValue({ unchanged: true, version: 'v1' })
    vi.spyOn(service, 'readImages').mockResolvedValue({})
    notify.mockReset()
    select.mockReset()
  })
  afterEach(() => {
    act(() => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })
  async function run(kind: 'md' | 'css' = 'md', keep = false) {
    await act(async () => {
      await sync.run(kind, keep)
    })
  }
  it('pauses on a double edit and saves an unlinked browser copy before adopting the disk version', async () => {
    vi.mocked(service.poll).mockResolvedValue({ path: file.path, version: 'v2', content: '周末去看海' })
    await act(async () => root.render(<Session initial={{ md: file }} text="周末去爬山" />))
    await run()
    expect(sync.issues.md?.conflict).toBe(true)
    expect(current.state.doc.toString()).toBe('周末去爬山')
    expect(service.write).not.toHaveBeenCalled()
    await run('md', true)
    const item = (await getRecent()).find((row) => row.name.includes('同步前副本'))
    expect(item).toBeDefined()
    const backup = await getDraft(item!.id)
    expect(backup?.markdown).toBe('周末去爬山')
    expect(backup?.files).toBeUndefined()
    expect(current.state.doc.toString()).toBe('周末去看海')
    expect(links?.md).toMatchObject({ version: 'v2', base: '周末去看海' })
    expect(sync.issues.md).toBeUndefined()
    expect(service.write).not.toHaveBeenCalled()
  })
  it('ignores a late read when the writer has typed during the request', async () => {
    await act(async () => root.render(<Session initial={{ md: file }} />))
    let finish!: (data: { path: string; version: string; content: string }) => void
    vi.mocked(service.poll).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const pending = sync.run('md')
    act(() => current.dispatch({ changes: { from: 2, insert: '写稿' } }))
    await act(async () => {
      finish({ path: file.path, version: 'v2', content: '外部稿' })
      await pending
    })
    expect(current.state.doc.toString()).toBe('周末写稿')
    expect(links?.md?.version).toBe('v1')
    expect(service.write).not.toHaveBeenCalled()
  })
  it('uses the acknowledged disk version and does not rewrite the same value on the next poll', async () => {
    await act(async () => root.render(<Session initial={{ md: file }} />))
    act(() => current.dispatch({ changes: { from: 2, insert: '读书' } }))
    await run()
    expect(service.write).toHaveBeenCalledWith(file, '周末读书', 'v1')
    expect(links?.md).toMatchObject({ base: '周末读书', version: 'v3' })
    await run()
    expect(service.write).toHaveBeenCalledTimes(1)
  })
  it('never reads a different workspace or sends its edits there', async () => {
    await act(async () => root.render(<Session initial={{ md: file }} text="另一个目录" directory="other" />))
    await run()
    expect(service.poll).not.toHaveBeenCalled()
    expect(service.write).not.toHaveBeenCalled()
  })
  it('keeps the last valid theme during an incomplete CSS save and recovers after correction', async () => {
    const design = saveTemplate(normalizeDesign(reading), '来自文件', true)
    const style: StyleLink = {
      ...file,
      path: '主题.css',
      base: styleSource(design),
      source: design,
      templateId: design.id,
      twoWay: false,
    }
    vi.mocked(service.poll).mockResolvedValue({ path: style.path, version: 'v2', content: '#write { ' })
    await act(async () => root.render(<Session initial={{ css: style }} design={design} />))
    await run('css')
    expect(sync.issues.css).toBeTruthy()
    expect(select).not.toHaveBeenCalled()
    vi.mocked(service.poll).mockResolvedValue({
      path: style.path,
      version: 'v3',
      content: '#write { --article-primary: #704836; }',
    })
    await run('css')
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ id: design.id, primary: '#704836' }))
    expect(links?.css?.version).toBe('v3')
    expect(service.write).not.toHaveBeenCalled()
  })
})
