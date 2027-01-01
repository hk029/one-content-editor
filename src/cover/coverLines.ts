const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null
const noStart = /^[，。？！：、…）》】；,.!?;:%”’]/u
const noEnd = /[（《【“‘]$/u
export function coverLines(text: string, limit: number, measure: (s: string) => number) {
  const result: string[] = []
  for (const paragraph of text.split('\n')) {
    const clean = paragraph.trim()
    if (!clean) continue
    if (measure(clean) <= limit) {
      result.push(clean)
      continue
    }
    const parts = words ? Array.from(words.segment(clean), (v) => v.segment) : Array.from(clean)
    const tokens = parts.flatMap((word) => (measure(word) > limit ? Array.from(word) : [word]))
    const width = measure(clean)
    const target = width / Math.ceil(width / limit)
    let row = ''
    for (const token of tokens) {
      const next = row + token
      const breakpoint = row && row.trim() && !noStart.test(token) && !noEnd.test(row)
      if (
        breakpoint &&
        (measure(next) > limit ||
          (measure(row) >= target * 0.78 && measure(next) > target * 1.09 && measure(row) > limit * 0.53))
      ) {
        result.push(row.trim())
        row = token.trimStart()
      } else row = next
    }
    if (row.trim()) result.push(row.trim())
  }
  return result
}

export type Run = { text: string; bold: boolean }

export function awkwardBreak(text: string, next: string) {
  return (
    /[把被将与和或从在向为对及的至]$/.test(text) ||
    (/[一二两三四五六七八九十百千万\d]$/.test(text) && /^[个只份笔次万元股年月天]/.test(next))
  )
}

// Keep strong phrases intact and balance the available lines. Use the fewest
// possible rows first, then prefer even widths and breaks at punctuation.
export function wrapRow(row: Run[], limit: number, measure: (runs: Run[]) => number) {
  if (measure(row) <= limit) return [row]
  const tokens = row.flatMap(({ text, bold }) => {
    const parts = bold ? [text] : words ? Array.from(words.segment(text), (v) => v.segment) : Array.from(text)
    return parts.flatMap((part) =>
      measure([{ text: part, bold }]) > limit
        ? Array.from(part, (char) => ({ text: char, bold }))
        : [{ text: part, bold }]
    )
  })
  const best: { lines: Run[][]; cost: number }[] = []
  best[tokens.length] = { lines: [], cost: 0 }
  for (let from = tokens.length - 1; from >= 0; from--) {
    if (!tokens[from].text.trim()) {
      best[from] = best[from + 1]
      continue
    }
    const line: Run[] = []
    for (let i = from; i < tokens.length; i++) {
      const { text, bold } = tokens[i]
      if (line.at(-1)?.bold === bold) line.at(-1)!.text += text
      else line.push({ text, bold })
      const width = measure(line)
      if (width > limit) break
      const tail = best[i + 1]
      const next = tokens[i + 1]?.text || ''
      if (!tail || !text.trimEnd() || noEnd.test(text) || noStart.test(next)) continue
      const penalty = awkwardBreak(text, next) ? 0.18 : /[，。？！：、；,.!?]$/.test(text) ? -0.08 : 0
      const cost = tail.cost + (limit - width) ** 2 + penalty * limit ** 2
      const previous = best[from]
      if (
        !previous ||
        tail.lines.length + 1 < previous.lines.length ||
        (tail.lines.length + 1 === previous.lines.length && cost < previous.cost)
      ) {
        best[from] = { lines: [line.map((v) => ({ ...v })), ...tail.lines], cost }
      }
    }
  }
  return best[0]?.lines || [row]
}
