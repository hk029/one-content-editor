import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import markdown from 'highlight.js/lib/languages/markdown'
import python from 'highlight.js/lib/languages/python'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'

import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import diff from 'highlight.js/lib/languages/diff'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import kotlin from 'highlight.js/lib/languages/kotlin'
import lua from 'highlight.js/lib/languages/lua'
import php from 'highlight.js/lib/languages/php'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import swift from 'highlight.js/lib/languages/swift'
import yaml from 'highlight.js/lib/languages/yaml'

const languages = {
  bash,
  c,
  cpp,
  csharp,
  css,
  diff,
  go,
  java,
  javascript,
  json,
  kotlin,
  lua,
  markdown,
  php,
  python,
  ruby,
  rust,
  sql,
  swift,
  typescript,
  xml,
  yaml,
}
for (const [key, grammar] of Object.entries(languages)) hljs.registerLanguage(key, grammar)

const languageAliases: Record<string, string> = {
  html: 'xml',
  js: 'javascript',
  jsx: 'javascript',
  md: 'markdown',
  mdx: 'markdown',
  patch: 'diff',
  yml: 'yaml',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  ts: 'typescript',
  tsx: 'typescript',
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character
  )
}

export function languageName(info: string) {
  const key = info.trim().split(/\s+/, 1)[0].toLowerCase()
  const lang = Object.hasOwn(languageAliases, key) ? languageAliases[key] : key
  return lang && /^[\w+#.-]+$/.test(lang) && hljs.getLanguage(lang) ? lang : ''
}

export function highlighted(code: string, info: string) {
  const language = languageName(info)
  return language ? hljs.highlight(code, { language, ignoreIllegals: true }).value : escapeHtml(code)
}

type Token = { from: number; to: number; cls: string }
// Translate highlight.js token boundaries to UTF-16 offsets. CodeMirror keeps the
// source text editable, including multi-line strings, tabs and Chinese characters.
export function codeTokens(code: string, info: string): Token[] {
  if (!code || !languageName(info)) return []
  const template = document.createElement('template')
  template.innerHTML = highlighted(code, info)
  const ranges: Token[] = []
  let offset = 0
  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      offset += node.textContent?.length ?? 0
      return
    }
    const from = offset
    node.childNodes.forEach(walk)
    if (node instanceof Element && node.className && offset > from) {
      ranges.push({ from, to: offset, cls: node.className })
    }
  }
  walk(template.content)
  return offset === code.length ? ranges : []
}
