import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { defaultDirectory, localPlugins } from '../server/localPaths.mjs'

if (process.argv.length > 3 || process.argv[2]?.startsWith('-')) {
  console.log('OneContent Editor · npm run local -- "/path/to/articles"')
  process.exit(process.argv[2] === '--help' ? 0 : 1)
}
const path = process.argv[2] || process.env.WORKBENCH_DIR || defaultDirectory('Documents')
process.env.WORKBENCH_DIR = resolve(process.env.INIT_CWD || process.cwd(), path)
const port = Number(process.env.WORKBENCH_PORT || 4176)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('请检查 WORKBENCH_PORT。')
const plugins = localPlugins(fileURLToPath(new URL('../', import.meta.url)), process.env.WORKBENCH_PLUGINS)
if (plugins) {
  process.env.WORKBENCH_PLUGINS = plugins
  console.log('已启用本机主题插件')
}
const server = await createServer({
  server: { host: '127.0.0.1', port, strictPort: true, open: process.env.WORKBENCH_OPEN !== 'off' },
})
await server.listen()
console.log(
  process.env.WORKBENCH_FILES === 'off' ? '已关闭本地文件关联。' : '工作目录  ' + process.env.WORKBENCH_DIR
)
server.printUrls()
server.bindCLIShortcuts({ print: true })
