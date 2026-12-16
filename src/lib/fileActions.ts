import { useEditor } from '../store/editor'
import { parseGlx, serializeGlx } from '../model/glx'
import {
  pickAndReadFile,
  suggestedFileName,
  saveDeckToFile,
  type StoredSession,
} from './persistence'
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
let autosaveTimer: ReturnType<typeof setInterval> | null = null
let activeSave: Promise<void> | null = null
let lastAutosaveError: string | null = null
let initialized = false

const AUTOSAVE_INTERVAL_MS = 60_000

interface PersistOptions {
  forcePicker: boolean
  /** Suppress the success toast and picker; used by the periodic auto-save. */
  silent: boolean
  /** Only write to a file that is already associated with the deck. */
  auto: boolean
}

async function persistCurrentDeck(opts: PersistOptions): Promise<void> {
  const store = useEditor.getState()
  if (!store.deck || store.session !== 'editor') return
  const deck = store.deck
  const documentSeq = store.documentSeq
  const text = serializeGlx(deck)
  try {
    if (isTauri()) {
      if (opts.auto && !store.filePath) return
      if (opts.auto && store.filePath) {
        let currentDiskText: string | null = null
        try {
          currentDiskText = await nativeReadText(store.filePath)
        } catch {
          // The file may be missing; preserve the existing save behaviour.
        }
        if (useEditor.getState().documentSeq !== documentSeq) return
        if (
          currentDiskText !== null &&
          store.diskText !== null &&
          currentDiskText !== store.diskText &&
          currentDiskText !== text
        ) {
          applyExternalText(store.filePath, currentDiskText)
          return
        }
      }
      const result = await nativeSaveGlx(
        opts.forcePicker ? null : store.filePath,
        text,
        suggestedFileName(store.fileName, deck.meta.title),
      )
      if (!result) return
      const current = useEditor.getState()
      if (current.session !== 'editor' || current.documentSeq !== documentSeq) return
      const sameDeck = current.deck === deck
      current.setFilePath(result.path)
      current.setFileName(result.fileName)
      current.setFileHandle(null)
      current.markSaved(undefined, text, { keepDirty: !sameDeck })
      lastAutosaveError = null
      await startWatching(result.path)
      if (!opts.silent) current.notify(`${result.fileName} を保存しました`, 'success')
      return
    }

    const current = useEditor.getState()
    if (opts.auto && !current.fileHandle) return
    const result = await saveDeckToFile(deck, {
      handle: opts.forcePicker ? null : current.fileHandle,
      fileName: current.fileName,
      forcePicker: opts.forcePicker,
    })
    const after = useEditor.getState()
    if (after.session !== 'editor' || after.documentSeq !== documentSeq) return
    const sameDeck = after.deck === deck
    after.setFileHandle(result.handle)
    after.setFileName(result.fileName)
    after.setFilePath(null)
    after.markSaved(result.savedAt, text, { keepDirty: !sameDeck })
    lastAutosaveError = null
    if (!opts.silent) {
      after.notify(
        result.downloaded ? `${result.fileName} をダウンロードしました` : `${result.fileName} を保存しました`,
        'success',
      )
    }
  } catch (err) {
    if (isAbort(err)) return
    const message = `${opts.auto ? '自動保存' : '保存'}に失敗しました: ${(err as Error).message}`
    if (opts.auto) {
      if (message === lastAutosaveError) return
      lastAutosaveError = message
    }
    useEditor.getState().notify(message, 'error')
  }
}

export async function saveCurrentDeck(forcePicker = false): Promise<void> {
  // Let an in-flight auto-save finish first so a manual save always writes the
  // latest deck state.
  if (activeSave) await activeSave.catch(() => undefined)
  const run = persistCurrentDeck({ forcePicker, silent: false, auto: false })
  activeSave = run
  try {
    await run
  } finally {
    if (activeSave === run) activeSave = null
  }
}

/** Save dirty edits to the currently associated file once a minute. */
export async function autosaveCurrentDeck(): Promise<void> {
  if (activeSave) return
  const state = useEditor.getState()
  if (state.session !== 'editor' || !state.dirty) return
  if (state.presenting || state.externalChange || state.importError) return
  const hasTarget = isTauri() ? Boolean(state.filePath) : Boolean(state.fileHandle)
  if (!hasTarget) return
  if (serializeGlx(state.deck) === state.diskText) {
    state.markSaved(undefined, state.diskText ?? undefined)
    return
  }
  const run = persistCurrentDeck({ forcePicker: false, silent: true, auto: true })
  activeSave = run
  try {
    await run
  } finally {
    if (activeSave === run) activeSave = null
  }
}

/**
 * Resume the persisted working session from the start screen.
 *
 * When the session is tied to a file on disk, inspect the disk copy first so
 * that unsaved edits are not silently overwritten by the focus/poll watcher
 * and the dirty flag / diskText baseline stay consistent with what is on disk.
 */
export async function resumeSession(session: StoredSession): Promise<void> {
  const filePath = session.filePath ?? undefined
  if (isTauri() && filePath) {
    try {
      const diskText = await nativeReadText(filePath)
      const localText = serializeGlx(session.deck)
      let same = diskText === localText
      if (!same) {
        const parsed = parseGlx(diskText)
        same = parsed.ok && serializeGlx(parsed.deck) === localText
      }
      useEditor.getState().openDeck(session.deck, {
        fileName: session.fileName ?? undefined,
        filePath,
        markClean: same,
        diskText,
      })
      await startWatching(filePath)
      return
    } catch {
      stopFileWatch()
      const state = useEditor.getState()
      state.openDeck(session.deck, {
        fileName: session.fileName ?? undefined,
        markClean: false,
      })
      state.notify(
        `${basename(filePath)} を読み込めなかったため、未保存の編集として開きました`,
        'error',
      )
      return
    }
  }

  useEditor.getState().openDeck(session.deck, {
    fileName: session.fileName ?? undefined,
    filePath,
    markClean: true,
  })
  if (filePath) await startWatching(filePath)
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

/** Register focus + polling fallbacks and the 1-minute auto-save. Returns a cleanup function. */
export function initFileIntegration(): () => void {
  if (initialized) return () => undefined
  initialized = true
  const onFocus = () => void checkCurrentFile()
  if (isTauri()) {
    window.addEventListener('focus', onFocus)
    pollTimer = setInterval(() => void checkCurrentFile(), 10000)
  }
  autosaveTimer = setInterval(() => void autosaveCurrentDeck(), AUTOSAVE_INTERVAL_MS)
  return () => {
    initialized = false
    if (isTauri()) window.removeEventListener('focus', onFocus)
    if (pollTimer) clearInterval(pollTimer)
    if (autosaveTimer) clearInterval(autosaveTimer)
    pollTimer = null
    autosaveTimer = null
    activeSave = null
    lastAutosaveError = null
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
