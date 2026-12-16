import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeftRight,
  Braces,
  Download,
  FolderOpen,
  GitCompareArrows,
  Grid3X3,
  Home,
  LayoutGrid,
  Keyboard,
  Layers,
  Maximize,
  Play,
  Plus,
  Presentation,
  Redo2,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  WandSparkles,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { getTemplate, TEMPLATES } from '../model/templates'
import { THEME_PRESETS } from '../model/theme'
import { serializeGlx } from '../model/glx'
import { goHome as goHomeAction, openDeckFromDisk, saveCurrentDeck } from '../lib/fileActions'
import { copyText } from '../lib/clipboard'

interface Command {
  id: string
  label: string
  hint?: string
  keywords?: string
  icon: React.ReactNode
  run: () => void
}

export function CommandPalette() {
  const open = useEditor((s) => s.paletteOpen)
  const setOpen = useEditor((s) => s.setPaletteOpen)
  const deck = useEditor((s) => s.deck)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, setOpen])

  const commands = useMemo<Command[]>(() => {
    const state = useEditor.getState()
    const list: Command[] = [
      {
        id: 'new-slide',
        label: '新しいスライドを追加',
        hint: '空のスライド',
        icon: <Plus size={14} />,
        run: () => state.addSlide(),
      },
      ...TEMPLATES.map((t) => ({
        id: `template-${t.id}`,
        label: `テンプレート: ${t.label}`,
        hint: t.hint,
        keywords: `template ${t.id}`,
        icon: <Layers size={14} />,
        run: () => state.addSlide(t.id),
      })),
      {
        id: 'undo',
        label: '元に戻す',
        hint: '⌘Z',
        icon: <Undo2 size={14} />,
        run: () => state.undo(),
      },
      {
        id: 'redo',
        label: 'やり直す',
        hint: '⌘⇧Z',
        icon: <Redo2 size={14} />,
        run: () => state.redo(),
      },
      {
        id: 'save',
        label: '保存',
        hint: '⌘S',
        icon: <Save size={14} />,
        run: () => void saveCurrentDeck(false),
      },
      {
        id: 'save-as',
        label: '別名で保存',
        icon: <Save size={14} />,
        run: () => void saveCurrentDeck(true),
      },
      {
        id: 'open',
        label: '.glx を開く',
        hint: '⌘O',
        icon: <FolderOpen size={14} />,
        run: () => void openDeckFromDisk(),
      },
      {
        id: 'import-pptx',
        label: 'PPTXを読み込む',
        hint: 'PowerPointから変換',
        keywords: 'pptx powerpoint import',
        icon: <Presentation size={14} />,
        run: () => void import('../lib/pptxActions').then((m) => m.openPptxFromDisk()),
      },
      {
        id: 'deck-settings',
        label: '全体のスライド設定を開く',
        hint: 'テーマ / フォント',
        keywords: 'deck settings theme font title 設定 テーマ',
        icon: <SlidersHorizontal size={14} />,
        run: () => state.setDeckSettingsOpen(true),
      },
      {
        id: 'export',
        label: '書き出し（PDF / PNG / HTML / PPTX）',
        icon: <Download size={14} />,
        run: () => state.setExportOpen(true),
      },
      {
        id: 'present',
        label: '発表を開始',
        hint: 'F5',
        icon: <Play size={14} />,
        run: () => state.startPresentation(),
      },
      {
        id: 'overview',
        label: 'スライド一覧を表示',
        icon: <LayoutGrid size={14} />,
        run: () => state.setView('grid'),
      },
      {
        id: 'fit',
        label: '全体を表示',
        hint: '⌘0',
        icon: <Maximize size={14} />,
        run: () => state.requestFit(),
      },
      {
        id: 'grid',
        label: state.grid ? 'グリッドを隠す' : 'グリッドを表示',
        icon: <Grid3X3 size={14} />,
        run: () => state.toggleGrid(),
      },
      {
        id: 'snap',
        label: state.snap ? 'スナップをオフ' : 'スナップをオン',
        icon: <WandSparkles size={14} />,
        run: () => state.toggleSnap(),
      },
      {
        id: 'select-all',
        label: 'すべての要素を選択',
        hint: '⌘A',
        icon: <ArrowLeftRight size={14} />,
        run: () => state.selectAll(),
      },
      {
        id: 'copy-json',
        label: '.glx をクリップボードにコピー',
        hint: 'AIに渡す',
        keywords: 'json ai agent clipboard',
        icon: <Braces size={14} />,
        run: () => {
          void copyText(serializeGlx(state.deck)).then((ok) =>
            state.notify(ok ? '.glx をコピーしました' : 'コピーできませんでした', ok ? 'success' : 'error'),
          )
        },
      },
      ...THEME_PRESETS.map((preset) => ({
        id: `theme-${preset.id}`,
        label: `テーマ: ${preset.label}`,
        hint: '全スライド',
        keywords: 'theme preset color',
        icon: <Sparkles size={14} />,
        run: () => state.applyThemePreset({ ...preset.theme }),
      })),
      {
        id: 'git-diff',
        label: 'Git差分を表示',
        hint: '要 Git for Windows',
        keywords: 'git diff review',
        icon: <GitCompareArrows size={14} />,
        run: () => state.setGitDiffOpen(true),
      },
      {
        id: 'shortcuts',
        label: 'キーボードショートカット',
        hint: '?',
        icon: <Keyboard size={14} />,
        run: () => state.setShortcutsOpen(true),
      },
      {
        id: 'check-updates',
        label: 'アップデートを確認',
        hint: 'デスクトップ版',
        keywords: 'update upgrade version 更新 アップデート',
        icon: <RefreshCw size={14} />,
        run: () => state.setUpdateOpen(true),
      },
      {
        id: 'home',
        label: 'ホームに戻る',
        icon: <Home size={14} />,
        run: () => goHomeAction(),
      },
    ]
    return list.map((c) => ({
      ...c,
      run: () => {
        c.run()
        setOpen(false)
      },
    }))
  }, [deck.meta.title, deck.slides.length, open, setOpen])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter((c) =>
      `${c.label} ${c.hint ?? ''} ${c.keywords ?? ''} ${c.id}`.toLowerCase().includes(q),
    )
  }, [commands, query])

  useEffect(() => {
    setActive(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>('.palette-item.active')
    el?.scrollIntoView?.({ block: 'nearest' })
  }, [active, open])

  if (!open) return null

  const run = (cmd: Command | undefined) => {
    if (!cmd) return
    cmd.run()
  }

  return createPortal(
    <div
      className="modal-backdrop"
      style={{ alignItems: 'flex-start', paddingTop: '18vh' }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false)
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="コマンドパレット">
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 17,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted-2)',
            }}
          />
          <input
            ref={inputRef}
            className="palette-input"
            style={{ paddingLeft: 44 }}
            placeholder="コマンドを検索（スライド、テーマ、書き出し…）"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((i) => Math.min(filtered.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                run(filtered[active])
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setOpen(false)
              }
            }}
          />
        </div>
        <div className="palette-list" ref={listRef}>
          {filtered.length === 0 && <div className="palette-empty">一致するコマンドがありません</div>}
          {filtered.map((cmd, i) => (
            <button
              key={cmd.id}
              className={`palette-item ${i === active ? 'active' : ''}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => run(cmd)}
            >
              <span className="pi-icon">{cmd.icon}</span>
              <span className="pi-label">{cmd.label}</span>
              {cmd.hint && <span className="pi-hint">{cmd.hint}</span>}
            </button>
          ))}
        </div>
        <div className="palette-foot">
          <span>↑↓ 移動</span>
          <span>↵ 実行</span>
          <span>esc 閉じる</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}
