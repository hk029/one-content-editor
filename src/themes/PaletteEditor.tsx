import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, RotateCcw, X } from 'lucide-react'
import {
  colorRoles,
  contrast,
  hexColor,
  paletteValue,
  pickColor,
  resetColors,
  roles,
  type ColorRole,
} from '@/themes/palette'
import type { ArticleDesign } from '@/themes/typography'
import '@/themes/paletteEditor.css'

const swatches = [
  '#172320',
  '#315348',
  '#15685c',
  '#25538a',
  '#62468c',
  '#96394d',
  '#a44c2d',
  '#697571',
  '#71a44b',
  '#16a282',
  '#3987d3',
  '#9771cb',
  '#d65f78',
  '#ec9441',
  '#ffffff',
  '#f5f1e8',
  '#ddf2e9',
  '#e1effe',
  '#efe6fd',
  '#ffe2d9',
  '#f6ce55',
]
export function PaletteEditor({
  design,
  base,
  patch,
}: {
  design: ArticleDesign
  base: ArticleDesign
  patch: (fields: Partial<ArticleDesign>) => void
}) {
  const [active, setActive] = useState<ColorRole>()
  const [input, setInput] = useState('')
  const picker = useRef<HTMLDivElement>(null)
  const color = active ? paletteValue(design, active) : ''
  useLayoutEffect(() => setInput(color), [active, color])
  useLayoutEffect(() => {
    if (active) picker.current?.querySelector('.color-editor')?.scrollIntoView?.({ block: 'nearest' })
  }, [active])
  useEffect(() => {
    if (!active) return
    const escape = (event: KeyboardEvent) => {
      const modal = document.querySelector('dialog[open]')
      if (modal && !modal.contains(picker.current)) return
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault()
        event.stopPropagation()
        picker.current
          ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
          ?.focus({ preventScroll: true })
        setActive(undefined)
      }
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [active])
  const changed = (k: ColorRole) => design[k] !== base[k]
  function choose(value: string) {
    if (active) patch(pickColor(design, active, value))
  }
  const commit = () => {
    const hex = hexColor(input)
    if (hex && hex !== color?.toLowerCase()) choose(hex)
    setInput(hex || color)
  }
  const ratio = contrast(design.text, design.paper || '#ffffff')
  return (
    <div className="palette" ref={picker} role="group" aria-label="颜色设置">
      <div className="palette-heading">
        <strong>颜色设置</strong>
        <button
          type="button"
          disabled={!colorRoles.some(changed)}
          onClick={() => patch(resetColors(design, base))}
        >
          <RotateCcw size={12} />
          恢复配色
        </button>
      </div>
      <div className="palette-row">
        {colorRoles.map((k) => {
          const [label, token] = roles[k],
            value = paletteValue(design, k)
          return (
            <button
              type="button"
              key={k}
              title={label + ' · ' + value + ' · ' + token}
              aria-label={'调整' + label + '色'}
              aria-expanded={active === k}
              onClick={() => setActive(active === k ? undefined : k)}
            >
              <i style={{ backgroundColor: value }} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>
      {active && (
        <div className="color-editor" role="group" aria-label={roles[active][0] + '色卡'}>
          <div className="color-editor-head">
            <b>{roles[active][0]}色</b>
            <button
              type="button"
              disabled={!changed(active)}
              onClick={() => patch(resetColors(design, base, active))}
            >
              恢复单色
            </button>
            <button type="button" aria-label="收起色卡" onClick={() => setActive(undefined)}>
              <X size={14} />
            </button>
          </div>
          <div className="color-grid">
            {swatches.map((value) => (
              <button
                type="button"
                key={value}
                title={value}
                aria-label={'选择 ' + value}
                aria-pressed={color.toLowerCase() === value}
                style={{ backgroundColor: value, color: contrast(value, '#ffffff') > 3 ? '#fff' : '#1b3027' }}
                onClick={() => choose(value)}
              >
                {color.toLowerCase() === value && <Check size={13} strokeWidth={2.7} />}
              </button>
            ))}
          </div>
          <div className="color-value">
            <label title="打开系统颜色编辑器">
              <input
                type="color"
                value={color}
                aria-label={roles[active][0] + '颜色编辑器'}
                onChange={(e) => choose(e.currentTarget.value)}
              />
              自选颜色
            </label>
            <input
              aria-label={roles[active][0] + '色值'}
              className="hex-value"
              aria-invalid={!hexColor(input)}
              value={input}
              spellCheck={false}
              maxLength={7}
              placeholder="#RRGGBB"
              onFocus={(e) => e.target.select()}
              onBlur={commit}
              onChange={(e) => {
                const v = e.target.value
                setInput(v)
                if (/^#?[\da-f]{6}$/i.test(v)) choose(v)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commit()
                }
              }}
            />
          </div>
          {hexColor(input) ? (
            <code>{roles[active][1]}</code>
          ) : (
            <small className="palette-warning">可输入 #RGB 或 #RRGGBB</small>
          )}
        </div>
      )}
      {ratio < 4.5 && (
        <div role="status" className="palette-warning">
          正文和纸张的对比度为 {ratio.toFixed(1)}∶1，建议调到 4.5∶1 以上。
        </div>
      )}
    </div>
  )
}
