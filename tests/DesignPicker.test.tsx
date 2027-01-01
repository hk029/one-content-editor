// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesignPicker } from '@/themes/DesignPicker'
import { colorRoles, paletteValue, roles } from '@/themes/palette'
import { collectionOf, collections } from '@/themes/presetLibrary'
import { builtins, reading } from '@/themes/typography'

describe('style comparison', () => {
  let host: HTMLDivElement
  let root: Root
  const select = vi.fn()
  const writeText = vi.fn()
  const modal = () => host.querySelector('dialog')!
  const button = (label: string) =>
    Array.from(modal().querySelectorAll('button')).find(
      (b) => b.getAttribute('aria-label') === label || b.textContent?.startsWith(label)
    )!
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    // JSDOM doesn't implement modal focus or scrolling.
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true
      },
      close(this: HTMLDialogElement) {
        this.open = false
        this.dispatchEvent(new Event('close'))
      },
    })
    host = document.body.appendChild(document.createElement('div'))
    root = createRoot(host)
    act(() => root.render(<DesignPicker current={reading} body="## 小节" select={select} create={vi.fn()} />))
    act(() => host.querySelector<HTMLButtonElement>('.gallery-open')!.click())
    Object.assign(modal().querySelector('.compare-list')!, { scrollTo: vi.fn() })
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.resetAllMocks()
    vi.unstubAllGlobals()
  })

  it('shows all preset colors, including inherited headings and white paper', () => {
    expect(button('全部').getAttribute('aria-pressed')).toBe('true')
    expect(modal().querySelectorAll('.compare-card')).toHaveLength(6)
    let count = 0
    for (const [id, label] of Object.entries(collections)) {
      act(() => button(label).click())
      const list = builtins.filter((theme) => collectionOf(theme.id) === id)
      expect(modal().querySelectorAll('.compare-palette')).toHaveLength(list.length)
      for (const theme of list) {
        const row = modal().querySelector('[aria-label="' + theme.name + '配色"]')!
        expect(row.closest('button')).toBeNull()
        const chips = row.querySelectorAll('button')
        expect(chips).toHaveLength(colorRoles.length)
        colorRoles.forEach((role, index) => {
          const value = paletteValue(theme, role)
          expect(chips[index].getAttribute('aria-label')).toBe('复制' + roles[role][0] + '色 ' + value)
          expect(chips[index].querySelector('code')!.textContent).toBe(value)
          expect(chips[index].querySelector('i')!.style.backgroundColor).toBeTruthy()
          count++
        })
      }
    }
    expect(count).toBe(6 * colorRoles.length)
    expect(select).not.toHaveBeenCalled()
  })
  it('copies only HEX and leaves the article and modal alone until the preview is pressed', async () => {
    const chip = button('复制标题色 ' + reading.text)
    await act(async () => chip.click())
    expect(writeText).toHaveBeenCalledWith(reading.text)
    expect(chip.textContent).toContain('已复制')
    expect(select).not.toHaveBeenCalled()
    expect(modal().open).toBe(true)
    act(() => button('应用墨色随笔').click())
    expect(select).toHaveBeenCalledTimes(1)
    expect(select).toHaveBeenCalledWith(builtins.find((t) => t.id === 'ink'))
    expect(modal()).toBeNull()
  })
  it('selects the visible HEX for manual copying if clipboard access is blocked', async () => {
    writeText.mockRejectedValueOnce(new Error('Permission denied'))
    await act(async () => button('复制主题色 ' + reading.primary).click())
    expect(window.getSelection()?.toString()).toBe(reading.primary)
    expect(modal().textContent).toContain('请手动复制选中的色值')
    expect(select).not.toHaveBeenCalled()
  })
})
