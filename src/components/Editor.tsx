import { ChevronRight, Palette } from 'lucide-react'
import { TopBar } from './TopBar'
import { SlidePanel } from './SlidePanel'
import { Canvas } from './Canvas'
import { SlideOverview } from './SlideOverview'
import { Inspector } from './Inspector'
import { StatusBar } from './StatusBar'
import { useEditor } from '../store/editor'

function DeckSettingsEntry() {
  const title = useEditor((s) => s.deck.meta.title)
  const setDeckSettingsOpen = useEditor((s) => s.setDeckSettingsOpen)

  return (
    <button
      className="deck-settings-entry"
      onClick={() => setDeckSettingsOpen(true)}
      title="全体のスライド設定を開く"
    >
      <span className="deck-settings-entry-icon">
        <Palette size={14} />
      </span>
      <span className="deck-settings-entry-text">
        <span className="deck-settings-entry-title">全体のスライド設定</span>
        <span className="deck-settings-entry-sub">
          {title || 'Untitled deck'} · テーマ / フォント
        </span>
      </span>
      <ChevronRight size={14} className="deck-settings-entry-chevron" />
    </button>
  )
}

export function Editor() {
  const leftOpen = useEditor((s) => s.leftOpen)
  const rightOpen = useEditor((s) => s.rightOpen)
  const view = useEditor((s) => s.view)

  return (
    <div className="app">
      <TopBar />
      <div className="workspace">
        {leftOpen && (
          <aside className="panel left-panel">
            <DeckSettingsEntry />
            <SlidePanel />
          </aside>
        )}
        {view === 'canvas' ? <Canvas /> : <SlideOverview />}
        {rightOpen && (
          <aside className="panel right-panel">
            <Inspector />
          </aside>
        )}
      </div>
      <StatusBar />
    </div>
  )
}
