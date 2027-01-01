#!/usr/bin/env node
// The installed Skill and the repository share this dependency-free client.
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

const defaults = {
  primary: '#156b63',
  heading: '#163f3a',
  text: '#233936',
  strong: '#a04428',
  quote: '#335b55',
  highlight: '#ffe299',
  paper: '#fffdf8',
}
const roles = Object.keys(defaults)
const usage = `
OneContent Editor · 本地文稿与主题
在项目目录运行 npm run ai -- <命令>，也可以直接用 node scripts/one-content-editor.mjs <命令>。
  info                                        当前工作目录
  list [相对目录]                              列出子目录、文稿和主题
  read 路径 [--json]                          原文，或包含版本的 JSON
  create 文稿.md [--from 原稿.md]              新建文件，省略 --from 从标准输入读取
  theme 主题.css [--primary "#156b63"]        新建一个七色主题
  color 主题.css quote "#7f4325"              只替换一个已有色值
  patch 路径 "唯一旧片段" "新片段"               只替换一处，可用于 Markdown 和 CSS
  write 路径 --version 版本 [--from 文件]       按读取时的版本写入，避免覆盖别人的修改
  demo                                        新建一篇短文和一个主题，返回关联入口
色值参数  ${roles.join(' / ')}。color 与 patch 可附加 --version。
启动本机服务  项目目录用 npm run local。从独立 Skill 启动用 node scripts/setup.mjs。
`

function check(ok, message) {
  if (!ok) throw Error(message)
}
function hex(value) {
  check(/^#[a-f0-9]{6}$/i.test(value), '请使用六位十六进制色值，例如 "#156b63"。')
  return value
}
function theme(options) {
  const variables = roles
    .map((key) => '  --article-' + key + ': ' + hex(options[key] ?? defaults[key]) + ';')
    .join('\n')
  return `/* 在工作台中关联本文件，修改下方任一颜色，文章会同步更新。 */
#write {
${variables}
  color: var(--article-text);
  background-color: var(--article-paper);
}

#write h1 { color: var(--article-heading); }
#write h2 { color: var(--article-primary); }
#write strong { color: var(--article-strong); font-weight: 700; }
#write mark { color: var(--article-text); background-color: var(--article-highlight); }
#write blockquote {
  color: var(--article-quote);
  border-left: 3px solid var(--article-primary);
  padding: 8px 16px;
}
#write img { border-radius: 8px; }
`
}
function changeColor(css, role, value) {
  check(roles.includes(role), '请指定正确的色彩角色。')
  // Preserve offsets in the original file, ignoring examples inside comments.
  const visible = css.replace(/\/\*[\s\S]*?\*\//g, (s) => ' '.repeat(s.length))
  const found = [...visible.matchAll(new RegExp('(--article-' + role + '\\s*:\\s*)([^;}]+)(?=;|})', 'g'))]
  check(found.length === 1, '请先读取文件。该颜色变量不存在或有多处声明。')
  const match = found[0]
  const at = match.index + match[1].length
  const old = match[2].trimEnd()
  check(!css.slice(at, at + old.length).includes('/*'), '请用 patch 精确指定含注释的声明。')
  return css.slice(0, at) + hex(value) + css.slice(at + old.length)
}
async function input(from) {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  if (from) return decoder.decode(await readFile(from))
  check(!process.stdin.isTTY, '请传 --from 文件，或通过标准输入写入。')
  const parts = []
  for await (const chunk of process.stdin) parts.push(chunk)
  return decoder.decode(Buffer.concat(parts))
}

async function main() {
  const [action, ...args] = process.argv.slice(2)
  if (!action || ['-h', '--help', 'help'].includes(action)) return console.log(usage.trim())
  const actions = { info: 0, list: 1, read: 1, create: 1, theme: 1, color: 3, patch: 3, write: 1, demo: 0 }
  check(Object.hasOwn(actions, action), usage)
  const options = {}
  if (action === 'read') options.json = { type: 'boolean' }
  if (['create', 'write'].includes(action)) options.from = { type: 'string' }
  if (['color', 'patch', 'write'].includes(action)) options.version = { type: 'string' }
  if (action === 'theme') for (const key of roles) options[key] = { type: 'string' }
  // Treat literals such as --article-primary inside a patch as data.
  const positional = ['patch', 'color'].includes(action) ? args.splice(0, 3) : []
  const parsed = parseArgs({ args, options, allowPositionals: true })
  const fields = [...positional, ...parsed.positionals]
  const [path = '', old, next] = fields
  const flags = parsed.values
  check(fields.length === actions[action] || (action === 'list' && !fields.length), usage)
  if (action === 'write') check(flags.version, '请用 read --json 取得磁盘版本后再写入。')
  if (action === 'theme' || action === 'color') check(/\.css$/i.test(path), '请使用 .css 文件。')

  const port = Number(process.env.WORKBENCH_PORT || 4176)
  check(Number.isInteger(port) && port > 0 && port <= 65535, '请检查 WORKBENCH_PORT。')
  const origin = 'http://127.0.0.1:' + port
  let workspace
  const call = async (method, data = {}) => {
    const res = await fetch(origin + '/__studio/files/' + method, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Studio-Files': '1' },
      body: JSON.stringify({ workspace, ...data }),
    }).catch(() => {
      throw Error('无法连接 ' + origin + '。请在项目中运行 npm run local 或在 Skill 中运行 node scripts/setup.mjs。')
    })
    const result = await res.json().catch(() => ({}))
    check(res.ok && !result.error, result.error || '本地文件服务不可用。')
    return result
  }
  const info = await call('info')
  check(typeof info.workspace === 'string' && info.workspace.length === 64, '未找到对应的本地文件服务。')
  workspace = info.workspace
  const output = (v) => console.log(JSON.stringify(v, null, 2))
  const save = async (path, content, version = null) => {
    const result = await call('write', { path, content, version })
    return { ...result, open: origin + '/?file=' + encodeURIComponent(path) }
  }
  if (action === 'info') return output(info)
  if (action === 'list') return output(await call('list', { path }))
  if (action === 'theme') return output(await save(path, theme(flags)))
  if (action === 'demo') {
    const dir = '联动示例-' + new Date().toISOString().replace(/\D/g, '').slice(0, 17)
    const md = await save(
      dir + '/湖心亭校样.md',
      [
        '# 雪夜的两个「更」',
        '',
        '## 读音校对',
        '',
        '> 是日，更定矣。',
        '',
        '这里读 **gēng**。天刚入夜，初更已定。',
        '',
        '> 湖中焉得更有此人！',
        '',
        '这里读 **gèng**。亭里的人以为只有自己来看雪，没想到==还有人来==。',
        '',
        '| 原文 | 读音 | 意思 |',
        '| --- | --- | --- |',
        '| 更定 | gēng | 夜里的计时单位 |',
        '| 更有 | gèng | 还、又 |',
        '',
        '两句均出自张岱《湖心亭看雪》。',
        '',
      ].join('\n')
    )
    const css = await save(dir + '/雪夜.css', theme({}))
    return output({ md, css })
  }
  if (action === 'create' || action === 'write') {
    const content = await input(flags.from)
    check(content.trim(), '不写入空白内容。')
    return output(await save(path, content, flags.version))
  }
  const disk = await call('read', { path })
  if (action === 'read') {
    if (flags.json) return output(disk)
    return process.stdout.write(disk.content)
  }
  if (flags.version) check(flags.version === disk.version, '磁盘版本已变化，请重新读取。')
  let content
  if (action === 'color') content = changeColor(disk.content, old, next)
  else {
    const at = disk.content.indexOf(old)
    check(old && at >= 0 && disk.content.indexOf(old, at + 1) < 0, '旧片段必须恰好出现一次，请补足上下文。')
    content = disk.content.slice(0, at) + next + disk.content.slice(at + old.length)
  }
  check(content.trim(), '不写入空白内容。')
  output(await save(path, content, disk.version))
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
