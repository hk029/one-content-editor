// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { CardPreview } from '@/cards/Preview'
import { renderToStaticMarkup } from 'react-dom/server'
import { CardCanvas } from '@/cards/CardPage'
import { pageName } from '@/cards/names'
import { defaultSettings } from '@/app/defaults'
import { createPaginationBlocks, paginateLayoutBlocks, preparePageImages } from '@/markdown/markdown'

afterEach(() => vi.restoreAllMocks())
describe('card size and pagination', () => {
  it('measures inside the same shell including the footer', () => {
    const measure = renderToStaticMarkup(
      <CardCanvas settings={defaultSettings} measure={createRef<HTMLDivElement>()} />
    )
    const visible = renderToStaticMarkup(<CardCanvas settings={defaultSettings} blocks={[]} />)
    expect(measure).toBe(visible)
    expect(measure).toContain('<footer>')
  })
  it('reserves space for decoded images without overriding dimensions set by the author', async () => {
    const proto = HTMLImageElement.prototype
    vi.spyOn(proto, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(proto, 'naturalWidth', 'get').mockReturnValue(1200)
    vi.spyOn(proto, 'naturalHeight', 'get').mockReturnValue(590)
    const markup = await preparePageImages(
      '<img src="blob:a"><img src="blob:b" width="180" height="120" data-picture-size="true">'
    )
    const root = document.createElement('div')
    root.innerHTML = markup
    const [auto, manual] = root.querySelectorAll('img')
    expect([auto.width, auto.height]).toEqual([1200, 590])
    expect(auto.style.aspectRatio).toBe('1200 / 590')
    expect([manual.width, manual.height]).toEqual([180, 120])
  })
  it('splits long paragraphs with their heading kept once, preserving inline styles and graphemes', () => {
    const probe = document.createElement('div')
    const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' })
    const count = (s: string) => Array.from(segmenter.segment(s)).length
    Object.defineProperties(probe, {
      clientHeight: { value: 60 },
      scrollHeight: { get: () => count(probe.textContent ?? '') * 10 },
    })
    const words = '一起去海边👩‍💻散步'.repeat(4)
    const blocks = createPaginationBlocks('<h2>海边</h2><p><strong>' + words + '</strong></p>')
    const { pages } = paginateLayoutBlocks(blocks, probe, {})
    expect(pages.length).toBeGreaterThan(1)
    const rendered = pages.map((page) => {
      const el = document.createElement('div')
      el.innerHTML = page.map((b) => b.html).join('')
      expect(el.querySelector('strong')).not.toBeNull()
      expect(count(el.textContent!)).toBeLessThanOrEqual(6)
      return el
    })
    expect(rendered.flatMap((el) => Array.from(el.querySelectorAll('h2')))).toHaveLength(1)
    expect(rendered.map((el) => el.textContent).join('')).toBe('海边' + words)
    expect(rendered.reduce((a, b) => a + count(b.textContent!), 0)).toBe(count('海边' + words))
  })
  it('counts PNG filenames from one', () => {
    expect([0, 8, 10, 99].map(pageName)).toEqual(['01.png', '09.png', '11.png', '100.png'])
  })
})


it('keeps rapid page-button clicks stable at a clamped scroll position and follows manual scrolling',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  vi.stubGlobal('matchMedia',()=>({ matches:false, addEventListener:vi.fn(), removeEventListener:vi.fn() }))
  vi.stubGlobal('ResizeObserver',class { observe(){} disconnect(){} })
  const el=document.createElement('div')
  const root=createRoot(el)
  const inspect=vi.fn()
  try{
    act(()=>root.render(
      <CardPreview themePicker={null} dimensions="1080 × 1440" total={3} busy={false}
        settings={null} close={vi.fn()} inspect={inspect}>
        <div className="pages-stage"><div className="page-card"/><div className="page-card"/><div className="page-card"/></div>
      </CardPreview>
    ))
    const stage=el.querySelector<HTMLElement>('.pages-stage')!
    Object.defineProperty(stage,'clientHeight',{value:800})
    const cards=Array.from(stage.querySelectorAll<HTMLElement>('.page-card'))
    for(const [i,card] of cards.entries()){
      card.getBoundingClientRect=()=>{
        const top=22+i*350-stage.scrollTop
        return {top,bottom:top+320} as DOMRect
      }
    }
    const scroll=vi.fn(({top}:ScrollToOptions)=>{stage.scrollTop=Math.min(top||0,380)})
    stage.scrollTo=scroll as typeof stage.scrollTo
    const next=el.querySelector<HTMLButtonElement>('[title="下一页"]')!
    act(()=>next.click())
    act(()=>next.click())
    act(()=>{stage.dispatchEvent(new Event('scroll'))})
    expect(scroll).toHaveBeenLastCalledWith({top:700,behavior:'instant'})
    expect(el.querySelector('.page-count')?.textContent).toBe('3 / 3')
    act(()=>el.querySelector<HTMLButtonElement>('[aria-label="查看原图"]')!.click())
    expect(inspect).toHaveBeenCalledWith(2)
    act(()=>{ stage.scrollTop=0;stage.dispatchEvent(new Event('scroll')) })
    expect(el.querySelector('.page-count')?.textContent).toBe('1 / 3')
  }finally{
    act(()=>root.unmount())
    vi.unstubAllGlobals()
  }
})
