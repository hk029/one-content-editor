import { useCallback, useEffect, useRef, useState } from 'react'
import type { BlockRef } from '@/editor/blocks'

const desktopQuery = '(min-width: 801px)'

// Keep the same writer mounted. A narrow screen temporarily puts the inspector
// away while the user chooses a block and brings it back after the tap.
export function useArticlePanel(writing: boolean) {
  const button = useRef<HTMLButtonElement>(null)
  const [desktop, setDesktop] = useState(() => window.matchMedia(desktopQuery).matches)
  const [opened, setOpened] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [cover, setCover] = useState(false)
  const [selected, setSelected] = useState<BlockRef>()
  const picking = opened && writing
  const visible = picking && (desktop || !choosing)
  useEffect(() => {
    const media = window.matchMedia(desktopQuery)
    const resize = () => {
      setDesktop(media.matches)
      setChoosing(false)
    }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  const reset = useCallback(() => {
    setOpened(false)
    setCover(false)
    setChoosing(false)
    setSelected(undefined)
  }, [])
  useEffect(() => {
    if (!writing) reset()
  }, [writing, reset])
  const close = useCallback(() => {
    reset()
    button.current?.focus({ preventScroll: true })
  }, [reset])
  useEffect(() => {
    if (!picking) return
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.defaultPrevented ||
        document.querySelector('dialog[open],.cm-search,.doc-outline')
      )
        return
      close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [picking, close])
  return {
    button,
    visible,
    picking,
    desktop,
    selected,
    close,
    toggle: () => (visible ? close() : (setOpened(true), setChoosing(false))),
    cover,
    editCover: () => {
      setOpened(true)
      setChoosing(false)
      setSelected(undefined)
      setCover(true)
    },
    pick: (target: BlockRef) => {
      setCover(false)
      setSelected(target)
      setChoosing(false)
    },
    choose: () => setChoosing(true),
    deselect: () => {
      setCover(false)
      setSelected(undefined)
    },
  }
}
export type ArticlePanel = ReturnType<typeof useArticlePanel>
