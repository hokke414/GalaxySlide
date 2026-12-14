import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Clock,
  FolderOpen,
  Plus,
  Presentation,
  Play,
  Upload,
} from 'lucide-react'
import { Logo } from './Logo'
import { SlideThumb } from './SlideThumb'
import { useEditor } from '../store/editor'
import { TEMPLATES, createDeckFromTemplate, createDemoDeck } from '../model/templates'
import { normalizeDeck } from '../model/schema'
import { loadSession, type StoredSession } from '../lib/persistence'
import { openDeckFromDisk } from '../lib/fileActions'
import { APP_VERSION } from '../lib/appVersion'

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
  const importPptx = () =>
    void import('../lib/pptxActions').then((m) => m.openPptxFromDisk())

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
      className="home"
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
        <div className="home-drop">
          <div className="home-drop-inner">
            <Upload size={30} />
            <strong>.glx / .pptx をドロップして開く</strong>
          </div>
        </div>
      )}

      <div className="home-frame">
        <header className="home-nav">
          <div className="home-brand">
            <Logo size={24} />
            <span>GalaxySlide</span>
          </div>
          <div className="home-nav-actions">
            <span className="home-version">v{APP_VERSION}</span>
            <button className="btn ghost" onClick={() => void openDeckFromDisk()}>
              <FolderOpen size={14} /> 開く
            </button>
            <button className="btn primary" onClick={openDefault}>
              <Plus size={14} /> 新規スライド
            </button>
          </div>
        </header>

        <main className="home-main">
          <div className="home-head">
            <div>
              <p className="home-kicker">ワークスペース</p>
              <h1>スライドをはじめる</h1>
              <p>新規作成するか、ファイルを開いて続きから再開します。</p>
            </div>
          </div>

          {session && (
            <button className="resume-card" onClick={resume} title="前回の続きから再開">
              <div className="thumb">
                <SlideThumb
                  deck={session.deck}
                  slide={session.deck.slides[0]}
                  style={{ aspectRatio: '16 / 9' }}
                />
              </div>
              <div className="info">
                <div className="t">{session.deck.meta.title || '前回のスライド'}</div>
                <div className="d">
                  <Clock size={10} style={{ verticalAlign: -1, marginRight: 4 }} />
                  {timeAgo(session.savedAt)} · {session.deck.slides.length} スライド
                  {session.fileName ? ` · ${session.fileName}` : ''}
                </div>
              </div>
              <span className="resume-cta">
                続きから <ArrowRight size={13} />
              </span>
            </button>
          )}

          <div className="quick-grid">
            <button className="quick-card accent" onClick={openDefault}>
              <span className="quick-icon">
                <Plus size={16} />
              </span>
              <span className="quick-body">
                <span className="quick-title">新しいスライド</span>
                <span className="quick-desc">白紙のキャンバスから作成</span>
              </span>
            </button>
            <button className="quick-card" onClick={() => void openDeckFromDisk()}>
              <span className="quick-icon">
                <FolderOpen size={16} />
              </span>
              <span className="quick-body">
                <span className="quick-title">.glx を開く</span>
                <span className="quick-desc">保存済みのドキュメント</span>
              </span>
            </button>
            <button className="quick-card" onClick={importPptx}>
              <span className="quick-icon">
                <Presentation size={16} />
              </span>
              <span className="quick-body">
                <span className="quick-title">PowerPoint を取り込む</span>
                <span className="quick-desc">.pptx を .glx に変換</span>
              </span>
            </button>
            <button className="quick-card" onClick={openDemo}>
              <span className="quick-icon">
                <Play size={16} />
              </span>
              <span className="quick-body">
                <span className="quick-title">サンプルを開く</span>
                <span className="quick-desc">レイアウトと操作を確認</span>
              </span>
            </button>
          </div>

          <section>
            <div className="home-section-head">
              <h2>テンプレート</h2>
              <span>{TEMPLATES.length} 種類</span>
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
          </section>

          <footer className="home-foot">
            <span>.glx / PPTX をウィンドウにドロップして開けます</span>
            <div className="right">
              <span>
                <span className="kbd">⌘K</span> コマンド
              </span>
              <span>
                <span className="kbd">⌘O</span> 開く
              </span>
            </div>
          </footer>
        </main>
      </div>
    </div>
  )
}
