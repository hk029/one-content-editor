import { useState } from 'react'
import { Check, Copy, Pencil, X } from 'lucide-react'
import type { ArticleTheme } from '@/themes/useArticleTheme'

export function CurrentTheme({ theme }: { theme: ArticleTheme }) {
  const { personal, design, modified, pending, rename, copy } = theme
  const name = personal?.name ?? design.name
  const [draft, setDraft] = useState<string>()
  const [error, setError] = useState('')
  function finish() {
    if (draft === undefined) return
    try {
      rename(draft)
      setDraft(undefined)
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException) ? e.message : '无法重命名，请检查本地存储。'
      )
    }
  }

  if (draft !== undefined && personal)
    return (
      <div
        className="theme-rename"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) finish()
        }}
      >
        <div className="current-theme">
          <input
            autoFocus
            maxLength={28}
            aria-label="主题名称"
            aria-invalid={!!error}
            value={draft}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              setDraft(event.target.value)
              setError('')
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                if (event.key === 'Enter') finish()
                else setDraft(undefined)
              }
            }}
          />
          <button
            type="button"
            aria-label="确认重命名"
            title="确认重命名"
            onMouseDown={(event) => event.preventDefault()}
            onClick={finish}
          >
            <Check size={16} />
          </button>
          <button
            type="button"
            aria-label="取消重命名"
            title="取消重命名"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setDraft(undefined)}
          >
            <X size={15} />
          </button>
        </div>
        {error && <span role="alert">{error}</span>}
      </div>
    )

  return (
    <div className="current-theme" role="group" aria-label="当前主题">
      <i style={{ backgroundColor: design.primary }} aria-hidden="true" />
      <div className="theme-identity">
        <strong title={name}>{name}</strong>
        <span
          className="theme-state"
          role="status"
          title={personal ? '调整会保存到「' + name + '」，需要保留原版请先复制' : '首次调整将新建个人模板'}
        >
          {pending ? '未保存到模板' : personal ? '自动保存' : modified ? '仅本文' : '内置主题'}
        </span>
      </div>
      {personal && (
        <>
          <button
            type="button"
            aria-label="重命名主题"
            title="重命名当前主题"
            onClick={() => {
              setDraft(name)
              setError('')
            }}
          >
            <Pencil size={12} />
            重命名
          </button>
          <button
            type="button"
            aria-label="复制当前模板"
            title="复制当前样式并切换到副本"
            className="copy-current"
            onClick={() => copy()}
          >
            <Copy size={12} />
            复制
          </button>
        </>
      )}
    </div>
  )
}
