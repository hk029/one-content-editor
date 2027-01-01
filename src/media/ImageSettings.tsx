import { downloadBlob } from '@/media/media'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CloudUpload, FolderOpen, HardDrive, ImagePlus, X } from 'lucide-react'
import {
  albumInfo,
  importProfile,
  exampleProfile,
  cloudFields,
  chooseDirectory,
  defaults,
  destination,
  directoryPicker,
  preferences,
  providers,
  regions,
  validateStorage,
  type StoragePrefs,
} from '@/media/imageStorage'
import '@/media/imageSettings.css'

const targets = [
  ['draft', '仅草稿', HardDrive],
  ['folder', '本机目录', FolderOpen],
  ['upload', '上传图床', CloudUpload],
] as const

// Keep a tab session across document switches. Persistence is a separate, explicit choice.
let session: StoragePrefs | undefined
export function useImageSettings(notify: (msg: string) => void, linked = false) {
  const [prefs, setPrefs] = useState(session || defaults)
  const [show, setShow] = useState(false)
  useEffect(() => {
    let current = true
    if (!session)
      preferences()
        .then((v) => {
          if (current && !session) {
            session = v
            setPrefs(v)
          }
        })
        .catch(() => {})
    return () => {
      current = false
    }
  }, [])
  const open = () => setShow(true)
  const dialog = show ? (
    <Settings
      linked={linked}
      initial={prefs}
      close={() => setShow(false)}
      save={async (value) => {
        let message = '新图片将保存到' + destination(value) + '。'
        if (value.mode === 'draft')
          message = linked ? '新增配图会随文稿同步到本地文件夹。' : '新图片仅保存在本机浏览器草稿中。'
        if (value.mode === 'upload') message = '新图片将通过 ' + destination(value) + ' 自动上传。'
        try {
          await preferences(value)
        } catch {
          message += ' 浏览器未能记住设置，仅本次打开有效。'
        }
        session = value
        setPrefs(value)
        setShow(false)
        notify(message)
      }}
    />
  ) : null
  return { prefs, open, dialog }
}

function Settings({
  linked,
  initial,
  close,
  save,
}: {
  linked: boolean
  initial: StoragePrefs
  close: () => void
  save: (value: StoragePrefs) => Promise<void>
}) {
  const [p, set] = useState(initial)
  const [error, setError] = useState('')
  const [saving, busy] = useState(false)
  const [service, info] = useState<{ album: string; port: number } | null>()
  const dialog = useRef<HTMLDialogElement>(null)
  const source = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState(false)
  const loading = useRef(0)
  const chooseHost = async (provider: StoragePrefs['provider']) => {
    const selection = ++loading.current
    setLoaded(false)
    patch({ provider, token: '', rememberUpload: false })
    if (provider === 'picgo') return
    const saved = await preferences(undefined, provider).catch(() => null)
    if (saved && saved.provider === provider && selection === loading.current) {
      const fields = Object.fromEntries(cloudFields[provider].map((key) => [key, saved[key]]))
      patch({ ...fields, token: saved.token, rememberUpload: saved.rememberUpload })
    }
  }
  const importFile = async (file?: File) => {
    if (!file) return
    try {
      if (file.size > 64 * 1024) throw Error('仅支持 64 KB 以内的配置文件。')
      const next = importProfile(await file.text())
      ++loading.current
      setLoaded(true)
      setError('')
      set({ ...next, directory: initial.directory, folder: initial.folder })
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? '请导入有效的 JSON 配置文件。'
          : e instanceof Error
            ? e.message
            : '配置文件无法读取。'
      )
    }
  }
  const patch = (edit: Partial<StoragePrefs>) => {
    setError('')
    set((old) => ({ ...old, ...edit }))
  }
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (service !== undefined || p.mode === 'draft' || (p.mode === 'upload' && p.provider !== 'picgo')) return
    let active = true
    albumInfo()
      .then((value) => {
        if (active) info(value)
      })
      .catch(() => {
        if (active) info(null)
      })
    return () => {
      active = false
    }
  }, [p.mode, p.provider, service])
  const findFolder = async () => {
    try {
      patch({ directory: await chooseDirectory() })
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setError('当前窗口无法选择该文件夹。可用工作台目录，或在 Chrome 里选择其他目录。')
    }
  }
  const configure = async () => {
    busy(true)
    try {
      const v = validateStorage(p)
      if (
        v.mode === 'folder' &&
        v.directory &&
        (await v.directory.requestPermission({ mode: 'readwrite' })) !== 'granted'
      )
        throw Error('未获写入权限，请重新选择目录。')
      if (
        ((v.mode === 'folder' && !v.directory) || (v.mode === 'upload' && v.provider === 'picgo')) &&
        !service
      )
        throw Error('请使用本机工作台服务，或选择其他保存方式。')
      await save(v)
    } catch (e) {
      setError(e instanceof Error ? e.message : '未能保存设置。')
    } finally {
      busy(false)
    }
  }
  const cloud = p.provider === 'qiniu'
  const serverPath = p.directory ? p.directory.name : service?.album
  const needService =
    service === null &&
    ((p.mode === 'folder' && !p.directory) || (p.mode === 'upload' && p.provider === 'picgo'))
  return (
    <dialog ref={dialog} aria-labelledby="image-settings-title" className="media-settings" onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void configure()
        }}
      >
        <header>
          <h2 id="image-settings-title">
            <ImagePlus size={20} />
            图片保存与图床
          </h2>
          <button type="button" aria-label="关闭图片设置" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <p>设置新插入、粘贴、拖入和替换的正文图片。已有图片保持原样。</p>
        <div className="media-modes" role="group" aria-label="新图片保存方式">
          {targets.map(([key, label, Icon]) => (
            <button
              type="button"
              key={key}
              aria-pressed={p.mode === key}
              onClick={() => patch({ mode: key })}
            >
              <Icon size={18} />
              {key === 'draft' && linked ? '随文稿同步' : label}
            </button>
          ))}
        </div>
        {p.mode === 'draft' && (
          <div className="media-explain">
            {linked
              ? '此文稿已关联本地文件。新增图片会随文稿写入相对目录并保留浏览器副本。'
              : '图片随文稿保存在当前浏览器。导出文稿时，工作台会将 Markdown 和本地配图打包在一起。'}
          </div>
        )}
        {p.mode === 'folder' && (
          <>
            <div className="media-dir">
              <span>
                根目录<b>{serverPath || (service === null ? '请选择文件夹' : '正在读取…')}</b>
              </span>
              {directoryPicker() && (
                <button type="button" onClick={findFolder}>
                  选择文件夹
                </button>
              )}
              {p.directory && service && (
                <button type="button" onClick={() => patch({ directory: undefined })}>
                  使用默认目录
                </button>
              )}
            </div>
            <label>
              子目录
              <input
                value={p.folder}
                onChange={(e) => patch({ folder: e.target.value })}
                placeholder="留空直接保存到根目录"
              />
            </label>
            <p>
              Markdown 会使用相对路径{' '}
              <code>
                {p.folder.replace(/\/+$/, '') ? p.folder.replace(/\/+$/, '') + '/' : ''}图片-编号.png
              </code>
              。子目录自动创建，建议把根目录设为文稿所在文件夹。
            </p>
          </>
        )}
        {p.mode === 'upload' && (
          <>
            <label>
              图床服务
              <select
                value={p.provider}
                onChange={(e) => void chooseHost(e.target.value as StoragePrefs['provider'])}
              >
                {Object.entries(providers).map(([k, n]) => (
                  <option value={k} key={k}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <div className="profile-files">
              <input
                hidden
                ref={source}
                type="file"
                aria-label="图床 JSON 文件"
                accept=".json,application/json"
                onChange={(e) => {
                  void importFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <button type="button" onClick={() => source.current?.click()}>
                导入 JSON 配置
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    new Blob([exampleProfile(p.provider)], { type: 'application/json' }),
                    '图床配置示例.json'
                  )
                }
              >
                下载配置示例
              </button>
            </div>
            {loaded && <p role="status">已载入配置。请核对上传地址和图片访问域名，保存后才会启用。</p>}
            {p.provider === 'picgo' && (
              <div className="media-explain">
                使用本机 PicGo 里已选的图床。请先打开 PicGo 并启用 Server，工作台将通过本机端口{' '}
                {service?.port || 36677} 传递新图片。
              </div>
            )}
            {cloud && (
              <>
                <label>
                  存储区域
                  <select
                    value={p.region}
                    onChange={(e) => patch({ region: e.target.value as StoragePrefs['region'], token: '' })}
                  >
                    {Object.entries(regions).map(([key, n]) => (
                      <option key={key} value={key}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  图片访问域名
                  <input
                    value={p.cdn}
                    onChange={(e) => patch({ cdn: e.target.value })}
                    placeholder="https://cdn.example.com"
                  />
                </label>
                <label>
                  对象名前缀
                  <input
                    value={p.prefix}
                    onChange={(e) => patch({ prefix: e.target.value })}
                    placeholder="可留空"
                  />
                </label>
              </>
            )}
            {p.provider === 'lsky' && (
              <label>
                兰空站点地址
                <input
                  value={p.lsky}
                  onChange={(e) => patch({ lsky: e.target.value, token: '' })}
                  placeholder="https://img.example.com"
                />
              </label>
            )}
            {p.provider === 'custom' && (
              <>
                <label>
                  上传接口
                  <input
                    value={p.endpoint}
                    onChange={(e) => patch({ endpoint: e.target.value, token: '' })}
                    placeholder="https://example.com/upload"
                  />
                </label>
                <div className="media-fields">
                  <label>
                    图片字段
                    <input
                      value={p.field}
                      onChange={(e) => patch({ field: e.target.value })}
                      placeholder="file"
                    />
                  </label>
                  <label>
                    返回网址字段
                    <input
                      value={p.responsePath}
                      onChange={(e) => patch({ responsePath: e.target.value })}
                      placeholder="data.url"
                    />
                  </label>
                </div>
                <p>接口需接收 multipart POST，允许当前网页跨域访问并返回 JSON。</p>
              </>
            )}
            {p.provider !== 'picgo' && (
              <label>
                {cloud ? '临时上传凭证' : 'Bearer 令牌' + (p.provider === 'custom' ? '（可选）' : '')}
                <input
                  type="password"
                  autoComplete="off"
                  value={p.token}
                  onChange={(e) => patch({ token: e.target.value, rememberUpload: false })}
                  placeholder={cloud ? '填写 UpToken，勿填 AK 或 SK' : '仅填写当前图床的 API 令牌'}
                />
              </label>
            )}
            <label className="media-remember">
              <input
                type="checkbox"
                checked={p.rememberUpload}
                onChange={(e) => patch({ rememberUpload: e.target.checked })}
              />
              {p.token ? '在此浏览器加密记住凭证并自动上传' : '下次打开工作台也自动上传'}
            </label>
            <p>
              {p.token && !p.rememberUpload ? '凭证仅本次打开有效。' : ''}
              上传失败时保留草稿里的图片，可从图片菜单重试。已有图片不会自动上传。
            </p>
          </>
        )}
        {needService && <p role="alert">当前网页未连接本机图片服务。请用本机地址打开工作台。</p>}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            取消
          </button>
          <button className="media-primary" disabled={saving || needService} type="submit">
            {saving ? '保存中…' : p.mode === 'upload' ? '启用自动上传' : '保存设置'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
