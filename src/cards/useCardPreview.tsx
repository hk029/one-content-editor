import { useLayoutEffect, useRef, useState, useMemo, type CSSProperties } from 'react'
import { Download, LoaderCircle, X } from 'lucide-react'
import { LOGICAL_WIDTH, themes } from '@/app/defaults'
import type { StyleSettings } from '@/app/types'
import { type MediaURLs, cleanFileName, downloadBlob } from '@/media/media'
import {
  renderMarkdown,
  createPaginationBlocks,
  paginateLayoutBlocks,
  preparePageImages,
  type PaginationBlock,
} from '@/markdown/markdown'
import { CardCanvas, CardPage, type ImageControls } from '@/cards/CardPage'
import { CardPreview } from '@/cards/Preview'
import { CardPalette, CardSettings } from '@/cards/CardSettings'
import { pageName } from '@/cards/names'
import '@/cards/cards.css'

interface Props extends ImageControls {
  active: boolean
  settings: StyleSettings
  patchSettings: (p: Partial<StyleSettings>) => void
  body: string
  urls: MediaURLs
  notify: (message: string) => void
  close: () => void
  missing: number
  waiting: boolean
  title: string
}

export function useCardPreview({
  active,
  settings: s,
  body,
  urls,
  notify,
  close,
  patchSettings,
  missing,
  waiting,
  title,
  ...images
}: Props) {
  const measure = useRef<HTMLDivElement>(null)
  const refs = useRef<Array<HTMLDivElement | null>>([])
  const [pages, setPages] = useState<PaginationBlock[][]>([])
  const [pending, setPending] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [inspected, setInspected] = useState<{ index: number; blob: Blob; url: string }>()
  const dialog = useRef<HTMLDialogElement>(null)
  const generation = useRef(0)
  const html = useMemo(
    () => (active ? renderMarkdown(body, s.enableHtml, urls) : ''),
    [active, body, s.enableHtml, urls]
  )
  const height = Math.round((LOGICAL_WIDTH * s.size.height) / s.size.width)
  const theme = themes[s.theme]
  const vars = {
    '--page-width': LOGICAL_WIDTH + 'px',
    '--page-height': height + 'px',
    '--page-margin': s.margin + 'px',
    '--page-font-size': s.fontSize + 'px',
    '--page-line-height': s.lineHeight,
    '--page-font': s.fontFamily,
    '--page-bg': s.background,
    '--page-color': s.color,
    '--page-accent': theme.accent,
    '--page-tint': theme.muted,
  } as CSSProperties
  useLayoutEffect(() => {
    if (!active) return
    let cancelled = false
    setPending(true)
    const timer = window.setTimeout(async () => {
      try {
        const [readyHtml] = await Promise.all([preparePageImages(html), document.fonts.ready])
        if (cancelled || !measure.current) return
        const blocks = createPaginationBlocks(readyHtml)
        const output = blocks.length ? paginateLayoutBlocks(blocks, measure.current, images.layout).pages : []
        setPages(output)
      } catch {
        if (!cancelled) {
          setPages([])
          notify('分页失败，请检查文稿中是否有过大的表格或图片。')
        }
      } finally {
        if (!cancelled) setPending(false)
      }
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [active, html, height, images.layout, s.margin, s.fontSize, s.lineHeight, s.fontFamily, notify])
  useLayoutEffect(() => {
    if (!inspected) return
    dialog.current?.showModal()
    return () => URL.revokeObjectURL(inspected.url)
  }, [inspected])
  useLayoutEffect(() => {
    generation.current++
    if (!active) setInspected(undefined)
    return () => {
      generation.current++
    }
  }, [active, s, pages, html, images.layout])

  const all = s.showCover ? [undefined, ...pages] : pages
  const busy = pending || waiting || exporting || !all.length
  async function run(mode: 'inspect' | 'download' | 'zip', index = 0) {
    if (busy) return
    if (missing && mode === 'zip') {
      notify('请先在文稿菜单中关联配图。')
      return
    }
    const revision = generation.current
    setExporting(true)
    try {
      const { capturePage, packPages } = await import('@/cards/capture')
      const capture = async (i: number) => {
        const node = refs.current[i]
        if (!node) throw Error('页面已切换。')
        const blob = await capturePage(node, s.size)
        if (revision !== generation.current) throw Error('导出期间内容已变化，请重试。')
        return blob
      }
      if (mode === 'zip') {
        const files: Record<string, Uint8Array> = {}
        for (let i = 0; i < all.length; i++) {
          notify(`正在导出第 ${i + 1} / ${all.length} 页…`)
          files[pageName(i)] = new Uint8Array(await (await capture(i)).arrayBuffer())
        }
        downloadBlob(packPages(files), cleanFileName(title) + '-多图.zip')
        notify(`已导出 ${all.length} 张 PNG。`)
      } else {
        const blob = await capture(index)
        if (mode === 'inspect') setInspected({ index, blob, url: URL.createObjectURL(blob) })
        else downloadBlob(blob, pageName(index))
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : '无法导出。请检查配图能否在本机读取。')
    } finally {
      setExporting(false)
    }
  }
  if (!active) return { action: null, dock: null }
  const action = (
    <button className="button primary" disabled={busy} onClick={() => run('zip')}>
      {exporting ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
      <span>导出全部图片</span>
    </button>
  )
  const dock = (
    <>
      <CardPreview
        themePicker={<CardPalette settings={s} patch={patchSettings} />}
        inspect={(i) => run('inspect', i)}
        total={all.length}
        busy={pending || exporting}
        dimensions={s.size.width + ' × ' + s.size.height + ' px'}
        settings={<CardSettings settings={s} patch={patchSettings} />}
        close={close}
      >
        <div className="pages-stage" style={vars}>
          {!all.length && !pending && <p className="card-empty">写几句话，开始预览多图。</p>}
          {all.map((blocks, i) => (
            <CardPage
              {...images}
              settings={s}
              key={i}
              index={i}
              blocks={blocks}
              total={all.length}
              link={(node) => {
                refs.current[i] = node
              }}
              busy={busy}
              download={() => run('download', i)}
            />
          ))}
        </div>
      </CardPreview>
      <div className="measurement-wrap" aria-hidden="true" style={vars}>
        <CardCanvas settings={s} measure={measure} />
      </div>
      {inspected && (
        <dialog
          className="inspect-dialog"
          ref={dialog}
          aria-label="导出原图"
          onClose={() => setInspected(undefined)}
        >
          <div>
            <strong>第 {inspected.index + 1} 页</strong>
            <span>
              {s.size.width} × {s.size.height} px
            </span>
            <button onClick={() => downloadBlob(inspected.blob, pageName(inspected.index))}>
              <Download size={16} /> 下载 PNG
            </button>
            <button aria-label="关闭原图" onClick={() => dialog.current?.close()}>
              <X size={17} />
            </button>
          </div>
          <img
            src={inspected.url}
            alt={`第 ${inspected.index + 1} 页导出原图`}
            onClick={(e) => e.currentTarget.classList.toggle('actual-size')}
          />
        </dialog>
      )}
    </>
  )
  return { action, dock }
}
