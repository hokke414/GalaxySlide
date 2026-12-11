import { useEditor } from '../store/editor'
import { parseGlx, serializeGlx } from '../model/glx'
import { pickAndReadFile, suggestedFileName, saveDeckToFile } from './persistence'
import {
  basename,
  isTauri,
  nativeOpenGlx,
  nativeReadText,
  nativeSaveGlx,
  stopWatching,
  watchFile,
} from './native'

const isAbort = (err: unknown) => (err as DOMException)?.name === 'AbortError'

let watchedPath: string | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let initialized = false

export async function saveCurrentDeck(forcePicker = false): Promise<void> {
  const store = useEditor.getState()
  if (!store.deck) return
  try {
    if (isTauri()) {
      const text = serializeGlx(store.deck)
      const result = await nativeSaveGlx(
        forcePicker ? null : store.filePath,
        text,
        suggestedFileName(store.fileName, store.deck.meta.title),
      )
      if (!result) return
      store.setFilePath(result.path)
      store.setFileName(result.fileName)
      store.setFileHandle(null)
      store.markSaved(undefined, text)
      await startWatching(result.path)
      store.notify(`${result.fileName} を保存しました`, 'success')
      return
    }

    const result = await saveDeckToFile(store.deck, {
      handle: forcePicker ? null : store.fileHandle,
      fileName: store.fileName,
      forcePicker,
    })
    store.setFileHandle(result.handle)
    store.setFileName(result.fileName)
    store.setFilePath(null)
    store.markSaved(result.savedAt, serializeGlx(store.deck))
    store.notify(
      result.downloaded ? `${result.fileName} をダウンロードしました` : `${result.fileName} を保存しました`,
      'success',
    )
  } catch (err) {
    if (isAbort(err)) return
    store.notify(`保存に失敗しました: ${(err as Error).message}`, 'error')
  }
}

export async function openDeckFromDisk(): Promise<void> {
  const store = useEditor.getState()
  if (store.dirty && store.session === 'editor') {
    const ok = window.confirm('保存していない変更があります。破棄して別のファイルを開きますか？')
    if (!ok) return
  }
  try {
    if (isTauri()) {
      const file = await nativeOpenGlx()
      if (!file) return
      const ok = useEditor.getState().importDeckText(file.text, {
        fileName: file.name,
        filePath: file.path,
      })
      if (ok) {
        await startWatching(file.path)
        useEditor.getState().notify(`${file.name} を開きました`, 'success')
      }
      return
    }

    const file = await pickAndReadFile()
    if (!file) return
    const ok = useEditor.getState().importDeckText(file.text, {
      fileName: file.name,
      fileHandle: file.handle,
    })
    if (ok) useEditor.getState().notify(`${file.name} を開きました`, 'success')
  } catch (err) {
    if (isAbort(err)) return
    useEditor.getState().notify(`ファイルを開けませんでした: ${(err as Error).message}`, 'error')
  }
}

async function startWatching(path: string): Promise<void> {
  if (!isTauri()) return
  if (watchedPath === path) return
  watchedPath = path
  try {
    await watchFile(path, () => {
      void handleExternalChange(path)
    })
  } catch (err) {
    watchedPath = null
    useEditor
      .getState()
      .notify(`ファイル監視を開始できません: ${(err as Error).message}`, 'error')
  }
}

export function stopFileWatch(): void {
  watchedPath = null
  stopWatching()
}

function applyExternalText(path: string, text: string): void {
  const state = useEditor.getState()
  if (state.session !== 'editor' || state.filePath !== path) return
  if (text === state.diskText) return
  if (text === serializeGlx(state.deck)) {
    state.setDiskText(text)
    return
  }

  const parsed = parseGlx(text)
  if (!parsed.ok) {
    state.notify(
      `外部の変更を読み込めません: ${parsed.errors[0]?.path ?? ''} ${parsed.errors[0]?.message ?? ''}`,
      'error',
    )
    return
  }

  if (state.presenting) {
    state.setExternalChange({
      deck: parsed.deck,
      text,
      fileName: basename(path),
      path,
    })
    return
  }

  if (!state.dirty) {
    state.reloadFromDisk(parsed.deck, {
      fileName: basename(path),
      filePath: path,
      diskText: text,
    })
    state.notify('外部の変更を自動で反映しました', 'success')
  } else {
    state.setExternalChange({
      deck: parsed.deck,
      text,
      fileName: basename(path),
      path,
    })
  }
}

export async function openPathFromDisk(path: string): Promise<void> {
  const state = useEditor.getState()
  if (state.dirty && state.session === 'editor') {
    const ok = window.confirm('未保存の変更があります。このファイルを開きますか？')
    if (!ok) return
  }
  try {
    const text = await nativeReadText(path)
    const ok = useEditor.getState().importDeckText(text, {
      fileName: basename(path),
      filePath: path,
    })
    if (!ok) return
    await startWatching(path)
    useEditor.getState().notify(`${basename(path)} を開きました`, 'success')
  } catch (err) {
    useEditor.getState().notify(`ファイルを開けませんでした: ${(err as Error).message}`, 'error')
  }
}

export async function handleExternalChange(path: string): Promise<void> {
  const state = useEditor.getState()
  if (!isTauri() || state.filePath !== path || state.session !== 'editor') return
  // Don't fight the user while they are in a modal decision.
  if (state.externalChange) return
  try {
    const text = await nativeReadText(path)
    applyExternalText(path, text)
  } catch {
    // File may be temporarily missing during an atomic save; the watcher/poll
    // will retry shortly.
  }
}

export async function checkCurrentFile(): Promise<void> {
  const state = useEditor.getState()
  if (!isTauri() || state.session !== 'editor' || !state.filePath) return
  await handleExternalChange(state.filePath)
}

/** Register focus + polling fallbacks. Returns a cleanup function. */
export function initFileIntegration(): () => void {
  if (!isTauri() || initialized) return () => undefined
  initialized = true
  const onFocus = () => void checkCurrentFile()
  window.addEventListener('focus', onFocus)
  pollTimer = setInterval(() => void checkCurrentFile(), 10000)
  return () => {
    initialized = false
    window.removeEventListener('focus', onFocus)
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = null
    stopFileWatch()
  }
}

export function goHome(): void {
  stopFileWatch()
  useEditor.getState().goHome()
}

export async function restartWatchingCurrentFile(): Promise<void> {
  const state = useEditor.getState()
  if (state.filePath) await startWatching(state.filePath)
}
