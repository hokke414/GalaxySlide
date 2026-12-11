import { useEffect, useMemo } from 'react'
import {
  ArrowLeft,
  Copy,
  LayoutGrid,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { SlideThumb } from './SlideThumb'

export function SlideOverview() {
  const deck = useEditor((s) => s.deck)
  const currentSlideId = useEditor((s) => s.currentSlideId)
  const setCurrentSlide = useEditor((s) => s.setCurrentSlide)
  const setView = useEditor((s) => s.setView)
  const addSlide = useEditor((s) => s.addSlide)
  const duplicateSlide = useEditor((s) => s.duplicateSlide)
  const deleteSlide = useEditor((s) => s.deleteSlide)

  const currentIndex = useMemo(
    () => deck.slides.findIndex((s) => s.id === currentSlideId),
    [deck.slides, currentSlideId],
  )

  const open = (id: string) => {
    setCurrentSlide(id)
    setView('canvas')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView('canvas')
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        const next = deck.slides[Math.min(deck.slides.length - 1, currentIndex + 1)]
        if (next) setCurrentSlide(next.id)
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const prev = deck.slides[Math.max(0, currentIndex - 1)]
        if (prev) setCurrentSlide(prev.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [currentIndex, deck.slides, setCurrentSlide, setView])

  return (
    <div className="canvas-area" style={{ overflow: 'auto' }}>
      <div className="canvas-toolbar" style={{ position: 'sticky', top: 14, marginBottom: 4 }}>
        <div className="panel-title" style={{ padding: '0 10px' }}>
          <LayoutGrid size={13} /> スライド一覧
        </div>
        <div className="toolbar-sep" />
        <button className="tool-btn" title="エディタに戻る (Esc)" onClick={() => setView('canvas')}>
          <ArrowLeft size={16} />
        </button>
        <div className="toolbar-sep" />
        <button className="tool-btn" title="スライドを追加" onClick={() => addSlide()}>
          <Plus size={16} />
        </button>
      </div>
      <div
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          padding: '26px 30px 80px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 20,
        }}
      >
        {deck.slides.map((slide, i) => (
          <div key={slide.id} style={{ position: 'relative' }}>
            <button
              onClick={() => open(slide.id)}
              style={{
                display: 'block',
                width: '100%',
                border: 'none',
                background: 'none',
                padding: 0,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  position: 'relative',
                  borderRadius: 10,
                  overflow: 'hidden',
                  boxShadow:
                    slide.id === currentSlideId
                      ? '0 0 0 2px var(--accent), 0 18px 40px rgba(0,0,0,.5)'
                      : '0 0 0 1px rgba(255,255,255,.09), 0 14px 34px rgba(0,0,0,.4)',
                  transition: '0.15s',
                }}
              >
                <SlideThumb deck={deck} slide={slide} />
                <span
                  style={{
                    position: 'absolute',
                    left: 8,
                    bottom: 8,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: 'rgba(8,9,15,.78)',
                    color: '#dfe3f2',
                    fontSize: 10,
                    fontFamily: 'monospace',
                    border: '1px solid rgba(255,255,255,.12)',
                  }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <div
                style={{
                  marginTop: 7,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'var(--muted)',
                  fontSize: 11,
                }}
              >
                <span
                  style={{
                    flex: 1,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {slide.name || `スライド ${i + 1}`}
                </span>
              </div>
            </button>
            <div style={{ position: 'absolute', top: 7, right: 7, display: 'flex', gap: 3 }}>
              <button
                className="icon-btn sm"
                title="複製"
                style={{ background: 'rgba(8,9,15,.75)' }}
                onClick={(e) => {
                  e.stopPropagation()
                  duplicateSlide(slide.id)
                }}
              >
                <Copy size={12} />
              </button>
              <button
                className="icon-btn sm"
                title="削除"
                style={{ background: 'rgba(8,9,15,.75)' }}
                onClick={(e) => {
                  e.stopPropagation()
                  deleteSlide(slide.id)
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        ))}

        <button
          onClick={() => addSlide()}
          style={{
            minHeight: 150,
            borderRadius: 10,
            border: '1px dashed var(--line)',
            background: 'rgba(255,255,255,.02)',
            color: 'var(--muted)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            cursor: 'pointer',
          }}
        >
          <Plus size={22} />
          <span style={{ fontSize: 11.5 }}>スライドを追加</span>
        </button>
      </div>
    </div>
  )
}
