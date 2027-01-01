import { existsSync, lstatSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Keep existing file links valid without moving or creating user directories.
export function defaultDirectory(kind, home = homedir()) {
  const current = join(home, kind, 'OneContent Editor')
  const previous = join(home, kind, '内容排版工作台')
  return !existsSync(current) && existsSync(previous) ? previous : current
}

// Only npm run local opts into the user's trusted entry. Builds and archives stay independent.
export function localPlugins(root, configured) {
  if (configured !== undefined) return configured
  const entry = join(root, '.private', 'plugins.ts')
  if (!lstatSync(entry, { throwIfNoEntry: false })) return ''
  return realpathSync(entry)
}
