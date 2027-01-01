import { useEffect, useRef, useState } from 'react'
import { Check, Copy, LoaderCircle } from 'lucide-react'
import { copyWechatArticle } from '@/wechat/wechat'
import type { ArticleDesign } from '@/themes/typography'

interface CopyProps {
  design: ArticleDesign
  prepare: () => Promise<string>
  waiting: boolean
  empty: boolean
  missing: number
  notify: (message: string) => void
}

// The copy target is always the complete Markdown body. The editor only
// mounts visible lines, which can include syntax for the active selection.
export function WechatCopyButton({ design, prepare, waiting, empty, missing, notify }: CopyProps) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'html' | 'text'>('idle')
  const reset = useRef<number>()
  const busy = waiting || status === 'copying'
  const done = status === 'html' || status === 'text'
  useEffect(() => () => window.clearTimeout(reset.current), [])

  async function copy() {
    if (empty || busy) return
    window.clearTimeout(reset.current)
    setStatus('copying')
    try {
      const format = await copyWechatArticle(prepare(), { design })
      setStatus(format)
      if (format === 'text') {
        notify('当前浏览器只复制了纯文本。请用支持富文本剪贴板的浏览器保留排版。')
      } else if (missing) {
        notify('正文已复制，另有 ' + missing + ' 张图片未关联。可在文稿菜单中关联配图后再复制。')
      } else {
        notify('已复制带排版的正文，可以粘贴到公众号编辑器了。')
      }
      reset.current = window.setTimeout(() => setStatus('idle'), 1900)
    } catch (e) {
      setStatus('idle')
      notify('复制失败，' + (e instanceof Error ? e.message : '请检查浏览器的剪贴板权限。'))
    }
  }

  return (
    <button
      type="button"
      className="wechat-copy"
      aria-label="复制到公众号"
      aria-busy={busy}
      data-state={status}
      title={
        waiting
          ? '图片处理完成后即可复制'
          : empty
            ? '输入正文后即可复制'
            : '复制整篇带排版的正文，到公众号编辑器粘贴'
      }
      disabled={busy || empty}
      onMouseDown={(e) => e.preventDefault()}
      onClick={copy}
    >
      {busy ? <LoaderCircle className="spin" size={16} /> : done ? <Check size={16} /> : <Copy size={15} />}
      <span>
        {waiting
          ? '处理图片中…'
          : busy
            ? '复制中…'
            : status === 'html'
              ? '已复制'
              : status === 'text'
                ? '已复制纯文本'
                : '复制到公众号'}
      </span>
    </button>
  )
}
