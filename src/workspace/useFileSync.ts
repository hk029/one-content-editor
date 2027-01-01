import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { EditorView } from '@codemirror/view'
import type { Notebook } from '@/documents/Notebook'
import { labelOf, saveDraft, sourceText, type Draft } from '@/documents/documents'
import type { Media } from '@/media/media'
import type { ArticleTheme } from '@/themes/useArticleTheme'
import { availableThemeName, personalTemplates, saveTemplate, type ArticleDesign } from '@/themes/typography'
import { applyText, parseStyle, styleSource, syncAction } from './sync'
import {
  lf,
  poll,
  readImages,
  storeImages,
  write,
  type Kind,
  type Link,
  type Links,
  type StyleLink,
} from './files'

export type Context = {
  draft: Draft
  setFiles: Dispatch<SetStateAction<Links | undefined>>
  editor: MutableRefObject<EditorView | undefined>
  book: Notebook
  theme: ArticleTheme
  notify: (message: string) => void
  addMedia: (assets: Media) => void
  jobs: number
}
export type FileIssue = { message: string; conflict?: boolean }
type Issues = Partial<Record<Kind, FileIssue>>
const conflict: FileIssue = {
  message: '两边都改过，已暂停。可先保留副本再载入磁盘版，或解除关联继续编辑。',
  conflict: true,
}
export const reason = (e: unknown) => (e instanceof Error ? e.message : '文件操作失败，请检查本机服务。')
const isStyle = (file: Link): file is StyleLink => 'templateId' in file
function localText(ctx: Context, file: Link) {
  return isStyle(file) ? styleSource(ctx.theme.design) : ctx.draft.markdown
}
function paused(ctx: Context, file: Link) {
  return isStyle(file) && ctx.theme.design.id !== file.templateId
}
function pending(ctx: Context, file: Link) {
  return !paused(ctx, file) && (!isStyle(file) || file.twoWay) && localText(ctx, file) !== file.base
}
function adoptStyle(ctx: Context, file: StyleLink, next: ArticleDesign, keep: boolean) {
  const { theme } = ctx
  const stored = personalTemplates().find((x) => x.id === file.templateId)
  // Another document may have edited the shared template since our last read.
  // In that case, preserve its edits and give this linked document its own ID.
  const fork = keep || !stored || styleSource(stored) !== styleSource(theme.design)
  const name = stored?.name ?? theme.design.name
  const saved = saveTemplate(
    { ...next, cover: theme.design.cover, id: file.templateId },
    fork ? availableThemeName(name) : name,
    fork
  )
  theme.refresh()
  theme.select(saved)
  return saved
}

export function useFileSync(ctx: Context, workspace?: string) {
  const [issues, setIssues] = useState<Issues>({})
  const ref = useRef(ctx)
  const alive = useRef(true)
  const jobs = useRef<Partial<Record<Kind, Promise<void>>>>({})
  const enabled = useRef(workspace)
  useLayoutEffect(() => {
    ref.current = ctx
    enabled.current = workspace
  })
  useLayoutEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  function report(kind: Kind, issue?: FileIssue) {
    if (!alive.current) return
    setIssues((all) => (all[kind]?.message === issue?.message ? all : { ...all, [kind]: issue }))
  }
  function setLink(kind: Kind, file?: Link | StyleLink, expected?: Link) {
    if (!alive.current) return
    ctx.setFiles((all) => {
      if (expected && all?.[kind] !== expected) return all
      return { ...all, [kind]: file }
    })
    report(kind)
  }
  async function sync(kind: Kind, file: Link, keep: boolean, leaving: boolean) {
    const start = ref.current
    const same = () =>
      alive.current &&
      ref.current.draft.files?.[kind] === file &&
      file.workspace === enabled.current &&
      !paused(ref.current, file)
    if (!same() || start.jobs || start.editor.current?.composing) return
    if (!leaving && start.book.state !== '已保存') return
    const current = localText(start, file)
    const fresh = () =>
      same() &&
      localText(ref.current, file) === current &&
      !ref.current.editor.current?.composing &&
      !ref.current.jobs
    const css = isStyle(file)
    const disk = await poll(file)
    if (!fresh()) return
    const content = 'content' in disk ? lf(disk.content) : undefined
    const parsed = css && content !== undefined ? parseStyle(file.source, content) : undefined
    const value = parsed ? styleSource(parsed) : content
    const action = syncAction(file, current, value, !css || file.twoWay)
    if (action === 'conflict' && !keep) {
      report(kind, conflict)
      return
    }
    if (action === 'write') {
      if (!css) await storeImages(file, current, start.draft.assets, file.base)
      if (!fresh()) return
      const result = await write(file, css ? current : sourceText(start.draft), file.version)
      // Even if the user has kept typing, record the exact snapshot written.
      if (same()) setLink(kind, { ...file, version: result.version, base: current }, file)
      return
    }
    if (action === 'idle') {
      report(kind)
      return
    }
    if (action === 'ack' || action === 'rebase') {
      setLink(kind, { ...file, version: disk.version, base: action === 'ack' ? current : file.base }, file)
      return
    }
    if (value === undefined || leaving) return
    if (keep) {
      const copy = {
        ...start.draft,
        id: crypto.randomUUID(),
        revision: 0,
        files: undefined,
        name: labelOf(start.draft) + ' · 同步前副本',
      }
      await saveDraft(copy)
      if (!fresh()) return
      start.notify('已在文档列表保留同步前的副本。')
    }
    if (css && parsed) {
      const selected = adoptStyle(ref.current, file, parsed, keep)
      const next: StyleLink = {
        ...file,
        templateId: selected.id,
        base: styleSource(selected),
        version: disk.version,
      }
      setLink(kind, next, file)
    } else if (!css) {
      if (!applyText(start.editor.current, current, value)) return
      setLink(kind, { ...file, version: disk.version, base: value }, file)
      void readImages(file, value, start.draft.assets).then((media) => {
        if (!alive.current || ref.current.draft.files?.md?.path !== file.path) return
        const added = Object.fromEntries(
          Object.entries(media).filter(([key]) => !Object.hasOwn(ref.current.draft.assets, key))
        )
        if (Object.keys(added).length) ref.current.addMedia(added)
      })
    }
  }
  function run(kind: Kind, keep = false, leaving = false): Promise<void> {
    const file = ref.current.draft.files?.[kind]
    const running = jobs.current[kind]
    if (running) return keep || leaving ? running.then(() => run(kind, keep, leaving)) : running
    if (!file) return Promise.resolve()
    const promise = sync(kind, file, keep, leaving)
      .catch((e) => {
        if (ref.current.draft.files?.[kind] === file) report(kind, { message: reason(e) })
      })
      .finally(() => {
        delete jobs.current[kind]
      })
    jobs.current[kind] = promise
    return promise
  }
  const active = !!(ctx.draft.files?.md || ctx.draft.files?.css)
  const dirty = active && Object.values(ctx.draft.files || {}).some((file) => file && pending(ctx, file))
  const state = ctx.book.state
  const hook = ctx.book.beforeSwitch
  useEffect(() => {
    if (!workspace || !active) return
    const refresh = () => {
      if (!document.hidden) {
        void run('md')
        void run('css')
      }
    }
    const timer = window.setInterval(refresh, 1200)
    const protect = (e: BeforeUnloadEvent) => {
      if (Object.values(ref.current.draft.files || {}).some((f) => f && pending(ref.current, f))) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    hook.current = async () => {
      for (const k of ['md', 'css'] as const) {
        const file = ref.current.draft.files?.[k]
        if (file && pending(ref.current, file)) await run(k, false, true)
      }
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('beforeunload', protect)
    refresh()
    return () => {
      hook.current = undefined
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('beforeunload', protect)
    }
  }, [workspace, active, hook])
  // The editor's own IndexedDB autosave debounces keystrokes first. Only
  // commit a browser snapshot that passed its independent revision check.
  useEffect(() => {
    if (!workspace || !dirty || state !== '已保存') return
    const timeout = window.setTimeout(() => {
      void run('md')
      void run('css')
    }, 80)
    return () => window.clearTimeout(timeout)
  }, [workspace, dirty, state, ctx.draft])
  return { dirty, active, issues, setLink, run, ref, alive }
}
