import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  StickyNote,
  X,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { SlideView } from '../render/SlideView'

export function Presenter() {
  const deck = useEditor((s) => s.deck)
  const presenting = useEditor((s) => s.presenting)
  const index = useEditor((s) => s.presentIndex)
  const setIndex = useEditor((s) => s.setPresentIndex)
  const stop = useEditor((s) => s.stopPresentation)

  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [showUI, setShowUI] = useState(true)
  const [notesOpen, setNotesOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const slide = deck.slides[index]

  useEffect(() => {
    if (!presenting) return
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [presenting])

  useEffect(() => {
    if (!presenting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown' || e.key === 'Enter') {
        e.preventDefault()
        useEditor.getState().setPresentIndex(useEditor.getState().presentIndex + 1)
        wake()
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
        e.preventDefault()
        useEditor.getState().setPresentIndex(useEditor.getState().presentIndex - 1)
        wake()
      } else if (e.key === 'Home') {
        e.preventDefault()
        useEditor.getState().setPresentIndex(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        useEditor.getState().setPresentIndex(deck.slides.length - 1)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        if (document.fullscreenElement) void document.exitFullscreen()
        stop()
      } else if (e.key.toLowerCase() === 'n') {
        setNotesOpen((v) => !v)
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting, deck.slides.length, stop])

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    onFs()
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  useEffect(() => {
    if (!presenting) return
    wake()
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting])

  const wake = () => {
    setShowUI(true)
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setShowUI(false), 2800)
  }

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      /* fullscreen not available */
    }
  }

  if (!presenting || !slide) return null

  const scale = Math.min(
    (size.w - 56) / deck.size.width,
    (size.h - 56) / deck.size.height,
  )

  const next = () => setIndex(index + 1)
  const prev = () => setIndex(index - 1)
  const exitPresentation = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    stop()
  }

  return (
    <div
      className={`presenter ${showUI ? 'show-ui' : ''}`}
      onPointerMove={wake}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, .presenter-hud, .presenter-notes, .presenter-top')) return
        if (e.clientX > window.innerWidth * 0.55) next()
        else if (e.clientX < window.innerWidth * 0.45) prev()
      }}
    >
      <div
        className="presenter-slide"
        style={{
          width: deck.size.width * scale,
          height: deck.size.height * scale,
          borderRadius: Math.max(2, 10 * scale),
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: deck.size.width,
            height: deck.size.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          <SlideView deck={deck} slide={slide} />
        </div>
      </div>

      <div className="presenter-top">
        <span>{deck.meta.title}</span>
        <span>
          {index + 1} / {deck.slides.length} · {slide.name ?? ''}
        </span>
      </div>

      {notesOpen && (
        <div className="presenter-notes" onClick={(e) => e.stopPropagation()}>
          <h4>Speaker notes</h4>
          {slide.notes?.trim() || 'このスライドにはノートがありません。'}
        </div>
      )}

      <div className="presenter-progress" style={{ width: `${((index + 1) / deck.slides.length) * 100}%` }} />

      <div className="presenter-hud" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn" onClick={prev} disabled={index === 0} title="前へ (←)">
          <ChevronLeft size={17} />
        </button>
        <span className="count">
          {index + 1} / {deck.slides.length}
        </span>
        <button className="icon-btn" onClick={next} disabled={index >= deck.slides.length - 1} title="次へ (→)">
          <ChevronRight size={17} />
        </button>
        <div className="toolbar-sep" />
        <button
          className={`icon-btn ${notesOpen ? 'active' : ''}`}
          onClick={() => setNotesOpen((v) => !v)}
          title="ノート (N)"
        >
          <StickyNote size={15} />
        </button>
        <button className="icon-btn" onClick={() => void toggleFullscreen()} title="全画面 (F)">
          {fullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
        </button>
        <button className="icon-btn" onClick={exitPresentation} title="終了 (Esc)">
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
