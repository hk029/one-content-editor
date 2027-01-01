import type { ArticleCover } from '@/cover/coverDesign'
import type { BlockChoice } from '@/editor/blocks'
import type { ArticleDesign } from '@/themes/typography'

export type RatioPreset = '3:4' | '4:5' | '1:1' | 'custom'
export type OutputMode = 'write' | 'cards'
export type ThemeName = 'coast' | 'paper' | 'night'

export interface PageSize {
  width: number
  height: number
}

export interface StyleSettings {
  mode: OutputMode
  preset: RatioPreset
  size: PageSize
  margin: number
  fontSize: number
  lineHeight: number
  fontFamily: string
  background: string
  color: string
  theme: ThemeName
  showPageNumber: boolean
  enableHtml: boolean
  showCover: boolean
  coverTitle: string
  coverSubtitle: string
  coverAuthor: string
  coverDate: string
  articleDesign?: ArticleDesign
  // Per-draft restore point. The template ID itself determines where edits are saved.
  articleThemeEdit?: { id: string; documentId: string; base: ArticleDesign; unsavedFrom?: ArticleDesign }
  articleCover?: ArticleCover
  articleBlocks?: BlockChoice[]
}
