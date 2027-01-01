import { zipMembers, skillName, skillFiles } from '../scripts/archive.mjs'
import MarkdownIt from 'markdown-it'
import { readFile } from 'node:fs/promises'
import { posix, join } from 'node:path'

// Match only published documentation. Never expose an arbitrary path supplied in a URL.
const skill = 'skills/' + skillName + '/'
const bundle = 'guide/' + skillName + '.zip'
const pages = [
  'README.md',
  'README.en.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CHANGELOG.md',
  'THIRD_PARTY_NOTICES.md',
  'docs/guide.md',
  'docs/ai.md',
  'docs/plugins.md',
  'docs/architecture.md',
  'docs/release.md',
  'docs/assets.md',
  skill + 'SKILL.md',
  skill + 'references/files.md',
  skill + 'references/themes.md',
  skill + 'references/export.md',
]
const media = [
  'docs/images/editor.jpg',
  'docs/images/wechat.jpg',
  'docs/images/code.jpg',
  'docs/images/blocks.jpg',
  'docs/images/cover.jpg',
  'docs/images/crop.jpg',
  'docs/images/image-storage.jpg',
  'docs/images/files.jpg',
  'docs/images/compare.jpg',
  'docs/images/cards.jpg',
  'docs/images/banner.svg',
  'docs/images/map.svg',
  'docs/images/snow.svg',
  'docs/examples/coastal.css',
  'docs/examples/extension.ts',
  'licenses/third-party.txt',
  'LICENSE',
]
const route = (file) =>
  file === 'README.md'
    ? 'guide/index.html'
    : file === 'LICENSE'
      ? 'guide/LICENSE.txt'
      : 'guide/' + file.replace(/\.md$/, '.html')
const files = new Map([...pages, ...media].map((file) => [route(file), file]))
const md = new MarkdownIt({ html: false })
// Expose the same plain heading links in the bundled guide and on GitHub.
md.renderer.rules.heading_open = (tokens, idx, options, env, renderer) => {
  const label = tokens[idx + 1]?.content || ''
  const slug = label.toLowerCase().trim().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-')
  if (slug) {
    const ids = (env.headingIds ??= new Set())
    let id = slug
    for (let i = 1; ids.has(id); i++) id = slug + '-' + i
    ids.add(id)
    tokens[idx].attrSet('id', id)
  }
  return renderer.renderToken(tokens, idx, options)
}
function render(file, markdown, css, share) {
  const body = md
    .render(markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ''))
    .replace(/(href|src)="([^"]+)"/g, (match, attr, href) => {
      if (/^(?:[a-z]+:|\/|#)/i.test(href)) return match
      const target = posix.normalize(posix.join(posix.dirname(file), href))
      if (target.startsWith('public/')) return attr + '="/' + target.slice(7) + '"'
      return attr + '="/' + route(target) + '"'
    })
  const en = file === 'README.en.md'
  const brand = 'OneContent Editor'
  const heading = (/^# (.+)$/m.exec(markdown)?.[1] || brand).replace(/[<>&]/g, '')
  const title = heading === brand ? brand : heading + ' · ' + brand
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${title}</title><link rel="icon" href="/art/icon.svg"><style>${css}</style>
    </head><body>
    <nav><div><a class="brand" href="/guide/"><img src="/art/icon.svg" width="30" height="30" alt="">${brand}</a>
    <a href="/guide/docs/guide.html">使用指南</a><a href="/guide/docs/ai.html">AI 与文件</a><a href="/guide/docs/plugins.html">开发主题</a>
    <a class="start" href="/">${en ? 'Open editor' : '进入工作台'} ↗</a></div></nav>
    <main>${file === 'docs/ai.md' || file === skill + 'SKILL.md' ? '<a class="download" href="/' + bundle + '" download>下载 Agent Skill ↓</a>' : ''}${body}</main><footer>Copyright © ${brand} contributors · <a href="/guide/LICENSE.txt">AGPL-3.0-only</a>
    · <a href="/${bundle}" download>Agent Skill ZIP</a>
    · <a href="/guide/THIRD_PARTY_NOTICES.html">Third-party notices</a>
    ${share ? '· <a href="/guide/source.zip" download>对应源码 / Source code</a>' : ''}
    </footer></body></html>`
}

export function guide(root) {
  let share = false
  async function load(file) {
    const content = await readFile(join(root, file))
    if (!pages.includes(file)) return content
    const css = await readFile(join(root, 'server/guide.css'), 'utf8')
    return render(file, content.toString('utf8'), css, share)
  }
  return {
    name: 'one-content-editor-guide',
    configResolved(config) {
      share = config.mode === 'share'
      if (share && process.env.WORKBENCH_PLUGINS)
        throw Error('Shared source builds use only the community entry.')
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const uri = req.url?.split('?')[0].slice(1)
        if (uri === bundle) {
          try {
            const data = await zipMembers(root, skillName, skillFiles)
            res.setHeader('Content-Type', 'application/zip')
            res.setHeader('Content-Disposition', 'attachment; filename="' + skillName + '.zip"')
            res.setHeader('Cache-Control', 'no-store')
            res.end(data)
          } catch (e) {
            next(e)
          }
          return
        }
        const file = files.get(uri === 'guide/' || uri === 'guide' ? 'guide/index.html' : uri)
        if (!file) return next()
        try {
          const type = pages.includes(file)
            ? 'text/html; charset=utf-8'
            : file.endsWith('.jpg')
              ? 'image/jpeg'
              : file.endsWith('.svg')
                ? 'image/svg+xml'
                : 'text/plain; charset=utf-8'
          res.setHeader('Content-Type', type)
          res.setHeader('X-Content-Type-Options', 'nosniff')
          res.end(await load(file))
        } catch (e) {
          next(e)
        }
      })
    },
    async generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: bundle,
        source: await zipMembers(root, skillName, skillFiles),
      })
      for (const [fileName, file] of files)
        this.emitFile({ type: 'asset', fileName, source: await load(file) })
      if (share) {
        const { version, name } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
        const source = await readFile(join(root, 'artifacts', name + '-' + version + '.zip'))
        this.emitFile({ type: 'asset', fileName: 'guide/source.zip', source })
      }
    },
  }
}
