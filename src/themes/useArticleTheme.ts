import { useEffect, useState } from 'react'
import type { StyleSettings } from '@/app/types'
import { moduleFields, type BlockKind } from '@/editor/blocks'
import {
  availableThemeName,
  builtins,
  defaultDesign,
  normalizeDesign,
  personalTemplates,
  reading,
  saveTemplate,
  setDefaultDesign,
  type ArticleDesign,
} from '@/themes/typography'

type Session = StyleSettings['articleThemeEdit']
type Patch = Pick<StyleSettings, 'articleBlocks'> & { picked?: BlockKind }

function sameLook(a: ArticleDesign, b: ArticleDesign) {
  return JSON.stringify(normalizeDesign({ ...a, name: b.name })) === JSON.stringify(normalizeDesign(b))
}

// Articles keep independent snapshots. Only the controls actually touched here
// may update a shared template that another article or tab has since changed.
function changedFields<T extends object>(before: T, next: T): Partial<T> {
  const delta: Partial<T> = {}
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (next[key] !== before[key]) delta[key] = next[key]
  }
  return delta
}

function updatePersonal(
  saved: ArticleDesign,
  before: ArticleDesign,
  next: ArticleDesign,
  picked?: BlockKind
) {
  const previous = normalizeDesign(before)
  const cover =
    previous.cover && next.cover && saved.cover && previous.cover.preset === next.cover.preset
      ? { ...saved.cover, ...changedFields(previous.cover, next.cover) }
      : next.cover
  const field = picked && moduleFields[picked]
  return saveTemplate(
    {
      ...saved,
      ...changedFields(previous, next),
      ...(field && { [field]: next[field] }),
      cover,
      id: saved.id,
    },
    saved.name,
    false
  )
}

export function useArticleTheme(
  docId: string,
  design: ArticleDesign,
  session: Session,
  patch: (values: Partial<StyleSettings>) => void,
  notify: (message: string) => void
) {
  const [templates, setTemplates] = useState(personalTemplates)
  const [defaultId, setDefaultId] = useState(() => defaultDesign(templates).id)
  function refresh() {
    const saved = personalTemplates()
    setTemplates(saved)
    setDefaultId(defaultDesign(saved).id)
  }
  useEffect(() => {
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  const current = [...builtins, ...templates].find((t) => t.id === design.id)
  const personal = current?.id.startsWith('local-') ? current : undefined
  // Built-ins leave the independently selected cover alone.
  const source = current && !personal ? { ...current, cover: design.cover } : current
  const modified = !source || !sameLook(source, design)
  const editing =
    session?.base && session.documentId === docId && session.id === design.id ? session : undefined
  const pending = editing?.unsavedFrom
  const base = editing?.base ?? (personal ? design : source) ?? { ...reading, cover: design.cover }
  const original = editing && base.id !== design.id ? base : undefined
  const canRestore = !!personal && !!editing && !original && !sameLook(base, design)

  function select(value: ArticleDesign) {
    const next = normalizeDesign(value)
    if (sameLook(next, design) && next.name === design.name) return
    patch({
      articleDesign: next,
      articleThemeEdit: undefined,
    })
  }

  // Copy is the only way to branch a personal template. Select the new ID
  // immediately so the next change cannot accidentally update the source.
  function copy(template?: ArticleDesign) {
    const source = template ?? design
    try {
      const latest = personalTemplates().find((t) => t.id === source.id)
      const start = template && latest ? latest : source
      const created = saveTemplate(start, availableThemeName(latest?.name ?? start.name), true)
      patch({
        articleDesign: created,
        articleThemeEdit: { id: created.id, documentId: docId, base: start },
      })
      refresh()
      notify('已复制并切换到「' + created.name + '」，后续调整会自动保存到副本。')
    } catch {
      notify('复制失败，当前模板未切换。请检查浏览器的存储权限和剩余空间。')
    }
  }

  // Only explicit style changes arrive here. Loading an article or browsing a
  // preset never writes to the library, even for older document snapshots.
  function change(value: ArticleDesign, { picked, ...extra }: Patch = {}) {
    const next = normalizeDesign({ ...value, id: design.id, name: design.name })
    if (!picked && !pending && sameLook(next, design)) {
      if (Object.keys(extra).length) patch(extra)
      return
    }

    const custom = design.id.startsWith('local-')
    const base = editing?.base ?? design
    try {
      let updated: ArticleDesign
      if (custom) {
        const saved = personalTemplates().find((t) => t.id === design.id)
        if (!saved) {
          patch({ ...extra, articleDesign: next, articleThemeEdit: undefined })
          refresh()
          notify('本机未找到原模板，样式仅应用到本文。可用「另存模板」保留。')
          return
        }
        const stored = updatePersonal(saved, pending ?? design, next, picked)
        // Preserve the rest of this article, including any older layout, until
        // the user explicitly applies the latest version from the library.
        updated = { ...next, name: stored.name }
      } else {
        updated = saveTemplate(next, availableThemeName(design.name), true)
      }
      patch({
        ...extra,
        articleDesign: updated,
        articleThemeEdit: { id: updated.id, documentId: docId, base },
      })
      refresh()
      if (!custom) notify('已新建「' + updated.name + '」，可在文章样式顶部重命名。')
      else if (pending) notify('改动已保存到「' + updated.name + '」。')
    } catch {
      patch({
        ...extra,
        articleDesign: next,
        articleThemeEdit: custom
          ? { id: design.id, documentId: docId, base, unsavedFrom: pending ?? design }
          : undefined,
      })
      notify('样式仅应用到本文，模板未保存。请检查浏览器的存储权限和剩余空间。')
    }
  }

  function restore() {
    if (pending) change(design)
    else if (modified) select(source ?? base)
    else if (original) select(templates.find((t) => t.id === original.id) ?? original)
    else if (canRestore) change(base)
  }

  function rename(name: string) {
    const latest = personalTemplates().find((t) => t.id === design.id)
    if (!personal || !latest || latest.name !== personal.name || !sameLook(latest, personal))
      throw Error('其他窗口已修改此主题，请重新打开后再试。')
    if (latest.name === name.trim()) return
    const renamed = saveTemplate(latest, name, false)
    // Do not replace an older article's independent visual snapshot while renaming.
    patch({ articleDesign: { ...design, name: renamed.name } })
    refresh()
  }

  function makeDefault() {
    try {
      setDefaultDesign(design.id)
      setDefaultId(design.id)
      notify('新文稿将使用「' + (current?.name ?? design.name) + '」。')
    } catch {
      notify('无法保存默认设置，请检查本地存储权限。')
    }
  }

  return {
    design,
    templates,
    defaultId,
    personal,
    modified,
    original,
    canRestore,
    pending,
    base,
    copy,
    restore,
    select,
    change,
    rename,
    makeDefault,
    refresh,
  }
}

export type ArticleTheme = ReturnType<typeof useArticleTheme>
