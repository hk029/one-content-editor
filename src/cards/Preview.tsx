import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Scan, Settings2, X } from 'lucide-react'
import { LOGICAL_WIDTH } from '@/app/defaults'

export function CardPreview({
  themePicker,
  dimensions,
  total,
  busy,
  settings,
  children,
  close,
  inspect,
}: {
  themePicker: React.ReactNode
  dimensions: string
  total: number
  busy: boolean
  settings: React.ReactNode
  children: React.ReactNode
  close: () => void
  inspect: (index: number) => void
}) {
  const container = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState(0)
  // A short last card may share the bottom of the viewport with the previous
  // one. Keep a button selection until the user actually scrolls away.
  const selectedTop = useRef<number>()
  const [showStyle, setShowStyle] = useState(() => window.innerWidth >= 1120)
  const [compact, setCompact] = useState(() => window.innerWidth < 1120)
  const elements = () =>
    Array.from(
      container.current?.querySelectorAll<HTMLElement>(
        '.pages-stage > .page-card,.pages-stage > .page-item'
      ) ?? []
    )
  useLayoutEffect(() => {
    const mq = window.matchMedia('(max-width: 1119px)')
    const resize = () => {
      setCompact(mq.matches)
      setShowStyle(!mq.matches)
    }
    mq.addEventListener('change', resize)
    return () => mq.removeEventListener('change', resize)
  }, [])
  useLayoutEffect(() => {
    const node = container.current!
    const stage = node.querySelector<HTMLElement>('.pages-stage')
    if (!stage) return
    const fit = () => {
      const bounds = stage.getBoundingClientRect()
      const visible = elements().find(
        (el) => el.getBoundingClientRect().bottom > bounds.top + Math.min(145, bounds.height * 0.3)
      )
      const relativeTop = visible ? visible.getBoundingClientRect().top - bounds.top : 0
      const width = Math.max(175, Math.min(490, stage.clientWidth - 48))
      if (node.style.getPropertyValue('--preview-width') === width + 'px') return
      node.style.setProperty('--preview-width', width + 'px')
      node.style.setProperty('--page-scale', String(width / LOGICAL_WIDTH))
      if (visible && stage.scrollTop > 0)
        stage.scrollTop += visible.getBoundingClientRect().top - bounds.top - relativeTop
    }
    const update = () => {
      if (selectedTop.current !== undefined && Math.abs(stage.scrollTop - selectedTop.current) < 1) return
      selectedTop.current = undefined
      const top = stage.getBoundingClientRect().top
      const active = elements().findIndex(
        (el) => el.getBoundingClientRect().bottom > top + Math.min(145, stage.clientHeight * 0.3)
      )
      if (active !== -1) setCurrent(active)
    }
    selectedTop.current=undefined
    fit()
    update()
    const observer = new ResizeObserver(() => {
      fit()
      update()
    })
    observer.observe(stage)
    stage.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      stage.removeEventListener('scroll', update)
    }
  }, [total, busy, (children as React.ReactElement | null)?.key])
  useLayoutEffect(() => {
    if (!compact || !showStyle) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setShowStyle(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [compact, showStyle])
  const page = Math.max(0, Math.min(current, total - 1))
  function jump(index: number) {
    const stage = container.current?.querySelector<HTMLElement>('.pages-stage')
    const target = elements()[index]
    if (!stage || !target) return
    stage.scrollTo({
      top: stage.scrollTop + target.getBoundingClientRect().top - stage.getBoundingClientRect().top - 22,
      behavior: 'instant',
    })
    selectedTop.current=stage.scrollTop
    setCurrent(index)
  }
  return (
    <aside
      ref={container}
      className={'preview-dock' + (showStyle ? ' show-settings' : '') + (compact ? ' compact-dock' : '')}
      aria-label="小红书多图预览"
    >
      <div className="dock-head">
        <span className="live-title">
          <i />
          实时预览
        </span>
        <div className="page-navigation">
          <button onClick={() => jump(page - 1)} disabled={!page || busy} title="上一页">
            <ChevronLeft size={16} />
          </button>
          <span className="page-count">{busy ? '分页中…' : (total ? page + 1 : 0) + ' / ' + total}</span>
          <button onClick={() => jump(page + 1)} disabled={page >= total - 1 || busy} title="下一页">
            <ChevronRight size={16} />
          </button>
        </div>
        <button
          type="button"
          className="inspect-page"
          aria-label="查看原图"
          title="查看当前页导出效果"
          disabled={busy || !total}
          onClick={() => inspect(page)}
        >
          <Scan size={16} />
        </button>
        <button aria-pressed={showStyle} title="切换样式面板" onClick={() => setShowStyle(!showStyle)}>
          <Settings2 size={16} />
          {compact ? '调样式' : '样式预设'}
        </button>
        <button aria-label="收起预览" title="收起预览" onClick={close}>
          <X size={17} />
        </button>
      </div>
      <div className="preview-canvas">
        {!showStyle && <div className="preset-strip">{themePicker}</div>}
        {children}
        <span className="preview-size">{dimensions}</span>
      </div>
      <div className="style-rail" hidden={!showStyle}>
        {settings}
      </div>
    </aside>
  )
}
