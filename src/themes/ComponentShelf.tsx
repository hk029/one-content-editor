import { isInlineKind } from '@/editor/inline'
import { PrintSample } from '@/themes/DesignPicker'
import { Check, ChevronDown, MousePointer2, RotateCcw, Layers, Pin } from 'lucide-react'
import { blockNames, layouts, forVariant, recipe, type BlockKind, type BlockChoice } from '@/editor/blocks'
import { articleRules, normalizeDesign, rgba, typefaces, type ArticleDesign } from '@/themes/typography'
import type { ArticlePanel } from '@/editor/useArticlePanel'
import '@/themes/components.css'

type Props = {
  kind: BlockKind
  panel: ArticlePanel
  design: ArticleDesign
  choices: BlockChoice[]
  onChoices: (choices: BlockChoice[]) => void
  onChange: (design: ArticleDesign, edit: { articleBlocks: BlockChoice[]; picked?: BlockKind }) => void
  onKind: (kind: BlockKind) => void
  notify: (name: string) => void
}

function Sample({ kind, variant, design: d }: { kind: BlockKind; variant: string; design: ArticleDesign }) {
  const swatches = {
    '--accent': d.primary,
    '--text': d.text,
    '--strong': d.strong,
    '--wash': rgba(d.primary, 0.09),
    '--body': typefaces[d.face].css,
  } as React.CSSProperties
  let content: React.ReactNode
  if (isInlineKind(kind)) {
    const html = {
      strong: '<strong>重点文字</strong>',
      mark: '<mark>高亮文字</mark>',
      inlineCode: '<code>print(x)</code>',
    }[kind]
    const example = forVariant(d, kind, variant)
    content = <PrintSample design={{ ...example, fontSize: 15 }} html={html} className="inline-print" />
  } else if (kind === 'h1' || kind === 'h2' || kind === 'h3' || kind === 'quote') {
    const html = kind === 'quote' ? '<blockquote><p>知行合一</p></blockquote>' : `<${kind}>阅读笔记</${kind}>`
    const example = forVariant(d, kind, variant)
    content = (
      <PrintSample
        design={{ ...example, titleSize: 22, headingSize: 21, minorSize: 19 }}
        html={html}
        className="module-print"
      />
    )
  } else if (kind === 'code') {
    const r = articleRules(forVariant(d, 'code', variant))
    const dark = variant !== 'paper' && variant !== 'light'
    content = (
      <div className="chip-code" style={{ background: r.background, color: dark ? '#e4efed' : '#263442' }}>
        <span style={{ color: dark ? '#fcc28b' : '#8848a1' }}>let</span> x ={' '}
        <span style={{ color: dark ? '#f1d492' : '#aa4c0c' }}>1</span>
        <i />
        <i />
      </div>
    )
  } else if (kind === 'image') {
    content = <img className={'chip-image chip-' + variant} alt="" src="/art/sun.svg" />
  } else if (kind === 'table') {
    content = (
      <div className={'chip-table chip-' + variant}>
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    )
  } else {
    content = (
      <div className={'chip-p chip-' + variant}>
        <i />
        <i />
        <i />
      </div>
    )
  }
  return (
    <span className="module-view" aria-hidden="true" style={swatches}>
      {content}
    </span>
  )
}

export function ComponentShelf({ kind, panel, choices, onChoices, design, onChange, onKind, notify }: Props) {
  const current = panel.selected
  const override = current && choices.find((c) => c.from === current.from && c.kind === current.kind)
  const rest = choices.filter((c) => c !== override)
  const localText = isInlineKind(kind)
  const standard = recipe(design)[kind]
  const active = override?.variant ?? standard
  function apply(variant: string) {
    if (variant === active) return
    // A picked component defines this family's theme default. Existing pins stay
    // local to this draft and never enter the reusable theme.
    const blocks = override ? [...rest, { ...override, variant }] : choices
    onChange(normalizeDesign(forVariant(design, kind, variant)), {
      articleBlocks: blocks,
      picked: current ? kind : undefined,
    })
  }
  function applyAll() {
    onChange(normalizeDesign(forVariant(design, kind, active)), {
      articleBlocks: choices.filter((c) => c.kind !== kind),
    })
  }
  return (
    <>
      <div className="module-target">
        <label>
          <select
            aria-label="组件类型"
            value={kind}
            onChange={(e) => onKind(e.currentTarget.value as BlockKind)}
          >
            {Object.entries(blockNames).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <span>{override ? '此处已固定' : '主题默认'}</span>
      </div>
      <div className="module-help">
        所选样式将成为{blockNames[kind]}的默认样式。
        {rest.some((c) => c.kind === kind) && '其他已固定的样式会保留。'}
      </div>
      <div className="module-grid" role="group" aria-label={blockNames[kind] + '组件'}>
        {Object.entries(layouts[kind]).map(([variant, name]) => (
          <button
            type="button"
            className="module-choice"
            key={variant}
            aria-pressed={active === variant}
            aria-label={name}
            onClick={() => apply(variant)}
          >
            <Sample kind={kind} design={design} variant={variant} />
            <span>
              {name}
              {active === variant && <Check size={13} strokeWidth={2.5} />}
            </span>
          </button>
        ))}
      </div>
      {current ? (
        <div className="module-actions">
          <button
            type="button"
            disabled={!override && !choices.some((c) => c.kind === kind)}
            onClick={applyAll}
          >
            <Layers size={14} />
            应用到所有{blockNames[kind]}
          </button>
          {override ? (
            <button type="button" onClick={() => onChoices(rest)} title="取消固定，重新跟随主题">
              <RotateCcw size={13} />
              {localText ? '恢复此处' : '恢复此块'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onChoices([...choices, { ...current, variant: active }])
                notify('已固定此处样式，调整其他' + blockNames[kind] + '时这里会保持不变。')
              }}
            >
              <Pin size={13} />
              固定此处
            </button>
          )}
        </div>
      ) : null}
    </>
  )
}

export function PickMobile({ panel }: { panel: ArticlePanel }) {
  return !panel.desktop ? (
    <button type="button" className="choose-in-doc" onClick={panel.choose}>
      <MousePointer2 size={15} />
      点选文中的内容块
    </button>
  ) : null
}
