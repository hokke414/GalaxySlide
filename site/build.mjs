import { mkdir, readdir, readFile, writeFile, cp } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'

const siteDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(siteDir, '..')
const dist = path.join(siteDir, 'dist')
const origin = 'https://hokke414.github.io/GalaxySlide'
const repo = 'https://github.com/hokke414/GalaxySlide'
const repoBlob = `${repo}/blob/main`

const preferred = ['glx-format.md', 'ai-editing.md', 'icons.md', 'updater.md']

const labels = {
  'glx-format.md': '.glx 形式',
  'ai-editing.md': 'AIと編集する',
  'icons.md': 'アイコン',
  'updater.md': 'アップデート',
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function slug(value) {
  const plain = value.replace(/<[^>]+>/g, '').trim().toLowerCase()
  const id = plain
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}\-_]/gu, '')
  return id || 'section'
}

function rewriteHref(href) {
  if (!href || href.startsWith('#') || /^(https?:|mailto:)/i.test(href)) return href
  const hashAt = href.indexOf('#')
  const hash = hashAt >= 0 ? href.slice(hashAt) : ''
  const raw = hashAt >= 0 ? href.slice(0, hashAt) : href
  const outsideDocs = raw.startsWith('.') || raw.includes('/')
  if (outsideDocs) {
    const rel = path.posix.normalize(path.posix.join('docs', raw)).replace(/^\.\//, '')
    return `${repoBlob}/${rel}${hash}`
  }
  if (raw.endsWith('.md')) return `${path.posix.basename(raw, '.md')}.html${hash}`
  return href
}

function summaryOf(markdown) {
  const lines = markdown.split('\n')
  const parts = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('```')) continue
    if (trimmed.startsWith('|') || trimmed.startsWith('-') || trimmed.startsWith('>')) {
      if (parts.length) break
      continue
    }
    parts.push(trimmed)
    if (parts.join(' ').length > 140) break
  }
  const text = parts
    .join(' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`]/g, '')
  return text.length > 160 ? `${text.slice(0, 157)}…` : text
}

function titleOf(markdown, filename) {
  const heading = markdown.match(/^#\s+(.+)$/m)
  return labels[filename] || (heading ? heading[1].replace(/[*_`]/g, '') : filename)
}

function renderMarkdown(markdown) {
  const used = new Map()
  const marked = new Marked()
  marked.use({
    gfm: true,
    walkTokens(token) {
      if ((token.type === 'link' || token.type === 'image') && token.href) {
        token.href = rewriteHref(token.href)
      }
    },
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens)
        let id = slug(text)
        const seen = used.get(id) ?? 0
        used.set(id, seen + 1)
        if (seen) id = `${id}-${seen + 1}`
        return `<h${depth} id="${id}">${text}</h${depth}>\n`
      },
      code({ text, lang }) {
        const language = lang ? ` data-lang="${escapeHtml(lang)}"` : ''
        return `<pre${language}><code>${escapeHtml(text)}</code></pre>\n`
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens)
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
        const external = /^https?:/i.test(href)
        const extra = external ? ' target="_blank" rel="noopener noreferrer"' : ''
        return `<a href="${escapeHtml(href)}"${titleAttr}${extra}>${text}</a>`
      },
    },
  })
  return marked.parse(markdown)
}

function shell({ title, description, href, body, depth }) {
  const prefix = depth === 0 ? '' : '../'.repeat(depth)
  const canonical = `${origin}${href}`
  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
  <meta name="theme-color" content="#0a0b0f">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonical}">
  <link rel="stylesheet" href="${prefix}assets/site.css">
</head>
<body>
  <a class="skip" href="#content">本文へ</a>
  <header class="nav">
    <a class="brand" href="${prefix}index.html">
      <img src="${prefix}assets/favicon.svg" width="28" height="28" alt="">
      GalaxySlide
    </a>
    <nav class="nav-links" aria-label="サイト">
      <a href="${prefix}docs/index.html">ドキュメント</a>
      <a href="${prefix}index.html#download">ダウンロード</a>
      <a href="${repo}">GitHub</a>
    </nav>
  </header>
  ${body}
</body>
</html>
`
}

function homePage(version, cards) {
  const description = '人とAIが同じ .glx ファイルを編集できる、オフラインの Windows プレゼンツール。'
  const body = `
  <main id="content">
    <div class="wrap hero">
      <div>
        <p class="eyebrow">v${escapeHtml(version)} beta · Windows 10 / 11 · offline</p>
        <h1>人とAIが、<br>同じファイルを編集する。</h1>
        <p class="lede">GalaxySlide は、視覚エディタと HTML 風の <code>.glx</code> テキストをひとつにしたプレゼンツールです。座標も色もプレーンテキストなので、Git でも外部AIでも同じスライドを直せます。</p>
        <div class="actions">
          <a class="button" href="#download">Windows 版を入手</a>
          <a class="button-ghost" href="docs/index.html">ドキュメント</a>
        </div>
      </div>
      <div class="window" aria-hidden="true">
        <div class="window-bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="window-title">hello.glx</span></div>
        <div class="window-body">
          <div class="slide-mini">
            <p class="slide-kicker">HUMAN × AI</p>
            <p class="slide-title">Hello, .glx</p>
            <p class="slide-sub">人もAIも、同じファイルを編集する。</p>
            <div class="slide-rule"></div>
          </div>
          <pre class="markup"><span class="tag">&lt;text</span> <span class="attr">left</span>=<span class="str">"88"</span>
     <span class="attr">top</span>=<span class="str">"180"</span>
     <span class="attr">font-size</span>=<span class="str">"96"</span>
     <span class="attr">color</span>=<span class="str">"$text"</span><span class="tag">&gt;</span>
  Hello, .glx
<span class="tag">&lt;/text&gt;</span></pre>
        </div>
      </div>
    </div>

    <div class="wrap">
      <div class="facts">
        <div class="fact"><strong>オフライン</strong><span>実行時に API も CDN も呼びません。</span></div>
        <div class="fact"><strong>.glx はテキスト</strong><span>1ブロックが1要素。差分が読めます。</span></div>
        <div class="fact"><strong>外部AIと共同編集</strong><span>保存を検知して、未保存なら競合を守ります。</span></div>
      </div>
    </div>

    <section class="section">
      <div class="wrap">
        <h2>スライドの見た目と、ファイルの中身が同じ場所にある。</h2>
        <p class="section-lead">ドラッグで直し、テキストとしても直す。書き出しは PowerPoint、PDF、PNG、単一 HTML です。</p>
        <div class="features">
          <article class="feature"><h3>視覚エディタ</h3><p>ドラッグ、リサイズ、回転、スナップ、レイヤー、インライン編集、テーマ。</p></article>
          <article class="feature"><h3>HTML風のマークアップ</h3><p><code>left</code> や <code>font-size</code> など、CSS の名前で座標と見た目を書きます。</p></article>
          <article class="feature"><h3>PowerPoint 入出力</h3><p>テキスト、基本図形、画像、表、スピーカーノートを読み書きします。</p></article>
          <article class="feature"><h3>発表モード</h3><p>フルスクリーン、スピーカーノート、プログレスバー、キーボード操作。</p></article>
          <article class="feature"><h3>Git 差分</h3><p>アプリを開いたまま、エージェントの変更をテキスト差分で確認できます。</p></article>
          <article class="feature"><h3>手動アップデート</h3><p>確認は押したときだけ。起動時の通信はありません。ポータブル版は対象外です。</p></article>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="wrap">
        <h2>.glx は、開かなくても読める。</h2>
        <p class="section-lead">JSON でも実行される HTML でもありません。デッキ、テーマ、スライド、要素だけです。</p>
        <pre class="sample">&lt;deck version="1" width="1280" height="720" title="Hello, .glx"&gt;
  &lt;theme background="#0A0C16" text="#F4F6FF" accent="#7C5CFF" accent-2="#22D3EE" /&gt;
  &lt;slide name="Title" background="$background"&gt;
    &lt;text left="88" top="180" font-size="96" color="$text"&gt;Hello, .glx&lt;/text&gt;
  &lt;/slide&gt;
&lt;/deck&gt;</pre>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="wrap">
        <h2>ドキュメント</h2>
        <p class="section-lead">仕様も、AIに渡す編集契約も、このサイトと同じ場所にあります。</p>
        <div class="cards">${cards}</div>
      </div>
    </section>

    <section class="section" id="download" style="padding-top:0">
      <div class="wrap download">
        <div>
          <p class="eyebrow">Download</p>
          <h2>Windows 10 / 11（x64）</h2>
          <ul class="file-list">
            <li>インストーラ — WebView2 を同梱。約 300MB。</li>
            <li>ポータブル版 — WebView2 導入済みの環境向け。約 4MB。自動更新の対象外です。</li>
          </ul>
          <p class="note">インストーラはコード署名をしていません。SmartScreen では「詳細情報」から実行できます。Windows 10 のポータブル版には、事前の WebView2 Runtime が必要です。</p>
        </div>
        <div class="actions" style="align-content:start">
          <a class="button" href="${repo}/releases/latest">最新のリリース</a>
          <a class="button-ghost" href="${repo}/releases">すべてのバージョン</a>
        </div>
      </div>
    </section>
  </main>
  <footer class="wrap footer">
    <span>GalaxySlide ${escapeHtml(version)}</span>
    <span><a href="${repo}">GitHub</a> · <a href="docs/index.html">ドキュメント</a></span>
  </footer>`
  return shell({
    title: 'GalaxySlide',
    description,
    href: '/',
    depth: 0,
    body,
  })
}

function docsIndex(pages) {
  const cards = pages
    .map(
      (page) => `<a class="card" href="${page.slug}.html"><h3>${escapeHtml(page.title)}</h3><p>${escapeHtml(page.summary)}</p></a>`,
    )
    .join('\n')
  const body = `
  <main id="content" class="doc-main">
    <div class="narrow">
      <p class="eyebrow">Docs</p>
      <h1>ドキュメント</h1>
      <p>形式の仕様、アイコン、アップデート、外部AI向けの編集契約です。ソースはリポジトリの <a href="${repoBlob}/docs">docs/</a> で、このサイトと同じデプロイで公開しています。</p>
      <div class="cards">${cards}</div>
    </div>
  </main>`
  return shell({
    title: 'ドキュメント — GalaxySlide',
    description: 'GalaxySlide の .glx 形式、アイコン、アップデート、AI編集ガイド。',
    href: '/docs/',
    depth: 1,
    body,
  })
}

function docPage(page) {
  const body = `
  <main id="content" class="doc-main">
    <article class="narrow">
      ${page.html}
    </article>
  </main>`
  return shell({
    title: `${page.title} — GalaxySlide`,
    description: page.summary || page.title,
    href: `/docs/${page.slug}.html`,
    depth: 1,
    body,
  })
}

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const docsDir = path.join(root, 'docs')
const filenames = (await readdir(docsDir)).filter((name) => name.endsWith('.md'))
filenames.sort((a, b) => {
  const ai = preferred.indexOf(a)
  const bi = preferred.indexOf(b)
  if (ai === -1 && bi === -1) return a.localeCompare(b)
  if (ai === -1) return 1
  if (bi === -1) return -1
  return ai - bi
})

const pages = []
for (const filename of filenames) {
  const markdown = await readFile(path.join(docsDir, filename), 'utf8')
  pages.push({
    filename,
    slug: filename.replace(/\.md$/, ''),
    title: titleOf(markdown, filename),
    summary: summaryOf(markdown),
    html: renderMarkdown(markdown),
  })
}

if (!pages.length) {
  throw new Error('docs/ に Markdown がありません')
}

await mkdir(path.join(dist, 'docs'), { recursive: true })
await mkdir(path.join(dist, 'assets'), { recursive: true })
await cp(path.join(siteDir, 'assets'), path.join(dist, 'assets'), { recursive: true })

const homeCards = pages
  .map(
    (page) =>
      `<a class="card" href="docs/${page.slug}.html"><h3>${escapeHtml(page.title)}</h3><p>${escapeHtml(page.summary)}</p></a>`,
  )
  .join('\n')

await writeFile(path.join(dist, 'index.html'), homePage(pkg.version, homeCards))
await writeFile(path.join(dist, 'docs', 'index.html'), docsIndex(pages))
for (const page of pages) {
  await writeFile(path.join(dist, 'docs', `${page.slug}.html`), docPage(page))
}

console.log(`built ${pages.length} docs + landing page → ${path.relative(root, dist)}`)
