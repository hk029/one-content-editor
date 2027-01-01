import { paletteDeclarations, resolvePalette, variableDesign } from '@/themes/palette'
import { writerOverrides } from '@/themes/articleCss'
import { type BlockChoice, type BlockKind, forVariant, validVariant } from '@/editor/blocks'
import { articleRules, rgba, type ArticleDesign } from '@/themes/typography'

// Only apply the design in rendered mode. Source mode keeps its monospaced
// editing surface, and all decoration text remains outside the Markdown file.
export function writingTheme(d: ArticleDesign, choices: BlockChoice[] = []) {
  const r = articleRules(d, true)
  const colors = variableDesign(d)
  const prefix = '.studio .writer:not(.is-raw) .cm-editor'
  const line = prefix + ' .cm-content .cm-line'
  const rules: string[] = []
  const css = (selector: string, style: string) => rules.push(selector + '{' + style + '}')
  const sub = (selector: string, style: string) => css(prefix + ' ' + selector, style)
  css(prefix, paletteDeclarations(d) + r.body)
  sub('.cm-scroller', 'font:inherit;letter-spacing:inherit;')
  sub('.cm-content', 'font:inherit;letter-spacing:inherit;')
  css(line + '.md-gap:not(:only-child)', `font-size:${Math.min(r.gap, 12)}px;line-height:${r.gap}px;`)
  // Rules for a local choice apply only to its source anchor, so each component
  // starts clean instead of inheriting e.g. the border of a previous variant.
  type Rules = ReturnType<typeof articleRules>
  function variants(kind: BlockKind, draw: (suffix: string, rule: Rules, design: ArticleDesign) => void) {
    const local = choices.filter(
      (c) => c.kind === kind && Number.isSafeInteger(c.from) && validVariant(kind, c.variant)
    )
    const selector = (list: BlockChoice[]) => list.map((c) => '[data-at="' + c.from + '"]').join(',')
    draw(local.length ? ':not(' + selector(local) + ')' : '', r, d)
    for (const variant of new Set(local.map((c) => c.variant))) {
      const design = forVariant(d, kind, variant)
      draw(
        ':is(' + selector(local.filter((c) => c.variant === variant)) + ')',
        articleRules(design, true, kind === 'h2'),
        design
      )
    }
  }
  const headingBox = prefix + ' .md-heading-box:not(:first-child)'
  css(headingBox + ':has(> :is(.md-h1,.md-h2))', `padding-top:${r.top - r.gap}px;`)
  css(headingBox + ':has(> .md-h3)', 'padding-top:10px;')
  css(line + ':is(.md-h4,.md-h5,.md-h6)', r.small)
  css(headingBox + ':has(> :is(.md-h4,.md-h5,.md-h6))', 'padding-top:6px;')
  for (const level of ['h1', 'h2', 'h3'] as const)
    variants(level, (scope, rule) => {
      const h = rule.heads[level]
      const targets = [line + '.md-' + level]
      if (level === 'h1') targets.push(prefix + ' .doc-meta h1')
      for (const base of targets) {
        const sel = base + scope
        css(sel, h.css + 'position:relative;')
        if (h.lead) {
          css(sel, h.lead.stacked ? `padding-top:${h.lead.height}px;` : `padding-left:${h.lead.width}px;`)
          css(
            sel + '::before',
            h.lead.css + `position:absolute;left:0;top:0;pointer-events:none;content:attr(data-chapter);`
          )
        }
        if (h.numbered) {
          css(sel, 'padding-left:50px;padding-top:17px;')
          css(
            sel + '::before',
            rule.number +
              'position:absolute;left:0;bottom:10px;content:attr(data-chapter);pointer-events:none;'
          )
          css(
            sel + '::after',
            rule.label + 'position:absolute;top:0;left:50px;content:attr(data-kicker);pointer-events:none;'
          )
        }
      }
    })
  variants('p', (scope, rule, design) => {
    css(
      line + '[data-kind="p"]' + scope + (design.paragraph === 'indent' ? '.block-start' : ''),
      rule.paragraph
    )
  })
  variants('strong', (scope, rule) => sub('.md-strong' + scope, rule.strong))
  sub('.md-italic', r.italic)
  variants('mark', (scope, rule) => sub('.md-highlight' + scope, rule.mark))
  variants('inlineCode', (scope, rule) => sub('.md-code' + scope, rule.inlineCode))
  sub('.md-list-mark', 'color:' + colors.text + ';font-weight:400;')
  sub('.md-check', r.checkbox)
  css(line + '.md-list-row', r.listSpacing)
  css(
    line + '.md-list-row:not(.is-editing)',
    'padding-left:calc((var(--nest) + 1)*1.45em);text-indent:-1.45em;'
  )
  css(line + '.md-task-row:not(.is-editing)', 'padding-left:calc(var(--nest)*1.45em + 1.45em);')
  sub(
    '.md-list-marker',
    'display:inline-block;width:1.45em;text-indent:0;text-align:right;padding-right:.38em;color:inherit;font-variant-numeric:tabular-nums;'
  )
  sub('.md-link', 'color:inherit;text-decoration:none;')
  sub('.md-link:hover', 'text-decoration:underline;text-underline-offset:3px;')
  sub('.md-rule', r.hr)
  variants('quote', (scope, rule) => {
    css(line + '.md-quote' + scope, 'font:inherit;letter-spacing:inherit;text-wrap:wrap;' + rule.quoteChinese)
    css(
      line + '.md-quote.is-english' + scope,
      'font:inherit;letter-spacing:inherit;text-wrap:wrap;' + rule.quoteEnglish
    )
  })
  css(
    line + '.md-quote + .md-quote',
    'padding-top:0;border-top:0;border-top-left-radius:0;border-top-right-radius:0;'
  )
  css(
    line + '.md-quote:has(+ .md-quote)',
    'padding-bottom:0;border-bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0;'
  )
  css(line + '.md-quote.md-quote-gap', 'font-size:4px;line-height:10px;padding-block:0;')
  sub('.md-rendered', 'font-size:inherit;')
  variants('table', (scope, rule) => {
    const table = '.md-rendered' + scope
    sub(table + ' table', rule.table)
    sub(table + ' :is(th,td)', rule.cell)
    sub(table + ' th', rule.th)
    sub(table + ' tbody tr:nth-child(even) td', rule.altRow)
    sub(table + ' tbody tr:last-child td', rule.lastRow)
  })
  sub(
    '.md-rendered .markdown-callout',
    `color:${colors.quoteColor};background:${rgba(colors.primary, 0.08)};`
  )
  sub('.md-rendered :is(.markdown-callout-label,dt)', `color:${colors.strong};`)

  variants('image', (scope, rule, design) => {
    const frame = '.writing-picture' + scope + ' .picture-frame'
    sub(frame, `max-width:${design.frame === 'inset' ? '76%' : '100%'};`)
    sub(frame + ' img', rule.image + 'max-width:100%;max-height:none;')
  })
  sub('.picture-title', r.caption)
  variants('code', (scope, rule, design) => {
    css(line + '.md-code-line' + scope, rule.pre + 'padding-inline:17px;')
    css(
      line + '.md-fence' + scope,
      `font-size:12px;line-height:20px;color:${design.code === 'light' || design.code === 'paper' ? '#526575' : '#b4c9c1'};`
    )
    for (const [selector, style] of rule.codeTokens)
      css(line + '.md-code-line' + scope + ' :is(' + selector + ')', style)
  })
  sub('.md-fence :is(.md-code-language,.md-fence-ticks)', 'color:inherit;')
  css(line + '.md-fence:not(:has(.md-fence-ticks))', 'font-size:0;line-height:0;min-height:14px;')
  css(line + '.md-fence:not(:has(.md-fence-ticks)) .md-code-language', 'font-size:0;')
  css(line + '.md-fence:has(.md-fence-ticks)', 'min-height:20px;')
  sub('.md-code-line', 'caret-color:currentColor;')
  if (d.customCss) rules.push(writerOverrides(resolvePalette(d.customCss, d), prefix))
  return rules.join('\n')
}
