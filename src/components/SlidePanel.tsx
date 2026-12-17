import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Copy,
  Layers,
  LayoutTemplate,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { SlideThumb } from './SlideThumb'
import { TEMPLATES } from '../model/templates'

export function SlidePanel() {
  const deck = useEditor((s) => s.deck)
  const currentSlideId = useEditor((s) => s.currentSlideId)
  const setCurrentSlide = useEditor((s) => s.setCurrentSlide)
  const addSlide = useEditor((s) => s.addSlide)
  const duplicateSlide = useEditor((s) => s.duplicateSlide)
  const deleteSlide = useEditor((s) => s.deleteSlide)
  const moveSlide = useEditor((s) => s.moveSlide)
  const setView = useEditor((s) => s.setView)
  const showSlideNames = useEditor((s) => s.showSlideNames)

  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const templatesMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!templatesOpen) return
    const close = (e: PointerEvent) => {
      if (templatesMenuRef.current && !templatesMenuRef.current.contains(e.target as Node)) {
        setTemplatesOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTemplatesOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [templatesOpen])

  return (
    <>
      <div className="panel-head">
        <div className="panel-title">
          <Layers size={12} /> スライド
          <span style={{ color: 'var(--muted-2)', letterSpacing: 0 }}>{deck.slides.length}</span>
        </div>
        <div className="row" style={{ gap: 2 }}>
          <button
            className="icon-btn sm"
            title="グリッド表示"
            onClick={() => setView('grid')}
          >
            <LayoutTemplate size={13} />
          </button>
          <button className="icon-btn sm" title="スライドを追加" onClick={() => addSlide()}>
            <Plus size={14} />
          </button>
        </div>
      </div>
      <div className="panel-body flush" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="slide-list" style={{ flex: 1 }}>
          {deck.slides.map((slide, index) => {
            const active = slide.id === currentSlideId
            return (
              <div
                key={slide.id}
                className={`slide-item ${active ? 'active' : ''}`}
                role="button"
                tabIndex={0}
                draggable
                onDragStart={(e) => {
                  setDragIndex(index)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', slide.id)
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragIndex !== null && dragIndex !== index) moveSlide(dragIndex, index)
                  setDragIndex(null)
                }}
                onDragEnd={() => setDragIndex(null)}
                onClick={() => setCurrentSlide(slide.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setCurrentSlide(slide.id)
                  }
                }}
                style={{ opacity: dragIndex === index ? 0.45 : 1 }}
              >
                <span className="slide-index">{String(index + 1).padStart(2, '0')}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <SlideThumb deck={deck} slide={slide} />
                  <div className={`slide-meta ${showSlideNames ? '' : 'names-hidden'}`}>
                    {slide.notes?.trim() ? (
                      <StickyNote
                        size={10}
                        style={{ color: 'var(--accent-2)', flex: 'none' }}
                        aria-label="ノートあり"
                      />
                    ) : null}
                    {showSlideNames ? (
                      <span className="slide-name">{slide.name || `スライド ${index + 1}`}</span>
                    ) : null}
                    <div className="slide-actions">
                      <button
                        className="icon-btn sm"
                        title="複製"
                        onClick={(e) => {
                          e.stopPropagation()
                          duplicateSlide(slide.id)
                        }}
                      >
                        <Copy size={11} />
                      </button>
                      <button
                        className="icon-btn sm"
                        title="削除"
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteSlide(slide.id)
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {templatesOpen && (
          <div
            ref={templatesMenuRef}
            style={{
              borderTop: '1px solid var(--line-soft)',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              background: 'var(--panel-2)',
              maxHeight: 260,
              overflow: 'auto',
            }}
          >
            <div
              style={{
                fontSize: 9.5,
                letterSpacing: '.1em',
                textTransform: 'uppercase',
                color: 'var(--muted-2)',
                padding: '2px 4px 6px',
              }}
            >
              テンプレートを挿入
            </div>
            {TEMPLATES.map((template) => (
              <button
                key={template.id}
                className="palette-item"
                style={{ padding: '6px 8px' }}
                onClick={() => {
                  addSlide(template.id)
                  setTemplatesOpen(false)
                }}
              >
                <span className="pi-label" style={{ fontSize: 11.5 }}>
                  {template.label}
                </span>
                <span className="pi-hint">{template.hint}</span>
              </button>
            ))}
          </div>
        )}

        <div className="add-slide-row">
          <button className="btn" onClick={() => addSlide()} title="空のスライドを追加">
            <Plus size={13} /> スライドを追加
          </button>
          <button
            className={`btn ${templatesOpen ? 'primary' : ''}`}
            style={{ flex: 'none', width: 32, padding: 0 }}
            onClick={() => setTemplatesOpen((v) => !v)}
            onPointerDown={(e) => e.stopPropagation()}
            title="テンプレートから追加"
          >
            <ChevronDown size={14} style={{ transform: templatesOpen ? 'rotate(180deg)' : undefined }} />
          </button>
        </div>
      </div>
    </>
  )
}
