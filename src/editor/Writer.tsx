import { formatsAt } from '@/editor/inline'
import '@/media/pictures.css'
import { createPortal } from 'react-dom'
import { type StoragePrefs, destination } from '@/media/imageStorage'
import {
  type ImageInput,
  type Transfer,
  prepareImages,
  manualTransfer,
  transferImages,
  clipboardPictures,
} from '@/media/imageInsertion'
import { HardDrive, CloudUpload, FolderOpen, LoaderCircle } from 'lucide-react'
import { articleBlocks, recipe, blockNames, type BlockChoice, type BlockRef } from '@/editor/blocks'
import type { ArticlePanel } from '@/editor/useArticlePanel'
import { writingTheme } from '@/editor/writingTheme'
import type { ArticleDesign } from '@/themes/typography'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Compartment, EditorSelection, EditorState, Prec, type ChangeDesc } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import {
  history,
  historyKeymap,
  defaultKeymap,
  redo,
  undo,
  undoDepth,
  redoDepth,
  indentWithTab,
} from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { GFM } from '@lezer/markdown'
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search'
import {
  Bold,
  CheckSquare2,
  ChevronDown,
  Code2,
  SquareCode,
  FileCode2,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Minus,
  Quote,
  Redo2,
  Search,
  Strikethrough,
  Table2,
  Undo2,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { readFrontmatter } from '@/markdown/frontmatter'
import { liveMarkdown, updateLive } from '@/editor/live'
import {
  blockFormat,
  codeBlock,
  changePicture,
  currentBlock,
  insertBlock,
  insertLink,
  markFormat,
  paragraphBreak,
  type BlockFormat,
} from '@/editor/commands'
import {
  headingsOf,
  imageFile,
  imageTypes,
  parsePicture,
  pictures,
  pictureText,
  type Media,
  type MediaURLs,
  type Picture,
} from '@/media/media'

type Props = {
  linked?: boolean
  viewRef?: React.MutableRefObject<EditorView | undefined>
  cover?: React.ReactNode
  coverVersion?: object
  copyAction?: React.ReactNode
  design: ArticleDesign
  panel: ArticlePanel
  choices: BlockChoice[]
  markdown: string
  onChange: (md: string, changes: ChangeDesc) => void
  urls: MediaURLs
  assets: Media
  prefs: StoragePrefs
  openImages: () => void
  jobs: number
  updateJobs: (delta: number) => void
  onMedia: (newAssets: Media) => void
  html: boolean
  notify: (message: string) => void
  save: () => void
}
const paragraphKinds = [
  ['paragraph', '正文'],
  ['h1', '标题 1'],
  ['h2', '标题 2'],
  ['h3', '标题 3'],
  ['h4', '标题 4'],
  ['h5', '标题 5'],
  ['h6', '标题 6'],
] as const
const zh = {
  Find: '查找',
  Replace: '替换',
  'Replace all': '全部替换',
  'Replace with': '替换为',
  replace: '替换',
  'replace all': '全部替换',
  next: '下一处',
  previous: '上一处',
  all: '全选',
  'match case': '区分大小写',
  regexp: '正则',
  'by word': '整词',
  close: '关闭',
  'No matches': '没有匹配项',
  'current match': '当前匹配',
  'replaced $ matches': '已替换 $ 处',
}
interface Modal {
  kind: 'link' | 'picture' | 'caption'
  pic?: Picture
  name: string
  value: string
}
function FormDialog({
  form,
  onConfirm,
  onClose,
}: {
  form: Modal
  onConfirm: (name: string, value: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  const caption = form.kind === 'caption',
    link = form.kind === 'link'
  return (
    <dialog
      ref={ref}
      className="text-dialog"
      onCancel={onClose}
      aria-label={caption ? '编辑图注' : link ? '添加链接' : '插入网络图片'}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const fields = new FormData(e.currentTarget)
          onConfirm(String(fields.get('name')), String(fields.get('value')))
        }}
      >
        <div>
          <b>{caption ? '编辑图注' : link ? '添加链接' : '插入网络图片'}</b>
          <button type="button" aria-label="关闭" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <label>
          {caption ? '图注' : link ? '链接地址' : '图片地址'}
          <input
            name="value"
            defaultValue={form.value}
            autoFocus
            required={!caption}
            placeholder={caption ? '显示在图片下方' : 'https://'}
            pattern={caption ? undefined : 'https?://.+'}
          />
        </label>
        <label>
          {link ? '显示文字' : '替代文字'}
          <input
            name="name"
            defaultValue={form.name}
            placeholder={link ? '默认显示网址' : '图片无法显示时的文字'}
          />
        </label>
        <footer>
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button className="button primary" type="submit">
            {caption ? '确定' : '插入'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
function Tool({
  name,
  icon: Icon,
  action,
  active,
  disabled,
  keys,
}: {
  name: string
  icon: LucideIcon
  action: () => void
  active?: boolean
  disabled?: boolean
  keys?: string
}) {
  return (
    <button
      type="button"
      aria-label={name}
      title={name + (keys ? '  ' + keys : '')}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={action}
    >
      <Icon size={17} strokeWidth={1.85} />
    </button>
  )
}
function currentPic(view: EditorView) {
  const { from, to, empty } = view.state.selection.main
  return empty ? null : parsePicture(view.state.sliceDoc(from, to), from)
}
export default function Writer(props: Props) {
  const { markdown: source, urls, html, design } = props
  const { panel, choices } = props
  const { picking } = panel
  const { prefs, openImages, jobs } = props
  const storageName = props.linked && prefs.mode === 'draft' ? '随文稿同步' : destination(prefs)
  const StorageIcon = jobs
    ? LoaderCircle
    : prefs.mode === 'upload'
      ? CloudUpload
      : prefs.mode === 'folder'
        ? FolderOpen
        : HardDrive
  const css = useMemo(() => writingTheme(design, choices), [design, choices])
  const looks = useMemo(() => recipe(design), [design])
  const editable = useMemo(() => new Compartment(), [])
  const blocks = useMemo(() => (picking ? articleBlocks(source, true) : []), [picking, source])
  const [hover, hoverBlock] = useState<BlockRef>()
  const hit = (target: EventTarget) => {
    if (!picking || !(target instanceof Element)) return
    const node = target.closest<HTMLElement>('[data-at][data-kind]')
    return (
      (node && blocks.find((b) => String(b.from) === node.dataset.at && b.kind === node.dataset.kind)) ||
      undefined
    )
  }
  function frame(b: BlockRef | undefined, active: boolean) {
    if (!picking || !b) return ''
    return `.writer.is-picking .cm-editor [data-at="${b.from}"][data-kind="${b.kind}"]{--pick-stroke:${active ? '#14815b' : '#86b6a2'};--pick-bg:${active ? '#14815b0d' : '#14815b06'};}`
  }
  const latest = useRef(props)
  latest.current = props
  const host = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState<HTMLElement>()
  const header = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView>()
  const picker = useRef<HTMLInputElement>(null)
  const replace = useRef<Picture | null>(null)
  const [plain, setPlain] = useState(false)
  const [outline, setOutline] = useState(false)
  const [dialog, setDialog] = useState<Modal>()
  const [block, setBlock] = useState<BlockFormat>('paragraph')
  const [cmds, setCmds] = useState({
    undo: false,
    redo: false,
    strong: false,
    italic: false,
    mark: false,
    inlineCode: false,
  })
  const info = useMemo(() => {
    const body = readFrontmatter(source).body
    const imgs = pictures(body)
    let written = body
    for (const p of [...imgs].reverse()) written = written.slice(0, p.from) + p.title + written.slice(p.to)
    const words =
      written
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[a-zA-Z0-9]+/gu)?.length || 0
    const headings = headingsOf(body, source.length - body.length)
    return { words, images: imgs.length, headings }
  }, [source])
  function pick(p: Picture | null) {
    replace.current = p
    picker.current?.click()
  }
  function deliver(view: EditorView, items: Transfer[]) {
    const { prefs, onMedia, notify, updateJobs } = latest.current
    void transferImages(view, items, prefs, {
      active: () => editor.current === view,
      onMedia,
      notify,
      pending: updateJobs,
    })
  }
  function archive(p: Picture) {
    const { prefs, assets, notify, jobs } = latest.current
    if (jobs) {
      notify('有图片正在处理，请完成后再试。')
      return
    }
    const transfer = manualTransfer(p, assets, prefs)
    if (!transfer || !editor.current) {
      notify('请先关联这张图片。')
      return
    }
    deliver(editor.current, [transfer])
  }
  function insertImages(view: EditorView, inputs: ImageInput[], pic: Picture | null = null, dropAt?: number) {
    if (!inputs.length) {
      latest.current.notify('请选择 PNG、JPEG、WebP、GIF、AVIF 或 BMP 图片。')
      return
    }
    if (
      pic &&
      (pic.to > view.state.doc.length || parsePicture(view.state.sliceDoc(pic.from, pic.to))?.src !== pic.src)
    ) {
      latest.current.notify('原图的位置已改变，请重新选择。')
      return
    }
    const { assets, pending, images } = prepareImages(inputs, latest.current.prefs)
    if (Object.keys(assets).length) latest.current.onMedia(assets)
    if (pic && images.length === 1) changePicture(view, pic, { ...pic, src: images[0].src, wiki: false })
    else insertBlock(view, images.map(pictureText).join('\n\n'), dropAt, dropAt)
    deliver(view, pending)
  }
  function insertFiles(view: EditorView, uploads: File[], pic: Picture | null = null, dropAt?: number) {
    const inputs = uploads
      .filter(imageFile)
      .map((file) => ({ file, alt: file.name.replace(/\.[^.]+$/, '') || '插图', title: '' }))
    insertImages(view, inputs, pic, dropAt)
  }
  function showLink(view: EditorView) {
    const { from, to } = view.state.selection.main
    const selected = view.state.sliceDoc(from, to)
    setDialog({ kind: 'link', name: selected, value: /^https?:\/\//i.test(selected) ? selected : '' })
    return true
  }
  useLayoutEffect(() => {
    const hostEl = host.current!
    const initial = latest.current
    const meta = readFrontmatter(initial.markdown)
    const offset = initial.markdown.length - meta.body.length
    const cursor = offset + (meta.body.match(/^\n*(?:#{1,6} )?/)?.[0].length ?? 0)
    const ext = liveMarkdown(
      {
        source: false,
        urls: initial.urls,
        html: initial.html,
        recipe: looks,
        storage: prefs.mode,
        choices,
        picking,
      },
      {
        editMeta: () => {
          setPlain(true)
          const view = editor.current!
          const m = view.state.doc.toString().match(/^title:\s*(.*)$/m)
          const start = m ? m.index! + m[0].length - m[1].length : 0
          view.dispatch({
            selection: EditorSelection.single(start, start + (m?.[1]?.length ?? 0)),
            scrollIntoView: true,
          })
          view.focus()
        },
        replace: (p) => pick(p),
        archive,
        caption: (p) => setDialog({ kind: 'caption', pic: p, name: p.alt, value: p.title }),
      }
    )
    let inSource = false
    const view = new EditorView({
      parent: hostEl,
      state: EditorState.create({
        doc: initial.markdown,
        selection: { anchor: cursor },
        extensions: [
          editable.of([]),
          EditorState.phrases.of(zh),
          EditorView.lineWrapping,
          history(),
          markdown({ extensions: [GFM] }),
          EditorView.contentAttributes.of({
            'aria-label': '文章正文',
            'aria-multiline': 'true',
            spellcheck: 'false',
            autocorrect: 'off',
          }),
          placeholder('开始写作，或粘贴 Markdown…'),
          search({ top: true }),
          highlightSelectionMatches(),
          ext,
          EditorView.updateListener.of((update) => {
            for (const t of update.transactions)
              for (const e of t.effects) if (e.is(updateLive)) inSource = e.value.source
            if (update.docChanged) latest.current.onChange(update.state.doc.toString(), update.changes)
            if (update.docChanged || update.selectionSet) {
              const s = update.state,
                { from, to } = s.selection.main
              setBlock(currentBlock(s))
              const active = formatsAt(s.doc, from, to)
              const next = {
                undo: undoDepth(s) > 0,
                redo: redoDepth(s) > 0,
                strong: !!active['**'],
                italic: !!active['*'],
                mark: !!active['=='],
                inlineCode: !!active['`'],
              }
              setCmds((old) =>
                old.undo === next.undo &&
                old.redo === next.redo &&
                old.strong === next.strong &&
                old.italic === next.italic &&
                old.mark === next.mark &&
                old.inlineCode === next.inlineCode
                  ? old
                  : next
              )
            }
          }),
          Prec.highest(
            keymap.of([
              {
                key: 'Mod-Alt-c',
                run: (v) => {
                  codeBlock(v, '')
                  return true
                },
              },
              { key: 'Mod-b', run: (v) => markFormat(v, '**') },
              { mac: 'Ctrl-b', run: (v) => markFormat(v, '**') },
              { key: 'Mod-i', run: (v) => markFormat(v, '*') },
              { key: 'Mod-k', run: showLink },
              {
                key: 'Mod-s',
                run: () => {
                  latest.current.save()
                  return true
                },
              },
              {
                key: 'Mod-/',
                run: () => {
                  setPlain((v) => !v)
                  return true
                },
              },
              {
                key: 'Mod-Shift-i',
                run: () => {
                  pick(null)
                  return true
                },
              },
              ...['Backspace', 'Delete'].map((key) => ({
                key,
                run: (v: EditorView) => {
                  if (inSource) return false
                  const pic = currentPic(v)
                  if (!pic) return false
                  changePicture(v, pic, null)
                  return true
                },
              })),
              { key: 'Enter', run: (v) => !inSource && paragraphBreak(v) },
              {
                key: 'Shift-Enter',
                run: (v) => {
                  if (v.composing) return false
                  v.dispatch(v.state.replaceSelection('  \n'), {
                    scrollIntoView: true,
                    userEvent: 'input.type',
                  })
                  return true
                },
              },
              ...historyKeymap,
              ...searchKeymap,
              indentWithTab,
            ])
          ),
          keymap.of(defaultKeymap),
          EditorView.domEventHandlers({
            paste(event, v) {
              if (v.state.readOnly) return true
              const files = Array.from(event.clipboardData?.files || []).filter(imageFile)
              if (files.length) {
                event.preventDefault()
                insertFiles(v, files, currentPic(v))
                return true
              }
              const pasted = event.clipboardData?.getData('text/html')
              if (pasted && !event.clipboardData?.getData('text/plain')) {
                const imgs = clipboardPictures(pasted)
                if (imgs.length) {
                  event.preventDefault()
                  insertImages(v, imgs, currentPic(v))
                  return true
                }
              }
              return false
            },
            dragover(e) {
              if (e.dataTransfer?.types.includes('Files')) {
                e.preventDefault()
                return true
              }
              return false
            },
            drop(e, v) {
              if (v.state.readOnly) {
                e.preventDefault()
                return true
              }
              const files = Array.from(e.dataTransfer?.files || []).filter(imageFile)
              if (!files.length) return false
              e.preventDefault()
              insertFiles(
                v,
                files,
                null,
                v.posAtCoords({ x: e.clientX, y: e.clientY }) ?? v.state.selection.main.head
              )
              return true
            },
          }),
        ],
      }),
    })
    editor.current = view
    if (props.viewRef) props.viewRef.current = view
    setScroll(view.scrollDOM)
    setBlock(currentBlock(view.state))
    return () => {
      if (props.viewRef) props.viewRef.current = undefined
      editor.current = undefined
      view.destroy()
    }
  }, [])
  useLayoutEffect(() => {
    if (!picking) hoverBlock(undefined)
    editor.current?.dispatch({
      effects: editable.reconfigure(
        picking ? [EditorView.editable.of(false), EditorState.readOnly.of(true)] : []
      ),
    })
  }, [picking, editable])
  useLayoutEffect(() => {
    const v = editor.current
    if (!v) return
    v.dispatch({
      effects: updateLive.of({
        source: plain && !picking,
        urls,
        html,
        recipe: looks,
        choices,
        picking,
        storage: prefs.mode,
      }),
    })
    v.requestMeasure()
  }, [urls, plain, html, looks, choices, picking, prefs.mode])
  useLayoutEffect(() => {
    editor.current?.requestMeasure()
  }, [css])
  const hasCover = !!props.cover && (!plain || picking)
  useLayoutEffect(() => {
    const node = header.current,
      view = editor.current
    if (!scroll || !node || !view || !hasCover) return
    const measure = () => {
      const top = Math.round(node.offsetTop + node.getBoundingClientRect().height + 24)
      if (scroll.style.getPropertyValue('--cover-space') !== top + 'px') {
        scroll.style.setProperty('--cover-space', top + 'px')
        view.requestMeasure()
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => {
      observer.disconnect()
      scroll.style.removeProperty('--cover-space')
      view.requestMeasure()
    }
  }, [scroll, hasCover])
  const lastCover = useRef(props.coverVersion)
  useLayoutEffect(() => {
    const changed = lastCover.current !== props.coverVersion
    lastCover.current = props.coverVersion
    if (!scroll || !hasCover || (!panel.cover && !changed)) return
    // The editor maintains its text anchor when the top padding changes. After
    // a crop, keep the new artwork in view instead of anchoring the first line.
    const frame = requestAnimationFrame(() => {
      scroll.scrollTop = 0
      editor.current?.requestMeasure({
        read: () => 0,
        write: () => {
          scroll.scrollTop = 0
        },
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [panel.cover, scroll, hasCover, props.coverVersion])
  const v = () => editor.current!
  function confirm(name: string, value: string) {
    const view = v()
    if (dialog?.kind === 'caption' && dialog.pic)
      changePicture(view, dialog.pic, { ...dialog.pic, alt: name, title: value })
    if (dialog?.kind === 'link') insertLink(view, name || value, value)
    if (dialog?.kind === 'picture') insertBlock(view, pictureText({ alt: name, src: value, title: '' }))
    setDialog(undefined)
    view.focus()
  }
  return (
    <section className={'writer' + (picking ? ' is-picking' : plain ? ' is-raw' : '')} aria-label="写作区">
      <style>{css + frame(hover, false) + frame(panel.selected, true)}</style>
      <div className="format-shelf">
        <div role="toolbar" aria-label="编辑工具" className="format-tools">
          <Tool name="文稿大纲" icon={ListTree} action={() => setOutline(!outline)} active={outline} />
          {picking ? (
            <div className="pick-guide">
              <span>
                {hover || panel.selected
                  ? '正在选择 · ' + blockNames[(hover || panel.selected)!.kind]
                  : '点击段落、加粗、高亮或行内代码调整样式'}
              </span>
              <button type="button" onClick={panel.close}>
                返回写作
              </button>
            </div>
          ) : (
            <>
              <i />
              <Tool
                name="撤销"
                keys="⌘Z"
                icon={Undo2}
                disabled={!cmds.undo}
                action={() => {
                  undo(v())
                  v().focus()
                }}
              />
              <Tool
                name="重做"
                keys="⇧⌘Z"
                icon={Redo2}
                disabled={!cmds.redo}
                action={() => {
                  redo(v())
                  v().focus()
                }}
              />
              <i />
              <label className="paragraph-picker">
                <select
                  value={block.startsWith('h') ? block : 'paragraph'}
                  aria-label="段落格式"
                  onChange={(e) => blockFormat(v(), e.target.value as BlockFormat)}
                >
                  {paragraphKinds.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} />
              </label>
              <Tool
                name="加粗"
                icon={Bold}
                keys="⌘B"
                active={cmds.strong}
                action={() => markFormat(v(), '**')}
              />
              <Tool
                name="斜体"
                icon={Italic}
                keys="⌘I"
                active={cmds.italic}
                action={() => markFormat(v(), '*')}
              />
              <Tool name="删除线" icon={Strikethrough} action={() => markFormat(v(), '~~')} />
              <Tool name="高亮" icon={Highlighter} active={cmds.mark} action={() => markFormat(v(), '==')} />
              <i />
              <Tool
                name="引用"
                icon={Quote}
                active={block === 'quote'}
                action={() => blockFormat(v(), 'quote')}
              />
              <Tool
                name="无序列表"
                icon={List}
                active={block === 'bullet'}
                action={() => blockFormat(v(), 'bullet')}
              />
              <Tool
                name="有序列表"
                icon={ListOrdered}
                active={block === 'order'}
                action={() => blockFormat(v(), 'order')}
              />
              <Tool
                name="任务列表"
                icon={CheckSquare2}
                active={block === 'task'}
                action={() => blockFormat(v(), 'task')}
              />
              <i />
              <Tool name="插入链接" icon={Link2} keys="⌘K" action={() => showLink(v())} />
              <span className="tool-group">
                <Tool name="插入图片" icon={ImagePlus} keys="⇧⌘I" action={() => pick(null)} />
                <button
                  className="url-button"
                  title="插入网络图片"
                  aria-label="插入网络图片"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setDialog({ kind: 'picture', name: '', value: '' })}
                >
                  <ChevronDown size={13} />
                </button>
              </span>
              <Tool
                name="插入表格"
                icon={Table2}
                action={() =>
                  insertBlock(
                    v(),
                    '| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |',
                    undefined,
                    undefined,
                    '列一'
                  )
                }
              />
              <Tool
                name="行内代码"
                icon={Code2}
                active={cmds.inlineCode}
                action={() => markFormat(v(), '`')}
              />
              <label className="code-picker" title="插入代码块，选择语言  ⌥⌘C">
                <SquareCode size={17} strokeWidth={1.85} />
                <select
                  aria-label="插入代码块"
                  value=""
                  onChange={(e) => codeBlock(v(), e.target.value === 'plain' ? '' : e.target.value)}
                >
                  <option value="" disabled>
                    代码块语言
                  </option>
                  {[
                    '纯文本',
                    'Markdown',
                    'Diff',
                    'JavaScript',
                    'TypeScript',
                    'Python',
                    'JSON',
                    'Bash',
                    'HTML',
                    'CSS',
                    'SQL',
                    'YAML',
                    'Go',
                    'Rust',
                    'Java',
                    'C',
                    'C++',
                    'C#',
                    'PHP',
                    'Ruby',
                    'Kotlin',
                    'Swift',
                    'Lua',
                    'XML',
                  ].map((name, i) => (
                    <option key={name} value={!i ? 'plain' : name.toLowerCase()}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <Tool name="分隔线" icon={Minus} action={() => insertBlock(v(), '---')} />
              <i />
              <Tool name="查找和替换" icon={Search} keys="⌘F" action={() => openSearchPanel(v())} />
            </>
          )}
        </div>
        {outline && (
          <div className="doc-outline">
            <div>
              <b>文稿大纲</b>
              <button title="关闭大纲" onClick={() => setOutline(false)}>
                <X size={16} />
              </button>
            </div>
            {!info.headings.length && <small>添加标题后会在这里显示</small>}
            {info.headings.map((h) => (
              <button
                key={h.pos}
                style={{ paddingLeft: Math.max(10, h.level * 10) }}
                onClick={() => {
                  v().dispatch({
                    selection: { anchor: h.pos + h.level + 1 },
                    effects: EditorView.scrollIntoView(h.pos, { y: 'start', yMargin: 24 }),
                  })
                  v().focus()
                  setOutline(false)
                }}
              >
                {h.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="writing-surface">
        <div
          className="markdown-editor"
          ref={host}
          onMouseOver={picking ? (e) => hoverBlock(hit(e.target)) : undefined}
          onMouseLeave={picking ? () => hoverBlock(undefined) : undefined}
          onMouseDownCapture={
            picking
              ? (e) => {
                  if (hit(e.target)) {
                    e.preventDefault()
                    e.stopPropagation()
                  }
                }
              : undefined
          }
          onClickCapture={
            picking
              ? (e) => {
                  const target = hit(e.target)
                  if (!target) return
                  e.preventDefault()
                  e.stopPropagation()
                  panel.pick(target)
                }
              : undefined
          }
          onDoubleClickCapture={
            picking
              ? (e) => {
                  if (!hit(e.target)) return
                  e.stopPropagation()
                  e.preventDefault()
                  panel.close()
                }
              : undefined
          }
        />
        {hasCover &&
          scroll &&
          createPortal(
            <div ref={header} className="article-cover-slot" contentEditable={false}>
              {props.cover}
            </div>,
            scroll
          )}
        {props.copyAction}
      </div>
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="选择正文图片"
        accept={imageTypes}
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || [])
          if (files.length) insertFiles(v(), replace.current ? files.slice(0, 1) : files, replace.current)
          e.target.value = ''
          replace.current = null
        }}
      />
      <footer className="writing-status">
        <span>{info.words.toLocaleString()} 字</span>
        <span className="image-count">{info.images} 张图片</span>
        <button
          type="button"
          className="image-destination"
          aria-label="图片保存与图床"
          title={'图片保存与图床 · ' + storageName}
          onClick={openImages}
        >
          <StorageIcon size={14} className={jobs ? 'spin' : ''} />
          <span aria-live="polite">
            {jobs ? (prefs.mode === 'folder' ? '保存中 ' : '上传中 ') + jobs : storageName}
          </span>
        </button>
        <button
          type="button"
          title="切换 Markdown 源码  ⌘/"
          aria-pressed={plain && !picking}
          onClick={() => {
            if (picking) panel.close()
            setPlain(picking || !plain)
            v().focus()
          }}
        >
          <FileCode2 size={15} />
          {plain && !picking ? '返回即时渲染' : 'Markdown 源码'}
        </button>
      </footer>
      {dialog && (
        <FormDialog
          form={dialog}
          onClose={() => {
            setDialog(undefined)
            v().focus()
          }}
          onConfirm={confirm}
        />
      )}
    </section>
  )
}
