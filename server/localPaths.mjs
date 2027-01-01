import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Keep existing file links valid without moving or creating user directories.
export function defaultDirectory(kind, home = homedir()) {
  const current = join(home, kind, 'OneContent Editor')
  const previous = join(home, kind, '内容排版工作台')
  return !existsSync(current) && existsSync(previous) ? previous : current
}
