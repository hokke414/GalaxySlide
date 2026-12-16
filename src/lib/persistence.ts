import type { Deck } from '../model/types'
import { serializeGlx } from '../model/glx'
import { useEditor } from '../store/editor'
import { slugify } from '../store/editor'
import { isTauri, nativeSaveBinaryFile, nativeSaveTextFile } from './native'

const DB_NAME = 'galaxyslide'
const STORE = 'session'
const KEY = 'last'

export interface StoredSession {
  deck: Deck
  fileName: string | null
  filePath?: string | null
  savedAt: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB error'))
  })
}

export async function saveSession(session: StoredSession): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(session, KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write error'))
    })
    db.close()
  } catch {
    // Fallback: localStorage, with a size guard (data URLs can be large).
    try {
      const text = JSON.stringify(session)
      if (text.length < 4_000_000) localStorage.setItem('galaxyslide:session', text)
    } catch {
      /* storage full or unavailable */
    }
  }
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    const db = await openDb()
    const result = await new Promise<StoredSession | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(KEY)
      request.onsuccess = () => resolve((request.result as StoredSession | undefined) ?? null)
      request.onerror = () => reject(request.error ?? new Error('IndexedDB read error'))
    })
    db.close()
    if (result?.deck) return result
  } catch {
    /* fall through */
  }
  try {
    const raw = localStorage.getItem('galaxyslide:session')
    if (!raw) return null
    return JSON.parse(raw) as StoredSession
  } catch {
    return null
  }
}

export async function clearSession(): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
    db.close()
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem('galaxyslide:session')
  } catch {
    /* ignore */
  }
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null

/** Persist the working deck to IndexedDB shortly after every change. */
export function initAutosave(): () => void {
  return useEditor.subscribe((state, previous) => {
    if (state.session !== 'editor') {
      // Flush the latest working copy when returning home so "continue where
      // you left off" is not overwritten by a pending debounce.
      if (autosaveTimer) {
        clearTimeout(autosaveTimer)
        autosaveTimer = null
        void saveSession({
          deck: state.deck,
          fileName: state.fileName,
          filePath: state.filePath,
          savedAt: new Date().toISOString(),
        })
      }
      return
    }
    if (
      state.deck === previous.deck &&
      state.fileName === previous.fileName &&
      state.filePath === previous.filePath
    )
      return
    if (autosaveTimer) clearTimeout(autosaveTimer)
    autosaveTimer = setTimeout(() => {
      void saveSession({
        deck: state.deck,
        fileName: state.fileName,
        filePath: state.filePath,
        savedAt: new Date().toISOString(),
      })
    }, 800)
  })
}

/* --------------------------------------------------------------- files */

export const supportsFileSystemAccess = (): boolean =>
  typeof window !== 'undefined' &&
  typeof (window as Window).showOpenFilePicker === 'function' &&
  typeof (window as Window).showSaveFilePicker === 'function'

const GLX_PICKER_TYPES = [
  { description: 'GalaxySlide', accept: { 'text/plain': ['.glx'] } },
]

export function suggestedFileName(fileName: string | null, title: string): string {
  const base = fileName?.replace(/\.(glx|json)$/i, '') || slugify(title)
  return `${base || 'untitled-deck'}.glx`
}

export interface OpenedFile {
  text: string
  name: string
  handle: FileSystemFileHandle | null
}

export async function pickAndReadFile(): Promise<OpenedFile | null> {
  const picker = (window as Window).showOpenFilePicker
  if (picker) {
    try {
      const [handle] = await picker({ multiple: false, types: GLX_PICKER_TYPES })
      if (!handle) return null
      const file = await handle.getFile()
      return { text: await file.text(), name: file.name, handle }
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return null
      throw err
    }
  }
  return readFileWithInput()
}

export function readFileWithInput(accept = '.glx,.json,application/json'): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) {
        resolve(null)
        return
      }
      resolve({ text: await file.text(), name: file.name, handle: null })
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

async function ensurePermission(handle: FileSystemFileHandle): Promise<boolean> {
  if (handle.queryPermission && handle.requestPermission) {
    const opts = { mode: 'readwrite' as const }
    if ((await handle.queryPermission(opts)) === 'granted') return true
    return (await handle.requestPermission(opts)) === 'granted'
  }
  return true
}

export interface SaveResult {
  handle: FileSystemFileHandle | null
  fileName: string
  savedAt: string
  /** True when the browser download fallback was used. */
  downloaded: boolean
}

export async function writeToHandle(deck: Deck, handle: FileSystemFileHandle): Promise<string> {
  const writable = await handle.createWritable()
  await writable.write(serializeGlx(deck))
  await writable.close()
  return new Date().toISOString()
}

export async function saveDeckToFile(
  deck: Deck,
  opts: { handle?: FileSystemFileHandle | null; fileName?: string | null; forcePicker?: boolean },
): Promise<SaveResult> {
  const name = suggestedFileName(opts.fileName ?? null, deck.meta.title)
  const picker = (window as Window).showSaveFilePicker

  if (!opts.forcePicker && opts.handle && (await ensurePermission(opts.handle))) {
    const savedAt = await writeToHandle(deck, opts.handle)
    return { handle: opts.handle, fileName: opts.handle.name, savedAt, downloaded: false }
  }

  if (picker) {
    try {
      const handle = await picker({ suggestedName: name, types: GLX_PICKER_TYPES })
      const savedAt = await writeToHandle(deck, handle)
      return { handle, fileName: handle.name, savedAt, downloaded: false }
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') throw err
      // Fall through to download if the picker itself is unavailable.
    }
  }

  downloadText(serializeGlx(deck), name, 'text/plain')
  return { handle: null, fileName: name, savedAt: new Date().toISOString(), downloaded: true }
}

function extensionOf(fileName: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(fileName)
  return match ? match[1].toLowerCase() : 'bin'
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result)
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('ファイルの変換に失敗しました'))
    reader.readAsDataURL(blob)
  })
}

/** Save text via a native save dialog in Tauri, or download in the browser. */
export async function saveTextFile(
  text: string,
  fileName: string,
  mime = 'text/plain',
): Promise<boolean> {
  if (isTauri()) {
    const path = await nativeSaveTextFile(text, fileName, extensionOf(fileName))
    if (!path) return false
    const state = useEditor.getState()
    if (state.session === 'editor' && state.filePath === path) {
      state.markSaved(undefined, text)
    }
    return true
  }
  downloadText(text, fileName, mime)
  return true
}

/** Save binary data via a native save dialog in Tauri, or download in the browser. */
export async function saveBlobFile(blob: Blob, fileName: string): Promise<boolean> {
  if (isTauri()) {
    const base64 = await blobToBase64(blob)
    const path = await nativeSaveBinaryFile(base64, fileName, extensionOf(fileName))
    return path !== null
  }
  downloadBlob(blob, fileName)
  return true
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function downloadText(text: string, fileName: string, mime = 'text/plain'): void {
  downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), fileName)
}
