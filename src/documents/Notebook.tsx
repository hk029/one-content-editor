import { folderCover, coverKey } from '@/cover/coverDesign'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Archive,
  Plus,
  Files,
  Search,
  FileText,
  X,
  BookOpen,
  BookMarked,
  Bot,
  Check,
  FileCode2,
  ChevronDown,
  CircleAlert,
  CopyPlus,
  Download,
  FilePlus2,
  FolderOpen,
  FolderSearch,
  ImagePlus,
  Images,
  Menu,
  Save,
} from 'lucide-react'
import {
  ConflictError,
  getDraft,
  getRecent,
  importURL,
  labelOf,
  lastKey,
  makeDraft,
  rememberDocument,
  pinCurrent,
  sameDraft,
  saveDraft,
  sourceText,
  type Draft,
  type Entry,
} from '@/documents/documents'
import {
  cleanFileName,
  downloadBlob,
  imageFile,
  imageTypes,
  linkFiles,
  markdownFile,
  markdownPackage,
  pictures,
  assetName,
  isRemote,
  type Media,
} from '@/media/media'
import { loadExample } from '@/documents/examples'
import '@/documents/documentList.css'

export async function firstDocument() {
  const url = new URL(window.location.href)
  const explicit = url.searchParams.get('doc')
  if (explicit) {
    const existing = await getDraft(explicit)
    if (!existing) throw Error('本浏览器未保存这份草稿，请在文档列表中选择，或从文稿菜单打开 Markdown。')
    rememberDocument(existing.id)
    return existing
  }
  const example = url.searchParams.get('example')
  const fromURL =
    example === 'markdown' || example === 'welcome' ? await loadExample(example) : importURL(url)
  if (!fromURL) {
    let active: string | null = null
    try {
      active = localStorage.getItem(lastKey)
    } catch {}
    let existing = active ? await getDraft(active) : undefined
    if (!existing) {
      const fallback = (await getRecent())[0]
      if (fallback) existing = await getDraft(fallback.id)
    }
    if (existing) {
      rememberDocument(existing.id)
      return existing
    }
  }
  const created = fromURL ?? (await loadExample('welcome'))
  const result = await saveDraft(created)
  rememberDocument(created.id)
  return { ...created, ...result }
}
type Notify = (message: string) => void
type Open = (d: Draft) => void
type Status = '本地草稿' | '保存中…' | '已保存' | '保存失败' | '版本冲突'
export function useNotebook(draft: Draft, open: Open, notify: Notify) {
  const [state, setState] = useState<Status>(draft.revision ? '已保存' : '本地草稿')
  const current = useRef(draft)
  const written = useRef(draft)
  const version = useRef(draft.revision)
  const living = useRef(true)
  const queue = useRef<Promise<boolean>>()
  const notifyRef = useRef(notify)
  notifyRef.current = notify
  const flush = useCallback(async (force = false): Promise<boolean> => {
    if (queue.current) return queue.current
    const commit = async () => {
      try {
        while (living.current && (written.current !== current.current || (!version.current && force))) {
          const snap = current.current
          setState('保存中…')
          const result = await saveDraft(
            { ...snap, revision: version.current },
            written.current.assets !== snap.assets
          )
          const firstSave = version.current === 0
          version.current = result.revision
          written.current = snap
          if (living.current && firstSave) rememberDocument(snap.id)
        }
        if (living.current && version.current) setState('已保存')
        return true
      } catch (e) {
        setState(e instanceof ConflictError ? '版本冲突' : '保存失败')
        notifyRef.current(e instanceof ConflictError ? e.message : '浏览器无法保存，请先下载文稿和配图。')
        return false
      }
    }
    const task = commit().finally(() => {
      queue.current = undefined
    })
    queue.current = task
    return task
  }, [])
  useLayoutEffect(() => {
    current.current = draft
    if (!queue.current && sameDraft(written.current, draft)) {
      written.current = draft
      setState(version.current ? '已保存' : '本地草稿')
      return
    }
    setState('保存中…')
    const timer = window.setTimeout(() => void flush(), 420)
    return () => window.clearTimeout(timer)
  }, [draft, flush])
  useEffect(() => {
    living.current = true
    const protect = (e: BeforeUnloadEvent) => {
      if (current.current !== written.current) {
        void flush()
        e.preventDefault()
        e.returnValue = true
      }
    }
    // Resume the document being viewed. A background autosave may finish after
    // another tab became active and must not change the home page's selection.
    const activateTab = () => {
      if (!document.hidden && version.current) pinCurrent(current.current.id)
    }
    const hidden = () => {
      if (document.hidden && current.current !== written.current) void flush()
      else activateTab()
    }
    window.addEventListener('focus', activateTab)
    window.addEventListener('pageshow', activateTab)
    const key = (e: KeyboardEvent) => {
      if (!e.defaultPrevented && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void flush(true)
      }
    }
    window.addEventListener('beforeunload', protect)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('keydown', key)
    return () => {
      living.current = false
      window.removeEventListener('focus', activateTab)
      window.removeEventListener('pageshow', activateTab)
      window.removeEventListener('beforeunload', protect)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('keydown', key)
    }
  }, [flush])
  const beforeSwitch = useRef<() => Promise<void>>()
  const switching = useRef(false)
  async function activate(d: Draft, duplicate = false) {
    if (switching.current) return
    switching.current = true
    try {
      if (!duplicate && !(await flush())) return
      if (!duplicate) await beforeSwitch.current?.()
      const next = d.revision ? d : { ...d, ...(await saveDraft(d)) }
      if (current.current !== written.current && !duplicate && !(await flush())) return
      rememberDocument(next.id)
      open(next)
    } catch {
      notify('无法存入浏览器，请检查本机存储空间。当前文稿仍保留。')
    } finally {
      switching.current = false
    }
  }
  async function download(bundle: boolean) {
    try {
      const name = cleanFileName(labelOf(draft))
      const text = sourceText(draft)
      if (bundle) downloadBlob(await markdownPackage(name, text, draft.assets), name + '.zip')
      else downloadBlob(new Blob([text], { type: 'text/markdown;charset=utf-8' }), name + '.md')
      notify(bundle ? '已导出 Markdown 和本地配图。' : '已下载 Markdown，图片路径保持不变。')
    } catch {
      notify('导出失败，请检查文件大小或图片格式。')
    }
  }
  return {
    state,
    flush,
    beforeSwitch,
    activate,
    download,
    save: () =>
      void flush(true).then((ok) => {
        if (ok) notify('已保存到此浏览器的本地草稿。')
      }),
    duplicate: () =>
      activate(
        { ...draft, files: undefined, name: labelOf(draft) + ' 副本', revision: 0, id: crypto.randomUUID() },
        true
      ),
  }
}
export type Notebook = ReturnType<typeof useNotebook>
export function DraftStatus({ book }: { book: Notebook }) {
  const issue = ['版本冲突', '保存失败'].includes(book.state)
  return (
    <button
      className={'draft-status' + (issue ? ' has-issue' : '')}
      title={issue ? '另存为新文稿' : '保存到本机浏览器  ⌘S'}
      onClick={() => (issue ? book.duplicate() : book.save())}
    >
      {issue ? <CircleAlert size={15} /> : book.state === '已保存' ? <Check size={15} /> : <Save size={14} />}
      <span aria-live="polite">
        {book.state}
        {issue ? ' · 另存' : ''}
      </span>
    </button>
  )
}
export function DocumentMenu({
  fileManager,
  draft,
  book,
  addMedia,
  openImages,
  notify,
}: {
  fileManager?: React.ReactNode
  draft: Draft
  book: Notebook
  addMedia: (assets: Media) => void
  openImages: () => void
  notify: Notify
}) {
  const [show, setShow] = useState(false)
  const [library, setLibrary] = useState(false)
  const [search, find] = useState('')
  const [recent, setRecent] = useState<Entry[]>([])
  const root = useRef<HTMLDivElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const attach = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!show) return
    let active = true
    getRecent()
      .then((entries) => {
        if (active) setRecent(entries)
      })
      .catch(() => notify('当前浏览器未提供本地草稿库。'))
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setShow(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShow(false)
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', escape)
    return () => {
      active = false
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape)
    }
  }, [show, notify, book.state])
  async function loadFiles(list: File[], relink = false) {
    try {
      const docs = list.filter(markdownFile)
      const images = list.filter(imageFile)
      const mds = docs.filter((f) => !f.name.toLowerCase().endsWith('.txt'))
      const candidates = mds.length ? mds : docs
      if (!relink && candidates.length !== 1) {
        notify(
          candidates.length
            ? '文件夹里有多篇文章，请单独选择一份 Markdown，再用「关联本地配图」匹配图片。'
            : '请选择一份 Markdown 或文本文件。'
        )
        return
      }
      const file = candidates[0]
      const markdown = relink ? draft.markdown : await file.text()
      const media = linkFiles(markdown, images)
      if (relink) {
        const missing = Object.fromEntries(
          Object.entries(media).filter(([path]) => !Object.hasOwn(draft.assets, path))
        )
        const count = Object.keys(missing).length
        if (count) addMedia(missing)
        notify(
          count
            ? '已关联 ' + count + ' 张图片，Markdown 路径保持不变。'
            : '没有匹配到缺失的配图，请检查文件名。'
        )
        return
      }
      const local = pictures(markdown).filter((pic) => !isRemote(pic.src))
      const next = makeDraft(markdown, file.name.replace(/\.[^./]+$/, ''), media)
      const cover = folderCover(file, images)
      if (cover) {
        next.assets[coverKey] = cover
        next.settings.articleCover = { image: 'full', visible: true }
      }
      const missing = local.filter((p) => !media[assetName(p.src)]).length
      if (missing) notify('有 ' + missing + ' 张图片待关联。可在文稿菜单选择「关联本地配图」。')
      await book.activate(next)
    } catch {
      notify('文件打开失败。当前文稿没有被替换。')
    }
  }
  async function pickRecent(entry: Entry) {
    setShow(false)
    try {
      const next = await getDraft(entry.id)
      if (next) await book.activate(next)
      else notify('没有找到这份本地草稿。')
    } catch {
      notify('暂时无法读取这份草稿。')
    }
  }
  const action = (fn: () => unknown) => () => {
    setShow(false)
    fn()
  }
  const inputChange = (event: React.ChangeEvent<HTMLInputElement>, relink = false) => {
    const list = Array.from(event.target.files || [])
    event.target.value = ''
    if (list.length) void loadFiles(list, relink)
  }
  const query = search.trim().toLocaleLowerCase()
  const list = recent
    .map((item) => (item.id === draft.id ? { ...item, name: labelOf(draft) } : item))
    .filter((item) => item.name.toLocaleLowerCase().includes(query) || item.id.includes(query))
    .sort((a, b) => Number(b.id === draft.id) - Number(a.id === draft.id))
  const toggle = (isLibrary: boolean) => {
    setShow(!show || library !== isLibrary)
    setLibrary(isLibrary)
    find('')
  }
  const newDoc = action(() => book.activate(makeDraft()))
  return (
    <div ref={root} className="documents">
      <button
        className="file-toggle"
        aria-expanded={show && !library}
        aria-label="文稿菜单"
        onClick={() => toggle(false)}
        title="文稿与本地草稿"
      >
        <span className="studio-emblem">
          <Menu size={18} />
        </span>
        <span className="studio-name">
          <strong>OneContent Editor</strong>
          <small>{labelOf(draft)}</small>
        </span>
        <ChevronDown size={14} />
      </button>
      <div className="doc-shortcuts">
        <button
          type="button"
          className="docs-toggle"
          aria-expanded={show && library}
          aria-label="文档列表"
          title="文档列表"
          onClick={() => toggle(true)}
        >
          <Files size={16} />
          <span>文档列表</span>
        </button>
        <button type="button" className="doc-new" aria-label="新建文档" title="新建文档" onClick={newDoc}>
          <Plus size={16} />
          <span>
            新建<span>文档</span>
          </span>
        </button>
        {fileManager}
      </div>
      <input
        ref={files}
        type="file"
        hidden
        multiple
        accept={'.md,.markdown,.mdown,.txt' + ',' + imageTypes}
        aria-label="导入 Markdown 与图片"
        onChange={(e) => inputChange(e)}
      />
      <>
        <input
          ref={(el) => {
            if (el) el.setAttribute('webkitdirectory', '')
            ;(folder as React.MutableRefObject<HTMLInputElement | null>).current = el
          }}
          type="file"
          hidden
          multiple
          aria-label="选择文章所在文件夹"
          onChange={(e) => inputChange(e)}
        />
        <input
          ref={attach}
          type="file"
          hidden
          multiple
          accept={imageTypes}
          aria-label="补全本地配图"
          onChange={(e) => inputChange(e, true)}
        />
      </>
      {show && library && (
        <section className="document-menu docs-browser" aria-label="本机文档列表">
          <div className="docs-title">
            <strong>文档列表</strong>
            <span>{recent.length} 篇</span>
            <button type="button" aria-label="关闭文档列表" onClick={() => setShow(false)}>
              <X />
            </button>
          </div>
          <label className="doc-search">
            <Search />
            <input
              autoFocus={window.innerWidth > 720}
              type="search"
              aria-label="搜索文档"
              placeholder="搜索标题或文档 ID"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <div className="docs-rows">
            {list.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === draft.id ? 'chosen' : ''}
                aria-current={item.id === draft.id ? 'page' : undefined}
                title={item.name + ' · ' + item.id}
                onClick={() => (item.id === draft.id ? setShow(false) : void pickRecent(item))}
              >
                <FileText />
                <span>
                  <strong>{item.name}</strong>
                  <time dateTime={new Date(item.updated).toISOString()}>
                    {new Date(item.updated).toLocaleString('zh-CN', {
                      year: 'numeric',
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}{' '}
                    · {item.id.slice(0, 8)}
                  </time>
                </span>
                {item.id === draft.id ? <small>当前</small> : null}
              </button>
            ))}
            {!list.length && <p>{query ? '没有找到匹配的文档' : '当前浏览器还没有保存文档'}</p>}
          </div>
          <footer>文档保存在当前浏览器。换设备前请导出备份。</footer>
        </section>
      )}
      {show && !library && (
        <div className="document-menu">
          <div className="file-buttons">
            <button onClick={action(() => book.activate(makeDraft()))}>
              <FilePlus2 />
              新建文稿
            </button>
            <button onClick={action(() => files.current?.click())}>
              <FolderOpen />
              打开 Markdown
            </button>
            <>
              <button onClick={action(() => folder.current?.click())}>
                <FolderSearch />
                打开文章文件夹
              </button>
              <button onClick={action(() => attach.current?.click())}>
                <ImagePlus />
                关联本地配图
              </button>
            </>
          </div>
          <button onClick={action(openImages)}>
            <Images />
            图片保存与图床
          </button>
          <button
            className="example-document"
            onClick={action(async () => {
              try {
                await book.activate(await loadExample('markdown'))
              } catch {
                notify('暂时无法载入测试文稿。当前文稿已保留。')
              }
            })}
          >
            <FileCode2 />
            Markdown 排版测试
          </button>
          <div className="recent-list">
            <b>本地草稿</b>
            {!recent.length && <small>输入后自动保存到此浏览器</small>}
            {recent.map((item) => (
              <button
                key={item.id}
                onClick={() => (item.id === draft.id ? setShow(false) : pickRecent(item))}
                className={item.id === draft.id ? 'chosen' : ''}
              >
                <span>{item.name}</span>
                <time>
                  {new Date(item.updated).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}
                </time>
              </button>
            ))}
          </div>
          <button onClick={action(() => book.duplicate())}>
            <CopyPlus />
            另存为新文稿
          </button>
          <button onClick={action(() => book.download(false))}>
            <Download />
            下载 Markdown
          </button>
          <button onClick={action(() => book.download(true))}>
            <Archive />
            下载文稿和配图
          </button>
          <button
            onClick={action(async () => {
              try {
                await book.activate(await loadExample('welcome'))
              } catch {
                notify('无法载入示例。当前文稿已保留。')
              }
            })}
          >
            <BookOpen />
            打开示例文稿
          </button>
          <button onClick={action(() => window.open('/guide/docs/ai.html', '_blank', 'noopener,noreferrer'))}>
            <Bot />
            AI 与本地文件
          </button>
          <button onClick={action(() => window.open('/guide/', '_blank', 'noopener,noreferrer'))}>
            <BookMarked />
            使用指南与许可
          </button>
        </div>
      )}
    </div>
  )
}
