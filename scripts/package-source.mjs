import { mkdir, writeFile, lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { zipMembers, skillFiles } from './archive.mjs'
import { checkedFiles } from './check-package.mjs'
import { root, pkg, skill } from './paths.mjs'

const out = join(root, 'artifacts')
await mkdir(out, { recursive: true })
assert((await lstat(out)).isDirectory(), 'artifacts must be a directory, not a symlink')
const sums = []
async function save(name, data) {
  const target = join(out, name)
  const current = await lstat(target).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  assert(!current || (current.isFile() && current.nlink === 1), 'Not a regular artifact: ' + name)
  await writeFile(target, data)
}
async function archive(prefix, source) {
  const bytes = await zipMembers(root, prefix, source)
  const name = prefix + '-' + pkg.version + '.zip'
  await save(name, bytes)
  sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name)
  console.log(`${name} · ${source.length} files · ${bytes.length} bytes`)
}
const base = 'skills/' + skill + '/'
await archive(
  pkg.name,
  checkedFiles.map((p) => [p, p])
)
assert.deepEqual(
  checkedFiles.filter((f) => f.startsWith(base)),
  skillFiles.slice(0, -1).map(([, path]) => path),
  'The standalone Skill and the release must include the same files'
)
await archive(skill, skillFiles)
await save('SHA256SUMS', sums.join('\n') + '\n')
