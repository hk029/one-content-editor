import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Minus, Plus, RotateCcw, X } from 'lucide-react'
import {
  cropRatios,
  dimensions,
  normalizedCrop,
  panImage,
  sourceRect,
  type Crop,
  type CropRatio,
} from '@/cover/crop'

export default function CoverCropper({
  image,
  initial,
  resolution,
  apply,
  close,
}: {
  image: HTMLImageElement
  initial?: Crop
  resolution: number
  apply: (crop: Crop) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const surface = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; crop: Crop; id: number }>()
  const frame = useRef({ width: 1, height: 1 })
  const [crop, setCrop] = useState(() => normalizedCrop(initial))
  const { width, height } = dimensions(crop, resolution)
  const { naturalWidth: iw, naturalHeight: ih } = image
  const zoom = (delta: number) => setCrop((prev) => normalizedCrop({ ...prev, zoom: prev.zoom + delta }))
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useLayoutEffect(() => {
    const canvas = surface.current!
    function draw() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      const s = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(w * s)
      canvas.height = Math.round(h * s)
      const ctx = canvas.getContext('2d')!
      ctx.scale(s, s)
      const scale = Math.min((w - 42) / width, (h - 38) / height)
      const fw = width * scale,
        fh = height * scale,
        l = (w - fw) / 2,
        t = (h - fh) / 2
      frame.current = { width: fw, height: fh }
      const rect = sourceRect(iw, ih, crop)
      const m = fw / rect.w
      ctx.fillStyle = '#f5f6f1'
      ctx.fillRect(l, t, fw, fh)
      ctx.drawImage(image, l - rect.x * m, t - rect.y * m, iw * m, ih * m)
      ctx.fillStyle = 'rgba(7,15,13,.67)'
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.rect(l, t, fw, fh)
      ctx.fill('evenodd')
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(255,255,255,.45)'
      ctx.beginPath()
      for (const n of [1, 2]) {
        ctx.moveTo(l + (n * fw) / 3, t)
        ctx.lineTo(l + (n * fw) / 3, t + fh)
        ctx.moveTo(l, t + (n * fh) / 3)
        ctx.lineTo(l + fw, t + (n * fh) / 3)
      }
      ctx.stroke()
      ctx.strokeStyle = '#fff'
      ctx.strokeRect(l, t, fw, fh)
      ctx.lineWidth = 3.5
      ctx.beginPath()
      for (const x of [0, 1])
        for (const y of [0, 1]) {
          const a = l + fw * x,
            b = t + fh * y
          ctx.moveTo(a + (x ? -15 : 15), b)
          ctx.lineTo(a, b)
          ctx.lineTo(a, b + (y ? -15 : 15))
        }
      ctx.stroke()
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [image, iw, ih, crop, width, height])
  return (
    <dialog
      ref={dialog}
      className="crop-dialog"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-labelledby="crop-label"
    >
      <header>
        <h2 id="crop-label">裁剪封面</h2>
        <span aria-live="polite">
          {width} × {height} px
        </span>
        <button type="button" aria-label="关闭裁剪" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="crop-ratios" role="group" aria-label="裁剪比例">
        {(Object.keys(cropRatios) as CropRatio[]).map((key) => {
          const ratio = cropRatios[key]
          return (
            <button
              type="button"
              key={key}
              onClick={() => setCrop((old) => ({ ...old, ratio: key }))}
              aria-pressed={crop.ratio === key}
              title={ratio.name + ' ' + ratio.ratio}
            >
              {key === 'wechat' ? '公众号 ' : ''}
              {ratio.ratio}
            </button>
          )
        })}
      </div>
      <canvas
        ref={surface}
        className="crop-surface"
        tabIndex={0}
        aria-label="拖动或用方向键调整封面取景"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, crop }
        }}
        onPointerMove={(e) => {
          const start = drag.current
          if (!start || e.pointerId !== start.id) return
          setCrop(
            panImage(
              iw,
              ih,
              start.crop,
              (e.clientX - start.x) / frame.current.width,
              (e.clientY - start.y) / frame.current.height
            )
          )
        }}
        onLostPointerCapture={() => (drag.current = undefined)}
        onKeyDown={(e) => {
          const n = e.shiftKey ? 0.1 : 0.02
          const steps: Record<string, number[]> = {
            ArrowRight: [n, 0],
            ArrowDown: [0, n],
            ArrowLeft: [-n, 0],
            ArrowUp: [0, -n],
          }
          const by = steps[e.key]
          if (!by) return
          e.preventDefault()
          setCrop((old) => panImage(iw, ih, old, by[0], by[1]))
        }}
      />
      <div className="crop-slider">
        <button type="button" aria-label="缩小" disabled={crop.zoom <= 1} onClick={() => zoom(-0.1)}>
          <Minus size={15} />
        </button>
        <input
          type="range"
          aria-label="图片缩放"
          min="100"
          max="400"
          step="1"
          value={Math.round(crop.zoom * 100)}
          onChange={(e) => setCrop({ ...crop, zoom: Number(e.target.value) / 100 })}
        />
        <button type="button" aria-label="放大" disabled={crop.zoom >= 4} onClick={() => zoom(0.1)}>
          <Plus size={15} />
        </button>
        <span>{Math.round(crop.zoom * 100)}%</span>
        <button type="button" onClick={() => setCrop(normalizedCrop({ ratio: crop.ratio }))}>
          <RotateCcw size={13} />
          重置
        </button>
      </div>
      <footer>
        <span>拖动图片调整取景，保留原图</span>
        <button type="button" onClick={close}>
          取消
        </button>
        <button type="button" className="crop-confirm" onClick={() => apply(crop)}>
          <Check size={15} />
          应用裁剪
        </button>
      </footer>
    </dialog>
  )
}
