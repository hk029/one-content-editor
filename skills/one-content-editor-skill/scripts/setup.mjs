#!/usr/bin/env node
// Standalone installer. This must work before the editor or its dependencies exist.
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, parse, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'

const ssh = 'git@github.com:hk029/one-content-editor.git'
const repo = 'https://github.com/hk029/one-content-editor.git'
const name = 'one-content-editor'
const usage = `OneContent Editor · 初始化与启动
node scripts/setup.mjs [--dir <源码目录>] [--workspace <文章目录>] [--ssh] [--prepare-only]
  默认复用已有工作台，缺少源码时下载到 ~/one-content-editor。
  --dir           已有的项目根目录，或要安装到的空目录
  --workspace     只向本机编辑器提供这个文稿目录
  --ssh           已配置 GitHub SSH 时，用 SSH 下载源码
  --prepare-only  安装依赖并构建，不启动浏览器或服务器
可用 WORKBENCH_PORT 指定端口，WORKBENCH_OPEN=off 关闭自动打开。`

function check(ok, message) {
  if (!ok) throw Error(message)
}

function project(dir) {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    return (
      pkg.name === name &&
      pkg.scripts?.local === 'node scripts/local.mjs' &&
      ['package-lock.json', 'src/app/App.tsx', 'scripts/local.mjs'].every((p) => existsSync(join(dir, p)))
    )
  } catch {
    return false
  }
}

function run(command, args, cwd, env = process.env) {
  // npm.cmd needs cmd.exe on Windows. Only fixed npm commands go through the shell.
  const child = spawnSync(command, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: command === 'npm' && process.platform === 'win32',
  })
  if (child.error?.code === 'ENOENT') throw Error('未找到 ' + command + '，请检查安装和 PATH。')
  if (child.error) throw child.error
  check(child.status === 0, command + ' ' + args[0] + ' 未完成。请检查上方日志，不要覆盖已有目录。')
}

async function active(origin, workspace) {
  let response
  try {
    response = await fetch(origin + '/__studio/files/info', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Studio-Files': '1' },
      body: '{}',
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    })
  } catch (e) {
    if (e.cause?.code === 'ECONNREFUSED') return false
    throw Error('无法确认 ' + origin + ' 的状态，请检查端口和本机服务。')
  }
  const info = await response.json().catch(() => null)
  check(
    response.ok && typeof info?.root === 'string' && /^[a-f0-9]{64}$/.test(info.workspace),
    origin + ' 正在使用中，未确认工作台文件服务。请检查端口或 WORKBENCH_FILES。'
  )
  check(
    !workspace || info.workspace === createHash('sha256').update(workspace).digest('hex'),
    '已有工作台使用另一文稿目录 ' + info.root + '。请先保存原稿，再选择要使用的实例。'
  )
  console.log('已有工作台  ' + origin + '/\n工作目录  ' + info.root)
  return true
}

async function main() {
  const { values } = parseArgs({
    options: {
      dir: { type: 'string' },
      ssh: { type: 'boolean' },
      workspace: { type: 'string' },
      'prepare-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) return console.log(usage)
  const [major, minor] = process.versions.node.split('.').map(Number)
  check(major > 22 || (major === 22 && minor >= 12), '请使用 Node.js 22.12 或更高版本。')
  check(values.dir?.trim() !== '' && values.workspace?.trim() !== '', '路径不能为空。')
  const prepare = values['prepare-only']
  const port = Number(process.env.WORKBENCH_PORT || 4176)
  check(Number.isInteger(port) && port > 0 && port <= 65535, '请检查 WORKBENCH_PORT。')
  const requested = values.workspace || process.env.WORKBENCH_DIR
  const workspace = requested && resolve(requested)
  if (workspace) {
    check(workspace !== homedir() && workspace !== parse(workspace).root, '请指定专用文稿目录。')
  }
  const origin = 'http://127.0.0.1:' + port
  if (!prepare && (await active(origin, workspace))) return

  const bundled = fileURLToPath(new URL('../../../', import.meta.url))
  const dir = values.dir
    ? resolve(values.dir)
    : [bundled, process.cwd(), resolve(name)].find(project) || join(homedir(), name)
  console.log('源码目录  ' + dir)
  if (!project(dir)) {
    const stat = lstatSync(dir, { throwIfNoEntry: false })
    check(
      !stat || (stat.isDirectory() && !readdirSync(dir).length),
      '目标目录非空且未识别为 OneContent Editor，请用 --dir 指定其他位置。'
    )
    mkdirSync(dirname(dir), { recursive: true })
    const url = values.ssh ? ssh : repo
    run('git', ['clone', '--depth', '1', '--branch', 'main', '--', url, dir], dirname(dir), {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
    })
    check(project(dir), '下载的目录与 OneContent Editor 不匹配，已停止。')
  }

  const modules = join(dir, 'node_modules')
  const install = !existsSync(modules) || !readdirSync(modules).length
  if (install) run('npm', ['ci'], dir)
  check(existsSync(join(modules, 'vite/package.json')), '现有依赖不完整。请确认源码目录后修复依赖。')
  const output = process.env.WORKBENCH_PLUGINS ? 'dist-extended' : 'dist'
  if (prepare || install || !existsSync(join(dir, output, 'index.html'))) run('npm', ['run', 'build'], dir)
  if (prepare) return console.log('已准备好  ' + dir)
  run('npm', ['run', 'local'], dir, {
    ...process.env,
    ...(workspace ? { WORKBENCH_DIR: workspace } : {}),
  })
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
