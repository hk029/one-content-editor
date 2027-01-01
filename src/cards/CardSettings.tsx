import { themes, defaultSettings } from '@/app/defaults'
import type { StyleSettings, ThemeName, PageSize, RatioPreset } from '@/app/types'
import { themeStyle } from '@/documents/documents'
import { typefaces } from '@/themes/typography'

export const sizes: Record<Exclude<RatioPreset, 'custom'>, PageSize> = {
  '3:4': { width: 1080, height: 1440 },
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
}
type Props = { settings: StyleSettings; patch: (fields: Partial<StyleSettings>) => void }
export function CardPalette({ settings: s, patch }: Props) {
  return (
    <label className="theme-choice">
      <span className="theme-tag">多图配色</span>
      <select
        aria-label="多图配色"
        value={s.theme}
        onChange={(event) => patch(themeStyle(event.target.value as ThemeName))}
      >
        {(Object.keys(themes) as ThemeName[]).map((id) => (
          <option key={id} value={id}>
            {themes[id].label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function CardSettings({ settings: s, patch }: Props) {
  return (
    <div className="settings card-settings">
      <CardPalette settings={s} patch={patch} />
      <label>
        图片比例
        <select
          value={s.preset}
          onChange={(e) => {
            const preset = e.target.value as RatioPreset
            patch({ preset, size: preset === 'custom' ? s.size : sizes[preset] })
          }}
        >
          {Object.entries(sizes).map(([id, size]) => (
            <option value={id} key={id}>
              {id}　{size.width} × {size.height}
            </option>
          ))}
          <option value="custom">自定义尺寸</option>
        </select>
      </label>
      {s.preset === 'custom' && (
        <div className="card-dimensions">
          {(['width', 'height'] as const).map((key) => (
            <label key={key}>
              {key === 'width' ? '宽度' : '高度'} (px)
              <input
                type="number"
                min="640"
                max="2400"
                defaultValue={s.size[key]}
                onBlur={(e) => {
                  const px = Math.max(
                    640,
                    Math.min(2400, Math.round(e.currentTarget.valueAsNumber) || s.size[key])
                  )
                  const size = { ...s.size, [key]: px }
                  e.currentTarget.value = String(px)
                  patch({ size })
                }}
              />
            </label>
          ))}
        </div>
      )}
      <label>
        字体
        <select value={s.fontFamily} onChange={(e) => patch({ fontFamily: e.target.value })}>
          <option value={defaultSettings.fontFamily}>系统默认</option>
          {Object.values(typefaces).map(({ css, name }) => (
            <option key={css} value={css}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ['fontSize', '字号', 15, 30, 1],
          ['lineHeight', '行距', 1.35, 2.25, 0.05],
          ['margin', '页边距', 28, 74, 2],
        ] as const
      ).map(([field, label, min, max, step]) => (
        <label key={field}>
          <span>
            {label}
            <output>
              {s[field]}
              {field === 'lineHeight' ? '' : ' px'}
            </output>
          </span>
          <input
            type="range"
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={s[field]}
            onChange={(e) => patch({ [field]: +e.target.value })}
          />
        </label>
      ))}
      <label className="card-check">
        <input
          type="checkbox"
          checked={s.showPageNumber}
          onChange={(e) => patch({ showPageNumber: e.target.checked })}
        />
        显示页码
      </label>
      <label className="card-check">
        <input
          type="checkbox"
          checked={s.showCover}
          onChange={(e) => patch({ showCover: e.target.checked })}
        />
        添加多图封面
      </label>
      {s.showCover && (
        <div className="card-fields">
          {(
            [
              ['coverTitle', '标题'],
              ['coverSubtitle', '副标题'],
              ['coverAuthor', '署名'],
              ['coverDate', '日期'],
            ] as const
          ).map(([k, n]) => (
            <label key={k}>
              {n}
              <textarea
                value={s[k]}
                rows={k === 'coverTitle' ? 2 : 1}
                onChange={(e) => patch({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
