import { isTauri } from './native'

export interface SpeakerNotesWindow {
  close: () => void
  onClosed: (callback: () => void) => () => void
}

const NOTES_WIDTH = 520
const NOTES_HEIGHT = 700

async function openBrowserNotesWindow(): Promise<SpeakerNotesWindow | null> {
  const w = NOTES_WIDTH
  const h = NOTES_HEIGHT
  const left = Math.round(window.screenX + Math.max(0, (window.outerWidth - w) / 2))
  const top = Math.round(window.screenY + Math.max(0, (window.outerHeight - h) / 2))
  const popup = window.open(
    'notes.html',
    'galaxyslide-notes',
    `popup=yes,width=${w},height=${h},left=${left},top=${top}`,
  )
  if (!popup) return null
  popup.focus()
  return {
    close: () => {
      try {
        popup.close()
      } catch {
        /* already closed */
      }
    },
    onClosed: (callback) => {
      const timer = window.setInterval(() => {
        if (!popup.closed) return
        window.clearInterval(timer)
        callback()
      }, 500)
      return () => window.clearInterval(timer)
    },
  }
}

async function waitForNotesWindowClosed(
  WebviewWindow: typeof import('@tauri-apps/api/webviewWindow').WebviewWindow,
): Promise<void> {
  const existing = await WebviewWindow.getByLabel('notes').catch(() => null)
  if (!existing) return
  await new Promise<void>((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(finish, 1500)
    // Poll because the destroyed event can race with window creation on some
    // platforms; also listen for it so we resolve immediately when it arrives.
    const poll = () => {
      if (settled) return
      void WebviewWindow.getByLabel('notes')
        .then((win) => {
          if (!win) finish()
          else if (!settled) window.setTimeout(poll, 40)
        })
        .catch(finish)
    }
    try {
      existing.once('tauri://destroyed', finish)
    } catch {
      /* polling still covers this */
    }
    void existing
      .close()
      .catch(() => undefined)
      .then(() => window.setTimeout(poll, 20))
  })
}

async function openNativeNotesWindow(): Promise<SpeakerNotesWindow | null> {
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
  const { availableMonitors, currentMonitor, primaryMonitor } = await import(
    '@tauri-apps/api/window'
  )

  // A rapid N toggle may still be tearing down the previous window. Close it
  // and wait until the label is free before creating the next one.
  await waitForNotesWindowClosed(WebviewWindow)

  // Put the notes on a monitor other than the one showing the presentation so
  // they do not cover it. Otherwise let the window manager center it.
  let target: { x: number; y: number } | null = null
  try {
    const monitors = await availableMonitors()
    let host = await currentMonitor().catch(() => null)
    if (!host) host = await primaryMonitor()
    const secondary = monitors.find(
      (m) =>
        !host ||
        m.position.x !== host.position.x ||
        m.position.y !== host.position.y,
    )
    if (secondary) {
      const pos = secondary.position.toLogical(secondary.scaleFactor)
      const size = secondary.size.toLogical(secondary.scaleFactor)
      target = {
        x: Math.round(pos.x + (size.width - NOTES_WIDTH) / 2),
        y: Math.round(pos.y + (size.height - NOTES_HEIGHT) / 2),
      }
    }
  } catch {
    /* fall back to the default monitor */
  }

  const win = new WebviewWindow('notes', {
    url: '/notes.html',
    title: 'スピーカーノート — GalaxySlide',
    width: NOTES_WIDTH,
    height: NOTES_HEIGHT,
    minWidth: 360,
    minHeight: 320,
    resizable: true,
    ...(target ? { x: target.x, y: target.y, focus: false } : { center: true, focus: true }),
  })

  const created = await new Promise<boolean>((resolve) => {
    let settled = false
    const finish = (value: boolean) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    win.once('tauri://created', () => finish(true))
    win.once('tauri://error', () => finish(false))
    window.setTimeout(() => finish(true), 5000)
  })
  if (!created) return null

  let disposed = false
  let unlistenDestroyed: (() => void) | null = null
  const stopListening = () => {
    if (disposed) return
    disposed = true
    unlistenDestroyed?.()
    unlistenDestroyed = null
  }

  return {
    close: () => {
      stopListening()
      void win.close().catch(() => undefined)
    },
    onClosed: (callback) => {
      let active = true
      void import('@tauri-apps/api/event')
        .then(async ({ listen, TauriEvent }) => {
          if (disposed || !active) return
          const unlisten = await listen<unknown>(TauriEvent.WINDOW_DESTROYED, (event) => {
            const payload = event.payload
            const label =
              typeof payload === 'string'
                ? payload
                : (payload as { label?: string } | null)?.label
            if (label !== 'notes' && payload !== 'notes') return
            if (!disposed && active) {
              active = false
              stopListening()
              callback()
            }
          })
          if (disposed || !active) unlisten()
          else unlistenDestroyed = unlisten
        })
        .catch(() => undefined)
      return () => {
        active = false
        stopListening()
      }
    },
  }
}

/**
 * Open the speaker notes popup. Must be called from a user gesture in browsers
 * so that the popup is not blocked.
 */
export function openSpeakerNotesWindow(): Promise<SpeakerNotesWindow | null> {
  if (!isTauri()) return openBrowserNotesWindow()
  return openNativeNotesWindow().catch(() => null)
}

export async function isWindowFullscreen(): Promise<boolean> {
  if (isTauri()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      return await getCurrentWindow().isFullscreen()
    } catch {
      /* fall back to the DOM API */
    }
  }
  return !!document.fullscreenElement
}

export async function setWindowFullscreen(on: boolean): Promise<boolean> {
  if (isTauri()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      await win.setFullscreen(on)
      return await win.isFullscreen().catch(() => on)
    } catch {
      /* fall back to the DOM API */
    }
  }
  try {
    if (on) {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
      }
    } else if (document.fullscreenElement) {
      await document.exitFullscreen()
    }
  } catch {
    /* fullscreen not available or rejected */
  }
  return !!document.fullscreenElement
}

export async function subscribeFullscreenChange(
  callback: (fullscreen: boolean) => void,
): Promise<() => void> {
  const onDomChange = () => callback(!!document.fullscreenElement)
  document.addEventListener('fullscreenchange', onDomChange)
  let unlistenResize: (() => void) | null = null
  if (isTauri()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      unlistenResize = await win.onResized(() => {
        void win
          .isFullscreen()
          .then(callback)
          .catch(() => undefined)
      })
    } catch {
      /* DOM listener still works */
    }
  }
  return () => {
    document.removeEventListener('fullscreenchange', onDomChange)
    unlistenResize?.()
  }
}
