import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Columns2, Plus, X } from 'lucide-react'
import { createWechatArticle } from '@/wechat/wechat'
import { articleBlocks, type BlockKind } from '@/editor/blocks'
import { colorRoles, paletteValue, roles, type ColorRole } from '@/themes/palette'
import { builtins, type ArticleDesign } from '@/themes/typography'
import { collectionOf, collections, presetNote, type Collection } from '@/themes/presetLibrary'
import '@/themes/designPicker.css'

const groups = (Object.keys(collections) as Collection[])
  .map((id) => ({
    id,
    label: collections[id],
    items: builtins.filter((t) => collectionOf(t.id) === id),
  }))
  .filter((g) => g.items.length)

// Only take plain text. Opening the comparison never loads the article's
// images, parses raw HTML into the page, or changes the active draft.
export function sampleExcerpt(body: string) {
  const slice = body.slice(0, 16000)
  const blocks = articleBlocks(slice)
  function excerpt(kind: BlockKind, length: number) {
    const block = blocks.find((b) => b.kind === kind)
    if (!block) return ''
    const chars = Array.from(
      slice
        .slice(block.from, block.to)
        .replace(/^ *(?:#{1,6} |> ?)+/gm, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[*`~]|==|^[-=]+$/gm, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    let sample = chars.slice(0, length).join('')
    if (chars.length > length) {
      // Prefer a complete sentence. Keep short prices, percentages and English
      // words intact when there is no natural break in the first few lines.
      const sentence = Array.from(sample.matchAll(/[。！？!?](?:[”’」』】])?|\.(?=\s)/gu)).pop()
      if (sentence?.index && sentence.index >= 10) {
        sample = sample.slice(0, sentence.index + sentence[0].length)
      } else {
        const more = chars.slice(length, length + 12).join('')
        const complete = sample + (more.match(/^[a-zA-Z0-9.,%％‰万亿]+/)?.[0] || '')
        const stop = complete.search(/[，、,；]\s*[^，、,；]{0,10}$/u)
        sample = (stop > 12 ? complete.slice(0, stop) : complete).trimEnd() + '…'
      }
    }
    const escaped = document.createElement('span')
    escaped.textContent = sample
    return escaped.innerHTML
  }
  const title = excerpt('h2', 25) || excerpt('h1', 25) || '读一本新书'
  const paragraph = excerpt('p', 50) || '书读到一半，夹在书里的旧车票掉了出来。'
  const quote = excerpt('quote', 29) || '有些句子，隔几年再读一遍，才懂。'
  return `<h2>${title}</h2><p>${paragraph}</p><blockquote><p>${quote}</p></blockquote>`
}

export const PrintSample = memo(function PrintSample({
  design,
  html,
  className,
}: {
  design: ArticleDesign
  html: string
  className: string
}) {
  const markup = useMemo(() => createWechatArticle(html, { design }).html, [design, html])
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />
})

// Keep the color controls outside the apply button. Copying a value, including
// with the keyboard, must never apply the preset or close the comparison.
function ComparePalette({ design }: { design: ArticleDesign }) {
  const [feedback, setFeedback] = useState<{ role: ColorRole; copied: boolean }>()
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(undefined), feedback.copied ? 1600 : 4000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  async function copy(role: ColorRole, button: HTMLButtonElement) {
    const value = paletteValue(design, role)
    try {
      await navigator.clipboard.writeText(value)
      setFeedback({ role, copied: true })
    } catch {
      const code = button.querySelector('code')
      if (!code?.isConnected) return
      window.getSelection()?.selectAllChildren(code)
      setFeedback({ role, copied: false })
    }
  }

  return (
    <div className="compare-palette" role="group" aria-label={design.name + '配色'}>
      {colorRoles.map((role) => {
        const [label, token] = roles[role]
        const value = paletteValue(design, role)
        const copied = feedback?.role === role && feedback.copied
        return (
          <button
            type="button"
            key={role}
            className="compare-swatch"
            title={'复制 ' + value + ' · ' + token}
            aria-label={'复制' + label + '色 ' + value}
            onClick={(event) => void copy(role, event.currentTarget)}
          >
            <i aria-hidden="true" style={{ backgroundColor: value }} />
            <span>{copied ? '已复制' : label}</span>
            <code>{value}</code>
          </button>
        )
      })}
      <span
        role="status"
        className={feedback && !feedback.copied ? 'compare-copy-hint' : 'compare-announcement'}
      >
        {feedback &&
          (feedback.copied
            ? '已复制' + roles[feedback.role][0] + '色 ' + paletteValue(design, feedback.role)
            : '请手动复制选中的色值')}
      </span>
    </div>
  )
}

export function DesignPicker({
  current,
  body,
  select,
  create,
}: {
  current: ArticleDesign
  body: string
  select: (design: ArticleDesign) => void
  create: () => void
}) {
  const active = current.id
  const [group, setGroup] = useState(() => collectionOf(active))
  const [compare, setCompare] = useState(false)
  const [filter, setFilter] = useState<Collection | 'all'>('all')
  const matches = filter === 'all' ? builtins : builtins.filter((t) => collectionOf(t.id) === filter)
  const dialog = useRef<HTMLDialogElement>(null)
  const sample = useMemo(() => (compare ? sampleExcerpt(body) : ''), [body, compare])
  const list = groups.find((g) => g.id === group)!.items
  useEffect(() => {
    if (!active.startsWith('local-')) setGroup(collectionOf(active))
  }, [active])
  useEffect(() => {
    if (compare) dialog.current?.showModal()
  }, [compare])
  const tabs = (gallery: boolean) => (
    <div className="collection-tabs" role="group" aria-label="预设分类">
      {gallery && (
        <button
          type="button"
          aria-pressed={filter === 'all'}
          onClick={() => {
            setFilter('all')
            dialog.current?.querySelector('.compare-list')?.scrollTo(0, 0)
          }}
        >
          全部 <small>{builtins.length}</small>
        </button>
      )}
      {groups.map((g) => (
        <button
          type="button"
          key={g.id}
          aria-pressed={(gallery ? filter : group) === g.id}
          onClick={() => {
            if (gallery) setFilter(g.id)
            else setGroup(g.id)
            dialog.current?.querySelector('.compare-list')?.scrollTo(0, 0)
          }}
        >
          {g.label}
          <small>{g.items.length}</small>
        </button>
      ))}
    </div>
  )
  return (
    <>
      <div className="preset-heading">
        <strong>样式预设</strong>
        <div className="preset-buttons">
          <button
            className="gallery-open"
            type="button"
            onClick={() => {
              setFilter('all')
              setCompare(true)
            }}
          >
            <Columns2 size={14} />
            对比 {builtins.length} 套
          </button>
          <button type="button" onClick={create} className="new-template">
            <Plus size={14} />
            新建模板
          </button>
        </div>
      </div>
      {tabs(false)}
      <div className="template-list builtin-list" role="group" aria-label={collections[group] + '样式'}>
        {list.map((t) => {
          const detail = presetNote(t.id)
          const preview = active === t.id ? current : t
          return (
            <button
              key={t.id}
              type="button"
              className="preview-tile"
              aria-label={t.name}
              aria-pressed={active === t.id}
              onClick={() => select(t)}
              title={detail}
            >
              <span className="tile-preview" style={{ backgroundColor: paletteValue(preview, 'paper') }}>
                <PrintSample className="tile-print" design={preview} html="<h2>阅读笔记</h2>" />
                <span className="tile-palette" aria-hidden="true">
                  {(['primary', 'text', 'strong', 'highlight'] as const).map((role) => (
                    <i key={role} style={{ backgroundColor: preview[role] }} />
                  ))}
                </span>
              </span>
              <span className="tile-caption">
                {t.name}
                {active === t.id && <Check size={13} strokeWidth={2.5} />}
              </span>
            </button>
          )
        })}
      </div>
      {compare && (
        <dialog
          className="compare-dialog"
          aria-label="对比文章样式"
          ref={dialog}
          onClose={() => setCompare(false)}
        >
          <div className="compare-top">
            <strong>对比文章样式</strong>
            <button type="button" aria-label="关闭对比" onClick={() => dialog.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <div className="compare-bar">
            {tabs(true)}
            <span>点预览应用样式，点色块复制色值。</span>
          </div>
          <div className="compare-list" data-count={matches.length}>
            {matches.map((t) => (
              <div className="compare-card" key={t.id} data-selected={active === t.id}>
                <button
                  type="button"
                  className="compare-apply"
                  aria-label={'应用' + t.name}
                  aria-pressed={active === t.id}
                  onClick={() => {
                    select(t)
                    dialog.current?.close()
                  }}
                >
                  <span className="compare-label">
                    <strong>{t.name}</strong>
                    <small>{presetNote(t.id)}</small>
                    {t.id === active && <Check size={16} />}
                  </span>
                  <PrintSample className="compare-print" design={t} html={sample} />
                </button>
                <ComparePalette design={t} />
              </div>
            ))}
          </div>
        </dialog>
      )}
    </>
  )
}
