import type { WorkbenchPlugin } from '@/extensions/api'
import community from '@/extensions/enabled'

// Include the community entry exactly once. Omit it if your build replaces its optional themes.
export default [
  ...community,
  {
    id: 'example-collection',
    themes: [
      {
        group: 'books',
        note: '示例插件，展示如何复用组件并替换配色',
        design: {
          id: 'example-seaside',
          name: '海边来信',
          section: 'plain',
          quote: 'note',
          frame: 'inset',
          primary: '#116b57',
          text: '#233c37',
          strong: '#9a4124',
          highlight: '#ffd580',
          paper: '#fffdf8',
          quoteColor: '#245447',
        },
      },
    ],
  },
] satisfies WorkbenchPlugin[]
