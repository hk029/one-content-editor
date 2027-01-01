import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const root = fileURLToPath(new URL('../', import.meta.url))
const text = (file) => readFile(join(root, file), 'utf8')
const json = async (file) => JSON.parse(await text(file))
const pkg = await json('package.json')
const lock = await json('package-lock.json')
const packages = new Map()
for (const [dir, item] of Object.entries(lock.packages)) {
  if (!dir || item.dev) continue
  // Inspect the installed locked artifact, including nested transitive dependencies.
  assert(
    dir.startsWith('node_modules/') && !dir.includes('..') && !item.link,
    'Unsupported dependency location'
  )
  const metadata = await json(dir + '/package.json')
  const key = metadata.name + '@' + metadata.version
  assert.equal(metadata.version, item.version, 'Run npm ci before collecting licenses: ' + key)
  if (packages.has(key)) continue
  const files = (await readdir(join(root, dir), { withFileTypes: true }))
    .filter((f) => f.isFile() && /^(licen[cs]e|copying|notice)(?:[.-].*)?$/i.test(f.name))
    .map((f) => f.name)
    .sort()
  assert(files.length, 'No license file in ' + key)
  const parts = []
  for (const file of files) {
    const value = (await text(dir + '/' + file))
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+$/gm, '')
      .trim()
    assert(value.length > 0, 'Empty license in ' + key)
    parts.push([file, value].join('\n\n'))
  }
  packages.set(key, {
    name: metadata.name,
    version: item.version,
    license: metadata.license || item.license,
    direct: Object.hasOwn(pkg.dependencies, metadata.name),
    full: parts.join('\n\n'),
  })
}
const rows = [...packages.keys()].sort().map((k) => packages.get(k))
assert(rows.length > 0)
const output = {
  'THIRD_PARTY_NOTICES.md': [
    '# 第三方依赖与许可',
    '',
    '根据 `package-lock.json` 中的生产依赖生成，按包名和版本合并。同一包的不同版本分别列出。构建和测试专用工具请查阅锁文件。',
    '',
    '分发构建产物时随附 [依赖许可原文](licenses/third-party.txt)。各依赖保留原作者的版权和许可。KaTeX 的数学字体由对应的 npm 包提供。',
    '',
    '| 包名 | 版本 | 用途 | 许可证 |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      (p) =>
        '| `' +
        p.name +
        '` | ' +
        p.version +
        ' | ' +
        (p.direct ? '直接依赖' : '传递依赖') +
        ' | ' +
        p.license +
        ' |'
    ),
    '',
    '运行 `npm run notices` 重新收集，运行 `npm run check:package` 检查一致性。',
    '',
  ].join('\n'),
  'licenses/third-party.txt': [
    'Third-party license notices · OneContent Editor',
    '',
    ...rows.map((p) =>
      [p.name + '@' + p.version + ' · ' + p.license, '='.repeat(68), p.full, ''].join('\n\n')
    ),
  ].join('\n').trimEnd() + '\n',
}
if (!process.argv.includes('--check')) await mkdir(join(root, 'licenses'), { recursive: true })
for (const [name, contents] of Object.entries(output)) {
  if (process.argv.includes('--check')) {
    if ((await text(name)) !== contents)
      throw Error('License inventory is stale. Run npm run notices: ' + name)
  } else await writeFile(join(root, name), contents)
}
console.log(
  `Checked ${rows.length} third-party package versions. ` +
    (process.argv.includes('--check') ? 'Inventory matches.' : 'Inventory written.')
)
