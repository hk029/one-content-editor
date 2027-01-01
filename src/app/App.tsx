import { FileManager } from '@/workspace/FileManager'
import { useWorkspace } from '@/workspace/useWorkspace'
import type { EditorView } from '@codemirror/view'
import { useArticleCover } from '@/cover/ArticleCover'
import { coverSources, plainTitle, replaceCoverAsset, titleMarkup } from '@/cover/coverDesign'
import { useImageSettings } from '@/media/ImageSettings'
import { moveChoices, type BlockChoice } from '@/editor/blocks'
import type { ChangeDesc } from '@codemirror/state'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Download, Layers3, Palette, PenLine, X } from 'lucide-react'
import { useCardPreview } from '@/cards/useCardPreview'
import { readFrontmatter } from '@/markdown/frontmatter'
import { fileToDataUrl } from '@/media/image'
import { DraftStatus, DocumentMenu, useNotebook, firstDocument } from '@/documents/Notebook'
import { type Draft, makeDraft, markedTitle, themeStyle, labelOf } from '@/documents/documents'
import { type Media, type MediaURLs, pictures, isRemote, assetName } from '@/media/media'
import Writer from '@/editor/Writer'
import { WechatCopyButton } from '@/wechat/WechatCopyButton'
import '@/app/studio.css'
import { ArticleStyles } from '@/themes/ArticleStyles'
import { useArticleTheme } from '@/themes/useArticleTheme'
import { useArticlePanel } from '@/editor/useArticlePanel'
import { reading, normalizeDesign } from '@/themes/typography'

import { defaultImageLayout, renderMarkdown, type ImageLayoutAdjustment } from '@/markdown/markdown'
import type { OutputMode, StyleSettings } from '@/app/types'
let boot: Promise<Draft> | undefined
const noChoices: BlockChoice[] = []
export default function App() {
  const [draft, open] = useState<Draft>()
  const [warning, setWarning] = useState('')
  useEffect(() => {
    boot ??= firstDocument()
    let mounted = true
    boot
      .then((d) => {
        if (mounted) open(d)
      })
      .catch((e) => {
        if (mounted) {
          setWarning(e instanceof Error ? e.message : '无法读取草稿')
          open(makeDraft())
        }
      })
    return () => {
      mounted = false
    }
  }, [])
  if (!draft) return <div className="opening">正在打开本地文稿…</div>
  return (
    <Studio
      initial={draft}
      key={draft.id}
      open={(d) => {
        setWarning('')
        open(d)
      }}
      warning={warning}
    />
  )
}

function Studio({
  initial,
  open,
  warning,
}: {
  initial: Draft
  open: (draft: Draft) => void
  warning: string
}) {
  const [markdown, setMarkdown] = useState(initial.markdown)
  const [files, setFiles] = useState(initial.files)
  const editor = useRef<EditorView>()
  // Opening a preview is a view change. It must not increment a draft's
  // revision or conflict with a writer working in another tab.
  const [mode, setMode] = useState<OutputMode>(initial.settings.mode)
  const [settings, setSettings] = useState<StyleSettings>(initial.settings)
  const [assets, setAssets] = useState<Media>(initial.assets)

  const [imageLayouts, setImageLayouts] = useState<Record<string, ImageLayoutAdjustment>>(
    initial.options?.imageLayouts ?? {}
  )
  const [notice, setNotice] = useState(warning)
  const images = useImageSettings(setNotice, !!files?.md)
  const [jobs, setJobs] = useState(0)
  const transient = useRef(new Map<Blob, string>())
  const [urls, setUrls] = useState<MediaURLs>({})
  useLayoutEffect(() => {
    const cache = transient.current
    const next: MediaURLs = {}
    for (const [path, blob] of Object.entries(assets)) {
      if (!cache.has(blob)) cache.set(blob, URL.createObjectURL(blob))
      next[path] = cache.get(blob)!
    }
    const keep = new Set(Object.values(assets))
    for (const [blob, url] of cache) {
      if (!keep.has(blob)) {
        URL.revokeObjectURL(url)
        cache.delete(blob)
      }
    }
    setUrls(next)
  }, [assets])
  useLayoutEffect(
    () => () => {
      for (const url of transient.current.values()) URL.revokeObjectURL(url)
      transient.current.clear()
    },
    []
  )
  function addMedia(newMedia: Media) {
    setAssets((current) => ({ ...current, ...newMedia }))
  }
  const draft = useMemo<Draft>(
    () => ({
      ...initial,
      files,
      markdown,
      assets,
      settings,
      options: {
        imageLayouts,
      },
    }),
    [initial, files, markdown, assets, settings, imageLayouts]
  )
  const book = useNotebook(draft, open, setNotice)
  const tabTitle = labelOf(draft)
  useEffect(() => {
    document.title = tabTitle + ' · OneContent Editor'
  }, [tabTitle])
  useEffect(() => {
    if (!notice || notice === warning) return
    const t = window.setTimeout(() => setNotice(''), 4800)
    return () => window.clearTimeout(t)
  }, [notice, warning])
  const meta = useMemo(() => readFrontmatter(markdown), [markdown])
  const { body } = meta
  const heading = useMemo(() => markedTitle(meta), [meta])
  const plainHeading = plainTitle(heading)
  const pics = useMemo(() => pictures(body), [body])
  const localPictures = [
    ...new Set(pics.filter((p) => !isRemote(p.src)).map((p) => assetName(p.src))),
  ].filter((key) => Object.hasOwn(assets, key))
  const missing = pics.filter((p) => !isRemote(p.src) && !Object.hasOwn(assets, assetName(p.src))).length
  const autoTitle = settings.coverTitle || plainHeading || labelOf(draft)
  const cardSettings = useMemo(() => ({ ...settings, coverTitle: autoTitle }), [settings, autoTitle])
  const choices = settings.articleBlocks ?? noChoices
  function changeMarkdown(next: string, changes: ChangeDesc) {
    if (choices.length)
      setSettings((s) => ({ ...s, articleBlocks: moveChoices(s.articleBlocks || [], changes, next) }))
    const a = meta,
      b = readFrontmatter(next)
    const nextTitle = plainTitle(markedTitle(b))
    const identityChanged =
      a.theme !== b.theme || a.author !== b.author || a.coverTitle !== b.coverTitle || a.date !== b.date
    if (nextTitle !== plainHeading || b.subtitle !== a.subtitle || identityChanged) {
      setSettings((current) => {
        const updated = {
          ...current,
          ...(b.theme && b.theme !== a.theme ? themeStyle(b.theme) : {}),
          ...(nextTitle !== plainHeading && (!current.coverTitle || current.coverTitle === plainHeading)
            ? { coverTitle: nextTitle }
            : {}),
          ...(b.subtitle !== a.subtitle ? { coverSubtitle: b.subtitle || '' } : {}),
          ...(b.author !== a.author ? { coverAuthor: b.author || '' } : {}),
        }
        return {
          ...updated,
          ...(a.coverTitle !== b.coverTitle ? { coverTitle: b.coverTitle || nextTitle } : {}),
          ...(a.date !== b.date ? { coverDate: b.date || '' } : {}),
        }
      })
    }
    if (Object.keys(imageLayouts).length) {
      const paths = pictures(b.body).map((p) => p.src)
      if (paths.length !== pics.length) {
        const shifted: Record<string, ImageLayoutAdjustment> = {}
        pics.forEach((p, i) => {
          const j = paths.indexOf(p.src)
          if (j < 0) return
          paths[j] = ''
          if (imageLayouts['image-' + i]) shifted['image-' + j] = imageLayouts['image-' + i]
        })
        setImageLayouts(shifted)
      }
    }
    setMarkdown(next)
  }

  const design = useMemo(() => normalizeDesign(settings.articleDesign ?? reading), [settings.articleDesign])
  function patchSettings(patch: Partial<StyleSettings>) {
    setSettings((current) => ({ ...current, ...patch }))
  }
  function switchMode(next: OutputMode) {
    setMode(next)
    setNotice('')
  }
  function patchImageLayout(imageId: string, patch: Partial<ImageLayoutAdjustment>) {
    setImageLayouts((current) => ({
      ...current,
      [imageId]: { ...(current[imageId] ?? defaultImageLayout), ...patch },
    }))
  }

  function resetImageLayout(imageId: string) {
    setImageLayouts((current) => {
      const next = { ...current }
      delete next[imageId]
      return next
    })
  }
  // Blob URLs keep the editor and page measurement small. Only embed image bytes on copy/export.
  async function htmlForCopy() {
    const media: MediaURLs = {}
    await Promise.all(
      localPictures.map(async (key) => {
        media[key] = await fileToDataUrl(assets[key])
      })
    )
    return renderMarkdown(body, settings.enableHtml, media, {
      offset: markdown.length - body.length,
      items: choices,
    })
  }
  const cards = mode === 'cards'
  const modes = [
    ['write', '写作', PenLine],
    ['cards', '小红书多图', Layers3],
  ] as const

  const preview = useCardPreview({
    active: cards,
    settings: cardSettings,
    patchSettings,
    body,
    urls,
    layout: imageLayouts,
    patchImageLayout,
    resetImageLayout,
    notify: setNotice,
    close: () => switchMode('write'),
    missing,
    waiting: jobs > 0,
    title: tabTitle,
  })
  const panel = useArticlePanel(!cards)
  const articleTheme = useArticleTheme(
    initial.id,
    design,
    settings.articleThemeEdit,
    patchSettings,
    setNotice
  )
  const workspace = useWorkspace({
    draft,
    setFiles,
    editor,
    book,
    theme: articleTheme,
    notify: setNotice,
    addMedia,
    jobs,
  })
  const headerCover = useArticleCover({
    value: settings.articleCover,
    design,

    title: titleMarkup(meta.coverTitle || '') || heading || settings.coverTitle || initial.name,
    subtitle: settings.coverSubtitle || '',
    author: settings.coverAuthor || '',
    ...coverSources(urls),

    sticker: '/art/sun.svg',
    patch: (edit) => setSettings((old) => ({ ...old, articleCover: { ...old.articleCover, ...edit } })),
    changeStyle: (cover) => articleTheme.change({ ...design, cover }),
    onUpload: (role, file) =>
      setAssets((current) => replaceCoverAsset(current, settings.articleCover, role, file)),
    notify: setNotice,
    edit: panel.editCover,
  })
  const { button: styleToggle, visible: showDesign, toggle: toggleDesign, close: closeDesign } = panel
  return (
    <main className={'app-shell studio mode-' + mode}>
      {images.dialog}
      {workspace.visible && <FileManager model={workspace} />}
      {headerCover.dialog}
      <header className="studio-header">
        <DocumentMenu
          fileManager={workspace.button}
          openImages={images.open}
          draft={draft}
          book={book}
          addMedia={addMedia}
          notify={setNotice}
        />
        <nav className="output-modes" aria-label="输出模式">
          {modes.map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchMode(id)}
              aria-pressed={mode === id}
              title={id === 'cards' ? '分页切图' : '即时渲染'}
            >
              <Icon size={16} strokeWidth={1.85} />
              {label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <DraftStatus book={book} />
          {mode === 'write' && (
            <button
              className="design-toggle"
              aria-label="文章样式"
              ref={styleToggle}
              aria-expanded={showDesign}
              aria-controls="article-styles"
              title={showDesign ? '收起文章样式' : '展开文章样式'}
              onClick={toggleDesign}
            >
              <Palette size={17} />
              <span>文章样式</span>
            </button>
          )}

          {cards ? (
            preview.action
          ) : (
            <button
              className="button export-draft"
              disabled={jobs > 0}
              title={localPictures.length > 0 ? '下载 Markdown 与文中配图' : '下载 Markdown'}
              onClick={() => book.download(localPictures.length > 0)}
            >
              <Download size={16} />
              <span>导出文稿</span>
            </button>
          )}
        </div>
      </header>
      <div className="studio-workspace">
        <Writer
          viewRef={editor}
          linked={!!files?.md}
          cover={!cards && headerCover.banner}
          coverVersion={settings.articleCover}
          panel={panel}
          choices={choices}
          design={design}
          markdown={markdown}
          onChange={changeMarkdown}
          urls={urls}
          assets={assets}
          prefs={images.prefs}
          openImages={images.open}
          jobs={jobs}
          updateJobs={(delta) => setJobs((count) => Math.max(0, count + delta))}
          onMedia={addMedia}
          html={settings.enableHtml}
          notify={setNotice}
          save={book.save}
          copyAction={
            !cards && (
              <WechatCopyButton
                waiting={jobs > 0}
                design={design}
                prepare={htmlForCopy}
                empty={!body.trim()}
                missing={missing}
                notify={setNotice}
              />
            )
          }
        />
        {!cards && (
          <>
            {showDesign && <div className="style-shade" aria-hidden="true" onClick={closeDesign} />}
            <aside className="writing-designs" id="article-styles" hidden={!showDesign} aria-label="文章样式">
              <ArticleStyles
                body={body}
                renderBody={() =>
                  renderMarkdown(body, settings.enableHtml, urls, {
                    offset: markdown.length - body.length,
                    items: choices,
                  })
                }
                coverControls={headerCover.controls}
                panel={panel}
                choices={choices}
                onChoices={(articleBlocks) => patchSettings({ articleBlocks })}
                theme={articleTheme}
                notify={setNotice}
                close={closeDesign}
              />
            </aside>
          </>
        )}

        {cards && preview.dock}
      </div>
      {(notice || missing > 0) && (
        <div className={'notice' + (missing && !notice ? ' missing-media' : '')} role="status">
          {notice || '有 ' + missing + ' 张图片待关联。请在文稿菜单中选择「关联本地配图」。'}
          {notice && (
            <button title="关闭提示" onClick={() => setNotice('')}>
              <X size={14} />
            </button>
          )}
        </div>
      )}
    </main>
  )
}
