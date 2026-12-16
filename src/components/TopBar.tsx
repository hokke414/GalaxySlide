import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  Download,
  FolderOpen,
  HelpCircle,
  Play,
  Redo2,
  RefreshCw,
  Save,
  Search,
  Undo2,
} from 'lucide-react'
import { Logo } from './Logo'
import { useEditor } from '../store/editor'
import { goHome as goHomeAction, openDeckFromDisk, saveCurrentDeck } from '../lib/fileActions'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function TopBar() {
  const deck = useEditor((s) => s.deck)
  const fileName = useEditor((s) => s.fileName)
  const dirty = useEditor((s) => s.dirty)
  const past = useEditor((s) => s.past.length)
  const future = useEditor((s) => s.future.length)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const setTitle = useEditor((s) => s.setTitle)
  const startPresentation = useEditor((s) => s.startPresentation)
  const setExportOpen = useEditor((s) => s.setExportOpen)
  const setPaletteOpen = useEditor((s) => s.setPaletteOpen)
  const setShortcutsOpen = useEditor((s) => s.setShortcutsOpen)
  const setUpdateOpen = useEditor((s) => s.setUpdateOpen)

  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(deck.meta.title)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setTitleDraft(deck.meta.title)
  }, [deck.meta.title])

  useEffect(() => {
    if (editingTitle) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editingTitle])

  const commitTitle = () => {
    setEditingTitle(false)
    const next = titleDraft.trim()
    if (next && next !== deck.meta.title) setTitle(next)
    else setTitleDraft(deck.meta.title)
  }

  return (
    <header className="topbar">
      <button
        className="icon-btn"
        onClick={() => goHomeAction()}
        title="ホームに戻る（自動保存されます）"
        aria-label="ホーム"
      >
        <ChevronLeft size={17} />
      </button>
      <div className="brand" style={{ paddingRight: 2 }}>
        <Logo size={26} />
        <span className="brand-name">
          Galaxy<span>Slide</span>
        </span>
      </div>
      <div className="topbar-divider" />

      <div
        className="file-chip"
        title={fileName ? `${fileName} — タイトルをダブルクリックで変更` : 'タイトルをダブルクリックで変更'}
        onDoubleClick={() => setEditingTitle(true)}
      >
        {editingTitle ? (
          <input
            ref={inputRef}
            className="input"
            style={{ height: 26, width: 240, fontSize: 12 }}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle()
              if (e.key === 'Escape') {
                setTitleDraft(deck.meta.title)
                setEditingTitle(false)
              }
            }}
          />
        ) : (
          <span className="name">{deck.meta.title || 'Untitled deck'}</span>
        )}
        {dirty && <span className="dirty" title="未保存の変更" />}
        <span className="ext">.glx</span>
      </div>

      <div className="topbar-divider" />
      <div className="topbar-group">
        <button
          className="icon-btn"
          onClick={undo}
          disabled={!past}
          title={`元に戻す (${isMac ? '⌘' : 'Ctrl'}+Z)`}
        >
          <Undo2 size={15} />
        </button>
        <button
          className="icon-btn"
          onClick={redo}
          disabled={!future}
          title={`やり直す (${isMac ? '⌘⇧Z' : 'Ctrl+Y'})`}
        >
          <Redo2 size={15} />
        </button>
      </div>

      <div className="topbar-spacer" />

      <button
        className="btn ghost"
        onClick={() => setPaletteOpen(true)}
        title="コマンドパレット"
      >
        <Search size={14} />
        <span className="topbar-search-label" style={{ color: 'var(--muted)' }}>検索</span>
        <span className="kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
      </button>
      <button className="icon-btn" onClick={() => setShortcutsOpen(true)} title="ショートカット">
        <HelpCircle size={16} />
      </button>
      <button
        className="icon-btn"
        onClick={() => setUpdateOpen(true)}
        title="アップデートを確認"
        aria-label="アップデートを確認"
      >
        <RefreshCw size={16} />
      </button>
      <button className="icon-btn" onClick={() => void openDeckFromDisk()} title=".glx を開く">
        <FolderOpen size={16} />
      </button>
      <button
        className="btn ghost"
        onClick={() => void saveCurrentDeck(false)}
        title={`保存（現在のファイルに上書き） (${isMac ? '⌘S' : 'Ctrl+S'})`}
      >
        <Save size={14} /> <span className="btn-label">保存</span>
      </button>
      <button className="btn ghost" onClick={() => setExportOpen(true)} title="書き出し">
        <Download size={14} /> <span className="btn-label">書き出し</span>
      </button>
      <button className="btn primary" onClick={() => startPresentation()} title="発表を開始 (F5)">
        <Play size={13} fill="currentColor" /> 発表
      </button>
    </header>
  )
}
