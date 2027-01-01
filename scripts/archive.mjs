import { zipSync, unzipSync } from 'fflate'
import { join } from 'node:path'
import { lstat, readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

// Both the in-app download and release archive use the same reviewed files.
export const skillName = 'one-content-editor-skill'
const members = [
  'SKILL.md',
  'agents/openai.yaml',
  'references/export.md',
  'references/files.md',
  'references/themes.md',
  'scripts/one-content-editor.mjs',
  'scripts/setup.mjs',
]
export const skillFiles = [
  ...members.map((p) => [p, 'skills/' + skillName + '/' + p]),
  ['LICENSE', 'LICENSE'],
]
export async function zipMembers(root, prefix, source) {
  const files = Object.create(null)
  for (const [path, disk] of source) {
    const file = join(root, disk)
    const meta = await lstat(file)
    assert(meta.isFile() && meta.size > 0 && meta.size <= 2 * 1024 * 1024, 'Check archive member: ' + disk)
    const bytes = await readFile(file)
    files[prefix + '/' + path] = [bytes, { level: /\.(png|jpg)$/.test(disk) ? 0 : 9 }]
  }
  // DOS dates in ZIP use local time. Use a fixed local date for reproducible output.
  const bytes = zipSync(files, { mtime: new Date(2000, 0, 1), os: 3, attrs: 0o100644 << 16 })
  const actual = unzipSync(bytes)
  assert.equal(Object.keys(actual).length, source.length)
  for (const [path, [data]] of Object.entries(files))
    assert(data.equals(actual[path]), 'ZIP verification failed: ' + path)
  return bytes
}
