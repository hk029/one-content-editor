import type { EditorView } from '@codemirror/view'
import type { Picture } from '@/media/media'
import { resizePicture } from '@/editor/commands'
import { handles, resizeBy, setImageSize, type Handle, type PictureSize } from '@/media/pictureSizing'

const icons = {
  replace: 'M3 4h18v16H3z M3 16l6-6 5 5 3-3 4 4 M16 8h.01',
  caption: 'M4 5h16M4 10h16M4 15h10M4 20h7',
  reset: 'M4 4v6h6 M4 10a8 8 0 1 1 1 7',
  save: 'M4 15v5h16v-5 M12 3v12 M7 8l5-5 5 5',
  remove: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7',
}
export function pictureAction(btn: HTMLButtonElement, icon: keyof typeof icons) {
  const label = document.createElement('span')
  label.textContent = btn.title
  btn.dataset.action = icon
  btn.setAttribute('aria-label', btn.title)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', icons[icon])
  svg.append(path)
  btn.replaceChildren(svg, label)
  return btn
}

export function pictureHandles(
  view: EditorView,
  p: Picture,
  frame: HTMLElement,
  img: HTMLImageElement,
  block: boolean
) {
  const readout = document.createElement('span')
  readout.className = 'picture-dimensions'
  readout.setAttribute('aria-hidden', 'true')
  frame.append(readout)

  function measure() {
    const { width, height } = img.getBoundingClientRect()
    if (width < 1 || height < 1) return
    const parent = frame.closest<HTMLElement>(block ? '.block-picture' : '.cm-line') ?? view.contentDOM
    const style = getComputedStyle(parent)
    const space =
      parent.clientWidth - parseFloat(style.paddingLeft || '0') - parseFloat(style.paddingRight || '0')
    const limit = getComputedStyle(frame).maxWidth
    const max = limit.endsWith('%') ? (space * parseFloat(limit)) / 100 : space
    return { start: { width, height }, maxWidth: Math.max(width, max) }
  }

  for (const [edge, label] of Object.entries(handles)) {
    const dir = edge as Handle
    const handle = document.createElement('button')
    handle.type = 'button'
    handle.className = 'picture-handle handle-' + dir
    handle.title = label + ' · 拖动或用方向键微调'
    handle.setAttribute('aria-label', label)
    handle.onmousedown = (e) => e.preventDefault()
    handle.onclick = (e) => e.stopPropagation()
    handle.onkeydown = (e) => {
      const delta = e.shiftKey ? 10 : 1
      const dx = e.key === 'ArrowLeft' ? -delta : e.key === 'ArrowRight' ? delta : 0
      const dy = e.key === 'ArrowUp' ? -delta : e.key === 'ArrowDown' ? delta : 0
      if (!dx && !dy) return
      e.preventDefault()
      e.stopPropagation()
      const metrics = measure()
      if (!metrics || view.state.readOnly) return
      resizePicture(view, p, resizeBy(metrics.start, dir, dx, dy, metrics.maxWidth))
      view.dom.querySelector<HTMLButtonElement>('.is-selected .handle-' + dir)?.focus({ preventScroll: true })
    }
    handle.addEventListener('pointerdown', (startEvent) => {
      if (!startEvent.isPrimary || startEvent.button !== 0 || view.state.readOnly) return
      startEvent.preventDefault()
      startEvent.stopPropagation()
      const metrics = measure()
      if (!metrics) return
      const { start, maxWidth } = metrics
      const original = ['style', 'width', 'height'].map((name) => [name, img.getAttribute(name)] as const)
      const doc = view.state.doc
      const pointer = startEvent.pointerId
      const drag = new window.AbortController()
      const { signal } = drag
      let preview: PictureSize | undefined
      const restore = () => {
        for (const [name, value] of original) {
          if (value === null) img.removeAttribute(name)
          else img.setAttribute(name, value)
        }
      }
      function move(event: PointerEvent) {
        if (event.pointerId !== pointer) return
        const dx = event.clientX - startEvent.clientX
        const dy = event.clientY - startEvent.clientY
        if (!preview && Math.abs(dx) + Math.abs(dy) < 2) return
        // Block images grow outwards from the centre. A side handle should follow the pointer.
        preview = resizeBy(start, dir, dx * (block ? 2 : 1), dy, maxWidth)
        frame.classList.add('is-resizing')
        setImageSize(img, preview)
        readout.textContent = `${preview.width} × ${preview.height} px`
        if (dir.includes('n')) frame.style.transform = `translateY(${start.height - preview.height}px)`
        view.requestMeasure()
      }
      function finish(commit: boolean) {
        drag.abort()
        if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer)
        frame.classList.remove('is-resizing')
        frame.style.removeProperty('transform')
        if (!preview) return
        restore()
        if (
          commit &&
          view.state.doc === doc &&
          frame.isConnected &&
          (preview.width !== Math.round(start.width) || preview.height !== Math.round(start.height))
        ) {
          resizePicture(view, p, preview)
        }
        view.requestMeasure()
      }
      function cancel() {
        finish(false)
      }
      function escape(e: KeyboardEvent) {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        e.preventDefault()
        cancel()
      }
      handle.setPointerCapture(pointer)
      handle.addEventListener('pointermove', move, { signal })
      handle.addEventListener(
        'pointerup',
        (event) => {
          if (event.pointerId !== pointer) return
          move(event)
          finish(true)
        },
        { signal }
      )
      handle.addEventListener('pointercancel', cancel, { signal })
      handle.addEventListener('lostpointercapture', cancel, { signal })
      window.addEventListener('keydown', escape, { capture: true, signal })
      window.addEventListener('blur', cancel, { signal })
    })
    frame.append(handle)
  }
}
