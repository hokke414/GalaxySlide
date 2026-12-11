import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Braces,
  Clock,
  FileDown,
  FolderOpen,
  LayoutGrid,
  Presentation,
  Play,
  Plus,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react'
import { Logo } from './Logo'
import { SlideThumb } from './SlideThumb'
import { useEditor } from '../store/editor'
import { TEMPLATES, createDeckFromTemplate, createDemoDeck } from '../model/templates'
import { normalizeDeck } from '../model/schema'
import { loadSession, type StoredSession } from '../lib/persistence'
import { openDeckFromDisk } from '../lib/fileActions'

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'たった今'
  if (mins < 60) return `${mins}分前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}時間前`
  const days = Math.floor(hours / 24)
  return `${days}日前`
}

export function StartScreen() {
  const startNewDeck = useEditor((s) => s.startNewDeck)
  const openDeck = useEditor((s) => s.openDeck)
  const importDeckText = useEditor((s) => s.importDeckText)
  const notify = useEditor((s) => s.notify)
  const [session, setSession] = useState<StoredSession | null>(null)
  const [dropActive, setDropActive] = useState(false)
  const dragDepth = useRef(0)

  useEffect(() => {
    let cancelled = false
    void loadSession().then((saved) => {
      if (cancelled || !saved) return
      const normalized = normalizeDeck(saved.deck)
      if (normalized.ok && normalized.deck.slides.length) {
        setSession({ ...saved, deck: normalized.deck })
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const demoDeck = useMemo(() => createDemoDeck(), [])
  const previews = useMemo(
    () =>
      TEMPLATES.map((template) => ({
        template,
        deck: createDeckFromTemplate(template.id, 'GalaxySlide'),
      })),
    [],
  )

  const openDefault = () => startNewDeck('cover', '新しいプレゼン')
  const openDemo = () => {
    openDeck(demoDeck, { fileName: 'galaxyslide-demo.glx', markClean: false })
  }
  const resume = () => {
    if (!session) return
    openDeck(session.deck, { fileName: session.fileName ?? undefined, markClean: true })
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    dragDepth.current = 0
    setDropActive(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    if (/\.pptx$/i.test(file.name)) {
      try {
        const { importPptx } = await import('../lib/pptxImport')
        const { stopFileWatch } = await import('../lib/fileActions')
        const result = await importPptx(await file.arrayBuffer(), file.name)
        stopFileWatch()
        openDeck(result.deck, {
          fileName: file.name.replace(/\.pptx$/i, '.glx'),
          markClean: false,
        })
        notify(`${file.name} を読み込みました`, 'success')
      } catch (err) {
        notify(`PPTXを読み込めませんでした: ${(err as Error).message}`, 'error')
      }
      return
    }
    if (!/\.(glx|json)$/i.test(file.name)) {
      notify('.glx または .pptx ファイルをドロップしてください', 'error')
      return
    }
    const text = await file.text()
    const ok = importDeckText(text, { fileName: file.name })
    if (ok) notify(`${file.name} を開きました`, 'success')
  }

  return (
    <div
      className="start"
      onDragEnter={(e) => {
        e.preventDefault()
        dragDepth.current += 1
        if (e.dataTransfer.types.includes('Files')) setDropActive(true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        dragDepth.current -= 1
        if (dragDepth.current <= 0) setDropActive(false)
      }}
      onDrop={handleDrop}
    >
      {dropActive && (
        <div
          style={{
            position: 'fixed',
            inset: 14,
            border: '2px dashed var(--accent)',
            borderRadius: 20,
            background: 'rgba(124,92,255,.1)',
            zIndex: 80,
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
          }}
        >
          <div style={{ textAlign: 'center', color: '#c9bcff' }}>
            <Upload size={34} style={{ marginBottom: 10 }} />
            <div style={{ fontSize: 16, fontWeight: 650 }}>.glx / .pptx をドロップして開く</div>
          </div>
        </div>
      )}
      <div className="start-inner">
        <nav className="start-nav">
          <Logo size={30} />
          <span className="brand-name">GalaxySlide</span>
          <span
            style={{
              fontSize: 9.5,
              letterSpacing: '.1em',
              color: 'var(--muted-2)',
              border: '1px solid var(--line)',
              borderRadius: 999,
              padding: '2px 7px',
              textTransform: 'uppercase',
            }}
          >
            beta
          </span>
          <div className="right">
            <button className="btn ghost" onClick={() => void openDeckFromDisk()}>
              <FolderOpen size={14} /> 開く
            </button>
            <button className="btn primary" onClick={openDefault}>
              <Plus size={14} /> 新規スライド
            </button>
          </div>
        </nav>

        <header className="start-hero">
          <div>
            <span className="start-eyebrow">
              <Sparkles size={11} /> Human × AI presentation
            </span>
            <h1>
              スライドは、
              <br />
              <span className="grad">コードのように</span>
              <br />
              編集できる。
            </h1>
            <p className="lead">
              GalaxySlide は、Figmaのように直感的なキャンバスと、
              AIエージェントが直接読めるHTML風テキストのスライドを、ひとつにした制作ツールです。
              拡張子は <b style={{ color: 'var(--text-dim)' }}>.glx</b>。人もAIも、同じファイルを開いて編集できます。
            </p>
            <div className="start-actions">
              <button className="btn primary lg" onClick={openDefault}>
                <Plus size={16} /> 新しいスライドを作る
              </button>
              <button className="btn lg" onClick={openDemo}>
                <Play size={14} /> デモを開く
              </button>
              <button className="btn ghost lg" onClick={() => void openDeckFromDisk()}>
                <FolderOpen size={15} /> .glx を開く
              </button>
              <button className="btn ghost lg" onClick={() => void import('../lib/pptxActions').then((m) => m.openPptxFromDisk())}>
                <Presentation size={15} /> PPTXを読み込む
              </button>
            </div>
            <div className="start-meta">
              <span>
                <b>1 file</b> · プレーンテキスト
              </span>
              <span>
                <b>∞</b> · 人とAIの共同編集
              </span>
              <span>
                <b>100%</b> · オフライン
              </span>
            </div>

            {session && (
              <div className="resume-card">
                <SlideThumb
                  deck={session.deck}
                  slide={session.deck.slides[0]}
                  className="thumb"
                  style={{ aspectRatio: '16 / 9' }}
                />
                <div className="info">
                  <div className="t">{session.deck.meta.title || '前回のスライド'}</div>
                  <div className="d">
                    <Clock size={10} style={{ verticalAlign: -1, marginRight: 4 }} />
                    {timeAgo(session.savedAt)} · {session.deck.slides.length} スライド
                  </div>
                </div>
                <button className="btn" onClick={resume}>
                  続きから <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="start-art" aria-hidden>
            <div className="float-card c1">
              <SlideThumb deck={demoDeck} slide={demoDeck.slides[0]} style={{ aspectRatio: '16 / 9' }} />
            </div>
            <div className="float-card c2">
              <SlideThumb deck={demoDeck} slide={demoDeck.slides[4]} style={{ aspectRatio: '16 / 9' }} />
            </div>
            <div className="float-card c3">
              <SlideThumb deck={demoDeck} slide={demoDeck.slides[2]} style={{ aspectRatio: '16 / 9' }} />
            </div>
          </div>
        </header>

        <div className="start-section-head">
          <div>
            <h2>テンプレートから始める</h2>
            <p>クリックすると、そのスライドで新規ドキュメントを作成します。</p>
          </div>
          <span style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>全 {TEMPLATES.length} 種類</span>
        </div>

        <div className="template-grid">
          {previews.map(({ template, deck }) => (
            <button
              key={template.id}
              className="template-card"
              onClick={() => startNewDeck(template.id, '新しいプレゼン')}
              title={`${template.label} — ${template.hint}`}
            >
              <div className="template-preview">
                <SlideThumb
                  deck={deck}
                  slide={deck.slides[0]}
                  style={{ aspectRatio: '16 / 9' }}
                />
              </div>
              <div className="template-card-meta">
                <span className="name">{template.label}</span>
                <span className="hint">{template.hint}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="start-secondary">
          <div className="start-panel">
            <h3>
              <Braces size={14} style={{ color: '#b9a6ff' }} /> AIにそのまま渡せる
            </h3>
            <p>
              .glx はHTML風のプレーンテキスト。形式ドキュメントとCLIを同梱しているので、
              エージェントはファイルを読み、要素を追加し、検証して保存できます。
            </p>
            <pre className="start-code">
              <span className="k">$</span> npm run glx -- validate talk.glx{'\n'}
              <span className="k">$</span> npm run glx -- html talk.glx -o talk.html
            </pre>
          </div>
          <div className="start-panel">
            <h3>
              <Wand2 size={14} style={{ color: '#67e8f9' }} /> 視覚編集とコード編集
            </h3>
            <p>
              ドラッグ、リサイズ、インライン編集、レイヤー、テーマ。
              すべての操作が同じ .glx に反映されます。Gitで差分をレビューするのも簡単です。
            </p>
            <pre className="start-code">
              {`<text left="88" top="560" width="900" height="80"
      font-size="40" color="$text">
  AIもここを編集する
</text>`}
            </pre>
          </div>
          <div className="start-panel">
            <h3>
              <LayoutGrid size={14} style={{ color: '#f9a8d4' }} /> どこでも発表できる
            </h3>
            <p>
              フルスクリーン発表、PDF、PNG、単一HTML、PowerPointへの書き出しに対応。
              書き出したHTMLはオフラインでも動く、依存ゼロのプレゼンです。
            </p>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn sm" onClick={openDemo}>
                <FileDown size={12} /> デモで確認
              </button>
              <span style={{ fontSize: 10, color: 'var(--muted-2)' }}>PDF / PNG / HTML / PPTX</span>
            </div>
          </div>
        </div>

        <footer className="start-footer">
          <Logo size={16} />
          <span>GalaxySlide — .glx is an open, human-readable presentation format.</span>
          <div className="right">
            <span>Ctrl/⌘ + K でコマンド</span>
            <span>v0.1.1</span>
          </div>
        </footer>
      </div>
    </div>
  )
}
