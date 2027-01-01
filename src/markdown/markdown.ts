import { inlineBlocks, isInlineKind, mdParser, type InlineKind } from '@/editor/inline'
import { pictureLabel, setImageSize } from '@/media/pictureSizing'
import { type BlockChoice, validVariant } from '@/editor/blocks'
import { normalizeWikilinks, type MediaURLs, displaySrc } from '@/media/media'
import MarkdownIt from 'markdown-it'
import abbr from 'markdown-it-abbr'
import deflist from 'markdown-it-deflist'
import footnote from 'markdown-it-footnote'
import ins from 'markdown-it-ins'
import mark from 'markdown-it-mark'
import sub from 'markdown-it-sub'
import sup from 'markdown-it-sup'
import taskLists from 'markdown-it-task-lists'
import texmath from 'markdown-it-texmath'
import katex from 'katex'
import DOMPurify from 'dompurify'
import { highlighted } from '@/markdown/code'

function normalizeCjkEmphasis(source: string) {
  let fence: string | null = null
  return source
    .split('\n')
    .map((line) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/)
      if (fenceMatch) {
        const marker = fenceMatch[1][0]
        if (!fence) fence = marker
        else if (fence === marker) fence = null
        return line
      }
      if (fence) return line

      return line
        .split(/(`+[^`\n]*`+)/g)
        .map((segment, index) => {
          if (index % 2 === 1) return segment
          return segment
            .replace(/\*\*\s+([^*\n]*?\S)\s+\*\*/g, '**$1**')
            .replace(/__\s+([^_\n]*?\S)\s+__/g, '__$1__')
            .replace(
              /\*\*(?=\S)(?=[^*\n]*[\p{L}\p{N}])([^*\n]*?\S)\*\*/gu,
              (match, _content, offset, text) =>
                /\p{Script=Han}/u.test(text.slice(offset + match.length, offset + match.length + 1))
                  ? `${match} `
                  : match
            )
            .replace(/__(?=\S)(?=[^_\n]*[\p{L}\p{N}])([^_\n]*?\S)__/gu, (match, _content, offset, text) =>
              /\p{Script=Han}/u.test(text.slice(offset + match.length, offset + match.length + 1))
                ? `${match} `
                : match
            )
        })
        .join('')
    })
    .join('\n')
}

function normalizeStandaloneImageLines(source: string, originalLines?: number[]) {
  const lines = source.split('\n')
  let fence: string | null = null
  const normalized: string[] = []

  lines.forEach((line, original) => {
    originalLines?.push(original)
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/)
    if (fenceMatch) {
      const marker = fenceMatch[1][0]
      if (!fence) fence = marker
      else if (fence === marker) fence = null
      normalized.push(line)
      return
    }

    const isStandaloneImage = !fence && /^\s*!\[[^\]\n]*\]\([^\n]*\)\s*$/.test(line)
    if (!isStandaloneImage) {
      normalized.push(line)
      return
    }

    if (normalized.length && normalized[normalized.length - 1].trim()) {
      normalized.push('')
      originalLines?.splice(-1, 0, -1)
    }
    originalLines?.push(-1)
    normalized.push(line)
    normalized.push('')
  })

  return normalized.join('\n')
}

function decorateRenderedHtml(html: string, urls?: MediaURLs) {
  const root = document.createElement('div')
  root.innerHTML = html

  root.querySelectorAll('strong').forEach((strong) => {
    const next = strong.nextSibling
    if (next?.nodeType === Node.TEXT_NODE && /^\s+\p{Script=Han}/u.test(next.textContent ?? '')) {
      next.textContent = (next.textContent ?? '').replace(/^\s+/, '')
    }
  })

  root.querySelectorAll('img').forEach((image) => {
    const { alt, size } = pictureLabel(image.alt)
    if (size) {
      image.alt = alt
      image.dataset.pictureSize = 'true'
      setImageSize(image, size)
    }
    if (urls) {
      const resolved = displaySrc(image.getAttribute('src') ?? '', urls)
      if (resolved) image.setAttribute('src', resolved)
      else image.removeAttribute('src')
    }
    const parent = image.parentElement
    const isStandalone =
      parent === root ||
      (parent?.tagName === 'P' && parent.children.length === 1 && !parent.textContent?.trim())
    if (!parent || !isStandalone) return
    const nextSibling = image.nextSibling
    const figure = document.createElement('figure')
    figure.className = 'markdown-figure'
    if (parent.dataset.module) figure.dataset.module = parent.dataset.module
    figure.append(image)
    if (image.title) {
      const caption = document.createElement('figcaption')
      caption.textContent = image.title
      figure.append(caption)
    }
    if (parent === root) root.insertBefore(figure, nextSibling)
    else parent.replaceWith(figure)
  })

  root.querySelectorAll('blockquote').forEach((quote) => {
    const firstParagraph = quote.querySelector(':scope > p:first-child')
    const match = firstParagraph?.textContent?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][+-]?\s*/i)
    if (!firstParagraph || !match) return
    quote.classList.add('markdown-callout', `markdown-callout-${match[1].toLowerCase()}`)
    firstParagraph.innerHTML = firstParagraph.innerHTML.replace(
      /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][+-]?\s*/i,
      ''
    )
    const label = document.createElement('strong')
    label.className = 'markdown-callout-label'
    label.textContent = match[1].toUpperCase()
    quote.prepend(label)
  })

  return root.innerHTML
}

function sanitizeRenderedHtml(html: string) {
  const sanitized = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['math', 'semantics', 'annotation', 'figure', 'figcaption', 'kbd'],
    ADD_ATTR: ['target', 'class'],
  })
  const root = document.createElement('div')
  root.innerHTML = sanitized
  root
    .querySelectorAll('script, style, iframe, object, embed, link, meta, base')
    .forEach((element) => element.remove())
  root.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name)
      if (
        /^(?:href|src|xlink:href|formaction)$/i.test(attribute.name) &&
        /^\s*(?:javascript|vbscript):/i.test(attribute.value)
      ) {
        element.removeAttribute(attribute.name)
      }
    })
  })
  return root.innerHTML
}

export function renderMarkdown(
  source: string,
  enableHtml: boolean,
  urls?: MediaURLs,
  local?: { offset: number; items: BlockChoice[]; editorAnchors?: boolean }
) {
  const md = new MarkdownIt({
    html: enableHtml,
    breaks: false,
    linkify: true,
    typographer: true,
    highlight(code: string, language: string): string {
      return `<pre class="hljs"><code>${highlighted(code, language)}</code></pre>`
    },
  })
    .use(abbr)
    .use(deflist)
    .use(footnote)
    .use(ins)
    .use(mark)
    .use(sub)
    .use(sup)
    // The labelAfter option rebuilds the label from raw source, losing inline markup.
    .use(taskLists, { enabled: true, label: true })
    .use(texmath, { engine: katex, delimiters: 'dollars', katexOptions: { throwOnError: false } })

  // Markdown-it omits escaped punctuation tokens when it renders image alt text.
  const renderImage = md.renderer.rules.image!
  md.renderer.rules.image = (tokens, i, opts, env, self) => {
    for (const child of tokens[i].children ?? []) {
      if (child.type === 'text_special') child.type = 'text'
    }
    return renderImage(tokens, i, opts, env, self)
  }

  // Keep the original line positions while standalone images introduce extra blank lines.
  // These temporary variant names are consumed and removed by the rich-text adapter.
  const trace = local?.items.length || local?.editorAnchors ? ([] as number[]) : undefined
  const normalizedSource = normalizeStandaloneImageLines(
    normalizeCjkEmphasis(normalizeWikilinks(source)),
    trace
  )
  if (local && trace) {
    const byLine = new Map<number, string>()
    const valid = local.items.filter((c) => c.from >= local.offset && validVariant(c.kind, c.variant))
    const variants = new Map(valid.map((c) => [c.kind + ':' + c.from, c.variant]))
    const positions = valid.filter((c) => !isInlineKind(c.kind)).sort((a, b) => a.from - b.from)
    // A paragraph and its first word can share a source offset. Match inline
    // tokens by kind and ordinal within the original line, including unstyled
    // occurrences: two identical words must be independently selectable.
    const spans =
      local.editorAnchors || valid.some((c) => isInlineKind(c.kind))
        ? inlineBlocks(mdParser.parse(source), local.offset)
        : []
    const inlineByLine = new Map<string, number[]>()
    let at = local.offset,
      index = 0,
      span = 0
    source.split('\n').forEach((line, i) => {
      while (index < positions.length && positions[index].from <= at + line.length) {
        byLine.set(i, positions[index++].variant)
      }
      while (span < spans.length && spans[span].from <= at + line.length) {
        const item = spans[span++]
        const key = item.kind + ':' + i
        if (!inlineByLine.has(key)) inlineByLine.set(key, [])
        inlineByLine.get(key)!.push(item.from)
      }
      at += line.length + 1
    })
    md.core.ruler.push('studio-anchors', (state) => {
      let row = -1
      for (const token of state.tokens) {
        if (token.map && token.level === 0) {
          const variant = byLine.get(trace[token.map[0]])
          if (variant) token.attrSet('data-module', variant)
        }
        if (!spans.length) continue
        if (token.type === 'tr_open') row = token.map?.[0] ?? -1
        if (token.type === 'tr_close') row = -1
        if (token.type !== 'inline' || !token.children) continue
        let line = token.map?.[0] ?? row
        for (const child of token.children) {
          if (child.type === 'softbreak' || child.type === 'hardbreak') line++
          const kind: InlineKind | undefined =
            child.type === 'strong_open'
              ? 'strong'
              : child.type === 'mark_open'
                ? 'mark'
                : child.type === 'code_inline'
                  ? 'inlineCode'
                  : undefined
          if (!kind) continue
          const start = inlineByLine.get(kind + ':' + trace[line])?.shift()
          if (start === undefined) continue
          const variant = variants.get(kind + ':' + start)
          if (variant) child.attrSet('data-module', variant)
          if (local.editorAnchors) {
            child.attrSet('data-kind', kind)
            child.attrSet('data-at', String(start))
            child.attrSet('data-inline', 'true')
          }
        }
      }
    })
    // markdown-it returns highlighted fences as complete <pre>s without token attributes.
    const fence = md.renderer.rules.fence!
    md.renderer.rules.fence = (tokens, i, opts, env, slf) => {
      const html = fence(tokens, i, opts, env, slf)
      const variant = tokens[i].attrGet('data-module')
      return variant ? html.replace('<pre ', `<pre data-module="${variant}" `) : html
    }
  }
  return decorateRenderedHtml(sanitizeRenderedHtml(md.render(normalizedSource)), urls)
}

function outerHtml(node: Element) {
  return node.outerHTML
}

function explodeList(list: Element) {
  const items = Array.from(list.children).filter((child) => child.tagName === 'LI')
  if (items.length <= 1) return [outerHtml(list)]

  return items.map((item, index) => {
    const clone = list.cloneNode(false) as HTMLOListElement
    if (list.tagName === 'OL') {
      const start = Number((list as HTMLOListElement).start || 1)
      clone.start = start + index
    }
    clone.append(item.cloneNode(true))
    clone.classList.add('split-list')
    return outerHtml(clone)
  })
}

export function createAtomicBlocks(html: string) {
  const root = document.createElement('div')
  root.innerHTML = html
  const raw: string[] = []

  Array.from(root.children).forEach((element) => {
    if (element.matches('ul, ol')) raw.push(...explodeList(element))
    else raw.push(outerHtml(element))
  })

  const blocks: string[] = []
  for (let index = 0; index < raw.length; index += 1) {
    const probe = document.createElement('div')
    probe.innerHTML = raw[index]
    const isHeading = probe.firstElementChild?.matches('h1,h2,h3,h4,h5,h6,.layout-wechat-section-heading')
    if (isHeading && raw[index + 1]) {
      blocks.push(`<div class="keep-with-next">${raw[index]}${raw[index + 1]}</div>`)
      index += 1
    } else {
      blocks.push(raw[index])
    }
  }
  return blocks
}

export interface ImageLayoutAdjustment {
  width: number
  marginTop: number
  marginBottom: number
  movePrevious: boolean
}

export interface PaginationBlock {
  id: string
  html: string
  imageIds: string[]
}

export const defaultImageLayout: ImageLayoutAdjustment = {
  width: 55,
  marginTop: 0,
  marginBottom: 0,
  movePrevious: false,
}

export function createPaginationBlocks(html: string): PaginationBlock[] {
  let imageIndex = 0
  return createAtomicBlocks(html).map((block, blockIndex) => {
    const probe = document.createElement('div')
    probe.innerHTML = block
    const imageIds = Array.from(probe.querySelectorAll<HTMLElement>('.markdown-figure')).map((figure) => {
      const imageId = `image-${imageIndex}`
      imageIndex += 1
      figure.dataset.imageId = imageId
      return imageId
    })
    return { id: `block-${blockIndex}`, html: probe.innerHTML, imageIds }
  })
}

export function applyImageLayouts(
  blocks: PaginationBlock[],
  adjustments: Record<string, ImageLayoutAdjustment>
): PaginationBlock[] {
  return blocks.map((block) => {
    if (!block.imageIds.length) return block
    const probe = document.createElement('div')
    probe.innerHTML = block.html
    probe.querySelectorAll<HTMLElement>('.markdown-figure[data-image-id]').forEach((figure) => {
      const imageId = figure.dataset.imageId
      if (!imageId) return
      const layout = adjustments[imageId] ?? defaultImageLayout
      figure.classList.add('image-layout-adjusted')
      figure.style.width = `${layout.width}%`
      figure.style.marginTop = `${layout.marginTop}px`
      figure.style.marginBottom = `${layout.marginBottom}px`
      figure.style.marginLeft = 'auto'
      figure.style.marginRight = 'auto'
    })
    return { ...block, html: probe.innerHTML }
  })
}

function paginateItems<T>(items: T[], measure: HTMLElement, htmlOf: (item: T) => string) {
  if (!items.length) return [[]]
  const pages: T[][] = []
  let current: T[] = []

  items.forEach((item) => {
    const candidate = [...current, item]
    measure.innerHTML = candidate.map(htmlOf).join('')
    const fits = measure.scrollHeight <= measure.clientHeight + 1

    if (fits || current.length === 0) {
      current = candidate
      if (!fits) measure.firstElementChild?.classList.add('oversized-block')
      return
    }

    pages.push(current)
    current = [item]
    measure.innerHTML = htmlOf(item)
  })

  if (current.length) pages.push(current)

  measure.innerHTML = ''
  return pages
}

export function paginateBlocks(blocks: string[], measure: HTMLElement) {
  return paginateItems(blocks, measure, (block) => block).map((page) => page.join(''))
}

// Keep ordinary tables and fences intact. If a single one exceeds a whole card,
// split between rows/lines and carry table headings and code tokens forward.
// Long prose is split at grapheme boundaries while retaining its inline markup.
function splitTallBlock(block: PaginationBlock, measure: HTMLElement): PaginationBlock[] {
  if (!/<(?:table|pre|p)\b/i.test(block.html) || block.imageIds.length || !measure.clientHeight)
    return [block]
  measure.innerHTML = block.html
  const fits = () => measure.scrollHeight <= measure.clientHeight + 1
  if (fits()) return [block]

  const root = document.createElement('div')
  root.innerHTML = block.html
  const target = root.querySelector(':scope > :is(p,pre,table), :scope > .keep-with-next > :is(p,pre,table)')
  if (!target) return [block]
  const prose = target.tagName === 'P'
  if (prose && target.querySelector('img,br,math,.katex,input,svg,video')) return [block]
  const table = target.tagName === 'TABLE'
  const text = target.textContent ?? ''
  let cuts = Array.from(text.matchAll(/\n/g), (m) => m.index! + 1)
  if (cuts.at(-1) !== text.length) cuts.push(text.length)
  // A very long unbroken line may itself need more than one page.
  if (prose || (!table && cuts.length < 2)) {
    if (typeof Intl.Segmenter === 'function') {
      cuts = Array.from(
        new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
        ({ index, segment }) => index + segment.length
      )
    } else {
      let offset = 0
      cuts = Array.from(text, (character) => (offset += character.length))
    }
  }
  const count = table ? target.querySelectorAll('tbody > tr').length : cuts.length
  if (count < 2) return [block]

  function slice(start: number, end: number) {
    const piece = target!.cloneNode(true) as Element
    if (table) {
      piece.querySelectorAll('tbody > tr').forEach((row, i) => {
        if (i < start || i >= end) row.remove()
      })
    } else {
      const lo = start === 0 ? 0 : cuts[start - 1]
      const hi = cuts[end - 1]
      let pos = 0
      const walker = document.createTreeWalker(piece, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        const value = node.data
        node.data = value.slice(Math.max(0, lo - pos), Math.max(0, hi - pos))
        pos += value.length
      }
      const tokens = Array.from(
        piece.querySelectorAll('span,em,strong,mark,code,del,ins,a,s,sup,sub')
      ).reverse()
      tokens.forEach((el) => {
        if (!el.textContent) el.remove()
      })
    }
    if (start || target!.parentElement === root) return piece.outerHTML
    const group = target!.parentElement!.cloneNode(true) as Element
    group.querySelector(':scope > :is(p,pre,table)')!.replaceWith(piece)
    return group.outerHTML
  }

  const parts: PaginationBlock[] = []
  let start = 0
  while (start < count) {
    let lo = start + 1,
      hi = count
    while (lo < hi) {
      const end = Math.ceil((lo + hi) / 2)
      measure.innerHTML = slice(start, end)
      if (fits()) lo = end
      else hi = end - 1
    }
    const html = slice(start, lo)
    parts.push({ ...block, id: block.id + '-' + parts.length, html })
    start = lo
  }
  return parts
}

export function paginateLayoutBlocks(
  blocks: PaginationBlock[],
  measure: HTMLElement,
  adjustments: Record<string, ImageLayoutAdjustment>
) {
  const adjustedBlocks = applyImageLayouts(blocks, adjustments).flatMap((block) =>
    splitTallBlock(block, measure)
  )
  const pages = paginateItems(adjustedBlocks, measure, (block) => block.html)
  const blockedImageIds: string[] = []

  for (let pageIndex = 1; pageIndex < pages.length; pageIndex += 1) {
    const firstBlock = pages[pageIndex][0]
    const requestedImageId = firstBlock?.imageIds.find((imageId) => adjustments[imageId]?.movePrevious)
    if (requestedImageId) blockedImageIds.push(requestedImageId)
  }

  measure.innerHTML = ''
  return { pages, blockedImageIds }
}

// Each height probe creates new <img> nodes. Reserve their decoded aspect ratio
// before measuring so even a newly created Blob URL occupies the correct space.
export async function preparePageImages(html: string, timeout = 4500) {
  const root = document.createElement('div')
  root.innerHTML = html
  await Promise.all(
    Array.from(root.querySelectorAll('img[src]'), (image) => {
      const img = image as HTMLImageElement
      if (img.hasAttribute('data-picture-size')) return
      return new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          img.onload = img.onerror = null
          if (img.naturalWidth && img.naturalHeight) {
            img.width = img.naturalWidth
            img.height = img.naturalHeight
            img.style.height = 'auto'
            img.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`
          }
          resolve()
        }
        const timer = setTimeout(finish, timeout)
        img.onload = img.onerror = finish
        if (img.complete) finish()
      })
    })
  )
  return root.innerHTML
}
