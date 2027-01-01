import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  Palette,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { basename, joinPath, list, parent, type Kind, type Row } from './files'
import type { Manager } from './useWorkspace'

const role = { md: '文稿', css: '主题' } as const
const icon = { md: FileText, css: Palette, folder: Folder }
function size(bytes: number) {
  return bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + ' MB'
    : Math.max(1, Math.ceil(bytes / 1024)) + ' KB'
}

export function FileManager({ model: m }: { model: Manager }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const focus =
    m.hint ||
    (m.files?.md && m.files.md.workspace === m.service?.workspace ? m.files.md.path : '') ||
    (m.files?.css && m.files.css.workspace === m.service?.workspace ? m.files.css.path : '')
  const [path, folder] = useState(parent(focus))
  const [query, search] = useState(basename(m.hint))
  const [showPath, reveal] = useState(false)
  const [rows, update] = useState<Row[]>([])
  const [truncated, truncate] = useState(false)
  const [count, reload] = useState(0)
  const [loading, load] = useState(true)
  const [busy, work] = useState(false)
  const [error, warn] = useState('')
  const [save, form] = useState<Kind>()
  const [name, edit] = useState('')
  const [selected, choose] = useState<{ kind: Kind; path: string }>()
  const home = m.service?.workspace
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    if (!home) return
    let live = true
    load(true)
    warn('')
    list(home, path)
      .then((data) => {
        if (!live) return
        update(data.entries)
        truncate(data.truncated)
      })
      .catch((e) => {
        if (live) {
          update([])
          warn(m.reason(e))
        }
      })
      .finally(() => {
        if (live) load(false)
      })
    return () => {
      live = false
    }
  }, [home, path, count])
  function navigate(value: string) {
    folder(value)
    search('')
    choose(undefined)
    warn('')
  }
  function start(kind: Kind) {
    form(kind)
    choose(undefined)
    edit(m.filename(kind))
    warn('')
  }
  async function act(task: () => Promise<unknown>) {
    if (busy) return
    work(true)
    warn('')
    try {
      await task()
    } catch (e) {
      warn(m.reason(e))
    } finally {
      work(false)
    }
  }
  function pick(row: Row) {
    const full = joinPath(path, row.name)
    if (row.kind === 'folder') return navigate(full)
    form(undefined)
    const kind = row.kind
    if (kind === 'css' && m.files?.css && full !== m.files.css.path) {
      choose({ kind, path: full })
      return
    }
    void act(() => m.link(kind, full))
  }
  const shown = rows.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))
  const pieces = path ? path.split('/') : []
  const links = (['md', 'css'] as const).map((kind) => {
    const file = m.files?.[kind]
    if (!file) return null
    const issue = m.issue(kind)
    const summary = kind === 'css' && m.files?.css && !m.files.css.twoWay ? '跟随 CSS 文件' : '双向同步'
    const Icon = icon[kind]
    return (
      <div className={'fm-link' + (issue ? ' paused' : '')} key={kind}>
        <div className="fm-line">
          <Icon size={16} />
          <strong title={file.path}>{file.path}</strong>
          <span>{issue ? '已暂停' : m.waiting ? '等待写入' : summary}</span>
          {issue?.conflict && (
            <button type="button" disabled={busy} onClick={() => void act(() => m.run(kind, true))}>
              保留两份
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            aria-label={'解除' + role[kind] + '关联'}
            onClick={() => m.detach(kind)}
          >
            解除关联
          </button>
        </div>
        {issue && <p role="alert">{issue.message}</p>}
      </div>
    )
  })
  return (
    <dialog
      className="file-manager"
      ref={dialog}
      aria-labelledby="fm-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) m.close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) m.close()
      }}
    >
      <section>
        <header className="fm-line">
          <span className="fm-logo">
            <FolderOpen size={22} />
          </span>
          <div>
            <h2 id="fm-title">本地文件</h2>
            {m.service && (
              <button
                type="button"
                className="fm-path"
                onClick={() => reveal(!showPath)}
                title={m.service.root}
                aria-expanded={showPath}
              >
                {showPath ? m.service.root : '工作目录 · ' + basename(m.service.root)}
                <ChevronRight size={13} />
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="关闭文件管理器"
            className="fm-icon"
            disabled={busy}
            onClick={m.close}
          >
            <X size={19} />
          </button>
        </header>
        {showPath && (
          <p className="fm-tip">
            更换目录请停止本机服务，再运行 <code>npm run local -- "目标目录"</code>。
          </p>
        )}
        {links}
        {!m.service ? (
          <div className="fm-empty">
            <p>本机服务暂未连接。浏览器草稿仍可编辑。</p>
            <button type="button" className="fm-secondary" onClick={() => void m.connect()}>
              重新连接
            </button>
          </div>
        ) : (
          <>
            <div className="fm-tools fm-line">
              <button
                type="button"
                className="fm-icon"
                disabled={!path || busy}
                aria-label="上一级目录"
                onClick={() => navigate(parent(path))}
              >
                <ArrowUp size={16} />
              </button>
              <nav aria-label="工作目录" className="fm-line">
                <button type="button" onClick={() => navigate('')}>
                  工作目录
                </button>
                {pieces.map((part, i) => (
                  <span key={i}>
                    <ChevronRight size={13} />
                    <button type="button" onClick={() => navigate(pieces.slice(0, i + 1).join('/'))}>
                      {part}
                    </button>
                  </span>
                ))}
              </nav>
              <label className="fm-search">
                <Search size={15} />
                <input
                  aria-label="筛选本地文件"
                  placeholder="筛选当前目录"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="fm-icon"
                disabled={busy}
                aria-label="刷新文件列表"
                onClick={() => {
                  reload((n) => n + 1)
                  void m.connect()
                  void m.run('md')
                  void m.run('css')
                }}
              >
                <RefreshCw size={15} />
              </button>
            </div>
            <div className="fm-list" aria-busy={loading || busy}>
              {loading ? (
                <div className="fm-empty">正在读取目录…</div>
              ) : shown.length ? (
                shown.map((row) => {
                  const Icon = icon[row.kind]
                  const full = joinPath(path, row.name)
                  const active =
                    row.kind !== 'folder' &&
                    m.files?.[row.kind]?.workspace === home &&
                    m.files?.[row.kind]?.path === full
                  return (
                    <button
                      type="button"
                      key={row.name}
                      className={'fm-entry ' + row.kind}
                      disabled={busy || active}
                      onClick={() => pick(row)}
                    >
                      <span className="fm-kind">
                        <Icon size={19} />
                      </span>
                      <strong title={row.name}>{row.name}</strong>
                      {row.updated !== undefined && (
                        <time>
                          {new Date(row.updated).toLocaleDateString('zh-CN', {
                            month: 'numeric',
                            day: 'numeric',
                          })}
                        </time>
                      )}
                      <small>{row.size !== undefined && size(row.size)}</small>
                      <span className="fm-action">
                        {active ? (
                          <>
                            <Check size={14} />
                            已关联
                          </>
                        ) : row.kind === 'folder' ? (
                          <ChevronRight size={16} />
                        ) : row.kind === 'md' ? (
                          '打开并关联'
                        ) : (
                          '关联样式'
                        )}
                      </span>
                    </button>
                  )
                })
              ) : (
                <div className="fm-empty">
                  <Folder size={28} />
                  <strong>{query ? '没有匹配的文件' : '这里还没有 Markdown 或 CSS'}</strong>
                  <p>
                    {query
                      ? '清空筛选或返回上一级查看。'
                      : '将当前文稿另存到这里，或让 AI 在这个目录创建文件。'}
                  </p>
                </div>
              )}
              {truncated && <p className="fm-tip">仅显示前 2,000 项，请按子目录整理文件。</p>}
            </div>
            {error && (
              <p className="fm-error" role="alert">
                <AlertCircle size={15} />
                {error}
              </p>
            )}
            {save ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const kind = save
                  const value = name.trim()
                  if (!(kind === 'md' ? /\.(md|markdown)$/i : /\.css$/i).test(value)) {
                    warn('请使用 .' + kind + ' 扩展名。')
                    return
                  }
                  void act(() => m.saveAs(kind, joinPath(path, value)))
                }}
              >
                <label htmlFor="fm-filename">另存当前{role[save]}并关联</label>
                <div className="fm-line">
                  <input
                    autoFocus
                    required
                    id="fm-filename"
                    value={name}
                    onChange={(e) => edit(e.target.value)}
                    onFocus={(e) => e.target.setSelectionRange(0, Math.max(0, name.lastIndexOf('.')))}
                  />
                  <button
                    type="button"
                    className="fm-secondary"
                    disabled={busy}
                    onClick={() => form(undefined)}
                  >
                    取消
                  </button>
                  <button type="submit" disabled={busy || !name.trim()} className="fm-primary">
                    {busy ? '保存中…' : '保存并关联'}
                  </button>
                </div>
                <p>
                  {save === 'md'
                    ? '文稿与新增相对路径配图会保存到磁盘。'
                    : '使用工作台的完整 CSS 格式，界面调整也会写回。'}
                  支持输入子目录，重名文件不会被覆盖。
                </p>
              </form>
            ) : selected ? (
              <footer className="fm-line">
                <p>切换到「{basename(selected.path)}」后，原主题会保留在个人模板里。</p>
                <button type="button" className="fm-secondary" onClick={() => choose(undefined)}>
                  取消
                </button>
                <button
                  type="button"
                  className="fm-primary"
                  disabled={busy}
                  onClick={() => void act(() => m.link(selected.kind, selected.path))}
                >
                  切换关联
                </button>
              </footer>
            ) : (
              <footer>
                <div className="fm-line">
                  <span>{busy ? '正在处理…' : '将当前内容保存到这里'}</span>
                  <button type="button" disabled={busy} className="fm-secondary" onClick={() => start('css')}>
                    <Palette size={15} />
                    另存主题
                  </button>
                  <button type="button" disabled={busy} className="fm-primary" onClick={() => start('md')}>
                    <FileText size={15} />
                    另存文稿
                  </button>
                </div>
                <p>关联文稿会写回原文，并保存新增配图。已有 CSS 只跟随文件更新，另存主题后可双向同步。</p>
              </footer>
            )}
          </>
        )}
      </section>
    </dialog>
  )
}
