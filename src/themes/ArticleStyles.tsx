import { CurrentTheme } from '@/themes/CurrentTheme'
import type { ArticleTheme } from '@/themes/useArticleTheme'
import { PaletteEditor } from '@/themes/PaletteEditor'
import { CssTools } from '@/themes/CssTools'
import { DesignPicker } from '@/themes/DesignPicker'
import { ComponentShelf, PickMobile } from '@/themes/ComponentShelf'
import type { BlockChoice, BlockKind } from '@/editor/blocks'
import { DesignFields } from '@/themes/DesignFields'
import { TemplateEditor, type TemplateMode } from '@/themes/TemplateEditor'
import type { ArticlePanel } from '@/editor/useArticlePanel'
import { useLayoutEffect, useRef, useState } from 'react'
import { Check, RotateCcw, Star, X, Pencil, Copy } from 'lucide-react'
import {
  badgeInk,
  personalTemplates,
  rgba,
  saveTemplate,
  sectionStyles,
  typefaces,
  type ArticleDesign,
} from '@/themes/typography'
import '@/themes/articleStyles.css'

export function ArticleStyles({
  coverControls,
  body,
  renderBody,
  panel,
  choices,
  onChoices,
  theme,
  notify,
  close,
}: {
  coverControls: React.ReactNode
  body: string
  renderBody: () => string
  panel: ArticlePanel
  choices: BlockChoice[]
  onChoices: (value: BlockChoice[]) => void
  theme: ArticleTheme
  notify: (message: string) => void
  close: () => void
}) {
  const [browse, setBrowse] = useState<BlockKind>()
  const kind = panel.cover ? undefined : panel.selected?.kind || browse
  const root = useRef<HTMLDivElement>(null)
  function toKind(target?: BlockKind) {
    panel.deselect()
    setBrowse(target)
  }
  useLayoutEffect(() => {
    if (!panel.picking) setBrowse(undefined)
    if (root.current?.parentElement) root.current.parentElement.scrollTop = 0
  }, [panel.picking, kind, panel.selected, panel.cover])
  const { design, templates, defaultId, base, select, change, refresh, makeDefault, modified } = theme
  const { personal, pending, original, canRestore, restore } = theme
  const d = design
  const selectedItem = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // A new copy goes to the top even if the user copied the very last row.
    // Only scroll the template list, never the article or the surrounding inspector.
    const item = selectedItem.current
    const list = item?.parentElement
    if (!item || !list || !panel.picking || kind || panel.cover) return
    const row = item.getBoundingClientRect()
    const bounds = list.getBoundingClientRect()
    if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom
  }, [d.id, templates.length, panel.picking, panel.cover, kind])
  const action = pending
    ? '重试保存'
    : modified
      ? personal
        ? '应用最新版'
        : '重置'
      : original
        ? '切回原主题'
        : canRestore
          ? '还原修改'
          : ''
  const [editing, setEditing] = useState<{
    mode: TemplateMode
    design: ArticleDesign
    original?: ArticleDesign
  }>()
  function openEditor(mode: TemplateMode, snapshot = design) {
    setEditing({
      mode,
      design: snapshot,
      original: mode === 'edit' ? templates.find((t) => t.id === snapshot.id) : undefined,
    })
  }
  function patch(p: Partial<ArticleDesign>) {
    change({ ...d, ...p })
  }
  function commit(draft: ArticleDesign, name: string, apply: boolean) {
    if (
      editing?.mode === 'edit' &&
      JSON.stringify(personalTemplates().find((t) => t.id === draft.id)) !== JSON.stringify(editing.original)
    )
      throw Error('其他窗口已经更新此模板，请关闭后重新打开。')
    const saved = saveTemplate(draft, name, editing?.mode !== 'edit')
    if (apply) select(saved)
    refresh()
    setEditing(undefined)
    notify('「' + saved.name + '」' + (apply ? '已保存并应用到本文。' : '已保存到「我的模板」，本文未改动。'))
  }
  function sample(t: ArticleDesign) {
    const selected = d.id === t.id
    return (
      <div key={t.id} className="personal-item" ref={selected ? selectedItem : undefined}>
        <button
          type="button"
          className="article-sample"
          aria-label={t.name}
          title={t.name + ' · ' + sectionStyles[t.section]}
          aria-pressed={selected}
          onClick={() => select(t)}
          style={{ '--tone': t.primary, '--light': rgba(t.primary, 0.08) } as React.CSSProperties}
        >
          <span
            aria-hidden="true"
            className={'sample-letter sample-' + t.section}
            style={
              t.section === 'badge'
                ? { color: badgeInk(t), backgroundColor: t.primary }
                : { fontFamily: typefaces[t.section === 'journal' ? 'song' : t.face].css }
            }
          >
            {t.section === 'badge' || t.section === 'numbered'
              ? '01'
              : t.section === 'journal'
                ? '记'
                : t.section === 'center'
                  ? '墨'
                  : '字'}
          </span>
          <span className="sample-label">{t.name}</span>
          {selected && <Check size={13} strokeWidth={2.4} />}
        </button>
        <div className="personal-tools">
          <button
            type="button"
            className="personal-copy"
            title={'复制「' + t.name + '」并切换到副本'}
            aria-label={'复制模板「' + t.name + '」'}
            onClick={() => theme.copy(t)}
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className="personal-edit"
            title={'编辑「' + t.name + '」'}
            aria-label={'编辑模板「' + t.name + '」'}
            onClick={() => openEditor('edit', t)}
          >
            <Pencil size={14} />
          </button>
        </div>
      </div>
    )
  }
  return (
    <div ref={root} className="article-styles" role="region" aria-label="文章排版设置">
      <div className="style-header">
        <div className="art-title">
          <div className="module-tabs">
            <button type="button" aria-pressed={!kind && !panel.cover} onClick={() => toKind()}>
              整篇
            </button>
            <button
              type="button"
              aria-pressed={!!kind}
              onClick={() => {
                if (!kind) toKind('h2')
              }}
            >
              组件
            </button>
            <button type="button" aria-pressed={panel.cover} onClick={panel.editCover}>
              封面
            </button>
          </div>
          <button type="button" aria-label="关闭文章样式" title="收起文章样式" onClick={close}>
            <X size={16} />
          </button>
        </div>
        <CurrentTheme key={d.id} theme={theme} />
      </div>
      {!panel.cover && <PickMobile panel={panel} />}
      {panel.cover ? (
        coverControls
      ) : kind ? (
        <ComponentShelf
          kind={kind}
          panel={panel}
          onKind={toKind}
          notify={notify}
          choices={choices}
          onChoices={onChoices}
          design={design}
          onChange={change}
        />
      ) : (
        <>
          <DesignPicker
            body={body}
            current={d}
            select={(t) => select({ ...t, cover: d.cover })}
            create={() => openEditor('new')}
          />
          <PaletteEditor key={base.id} design={d} base={base} patch={patch} />
          <div className="personal-title">
            <span>我的模板{templates.length > 0 && ` · ${templates.length}`}</span>
            {!personal && (
              <button type="button" onClick={() => openEditor('copy')} aria-label="另存为模板">
                <Copy size={12} />
                另存模板
              </button>
            )}
          </div>
          {templates.length > 0 && (
            <div className="template-list personal-list" role="group" aria-label="我的模板">
              {templates.map(sample)}
            </div>
          )}
          {modified && personal && !pending && (
            <div className="theme-difference">本文保留了之前的排版。调整时只会更新模板中改过的设置。</div>
          )}
          <div className="design-actions">
            <span>
              {pending
                ? '未保存到模板'
                : modified
                  ? personal
                    ? '模板已有更新'
                    : '仅本文已修改'
                  : d.id === defaultId
                    ? '新文稿默认'
                    : personal
                      ? '已保存到我的模板'
                      : '当前模板'}
            </span>
            {action && (
              <button
                type="button"
                onClick={restore}
                title={
                  action === '切回原主题'
                    ? '切回「' + original?.name + '」，保留副本'
                    : action === '还原修改'
                      ? '将本文和当前模板还原到本次调整前的样式'
                      : action
                }
              >
                <RotateCcw size={12} />
                {action}
              </button>
            )}
            {!modified && !pending && d.id !== defaultId && (
              <button
                type="button"
                className="save-design"
                onClick={makeDefault}
                title="设为新文稿的默认样式"
              >
                <Star size={12} />
                设为默认
              </button>
            )}
          </div>
          <CssTools design={d} apply={change} notify={notify} renderBody={renderBody} />
          {editing && (
            <TemplateEditor
              mode={editing.mode}
              design={editing.design}
              body={body}
              onSave={commit}
              close={() => setEditing(undefined)}
            />
          )}
          {choices.length > 0 && (
            <div className="override-note">
              <span>{choices.length} 处单独设置</span>
              <button type="button" onClick={() => onChoices([])}>
                全部跟随模板
              </button>
            </div>
          )}
          <div className="custom-design-title">自定义设置</div>
          <DesignFields design={d} patch={patch} />
        </>
      )}
    </div>
  )
}
