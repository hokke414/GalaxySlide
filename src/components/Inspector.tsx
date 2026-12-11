import { Layers, SlidersHorizontal, StickyNote } from 'lucide-react'
import { useEditor } from '../store/editor'
import { ElementProperties } from './ElementProperties'
import { SlideProperties } from './SlideProperties'
import { LayersPanel } from './LayersPanel'
import { NotesPanel } from './NotesPanel'

export function Inspector() {
  const tab = useEditor((s) => s.inspectorTab)
  const setTab = useEditor((s) => s.setInspectorTab)
  const selection = useEditor((s) => s.selection)
  const slide = useEditor((s) => s.deck.slides.find((x) => x.id === s.currentSlideId))
  const selected = selection
    .map((id) => slide?.elements.find((el) => el.id === id))
    .filter((el): el is NonNullable<typeof el> => !!el)

  return (
    <>
      <div className="inspector-tabs">
        <button
          className={`inspector-tab ${tab === 'design' ? 'active' : ''}`}
          onClick={() => setTab('design')}
        >
          <SlidersHorizontal size={12} /> デザイン
        </button>
        <button
          className={`inspector-tab ${tab === 'layers' ? 'active' : ''}`}
          onClick={() => setTab('layers')}
        >
          <Layers size={12} /> レイヤー
        </button>
        <button
          className={`inspector-tab ${tab === 'notes' ? 'active' : ''}`}
          onClick={() => setTab('notes')}
        >
          <StickyNote size={12} /> ノート
        </button>
      </div>
      {tab === 'design' && (
        <div className="inspector-scroll">
          {selected.length ? <ElementProperties elements={selected} /> : <SlideProperties />}
        </div>
      )}
      {tab === 'layers' && <LayersPanel />}
      {tab === 'notes' && <NotesPanel />}
    </>
  )
}
