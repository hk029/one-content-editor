import { useEffect, useState } from 'react'
import { FolderOpen, CircleAlert, RefreshCw, Link2 } from 'lucide-react'
import { getDraft, getRecent, labelOf, makeDraft, sourceText } from '@/documents/documents'
import { availableThemeName, saveTemplate, type ArticleDesign } from '@/themes/typography'
import { cleanFileName } from '@/media/media'
import {
  basename,
  info,
  read,
  readImages,
  sameFile,
  storeImages,
  write,
  type Kind,
  type StyleLink,
  type Target,
  type Workspace,
} from './files'
import { parseStyle, styleSource } from './sync'
import { reason, useFileSync, type Context } from './useFileSync'
import './workspace.css'

function suggestedPath() {
  const path = new URL(location.href).searchParams.get('file')
  return path &&
    path.length < 1500 &&
    /\.(md|markdown|css)$/i.test(path) &&
    path.split('/').every((part) => part && !part.startsWith('.') && !/[\\:\u0000-\u001f]/.test(part))
    ? path
    : ''
}

export function useWorkspace(ctx: Context) {
  const [service, setService] = useState<Workspace>()
  const [hint, setHint] = useState(suggestedPath)
  const [visible, show] = useState(!!hint)
  const sync = useFileSync(ctx, service?.workspace)
  const { draft, book, theme, notify } = ctx
  const { files } = draft
  const active = sync.active
  const waiting = sync.dirty
  const changedTheme = !!files?.css && theme.design.id !== files.css.templateId
  const mismatch = (kind: Kind) => !!files?.[kind] && files[kind].workspace !== service?.workspace
  const issue = (kind: Kind) => {
    if (!files?.[kind]) return
    if (mismatch(kind)) return { message: service ? '工作目录已更换，关联暂停。' : '本地文件服务未连接。' }
    if (kind === 'css' && changedTheme) return { message: '已切换主题，样式联动暂停。切回关联主题即可恢复。' }
    if (book.state === '版本冲突' || book.state === '保存失败')
      return { message: '请先处理浏览器草稿的保存问题。' }
    return sync.issues[kind]
  }
  const problem = issue('md') || issue('css')
  async function connect() {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) return
    try {
      const data = await info()
      if (sync.alive.current) setService((old)=>old?.workspace===data.workspace && old.root===data.root ? old : data)
    } catch {
      if (sync.alive.current) setService(undefined)
    }
  }
  useEffect(() => {
    if (hint) {
      // A link can focus a row, never grant write access or read its contents.
      const next = new URL(location.href)
      next.searchParams.delete('file')
      history.replaceState(history.state, '', next)
    }
    void connect()
    window.addEventListener('focus', connect)
    return () => window.removeEventListener('focus', connect)
  }, [])
  const close = () => {
    setHint('')
    show(false)
  }
  const status = problem ? '同步暂停' : waiting ? '等待写入' : active ? '已关联' : '本地文件'
  const Icon = problem ? CircleAlert : waiting ? RefreshCw : active ? Link2 : FolderOpen
  const button = (service || active) && (
    <button
      type="button"
      className={'files-button ' + (problem ? 'warning' : active ? 'connected' : '')}
      title={
        problem?.message ||
        (active
          ? '本地文件 · ' + [files?.md?.path, files?.css?.path].filter(Boolean).join(' / ')
          : '本地文件管理器')
      }
      aria-label="本地文件"
      aria-haspopup="dialog"
      aria-expanded={visible}
      onClick={() => {
        show(true)
        void connect()
      }}
    >
      <Icon size={16} />
      <span>{status}</span>
    </button>
  )
  function target(path: string): Target {
    if (!service) throw Error('请启动本机文件服务。')
    return { workspace: service.workspace, path }
  }
  function applyStyle(file: Target, version: string, design: ArticleDesign, twoWay: boolean, asNew: boolean) {
    const name =
      basename(file.path)
        .replace(/\.css$/i, '')
        .trim() || '文件主题'
    const selected = asNew ? saveTemplate(design, availableThemeName(name, false), true) : design
    const link: StyleLink = {
      ...file,
      version,
      templateId: selected.id,
      base: styleSource(selected),
      source: theme.design,
      twoWay,
    }
    theme.refresh()
    theme.select(selected)
    sync.setLink('css', link)
  }
  async function ready() {
    if (ctx.jobs) throw Error('请等待配图处理完成。')
    if (!(await book.flush(true))) throw Error('请先保存当前浏览器草稿。')
  }
  async function link(kind: Kind, path: string) {
    const file = target(path)
    await ready()
    if (sameFile(files?.[kind], file)) {
      if (kind === 'css' && changedTheme) throw Error('请先切回原关联主题，或解除关联后重试。')
      await sync.run(kind)
      return
    }
    if (kind === 'md') {
      const item = (await getRecent()).find((row) => sameFile(row.file, file))
      const existing = item && (await getDraft(item.id))
      if (existing && sameFile(existing.files?.md, file)) {
        await book.activate(existing)
        return
      }
      const disk = await read(file)
      const assets = await readImages(file, disk.content, {})
      const next = makeDraft(disk.content, '', assets)
      next.files = { md: { ...file, version: disk.version, base: next.markdown } }
      await book.activate(next)
    } else {
      const disk = await read(file)
      const design = parseStyle(theme.design, disk.content)
      if (sync.ref.current.theme.design !== theme.design) throw Error('当前主题已变动，请再试一次。')
      applyStyle(file, disk.version, design, false, true)
      notify('已将 CSS 关联到独立主题。外部保存会更新预览，原文件保持手写格式。')
    }
    close()
  }
  async function saveAs(kind: Kind, path: string) {
    const file = target(path)
    await ready()
    if (kind === 'md') {
      await storeImages(file, draft.markdown, draft.assets)
      const disk = await write(file, sourceText(draft), null)
      sync.setLink('md', { ...file, version: disk.version, base: draft.markdown })
    } else {
      const css = styleSource(theme.design)
      const disk = await write(file, css, null)
      if (sync.ref.current.theme.design !== theme.design)
        throw Error('已保存文件，当前主题有变化，请重新关联。')
      applyStyle(file, disk.version, theme.design, true, !theme.personal || theme.modified)
    }
    notify('已另存并关联 ' + file.path + '，后续修改会自动同步。')
    close()
  }
  const filename = (kind: Kind) =>
    cleanFileName(kind === 'md' ? labelOf(draft) : theme.design.name).slice(0, 60) + '.' + kind
  const detach = (kind: Kind) => {
    sync.setLink(kind)
    notify('已解除关联。磁盘文件和浏览器草稿都保留。')
  }
  return {
    visible,
    close,
    button,
    service,
    connect,
    files,
    hint,
    link,
    saveAs,
    filename,
    issue,
    detach,
    run: sync.run,
    waiting,
    reason,
  }
}

export type Manager = ReturnType<typeof useWorkspace>
