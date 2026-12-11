import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import markdown from 'highlight.js/lib/languages/markdown'
import plaintext from 'highlight.js/lib/languages/plaintext'
import python from 'highlight.js/lib/languages/python'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

let registered = false
function register() {
  if (registered) return
  registered = true
  hljs.registerLanguage('bash', bash)
  hljs.registerLanguage('csharp', csharp)
  hljs.registerLanguage('css', css)
  hljs.registerLanguage('diff', diff)
  hljs.registerLanguage('dockerfile', dockerfile)
  hljs.registerLanguage('go', go)
  hljs.registerLanguage('java', java)
  hljs.registerLanguage('javascript', javascript)
  hljs.registerLanguage('json', json)
  hljs.registerLanguage('markdown', markdown)
  hljs.registerLanguage('plaintext', plaintext)
  hljs.registerLanguage('python', python)
  hljs.registerLanguage('rust', rust)
  hljs.registerLanguage('sql', sql)
  hljs.registerLanguage('typescript', typescript)
  hljs.registerLanguage('xml', xml)
  hljs.registerLanguage('yaml', yaml)
}

const ALIASES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  py: 'python',
  md: 'markdown',
  yml: 'yaml',
  html: 'xml',
  svg: 'xml',
  cs: 'csharp',
  text: 'plaintext',
  txt: 'plaintext',
  rs: 'rust',
  docker: 'dockerfile',
  'c++': 'cpp',
}

export const CODE_LANGUAGES = [
  'ts',
  'js',
  'json',
  'bash',
  'python',
  'css',
  'html',
  'xml',
  'markdown',
  'sql',
  'go',
  'rust',
  'java',
  'csharp',
  'yaml',
  'dockerfile',
  'diff',
  'text',
]

const cache = new Map<string, string>()

export function highlightCode(code: string, language = 'text'): string {
  const key = `${language}\u0000${code}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  register()
  const lang = ALIASES[language] ?? language
  let html: string
  try {
    if (hljs.getLanguage(lang)) {
      html = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
    } else {
      html = hljs.highlight(code, { language: 'plaintext', ignoreIllegals: true }).value
    }
  } catch {
    html = escapeHtml(code)
  }
  if (cache.size > 400) cache.clear()
  cache.set(key, html)
  return html
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Token colors for code blocks. Injected in the app and standalone exports. */
export const CODE_TOKEN_CSS = `
.glx-code .hljs-keyword,
.glx-code .hljs-selector-tag,
.glx-code .hljs-literal,
.glx-code .hljs-section,
.glx-code .hljs-link { color: #c792ea; }
.glx-code .hljs-function .hljs-keyword { color: #c792ea; }
.glx-code .hljs-string,
.glx-code .hljs-title,
.glx-code .hljs-name,
.glx-code .hljs-type,
.glx-code .hljs-attribute,
.glx-code .hljs-symbol,
.glx-code .hljs-bullet,
.glx-code .hljs-addition,
.glx-code .hljs-variable,
.glx-code .hljs-template-tag,
.glx-code .hljs-template-variable { color: #a5e075; }
.glx-code .hljs-comment,
.glx-code .hljs-quote,
.glx-code .hljs-deletion,
.glx-code .hljs-meta { color: #6b7394; font-style: italic; }
.glx-code .hljs-number,
.glx-code .hljs-regexp,
.glx-code .hljs-link { color: #f78c6c; }
.glx-code .hljs-title.class_,
.glx-code .hljs-class .hljs-title,
.glx-code .hljs-built_in { color: #ffcb6b; }
.glx-code .hljs-attr,
.glx-code .hljs-property { color: #82aaff; }
.glx-code .hljs-params { color: #d7dae0; }
.glx-code .hljs-tag { color: #82aaff; }
.glx-code .hljs-tag .hljs-name { color: #f07178; }
.glx-code .hljs-selector-class,
.glx-code .hljs-selector-id { color: #ffcb6b; }
`
