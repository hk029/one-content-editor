import { cropRatios, normalizedCrop, dimensions, type Crop } from '@/cover/crop'
import CoverCropper from '@/cover/CoverCropper'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Crop as CropIcon,
  Download,
  ImagePlus,
  Image as ImageIcon,
  ImageUp,
  EyeOff,
  PencilLine,
  RotateCcw,
  LoaderCircle,
} from 'lucide-react'
import {
  type CoverRole,
  coverPresets,
  coverStyle,
  coverText,
  templatePicture,
  defaultPicture,
  templateSource,
  type CoverModel,
  type CoverPreset,
  type CoverStyle,
  type ArticleCover,
} from '@/cover/coverDesign'
import { cleanFileName, downloadBlob, imageFile, imageTypes } from '@/media/media'
import { paintCover } from '@/cover/coverCanvas'
import { type ArticleDesign } from '@/themes/typography'
import '@/cover/articleCover.css'

type Options = {
  value?: ArticleCover
  design: ArticleDesign
  title: string
  subtitle: string
  author: string
  photo?: string
  illustration?: string
  sticker: string
  patch: (edit: Partial<ArticleCover>) => void
  changeStyle: (look: CoverStyle) => void
  onUpload: (role: CoverRole, file: File) => void
  notify: (message: string) => void
  edit: () => void
}

async function loadImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}
function Canvas({ model, small = false }: { model: CoverModel; small?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [art, setArt] = useState<{ url: string; img: HTMLImageElement | null }>()
  const [fits, fit] = useState(true)
  const { imageUrl } = model
  useEffect(() => {
    if (!imageUrl) return
    let active = true
    loadImage(imageUrl).then(
      (img) => {
        if (active) setArt({ url: imageUrl, img })
      },
      () => {
        if (active) setArt({ url: imageUrl, img: null })
      }
    )
    return () => {
      active = false
    }
  }, [imageUrl])
  const pending = imageUrl && art?.url !== imageUrl
  const missing = (model.full && !imageUrl) || (imageUrl && !pending && !art?.img)
  useLayoutEffect(() => {
    if (!canvas.current || pending) return
    const complete = paintCover(canvas.current, model, imageUrl ? art?.img || null : null, small ? 0.38 : 2)
    fit(complete)
  }, [art, model, small, pending, imageUrl])
  const { width, height } = dimensions(model.full ? model.crop : undefined)
  return (
    <span
      className="article-cover-art"
      style={{ backgroundColor: model.style.bg, aspectRatio: width + '/' + height }}
    >
      <canvas
        ref={canvas}
        width={small ? 342 : 1800}
        height={small ? 146 : 766}
        aria-hidden={small}
        style={{ visibility: pending ? 'hidden' : 'visible' }}
        aria-label={small ? undefined : '封面预览 · ' + model.title}
        role="img"
      />
      {!small && missing && <span className="cover-error">封面图片无法显示，请重新选择</span>}
      {!small && !fits && !missing && <span className="cover-error">文字超出画面，请精简内容或调整换行</span>}
    </span>
  )
}
function useCover(opts: Options) {
  const value = opts.value || {}
  const { photo, illustration, sticker, title, subtitle, author, design, patch, edit, notify, onUpload } =
    opts
  const style = useMemo(() => coverStyle(design.cover, design.id), [design])
  const hasFile = !!photo
  const mode = value.image || 'preset'
  const presetSticker = sticker
  const template = templatePicture(value, style, presetSticker, illustration)
  const visible = value.visible ?? Boolean(title.trim() || value.title?.trim() || hasFile)
  const model = useMemo<CoverModel>(
    () => ({
      ...coverText(value, { title, subtitle, author }),
      style,
      full: mode === 'full',
      crop: normalizedCrop(value.crop),
      imageUrl: mode === 'full' ? photo || '' : template.url,
    }),
    [opts.value, title, subtitle, author, style, mode, photo, template.url]
  )
  const [busy, setBusy] = useState(false)
  const [staged, setStaged] = useState<{ image: HTMLImageElement; file?: File }>()
  const fileNumber = useRef(0)
  const reframe = async () => {
    if (!photo) return
    try {
      setStaged({ image: await loadImage(photo) })
    } catch {
      notify('无法载入原图，请重新选择封面图片。')
    }
  }
  const apply = (crop: Crop) => {
    if (staged?.file) onUpload('full', staged.file)
    patch({ visible: true, image: 'full', templateImage: templateSource(value), crop })
    setStaged(undefined)
    notify('已更新封面，原图已保留。')
  }
  const dialog = staged ? (
    <CoverCropper
      image={staged.image}
      initial={staged.file ? normalizedCrop({ ratio: value.crop?.ratio }) : value.crop}
      resolution={value.resolution ?? 2}
      apply={apply}
      close={() => setStaged(undefined)}
    />
  ) : null
  const changeImage = async (role: CoverRole, file?: File) => {
    if (!file) return
    if (!imageFile(file) || file.size > 16 * 1024 * 1024) {
      notify('请选择 16 MB 以内的图片。')
      return
    }
    const key = ++fileNumber.current
    const objectUrl = URL.createObjectURL(file)
    try {
      const image = await loadImage(objectUrl)
      if (key !== fileNumber.current) return
      if (role === 'full') {
        setStaged({ image, file })
        return
      }
      onUpload('sticker', file)
      patch({ visible: true, image: 'sticker', useImage: true })
      notify('已替换模板图。')
    } catch {
      notify('封面图片无法读取，已保留原图。')
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }
  async function save() {
    if (busy) return
    setBusy(true)
    try {
      if (!model.full && !model.title) throw Error('请先填写封面标题。')
      if ((model.full || (mode === 'sticker' && template.enabled)) && !model.imageUrl)
        throw Error('请重新选择封面图片。')
      const scale = value.resolution === 1 ? 1 : 2
      const canvas = document.createElement('canvas')
      const img = model.imageUrl ? await loadImage(model.imageUrl) : null
      if (!paintCover(canvas, model, img, scale))
        throw Error('封面文字放不下，请精简标题、副标题或署名后再导出。')
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
      if (!blob) throw Error('无法生成封面图片。')
      downloadBlob(
        blob,
        cleanFileName(model.title || title) +
          (!model.full || model.crop.ratio === 'wechat' ? '-公众号封面.png' : '-封面.png')
      )
      notify('已导出封面，' + canvas.width + ' × ' + canvas.height + ' PNG。')
    } catch (e) {
      notify(e instanceof Error ? e.message : '无法导出封面，请检查图片。')
    } finally {
      setBusy(false)
    }
  }
  const show = () => {
    patch({ visible: true })
    edit()
  }
  const ratio = model.full ? model.crop.ratio : 'wechat'
  const size = dimensions(model.full ? model.crop : undefined)
  return {
    ...opts,
    visible,
    mode,
    value,
    style,
    model,
    hasFile,
    useImage: template.enabled,
    presetSticker,
    changeImage,
    busy,
    show,
    save,
    dialog,
    reframe,
    ratio,
    size,
  }
}

type Cover = ReturnType<typeof useCover>

function ChooseCoverImage({ target, changeImage }: { target: CoverRole; changeImage: Cover['changeImage'] }) {
  const picker = useRef<HTMLInputElement>(null)
  const full = target === 'full'
  return (
    <>
      <input
        ref={picker}
        hidden
        type="file"
        aria-label={full ? '整张封面图片文件' : '模板图片文件'}
        accept={imageTypes}
        onChange={(e) => {
          void changeImage(target, e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <button
        type="button"
        title={full ? '选图后裁剪为整张封面，不叠加模板文字' : '替换当前模板里的图片，保留文字和排版'}
        onClick={() => picker.current?.click()}
      >
        {full ? <ImageIcon size={15} /> : <ImageUp size={14} />}
        {full ? '换整张封面' : '替换模板图'}
      </button>
    </>
  )
}

export function useArticleCover(options: Options) {
  const cover = useCover(options)
  const { visible, edit, save, busy, patch, show, model } = cover
  const banner = visible ? (
    <section
      className="article-banner"
      aria-label="文章封面"
      style={{ '--photo-ratio': cover.size.width / cover.size.height } as React.CSSProperties}
    >
      <button
        className="banner-art-button"
        type="button"
        aria-label={model.full ? '裁剪封面图片' : '编辑公众号封面'}
        onClick={model.full && cover.hasFile ? cover.reframe : edit}
        title={model.full && cover.hasFile ? '点击裁剪封面' : '点击编辑封面'}
      >
        <Canvas model={model} />
      </button>
      <div className="banner-actions">
        <span className="banner-label">
          {cover.ratio === 'wechat' ? '公众号封面' : '文章封面'} · {cropRatios[cover.ratio].ratio}
        </span>
        <button type="button" onClick={edit}>
          <PencilLine size={14} />
          {model.full ? '选择模板' : '编辑封面'}
        </button>
        <ChooseCoverImage target="full" changeImage={cover.changeImage} />
        {cover.hasFile && (model.full || cover.value.crop || cover.mode === 'sticker') && (
          <button
            type="button"
            onClick={cover.reframe}
            title={model.full ? '调整封面取景' : '将已有图片裁剪为整张封面'}
          >
            <CropIcon size={14} />
            {model.full ? '裁剪' : '裁成封面'}
          </button>
        )}
        <button type="button" onClick={save} disabled={busy}>
          {busy ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}导出封面
        </button>
        <button
          type="button"
          title="隐藏封面"
          aria-label="隐藏封面"
          onClick={() => patch({ visible: false })}
        >
          <EyeOff size={15} />
        </button>
      </div>
    </section>
  ) : (
    <button type="button" className="article-add-cover" onClick={show}>
      <ImagePlus size={15} />
      添加封面
    </button>
  )
  return { banner, controls: <Controls cover={cover} />, dialog: cover.dialog }
}

function Controls({ cover: c }: { cover: Cover }) {
  const { model: m, style: s, value: v, mode, patch, changeStyle } = c
  function choose(key: CoverPreset) {
    changeStyle(key === s.preset ? s : coverStyle({ preset: key }))
    patch({ visible: true, image: templateSource(v) })
  }
  const resetText = () =>
    patch({
      title: undefined,
      subtitle: undefined,
      author: undefined,
    })
  const change = (fields: Partial<CoverStyle>) => changeStyle(coverStyle({ ...s, ...fields }))
  return (
    <div className="cover-controls">
      {!m.full && (
        <div className="cover-small-preview">
          <Canvas model={m} />
        </div>
      )}
      <div className="cover-templates-heading">
        <strong>封面模板</strong>
        <label className="cover-visible">
          <input
            type="checkbox"
            aria-label="在正文顶部显示封面"
            checked={c.visible}
            onChange={(e) => patch({ visible: e.target.checked })}
          />
          显示封面
        </label>
      </div>
      <div className="cover-presets" role="group" aria-label="封面模板">
        {(Object.keys(coverPresets) as CoverPreset[]).map((key) => {
          const selected = mode !== 'full' && key === s.preset
          const style = key === s.preset ? s : coverStyle({ preset: key })
          return (
            <button
              type="button"
              aria-label={coverPresets[key].name}
              aria-pressed={selected}
              key={key}
              onClick={() => choose(key)}
            >
              <Canvas
                small
                model={{
                  ...m,
                  style,
                  imageUrl: templatePicture(v, style, c.sticker, c.illustration).url,
                  full: false,
                  title: m.title || '文章标题',
                  author: v.author ?? c.author,
                }}
              />
              <span>
                {coverPresets[key].name}
                {selected && <Check size={12} />}
              </span>
            </button>
          )
        })}
      </div>
      {mode !== 'full' && (
        <>
          <div className="template-picture" role="group" aria-label="封面图片">
            <label>
              <input
                type="checkbox"
                checked={c.useImage}
                onChange={(event) => patch({ useImage: event.target.checked })}
              />
              使用图片
            </label>
            {c.useImage && (
              <>
                <ChooseCoverImage target="sticker" changeImage={c.changeImage} />
                <button
                  type="button"
                  className="restore-picture"
                  title="恢复当前模板的默认配图，保留封面文字和配色"
                  disabled={mode !== 'sticker' || c.busy}
                  onClick={() => {
                    patch(defaultPicture())
                    c.notify(
                      templatePicture({}, s, c.presetSticker).url
                        ? '已恢复模板原图。'
                        : '已恢复默认，这套模板是纯文字封面。'
                    )
                  }}
                >
                  恢复默认
                </button>
              </>
            )}
          </div>
          <div className="cover-field-heading">
            <strong>封面文字</strong>
            <button type="button" onClick={resetText} title="重新读取文章标题、副标题和作者">
              <RotateCcw size={12} />
              跟随文章
            </button>
          </div>
          <div className="cover-input">
            <div className="cover-title-label">
              <label htmlFor="cover-title">封面标题</label>
            </div>
            <textarea
              id="cover-title"
              rows={2}
              placeholder="默认使用文稿标题"
              value={v.title ?? m.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </div>
          <label className="cover-input">
            封面副标题
            <textarea
              rows={2}
              placeholder="可选，回车换行"
              value={v.subtitle ?? c.subtitle}
              onChange={(e) => patch({ subtitle: e.target.value })}
            />
          </label>
          <label className="cover-input">
            署名或栏目
            <input
              type="text"
              placeholder="可选"
              value={v.author ?? c.author}
              onChange={(e) => patch({ author: e.target.value })}
            />
          </label>
          <div className="cover-font-row">
            <label className="cover-input">
              标题字体
              <select value={s.face} onChange={(e) => change({ face: e.target.value as CoverStyle['face'] })}>
                <option value="sans">黑体</option>
                <option value="song">宋体</option>
                <option value="kai">楷体</option>
              </select>
            </label>
            <label className="cover-input">
              字号上限 · {s.size}
              <input
                type="range"
                min="32"
                max="84"
                step="2"
                value={s.size}
                onChange={(e) => change({ size: Number(e.target.value) })}
              />
            </label>
          </div>
          <div className="cover-colors">
            {(
              [
                ['bg', '底色'],
                ['ink', '文字'],
                ['accent', '点缀'],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                <input
                  aria-label={'封面' + label}
                  type="color"
                  value={s[key]}
                  onChange={(e) => change({ [key]: e.target.value })}
                />
                {label}
              </label>
            ))}
          </div>
          <p>封面版式随主题自动保存。标题、署名和上传的图片只保存在本文。</p>
          <div className="cover-download">
            <select
              aria-label="封面导出尺寸"
              value={v.resolution ?? 2}
              onChange={(e) => patch({ resolution: Number(e.target.value) as 1 | 2 })}
            >
              <option value={2}>
                {c.size.width * 2} × {c.size.height * 2}
              </option>
              <option value={1}>
                {c.size.width} × {c.size.height}
              </option>
            </select>
            <button type="button" disabled={c.busy} onClick={c.save}>
              <Download size={14} />
              导出 PNG
            </button>
          </div>
        </>
      )}
    </div>
  )
}
