import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EditorState } from '@codemirror/state'
import { Decoration, EditorView, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { searchKeymap } from '@codemirror/search'
import { FileCode2, Download, Upload, X } from 'lucide-react'
import { codeTokens } from '@/markdown/code'
import { createWechatArticle } from '@/wechat/wechat'
import { cleanFileName, downloadBlob } from '@/media/media'
import { cssLimit } from '@/themes/articleCss'
import {
  baseArticleCss,
  editableCss,
  editArticleCss,
  exportArticleCss,
  importArticleCss,
} from '@/themes/articleCssFile'
import type { ArticleDesign } from '@/themes/typography'
import '@/themes/cssTools.css'

type Props = {
  design: ArticleDesign
  apply: (value: ArticleDesign) => void
  notify: (message: string) => void
  renderBody: () => string
}
type Session = { base: ArticleDesign; source: string; name?: string; skipped?: string[] }

function exportFile(design: ArticleDesign) {
  downloadBlob(
    new Blob([exportArticleCss(design)], { type: 'text/css;charset=utf-8' }),
    cleanFileName(design.name) + '.css'
  )
}

const examples =
  '<h1>读一本新书</h1><p>在书里遇到一句喜欢的话，试着用<strong>自己的话</strong>记下来。</p><h2>阅读笔记</h2><blockquote><p>读书不觉已春深，一寸光阴一寸金。</p></blockquote><pre><code>const pages = 12</code></pre>'
const jumps = [
  ['配色', '--article-primary:'],
  ['正文', 'font-family:'],
  ['标题', ' h1 {'],
  ['引用', ' blockquote {'],
  ['代码', ' pre {'],
  ['图片', ' img {'],
  ['表格', ' table {'],
  ['自定义', '/* 自定义 CSS */'],
]
function jump(view: EditorView, keyword: string) {
  const text = view.state.doc.toString()
  const offset = text.indexOf(keyword)
  if (offset < 0) return
  const anchor = keyword.startsWith('/*')
    ? Math.min(text.length, offset + keyword.length + 1)
    : view.state.doc.lineAt(offset).from
  view.dispatch({
    selection: { anchor },
    effects: EditorView.scrollIntoView(anchor, { y: 'start', yMargin: 12 }),
  })
  view.focus()
}

function CssEditor({
  session,
  close,
  apply,
  renderBody,
}: Pick<Props, 'apply' | 'renderBody'> & {
  session: Session
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | undefined>(undefined)
  const [text, setText] = useState(session.source)
  const deferred = useDeferredValue(text)
  const [html] = useState(() => renderBody().trim())
  const baseline = useMemo(() => baseArticleCss(session.base), [session])
  const state = useMemo(() => editArticleCss(session.base, deferred, baseline), [session, deferred, baseline])
  const valid = !state.error && deferred === text
  const article = useMemo(
    () => createWechatArticle(html || examples, { design: state.design }).html,
    [html, state.design]
  )

  useLayoutEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: session.source,
        extensions: [
          EditorView.contentAttributes.of({ 'aria-label': '文章 CSS 源码', spellcheck: 'false' }),
          history(),
          lineNumbers(),
          EditorView.lineWrapping,
          keymap.of([indentWithTab, ...historyKeymap, ...searchKeymap, ...defaultKeymap]),
          EditorView.decorations.compute(['doc'], (state) => {
            const doc = state.doc
            if (doc.length > cssLimit) return Decoration.none
            return Decoration.set(
              codeTokens(doc.toString(), 'css').map((t) =>
                Decoration.mark({ class: t.cls }).range(t.from, t.to)
              ),
              true
            )
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) setText(update.state.doc.toString())
          }),
        ],
      }),
    })
    editor.current = view
    if (session.base.customCss) jump(view, '/* 自定义 CSS */')
    else view.focus()
    return () => {
      view.destroy()
      editor.current = undefined
    }
  }, [session])
  const reset = () => {
    const view = editor.current!
    view.dispatch({
      changes: {
        from: 0,
        to: view.state.doc.length,
        insert: editableCss({ ...session.base, customCss: undefined }),
      },
      selection: { anchor: 0 },
      scrollIntoView: true,
    })
    view.focus()
  }
  const skipped = [...new Set([...(session.skipped || []), ...state.skipped])]
  const status =
    state.error ||
    (skipped.length
      ? '已跳过 ' +
        skipped.length +
        ' 项 · ' +
        skipped.slice(0, 3).join('、') +
        (skipped.length > 3 ? '…' : '')
      : '只影响文章排版。可修改现有值，也可以在「自定义」里追加规则。')
  return (
    <dialog
      ref={dialog}
      className="css-dialog"
      aria-label="编辑文章 CSS"
      onClose={close}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          e.stopPropagation()
          if (valid) apply(state.design)
        }
      }}
    >
      <header>
        <FileCode2 size={18} />
        <strong>{session.name ? '导入 CSS' : '编辑 CSS'}</strong>
        <span>{session.name || session.base.name}</span>
        <button type="button" aria-label="关闭 CSS 编辑器" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="css-grid">
        <div className="css-source">
          <div className="css-tools-row" aria-label="跳转到样式">
            {jumps.map(([label, keyword]) => (
              <button
                type="button"
                key={keyword}
                onClick={() => jump(editor.current!, keyword)}
                disabled={!deferred.includes(keyword)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="css-mirror" ref={host} />
        </div>
        <div className="css-preview">
          <div className="css-tools-row">
            <strong>{html ? '当前文稿' : '示例文稿'}</strong>
            <span>{state.error ? '样式未应用' : '实时预览'}</span>
          </div>
          <div className="css-paper" aria-label="CSS 预览" dangerouslySetInnerHTML={{ __html: article }} />
        </div>
      </div>
      <footer>
        <div
          role={state.error ? 'alert' : 'status'}
          title={skipped.join('、')}
          className={skipped.length ? 'css-warning' : ''}
        >
          {status}
        </div>
        <div className="css-buttons">
          <button type="button" onClick={reset}>
            清除自定义
          </button>
          <button type="button" disabled={!valid} onClick={() => exportFile(state.design)}>
            <Download size={13} />
            导出 CSS
          </button>
          <button type="button" onClick={close}>
            取消
          </button>
          <button type="button" className="css-apply" disabled={!valid} onClick={() => apply(state.design)}>
            应用到本文
          </button>
        </div>
      </footer>
    </dialog>
  )
}

export function CssTools({ design, apply, notify, renderBody }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [session, setSession] = useState<Session>()
  async function load(file: File) {
    if (file.size > 4 * cssLimit) return notify('文件过大，请选择 96,000 个字符以内的 CSS。')
    try {
      const text = await file.text()
      if (!text.trim() || text.length > cssLimit + 15000) return notify('请检查 CSS 文件大小与内容。')
      const imported = importArticleCss(design, text)
      setSession({
        base: imported.design,
        source: imported.error ? text : editableCss(imported.design),
        name: file.name,
        skipped: imported.skipped,
      })
    } catch {
      notify('无法读取这个文件，请使用 UTF-8 编码的 CSS 文件。')
    }
  }
  return (
    <>
      <div className="article-css-actions" role="group" aria-label="文章 CSS">
        <button type="button" onClick={() => setSession({ base: design, source: editableCss(design) })}>
          <FileCode2 size={14} />
          编辑 CSS{design.customCss && <i title="有自定义样式" />}
        </button>
        <button type="button" onClick={() => input.current?.click()}>
          <Upload size={13} />
          导入 CSS
        </button>
        <input
          type="file"
          hidden
          ref={input}
          aria-label="选择 CSS 文件"
          accept=".css,text/css"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void load(file)
          }}
        />
        <button type="button" onClick={() => exportFile(design)}>
          <Download size={13} />
          导出 CSS
        </button>
      </div>
      {session && (
        <CssEditor
          session={session}
          close={() => setSession(undefined)}
          renderBody={renderBody}
          apply={(next) => {
            apply(next)
            setSession(undefined)
          }}
        />
      )}
    </>
  )
}
