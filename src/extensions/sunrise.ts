import type { WorkbenchPlugin } from '@/extensions/api'

export const sunrise: WorkbenchPlugin = {
  id: 'morning',
  themes: [
    {
      group: 'vivid',
      note: '橘色题签、暖纸代码框，适合手账和旅行见闻',
      design: {
        id: 'sunrise',
        name: '晴橘手账',
        paper: '#fffcf6',
        primary: '#b4411f',
        strong: '#a83714',
        text: '#3e3029',
        highlight: '#ffcd76',
        quoteColor: '#7c452b',
        titleStyle: 'label',
        minorStyle: 'bar',
        section: 'glow',
        quote: 'note',
        code: 'paper',
        frame: 'border',
        tableStyle: 'stripe',
        emphasis: 'tint',
        radius: 10,
        gap: 14,
        cover: { preset: 'coast', bg: '#fff1db', ink: '#502e21', accent: '#d96135', face: 'sans', size: 60 },
      },
    },
  ],
}
