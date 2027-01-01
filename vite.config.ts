import { fileURLToPath, URL } from 'node:url'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { guide } from './server/guide.mjs'
import { workspaceService } from './server/workspace.mjs'
import { imageService } from './server/imageService.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const entry = process.env.WORKBENCH_PLUGINS
const plugins = entry ? resolve(root, entry) : resolve(root, 'src/extensions/enabled.ts')
if (!existsSync(plugins)) throw Error('Cannot find WORKBENCH_PLUGINS entry.')

export default defineConfig({
  plugins: [react(), imageService, workspaceService, guide(root)],
  resolve: {
    alias: [
      { find: '@', replacement: resolve(root, 'src') },
      { find: '@workbench-plugins', replacement: plugins },
      // markdown-it-texmath references the CJS fallback even when handed the ESM engine.
      { find: /^katex$/, replacement: resolve(root, 'node_modules/katex/dist/katex.mjs') },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: {
    host: '127.0.0.1',
    strictPort: true,
    cors: false,
    fs: { strict: true, allow: entry ? [root, dirname(plugins)] : [root] },
  },
  preview: { host: '127.0.0.1', strictPort: true, cors: false },
  build: {
    outDir: entry ? 'dist-extended' : 'dist',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('commonjsHelpers')) return 'runtime'
          if (!id.includes('/node_modules/')) return
          if (id.includes('/katex/')) return 'math'
          if (id.includes('/highlight.js/')) return 'highlight'
          const module = id.slice(id.lastIndexOf('/node_modules/') + 14)
          if (module.startsWith('@lezer/')) return 'parser'
          if (module.startsWith('@codemirror/lang-') || module.startsWith('@codemirror/autocomplete/'))
            return 'syntax'
          if (id.includes('/@codemirror/')) return 'editor'
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/') ||
            id.includes('/lucide-react/')
          )
            return 'ui'
          if (id.includes('/markdown-it') || id.includes('/linkify-it/') || id.includes('/yaml/'))
            return 'markdown'
        },
      },
    },
  },
})
