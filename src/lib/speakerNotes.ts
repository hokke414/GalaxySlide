import { isTauri } from './native'

export interface SpeakerNotesState {
  title: string
  index: number
  total: number
  slideName: string
  notes: string
  nextName: string
  nextNotes: string
}

export type PresenterNavAction = 'next' | 'prev' | 'first' | 'last' | 'exit' | 'toggle-notes' | 'fullscreen'

export type PresenterMessage =
  | { type: 'state'; state: SpeakerNotesState }
  | { type: 'ready' }
  | { type: 'nav'; action: PresenterNavAction }

const EVENT_NAME = 'glx-presenter'
const CHANNEL_NAME = 'galaxyslide-presenter'

let channel: BroadcastChannel | null = null

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!channel) channel = new BroadcastChannel(CHANNEL_NAME)
  return channel
}

/**
 * Listen for messages between the presentation window and the speaker notes
 * popup. Tauri windows use the app event bus; browser tabs use BroadcastChannel.
 */
export async function subscribePresenterMessages(
  handler: (message: PresenterMessage) => void,
): Promise<() => void> {
  if (isTauri()) {
    const { listen } = await import('@tauri-apps/api/event')
    return await listen<PresenterMessage>(EVENT_NAME, (event) => handler(event.payload))
  }
  const ch = getChannel()
  if (!ch) return () => undefined
  const onMessage = (event: MessageEvent) => handler(event.data as PresenterMessage)
  ch.addEventListener('message', onMessage)
  return () => ch.removeEventListener('message', onMessage)
}

export function publishPresenterMessage(message: PresenterMessage): void {
  if (isTauri()) {
    void import('@tauri-apps/api/event')
      .then(({ emit }) => emit(EVENT_NAME, message))
      .catch(() => undefined)
    return
  }
  getChannel()?.postMessage(message)
}
