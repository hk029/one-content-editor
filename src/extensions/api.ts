import type { ArticleDesign } from '@/themes/typography'

export const collections = { books: '书卷', clean: '极简', press: '杂志', vivid: '明快' } as const
export type Collection = keyof typeof collections
export type ThemeExtension = {
  group: Collection
  note: string
  design: Pick<ArticleDesign, 'id' | 'name'> & Partial<Omit<ArticleDesign, 'id' | 'name'>>
}

// Additional entry points can be introduced here without exposing the draft or storage.
export interface WorkbenchPlugin {
  id: string
  themes: readonly ThemeExtension[]
}
