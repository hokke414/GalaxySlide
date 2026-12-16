import { useEffect, useRef, useState } from 'react'
import {
  publishPresenterMessage,
  subscribePresenterMessages,
  type PresenterNavAction,
  type SpeakerNotesState,
} from '../lib/speakerNotes'

function navFor(key: string): PresenterNavAction | null {
  switch (key) {
    case 'ArrowRight':
    case ' ':
    case 'PageDown':
    case 'Enter':
      return 'next'
    case 'ArrowLeft':
    case 'PageUp':
    case 'Backspace':
      return 'prev'
    case 'Home':
      return 'first'
    case 'End':
      return 'last'
    case 'Escape':
      return 'exit'
    default:
      return null
  }
}

export function SpeakerNotesView() {
  const [state, setState] = useState<SpeakerNotesState | null>(null)
  const connectedRef = useRef(false)

  useEffect(() => {
    let disposed = false
    let unsub: (() => void) | null = null

    void subscribePresenterMessages((message) => {
      if (message.type !== 'state') return
      connectedRef.current = true
      setState(message.state)
    }).then((off) => {
      if (disposed) off()
      else unsub = off
    })

    const ask = () => publishPresenterMessage({ type: 'ready' })
    ask()
    const retry = window.setInterval(() => {
      if (!connectedRef.current) ask()
    }, 800)

    const onKey = (e: KeyboardEvent) => {
      const key = e.key
      const lower = key.toLowerCase()
      if (lower === 'n') {
        e.preventDefault()
        publishPresenterMessage({ type: 'nav', action: 'toggle-notes' })
        return
      }
      if (lower === 'f') {
        e.preventDefault()
        publishPresenterMessage({ type: 'nav', action: 'fullscreen' })
        return
      }
      const action = navFor(key)
      if (!action) return
      e.preventDefault()
      publishPresenterMessage({ type: 'nav', action })
    }
    window.addEventListener('keydown', onKey)

    return () => {
      disposed = true
      unsub?.()
      window.clearInterval(retry)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const notes = state?.notes.trim() ?? ''

  return (
    <div className="speaker-notes">
      {state ? (
        <>
          <section className="sn-section">
            <div className="sn-label">
              <span>現在のスライド</span>
              <span className="sn-step">
                {state.index + 1} / {state.total}
              </span>
            </div>
            <h1 className="sn-slide-name">{state.slideName}</h1>
            <div className={`sn-notes ${notes ? '' : 'is-empty'}`}>
              {notes || 'このスライドにはノートがありません。'}
            </div>
          </section>

          <section className="sn-next">
            <div className="sn-label">次のスライド</div>
            {state.nextName ? (
              <>
                <div className="sn-next-name">{state.nextName}</div>
                {state.nextNotes.trim() && (
                  <div className="sn-next-notes">{state.nextNotes.trim()}</div>
                )}
              </>
            ) : (
              <div className="sn-next-name sn-empty">最後のスライドです</div>
            )}
          </section>
        </>
      ) : (
        <div className="speaker-notes-waiting">発表画面と接続しています…</div>
      )}

      <footer className="speaker-notes-foot">
        <span>← → / Space 移動</span>
        <span>N 閉じる</span>
        <span>F 全画面</span>
        <span>Esc 終了</span>
      </footer>
    </div>
  )
}
