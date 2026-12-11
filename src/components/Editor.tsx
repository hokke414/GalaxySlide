import { TopBar } from './TopBar'
import { SlidePanel } from './SlidePanel'
import { Canvas } from './Canvas'
import { SlideOverview } from './SlideOverview'
import { Inspector } from './Inspector'
import { StatusBar } from './StatusBar'
import { useEditor } from '../store/editor'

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
