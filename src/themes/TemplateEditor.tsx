import { PaletteEditor } from '@/themes/PaletteEditor'
import { editArticleCss } from '@/themes/articleCssFile'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { cssLimit } from '@/themes/articleCss'
import { DesignFields } from '@/themes/DesignFields'
import { PrintSample, sampleExcerpt } from '@/themes/DesignPicker'
import {
  availableThemeName,
  builtins,
  normalizeDesign,
  reading,
  type ArticleDesign,
} from '@/themes/typography'
import '@/themes/templateEditor.css'

export type TemplateMode = 'new' | 'copy' | 'edit'

const starter: ArticleDesign = {
  ...reading,
  name: '海岸手记',
  text: '#273936',
  paper: '#fffdf8',
  primary: '#276763',
  strong: '#b24425',
  quoteColor: '#225b56',
  highlight: '#ffc86c',
  quote: 'note',
  section: 'bar',
  gap: 14,
  titleSize: 29,
  frame: 'border',
  tableStyle: 'lines',
  code: 'paper',
}
const example = `<h1>雪夜的两个「更」</h1>
<p>张岱的《湖心亭看雪》里，同一个字，读音却变了。</p>
<h2>入夜时分</h2>
<blockquote><p>是日，更定矣。</p></blockquote>
<p>这里读 <strong>gēng</strong>，说的是初更。到了亭上，人家问「湖中焉得更有此人」，这个「更」读 <strong>gèng</strong>，意思是<mark>还、又</mark>。</p>
<h3>读音校对</h3>
<table><thead><tr><th>原文</th><th>读音</th></tr></thead><tbody><tr><td>更定</td><td>gēng</td></tr><tr><td>更有</td><td>gèng</td></tr></tbody></table>
<pre><code>const readings = ['gēng', 'gèng']</code></pre>`
const cssExample = 'h2 { color: var(--article-primary); }\nblockquote { border-radius: 10px; }'

// The editor never calls the article change handler. Only an explicit save
// can change the library, and applying the result is a separate decision.
export function TemplateEditor({
  mode,
  design,
  body,
  close,
  onSave,
}: {
  mode: TemplateMode
  design: ArticleDesign
  body: string
  close: () => void
  onSave: (draft: ArticleDesign, name: string, apply: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const edit = mode === 'edit'
  const title = edit ? '编辑模板' : mode === 'copy' ? '另存为模板' : '新建模板'
  const [starts] = useState(() => [
    { id: 'sample', label: '海岸手记 · 示例', value: { ...starter, cover: design.cover } },
    { id: 'current', label: '当前文章 · ' + design.name, value: design },
    ...builtins.map((t) => ({ id: t.id, label: t.name, value: { ...t, cover: design.cover } })),
  ])
  const [start, setStart] = useState(mode === 'new' ? 'sample' : 'current')
  const [drafts, setDrafts] = useState<Record<string, ArticleDesign>>({})
  const draft = drafts[start] || starts.find((item) => item.id === start)!.value
  const [name, setName] = useState(() =>
    edit
      ? design.name
      : mode === 'new'
        ? availableThemeName(starter.name, false)
        : availableThemeName(design.name)
  )
  const [error, setError] = useState('')
  const [excerpt, setExcerpt] = useState(false)
  const css = useMemo(() => editArticleCss(draft, draft.customCss || ''), [draft])
  const preview = css.error ? normalizeDesign({ ...draft, customCss: undefined }) : css.design
  const html = useMemo(() => (excerpt ? sampleExcerpt(body) : example), [excerpt, body])
  const patch = (change: Partial<ArticleDesign>) => {
    setDrafts((old) => ({ ...old, [start]: { ...draft, ...change } }))
    setError('')
  }
  useLayoutEffect(() => {
    dialog.current?.showModal()
    input.current?.select()
  }, [])
  const problem = css.error || (css.skipped.length ? '暂不支持 ' + css.skipped.slice(0, 3).join('、') : '')
  const disabled = !name.trim() || !!problem
  function save(apply: boolean) {
    if (disabled) return
    try {
      onSave(preview, name.trim(), apply)
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : '未保存，请检查浏览器的存储空间或权限。'
      )
      input.current?.focus()
    }
  }
  return (
    <dialog
      ref={dialog}
      className="template-editor"
      aria-label={title}
      onClose={close}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          e.stopPropagation()
          if (!e.nativeEvent.isComposing) save(false)
        }
      }}
    >
      <header>
        <strong>{title}</strong>
        <button type="button" aria-label="关闭模板编辑器" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="template-body">
        <div className="template-fields">
          <label className="template-name">
            模板名称
            <input
              ref={input}
              maxLength={28}
              value={name}
              placeholder="给模板起个名字"
              onChange={(e) => {
                setName(e.target.value)
                setError('')
              }}
            />
          </label>
          {!edit && (
            <label className="template-name">
              起始样式
              <select
                value={start}
                onChange={(e) => {
                  setStart(e.target.value)
                  setError('')
                }}
              >
                {starts.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <PaletteEditor
            key={start}
            design={draft}
            base={starts.find((t) => t.id === start)!.value}
            patch={patch}
          />
          <DesignFields design={draft} patch={patch} />
          <details className="art-section template-css">
            <summary>自定义 CSS</summary>
            <div>
              <textarea
                aria-label="模板 CSS"
                spellCheck={false}
                rows={6}
                maxLength={cssLimit}
                placeholder={cssExample}
                value={draft.customCss || ''}
                onChange={(e) => patch({ customCss: e.target.value })}
              />
              <button
                type="button"
                onClick={() => patch({ customCss: [draft.customCss, cssExample].filter(Boolean).join('\n') })}
              >
                插入示例规则
              </button>
              <small>可用 var(--article-primary) 引用主题色。自定义规则优先于面板。</small>
            </div>
          </details>
        </div>
        <div className="template-proof">
          <div className="template-switch">
            <strong>实时预览</strong>
            <div>
              <button type="button" aria-pressed={!excerpt} onClick={() => setExcerpt(false)}>
                示例文章
              </button>
              {!!body.trim() && (
                <button type="button" aria-pressed={excerpt} onClick={() => setExcerpt(true)}>
                  本文摘录
                </button>
              )}
            </div>
          </div>
          <div className="template-scroll">
            <PrintSample className="template-print" design={preview} html={html} />
          </div>
        </div>
      </div>
      <footer>
        {error || problem ? (
          <span role="alert">{error || problem}</span>
        ) : (
          <span>保存正文样式和封面版式，不含文章文字和图片。</span>
        )}
        <div>
          <button type="button" onClick={close}>
            取消
          </button>
          <button type="button" disabled={disabled} onClick={() => save(false)}>
            仅保存
          </button>
          <button type="button" disabled={disabled} className="template-apply" onClick={() => save(true)}>
            保存并应用
          </button>
        </div>
      </footer>
    </dialog>
  )
}
