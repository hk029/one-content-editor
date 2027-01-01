import { collections, type WorkbenchPlugin, type ThemeExtension } from '@/extensions/api'
const validId = /^[a-z][a-z0-9-]{0,63}$/
export function registerThemes(plugins: readonly WorkbenchPlugin[], reserved: readonly string[]) {
  const ids = new Set<string>()
  const themes = new Map<string, ThemeExtension>()
  for (const plugin of plugins) {
    if (!validId.test(plugin.id) || ids.has(plugin.id)) throw Error(`插件 ID 无效或重复：${plugin.id}`)
    ids.add(plugin.id)
    for (const theme of plugin.themes) {
      const { id, name } = theme.design
      if (!validId.test(id) || id.startsWith('local-') || reserved.includes(id) || themes.has(id))
        throw Error(`模板 ID 无效、保留或重复：${id}`)
      if (!name.trim() || !theme.note.trim() || !Object.hasOwn(collections, theme.group))
        throw Error(`请为模板 ${id} 填写名称、说明和分类`)
      themes.set(id, theme)
    }
  }
  return themes
}
