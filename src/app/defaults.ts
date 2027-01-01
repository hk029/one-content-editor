import type { StyleSettings, ThemeName } from '@/app/types'

// Layout uses CSS pixels. Export scales this width to the chosen pixel dimensions.
export const LOGICAL_WIDTH = 621
export const themes = {
  coast: { label: '青屿', background: '#eff6f2', color: '#143933', accent: '#127962', muted: '#cde9df' },
  paper: { label: '暖纸', background: '#fcf6e9', color: '#3c302a', accent: '#a3492e', muted: '#f6ddad' },
  night: { label: '深海', background: '#11273b', color: '#e5edf4', accent: '#86e0cf', muted: '#25485d' },
} satisfies Record<ThemeName, Record<'label' | 'background' | 'color' | 'accent' | 'muted', string>>

export function coverToday() {
  const today = new Date()
  return [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('.')
}

export const defaultSettings: StyleSettings = {
  mode: 'write',
  preset: '3:4',
  size: { width: 1080, height: 1440 },
  margin: 48,
  fontSize: 20,
  lineHeight: 1.75,
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
  theme: 'coast',
  background: themes.coast.background,
  color: themes.coast.color,
  showPageNumber: true,
  enableHtml: false,
  showCover: true,
  coverTitle: '',
  coverSubtitle: '',
  coverAuthor: '',
  coverDate: '',
}
