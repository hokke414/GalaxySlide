import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../store/editor'
import { SlideView } from '../render/SlideView'
import {
  publishPresenterMessage,
  subscribePresenterMessages,
  type SpeakerNotesState,
} from '../lib/speakerNotes'
import {
  openSpeakerNotesWindow,
  setWindowFullscreen,
  subscribeFullscreenChange,
  type SpeakerNotesWindow,
} from '../lib/presenterWindow'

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

  const notesWindowRef = useRef<SpeakerNotesWindow | null>(null)
  const notesUnsubRef = useRef<(() => void) | null>(null)
  const notesOpenRef = useRef(false)

  const slide = deck.slides[index]
  const notesState = useMemo<SpeakerNotesState | null>(() => {
    if (!slide) return null
    const nextSlide = deck.slides[index + 1]
    return {
      title: deck.meta.title,
      index,
      total: deck.slides.length,
      slideName: slide.name || `スライド ${index + 1}`,
      notes: slide.notes ?? '',
      nextName: nextSlide ? nextSlide.name || `スライド ${index + 2}` : '',
      nextNotes: nextSlide?.notes ?? '',
    }
  }, [deck, index, slide])
  const notesStateRef = useRef(notesState)
  notesStateRef.current = notesState

  const syncNotesOpen = useCallback((open: boolean) => {
    notesOpenRef.current = open
    setNotesOpen(open)
  }, [])

  const closeNotes = useCallback(() => {
    notesUnsubRef.current?.()
    notesUnsubRef.current = null
    const win = notesWindowRef.current
    notesWindowRef.current = null
    win?.close()
    if (notesOpenRef.current) syncNotesOpen(false)
  }, [syncNotesOpen])

  const openNotes = useCallback(() => {
    if (notesOpenRef.current) return
    syncNotesOpen(true)
    void openSpeakerNotesWindow().then((win) => {
      if (!win) {
        if (notesOpenRef.current) syncNotesOpen(false)
        useEditor.getState().notify('スピーカーノートのウィンドウを開けませんでした', 'error')
        return
      }
      if (!notesOpenRef.current) {
        win.close()
        return
      }
      notesWindowRef.current = win
      notesUnsubRef.current = win.onClosed(() => {
        notesUnsubRef.current = null
        notesWindowRef.current = null
        syncNotesOpen(false)
      })
      if (notesStateRef.current) {
        publishPresenterMessage({ type: 'state', state: notesStateRef.current })
      }
    })
  }, [syncNotesOpen])

  const toggleNotes = useCallback(() => {
    if (notesOpenRef.current) closeNotes()
    else openNotes()
  }, [closeNotes, openNotes])
  const toggleNotesRef = useRef(toggleNotes)
  toggleNotesRef.current = toggleNotes

  const wake = useCallback(() => {
    setShowUI(true)
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setShowUI(false), 2800)
  }, [])

  const exitPresentation = useCallback(() => {
    closeNotes()
    void setWindowFullscreen(false)
    stop()
  }, [closeNotes, stop])
  const exitPresentationRef = useRef(exitPresentation)
  exitPresentationRef.current = exitPresentation

  const toggleFullscreen = useCallback(async () => {
    const actual = await setWindowFullscreen(!fullscreen)
    setFullscreen(actual)
  }, [fullscreen])
  const toggleFullscreenRef = useRef(toggleFullscreen)
  toggleFullscreenRef.current = toggleFullscreen

  useEffect(() => {
    if (!presenting) return
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [presenting])

  // Enter full screen when presentation starts; restore the window on exit.
  useEffect(() => {
    if (!presenting) return
    let cancelled = false
    let unlisten: (() => void) | null = null
    void setWindowFullscreen(true).then((value) => {
      if (!cancelled) setFullscreen(value)
    })
    void subscribeFullscreenChange((value) => {
      if (!cancelled) setFullscreen(value)
    }).then((off) => {
      if (cancelled) off()
      else unlisten = off
    })
    return () => {
      cancelled = true
      unlisten?.()
      void setWindowFullscreen(false)
      setFullscreen(false)
    }
  }, [presenting])

  // Close the notes popup when the presentation ends or the component unmounts.
  useEffect(() => {
    if (!presenting) {
      closeNotes()
      return
    }
    return () => {
      closeNotes()
    }
  }, [presenting, closeNotes])

  // Handle messages coming back from the speaker notes popup.
  useEffect(() => {
    if (!presenting) return
    let cancelled = false
    let unsub: (() => void) | null = null
    void subscribePresenterMessages((message) => {
      if (message.type === 'ready') {
        if (notesStateRef.current) {
          publishPresenterMessage({ type: 'state', state: notesStateRef.current })
        }
        return
      }
      if (message.type !== 'nav') return
      const state = useEditor.getState()
      switch (message.action) {
        case 'next':
          state.setPresentIndex(state.presentIndex + 1)
          break
        case 'prev':
          state.setPresentIndex(state.presentIndex - 1)
          break
        case 'first':
          state.setPresentIndex(0)
          break
        case 'last':
          state.setPresentIndex(state.deck.slides.length - 1)
          break
        case 'exit':
          exitPresentationRef.current()
          break
        case 'toggle-notes':
          toggleNotesRef.current()
          break
        case 'fullscreen':
          void toggleFullscreenRef.current()
          break
      }
    }).then((off) => {
      if (cancelled) off()
      else unsub = off
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [presenting])

  // Keep the notes popup in sync with slide changes.
  useEffect(() => {
    if (!presenting || !notesOpen || !notesState) return
    publishPresenterMessage({ type: 'state', state: notesState })
  }, [presenting, notesOpen, notesState])

  useEffect(() => {
    if (!presenting) return
    const onKey = (e: KeyboardEvent) => {
      const key = e.key
      if (key === 'ArrowRight' || key === ' ' || key === 'PageDown' || key === 'Enter') {
        e.preventDefault()
        const state = useEditor.getState()
        state.setPresentIndex(state.presentIndex + 1)
        wake()
      } else if (key === 'ArrowLeft' || key === 'PageUp' || key === 'Backspace') {
        e.preventDefault()
        const state = useEditor.getState()
        state.setPresentIndex(state.presentIndex - 1)
        wake()
      } else if (key === 'Home') {
        e.preventDefault()
        useEditor.getState().setPresentIndex(0)
        wake()
      } else if (key === 'End') {
        e.preventDefault()
        const state = useEditor.getState()
        state.setPresentIndex(state.deck.slides.length - 1)
        wake()
      } else if (key === 'Escape') {
        e.preventDefault()
        exitPresentationRef.current()
      } else if (key.toLowerCase() === 'n') {
        e.preventDefault()
        toggleNotesRef.current()
      } else if (key.toLowerCase() === 'f') {
        e.preventDefault()
        void toggleFullscreenRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [presenting, wake])

  useEffect(() => {
    if (!presenting) return
    wake()
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
    }
  }, [presenting, wake])

  if (!presenting || !slide) return null

  const scale = Math.min(
    (size.w - 56) / deck.size.width,
    (size.h - 56) / deck.size.height,
  )

  const next = () => setIndex(index + 1)
  const prev = () => setIndex(index - 1)

  return (
    <div
      className={`presenter ${showUI ? 'show-ui' : ''}`}
      onPointerMove={wake}
      onClick={(e) => {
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

      <div className="presenter-progress" style={{ width: `${((index + 1) / deck.slides.length) * 100}%` }} />
    </div>
  )
}
