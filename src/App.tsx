import { useEffect } from 'react'
import { AlertTriangle, FileCode2 } from 'lucide-react'
import { useEditor } from './store/editor'
import { Editor } from './components/Editor'
import { ErrorBoundary } from './components/ErrorBoundary'
import { StartScreen } from './components/StartScreen'
import { CommandPalette } from './components/CommandPalette'
import { ExportDialog } from './components/ExportDialog'
import { DeckSettingsDialog } from './components/DeckSettingsDialog'
import { ShortcutsDialog } from './components/ShortcutsDialog'
import { Presenter } from './components/Presenter'
import { Toast } from './components/Toast'
import { ExternalChangeDialog } from './components/ExternalChangeDialog'
import { GitDiffDialog } from './components/GitDiffDialog'
import { UpdateDialog } from './components/UpdateDialog'
import { Modal } from './components/ui'
import { initAutosave } from './lib/persistence'
import {
  initFileIntegration,
  openDeckFromDisk,
  openPathFromDisk,
  saveCurrentDeck,
  stopFileWatch,
} from './lib/fileActions'
import { isTauri, nativeReadBase64 } from './lib/native'
import { pickAndInsertImage } from './lib/insert'
import { CODE_TOKEN_CSS } from './render/highlight'

const isTypingTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null
  if (!el) return false
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  )
}

export function App() {
  const session = useEditor((s) => s.session)
  const title = useEditor((s) => s.deck.meta.title)
  const dirty = useEditor((s) => s.dirty)
  const importError = useEditor((s) => s.importError)
  const setImportError = useEditor((s) => s.setImportError)

  useEffect(() => initAutosave(), [])
  useEffect(() => initFileIntegration(), [])

  useEffect(() => {
    document.title = session === 'editor' ? `${title || 'Untitled deck'} — GalaxySlide` : 'GalaxySlide'
  }, [session, title])

  useEffect(() => {
    if (session === 'home') stopFileWatch()
  }, [session])

  useEffect(() => {
    if (!dirty || session !== 'editor') return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty, session])

  /* Open a .glx passed by Windows (file association), a second instance, or drop. */
  useEffect(() => {
    if (!isTauri()) return
    let unlistenDrop: (() => void) | undefined
    let unlistenOpen: (() => void) | undefined
    let cancelled = false

    void (async () => {
      const { invoke } = await import('@tauri-apps/api/core')
      const { listen } = await import('@tauri-apps/api/event')
      const pending = await invoke<string | null>('native_take_pending_file').catch(() => null)
      if (pending) void openPathFromDisk(pending)

      const openListener = await listen<string>('glx-open-file', (event) => {
        if (event.payload) void openPathFromDisk(event.payload)
      })
      if (cancelled) openListener()
      else unlistenOpen = openListener

      const { getCurrentWebview } = await import('@tauri-apps/api/webview')
      const dropListener = await getCurrentWebview().onDragDropEvent(async (event) => {
        if (event.payload.type !== 'drop') return
        const paths = event.payload.paths ?? []
        const glx = paths.find((p) => /\.glx$/i.test(p))
        if (glx) {
          void openPathFromDisk(glx)
          return
        }
        const pptx = paths.find((p) => /\.pptx$/i.test(p))
        if (!pptx) return
        const state = useEditor.getState()
        if (state.dirty && !window.confirm('未保存の変更があります。PPTXを読み込みますか？')) return
        try {
          const [base64, { importPptx }, { stopFileWatch }] = await Promise.all([
            nativeReadBase64(pptx),
            import('./lib/pptxImport'),
            import('./lib/fileActions'),
          ])
          const binary = atob(base64)
          const bytes = new Uint8Array(binary.length)
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
          const result = await importPptx(bytes.buffer, pptx.split(/[\\/]/).pop() ?? 'import.pptx')
          stopFileWatch()
          useEditor.getState().openDeck(result.deck, {
            fileName: (pptx.split(/[\\/]/).pop() ?? 'import').replace(/\.pptx$/i, '.glx'),
            markClean: false,
          })
          useEditor.getState().notify('PPTXを読み込みました', 'success')
        } catch (err) {
          useEditor.getState().notify(`PPTXを読み込めませんでした: ${(err as Error).message}`, 'error')
        }
      })
      if (cancelled) dropListener()
      else unlistenDrop = dropListener
    })()

    return () => {
      cancelled = true
      unlistenDrop?.()
      unlistenOpen?.()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = useEditor.getState()
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      // A conflict decision must be made before any further file operation.
      if (state.externalChange) return
      // The presenter owns the keyboard while it is open.
      if (state.presenting) return

      // These work even while an input is focused.
      if (mod && key === 's') {
        if (state.session !== 'editor') return
        e.preventDefault()
        void saveCurrentDeck(e.shiftKey)
        return
      }
      if (mod && key === 'o') {
        e.preventDefault()
        void openDeckFromDisk()
        return
      }
      if (mod && key === 'k') {
        e.preventDefault()
        if (state.session === 'editor') state.setPaletteOpen(!state.paletteOpen)
        return
      }
      if (
        state.paletteOpen ||
        state.shortcutsOpen ||
        state.exportOpen ||
        state.deckSettingsOpen ||
        state.gitDiffOpen ||
        state.updateOpen ||
        state.externalChange ||
        state.importError
      ) {
        return
      }
      if (state.session !== 'editor') return
      if (isTypingTarget(e.target)) return

      if (e.key === 'F5') {
        e.preventDefault()
        state.startPresentation(e.shiftKey ? 0 : undefined)
        return
      }

      if (mod) {
        switch (key) {
          case 'z':
            e.preventDefault()
            if (e.shiftKey) state.redo()
            else state.undo()
            return
          case 'y':
            e.preventDefault()
            state.redo()
            return
          case 'd':
            e.preventDefault()
            state.duplicateSelection()
            return
          case 'a':
            e.preventDefault()
            state.selectAll()
            return
          case 'c':
            e.preventDefault()
            state.copySelection()
            return
          case 'v':
            e.preventDefault()
            state.paste()
            return
          case '0':
            e.preventDefault()
            state.requestFit()
            return
          case '=':
          case '+':
            e.preventDefault()
            state.setZoom(state.zoom * 1.2)
            return
          case '-':
            e.preventDefault()
            state.setZoom(state.zoom / 1.2)
            return
          default:
            return
        }
      }

      if (e.key === 'Escape') {
        if (state.editingId) state.setEditing(null)
        else if (state.selection.length) state.clearSelection()
        else if (state.tool.type !== 'select')
          state.setTool({ type: 'select', shape: state.tool.shape })
        return
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selection.length) {
          e.preventDefault()
          state.deleteSelection()
        }
        return
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!state.selection.length) return
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        state.nudgeSelection(dx, dy)
        return
      }

      if (key === '[') {
        state.reorderSelection('backward')
        return
      }
      if (key === ']') {
        state.reorderSelection('forward')
        return
      }
      if (key === '?' || (e.shiftKey && key === '/')) {
        e.preventDefault()
        state.setShortcutsOpen(true)
        return
      }
      if (key === 'enter') {
        const slide = state.deck.slides.find((s) => s.id === state.currentSlideId)
        if (state.selection.length === 1) {
          const el = slide?.elements.find((x) => x.id === state.selection[0])
          if (el && (el.type === 'text' || el.type === 'code')) {
            e.preventDefault()
            state.setEditing(el.id)
          }
        }
        return
      }

      switch (key) {
        case 'v':
          state.setTool({ type: 'select', shape: state.tool.shape })
          break
        case 't':
          state.setTool({ type: 'text', shape: state.tool.shape })
          break
        case 'r':
          state.setTool({ type: 'shape', shape: 'rect' })
          break
        case 'o':
          state.setTool({ type: 'shape', shape: 'ellipse' })
          break
        case 'l':
          state.setTool({ type: 'shape', shape: 'line' })
          break
        case 'c':
          state.setTool({ type: 'code', shape: state.tool.shape })
          break
        case 'b':
          state.setTool({ type: 'table', shape: state.tool.shape })
          break
        case 'i':
          void pickAndInsertImage()
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <style>{CODE_TOKEN_CSS}</style>
      <ErrorBoundary>{session === 'home' ? <StartScreen /> : <Editor />}</ErrorBoundary>
      <Presenter />
      <CommandPalette />
      <ExportDialog />
      <DeckSettingsDialog />
      <ShortcutsDialog />
      <ExternalChangeDialog />
      <GitDiffDialog />
      <UpdateDialog />
      <Toast />

      {importError && (
        <Modal
          title="ファイルを読み込めませんでした"
          description=".glx の構文エラー、または未対応のバージョンです。"
          size="sm"
          onClose={() => setImportError(null)}
          footer={
            <button className="btn primary" onClick={() => setImportError(null)}>
              閉じる
            </button>
          }
        >
          <div
            style={{
              display: 'flex',
              gap: 10,
              padding: 12,
              borderRadius: 10,
              background: 'rgba(251,113,133,.08)',
              border: '1px solid rgba(251,113,133,.3)',
              marginBottom: 12,
            }}
          >
            <AlertTriangle size={17} style={{ color: 'var(--danger)', flex: 'none' }} />
            <code style={{ fontSize: 11, lineHeight: 1.7, color: '#fda4af', wordBreak: 'break-word' }}>
              {importError}
            </code>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.8 }}>
            <FileCode2 size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
            .glx は HTML風のテキスト形式です。タグの閉じ忘れや、属性の引用符を確認してください。
            <br />
            <span style={{ color: 'var(--muted-2)' }}>
              形式: <code>&lt;deck&gt;</code> の中に <code>&lt;slide&gt;</code>、その中に{' '}
              <code>&lt;text&gt;</code> や <code>&lt;rect&gt;</code> を書きます。
            </span>
          </div>
        </Modal>
      )}
    </>
  )
}
