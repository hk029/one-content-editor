import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { readFile, lstat, readdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

export const root = fileURLToPath(new URL('../', import.meta.url))
export { skillName as skill } from './archive.mjs'
export const manifest = 'scripts/source-files.txt'
export const raw = (path) => readFile(join(root, path))
export const text = async (path) => (await raw(path)).toString('utf8')
export const pkg = JSON.parse(await text('package.json'))
const dirs = new Set(['.github', 'docs', 'licenses', 'public', 'scripts', 'server', 'skills', 'src', 'tests'])
const ignored = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-extended',
  'artifacts',
  'coverage',
  '.private',
  '.vscode',
  '.idea',
  'local',
  'test-results',
  'playwright-report',
])
const rootFiles = new Set([
  '.editorconfig',
  '.gitattributes',
  '.gitignore',
  '.nvmrc',
  '.prettierrc.json',
  '.prettierignore',
  'package-lock.json',
  'package.json',
  'vite.config.ts',
  'index.html',
  'tsconfig.json',
  'LICENSE',
  'README.md',
  'README.en.md',
  'AGENTS.md',
  'CONTRIBUTING.md',
  'CHANGELOG.md',
  'SECURITY.md',
  'THIRD_PARTY_NOTICES.md',
])

export function safePath(path) {
  if (
    typeof path !== 'string' ||
    !path ||
    path.includes('\\') ||
    path.startsWith('/') ||
    /[\u0000-\u001f:]/.test(path)
  )
    return false
  if (rootFiles.has(path)) return true
  const parts = path.split('/')
  if (!dirs.has(parts[0]) || parts.length < 2) return false
  return (
    parts.slice(1).every((p) => /^[\w-][\w.-]*$/.test(p) && !ignored.has(p)) &&
    /\.(?:tsx?|m?js|css|md|txt|ya?ml|json|jpg|png|svg)$/.test(path)
  )
}

export async function collect(dir = '') {
  const found = []
  for (const ent of await readdir(join(root, dir), { withFileTypes: true })) {
    if (['.DS_Store', 'Thumbs.db'].includes(ent.name)) continue
    if (!dir && (ignored.has(ent.name) || /^\.env(?:\.|$)/.test(ent.name))) continue
    const path = dir ? dir + '/' + ent.name : ent.name
    assert(!ent.isSymbolicLink(), 'Symlinks cannot be shipped: ' + path)
    if (ent.isDirectory()) {
      assert(dirs.has(path.split('/')[0]), 'Unexpected release directory: ' + path)
      found.push(...(await collect(path)))
    } else {
      assert(ent.isFile() && safePath(path), 'Review this path before packaging: ' + path)
      const stat = await lstat(join(root, path))
      assert(stat.size > 0 && stat.size <= 2 * 1024 * 1024, 'Unexpected file size: ' + path)
      found.push(path)
    }
  }
  return found.sort()
}

export async function sourceFiles() {
  const files = await collect()
  const allowed = (await text(manifest)).trim().split(/\r?\n/)
  assert.deepEqual(
    files,
    allowed,
    'Source manifest differs. Review each difference before updating scripts/source-files.txt.'
  )
  return files
}
