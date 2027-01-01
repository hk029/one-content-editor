import type { Ref } from 'react'
import { Download } from 'lucide-react'
import { type StyleSettings } from '@/app/types'
import { defaultImageLayout, type ImageLayoutAdjustment, type PaginationBlock } from '@/markdown/markdown'

type Layout = Record<string, ImageLayoutAdjustment>
export interface ImageControls {
  layout: Layout
  patchImageLayout: (id: string, value: Partial<ImageLayoutAdjustment>) => void
  resetImageLayout: (id: string) => void
}

// Both the offscreen measurer and exported pages need identical space for the footer.
export function CardCanvas({
  settings: s,
  index = 0,
  total = 1,
  blocks,
  link,
  measure,
}: {
  settings: StyleSettings
  index?: number
  total?: number
  blocks?: PaginationBlock[]
  link?: Ref<HTMLDivElement>
  measure?: Ref<HTMLDivElement>
}) {
  return (
    <div className="xhs-page" ref={link}>
      {measure ? (
        <div ref={measure} className="card-content" />
      ) : blocks ? (
        <div
          className="card-content"
          dangerouslySetInnerHTML={{ __html: blocks.map((b) => b.html).join('') }}
        />
      ) : (
        <div className="card-cover">
          <span>{s.coverDate}</span>
          <strong>{s.coverTitle.replaceAll('**', '')}</strong>
          {s.coverSubtitle && <p>{s.coverSubtitle}</p>}
          <img src={s.theme === 'night' ? '/art/compass.svg' : '/art/lighthouse.svg'} alt="" />
        </div>
      )}
      <footer>
        <span>{s.coverAuthor}</span>
        {s.showPageNumber && (
          <span>
            {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
        )}
      </footer>
    </div>
  )
}
export function CardPage({
  index,
  total,
  blocks,
  settings: s,
  layout,
  patchImageLayout,
  resetImageLayout,
  link,
  download,
  busy,
}: ImageControls & {
  index: number
  total: number
  blocks?: PaginationBlock[]
  settings: StyleSettings
  link: (value: HTMLDivElement | null) => void
  download: () => void
  busy: boolean
}) {
  return (
    <div className="page-card">
      <div className="page-item">
        <CardCanvas settings={s} index={index} total={total} blocks={blocks} link={link} />
        <button
          type="button"
          aria-label={`下载第 ${index + 1} 页`}
          className="page-download"
          onClick={download}
          disabled={busy}
        >
          <Download size={15} />
        </button>
      </div>
      {blocks
        ?.flatMap((b) => b.imageIds)
        .map((id) => {
          const value = layout[id] ?? defaultImageLayout
          return (
            <details className="page-image-controls" key={id}>
              <summary>
                图片 {Number(id.slice(6)) + 1} · 宽度 {value.width}%
              </summary>
              <div className="image-control-row">
                {(
                  [
                    ['width', '宽度', 20, 100],
                    ['marginTop', '上间距', 0, 64],
                    ['marginBottom', '下间距', 0, 64],
                  ] as const
                ).map(([key, label, min, max]) => (
                  <label key={key}>
                    {label} {value[key]}
                    {key === 'width' ? '%' : 'px'}
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={value[key]}
                      onChange={(e) => patchImageLayout(id, { [key]: +e.target.value })}
                    />
                  </label>
                ))}
                <button onClick={() => resetImageLayout(id)}>恢复默认</button>
              </div>
            </details>
          )
        })}
    </div>
  )
}
