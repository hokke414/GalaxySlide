/**
 * Native (Tauri) bridge. All functions are no-ops / return null in a normal
 * browser, so the web build remains usable for development.
 */

export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: call } = await import('@tauri-apps/api/core')
  return call<T>(command, args)
}

export const basename = (path: string): string =>
  path.split(/[\\/]/).filter(Boolean).pop() ?? path

export const dirname = (path: string): string => {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return index > 0 ? path.slice(0, index) : '.'
}

export async function nativeReadText(path: string): Promise<string> {
  return invoke<string>('native_read_text', { path })
}

export async function nativeWriteText(path: string, contents: string): Promise<void> {
  await invoke('native_write_text', { path, contents })
}

export async function nativeReadBase64(path: string): Promise<string> {
  return invoke<string>('native_read_base64', { path })
}

export async function nativeOpenGlx(): Promise<{ path: string; text: string; name: string } | null> {
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'GalaxySlide', extensions: ['glx'] }],
  })
  if (!selected || Array.isArray(selected)) return null
  const text = await nativeReadText(selected)
  return { path: selected, text, name: basename(selected) }
}

export async function nativeSaveGlx(
  currentPath: string | null,
  text: string,
  suggestedName: string,
): Promise<{ path: string; fileName: string } | null> {
  let path = currentPath
  if (!path) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const selected = await save({
      defaultPath: suggestedName,
      filters: [{ name: 'GalaxySlide', extensions: ['glx'] }],
    })
    if (!selected) return null
    path = selected
  }
  if (!/\.glx$/i.test(path)) path += '.glx'
  await nativeWriteText(path, text)
  return { path, fileName: basename(path) }
}

const FILTER_NAMES: Record<string, string> = {
  glx: 'GalaxySlide',
  html: 'HTML',
  pdf: 'PDF',
  png: 'PNG',
  zip: 'ZIP',
  pptx: 'PowerPoint',
}

async function pickSavePath(suggestedName: string, extension: string): Promise<string | null> {
  const ext = extension.replace(/^\./, '').toLowerCase()
  const { save } = await import('@tauri-apps/plugin-dialog')
  const selected = await save({
    defaultPath: suggestedName,
    filters: [{ name: FILTER_NAMES[ext] ?? ext.toUpperCase(), extensions: [ext] }],
  })
  if (!selected) return null
  let path = selected
  if (!extensionsMatch(path, ext)) path += `.${ext}`
  return path
}

const extensionsMatch = (path: string, ext: string): boolean =>
  path.toLowerCase().endsWith(`.${ext}`)

export async function nativeSaveTextFile(
  text: string,
  suggestedName: string,
  extension: string,
): Promise<string | null> {
  const path = await pickSavePath(suggestedName, extension)
  if (!path) return null
  await nativeWriteText(path, text)
  return path
}

export async function nativeSaveBinaryFile(
  base64: string,
  suggestedName: string,
  extension: string,
): Promise<string | null> {
  const path = await pickSavePath(suggestedName, extension)
  if (!path) return null
  await invoke('native_write_base64', { path, contents: base64 })
  return path
}

export async function nativeOpenPptx(): Promise<{
  path: string
  name: string
  base64: string
} | null> {
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'PowerPoint', extensions: ['pptx'] }],
  })
  if (!selected || Array.isArray(selected)) return null
  const base64 = await invoke<string>('native_read_base64', { path: selected })
  return { path: selected, name: basename(selected), base64 }
}

export async function nativeSavePptx(
  base64: string,
  suggestedName: string,
): Promise<string | null> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  let path = await save({
    defaultPath: suggestedName,
    filters: [{ name: 'PowerPoint', extensions: ['pptx'] }],
  })
  if (!path) return null
  if (!/\.pptx$/i.test(path)) path += '.pptx'
  await invoke('native_write_base64', { path, contents: base64 })
  return path
}

export interface NativeFileEvent {
  path: string
  modified?: number
}

let stopCurrentWatch: (() => Promise<void>) | null = null

/** Watch one .glx file. Replaces any previous watch. */
export async function watchFile(
  path: string,
  onChange: (event: NativeFileEvent) => void,
): Promise<void> {
  if (!isTauri()) return
  const previous = stopCurrentWatch
  stopCurrentWatch = null
  if (previous) await previous().catch(() => undefined)

  await invoke('native_watch_file', { path })
  const { listen } = await import('@tauri-apps/api/event')
  const unlisten = await listen<NativeFileEvent>('glx-file-changed', (event) => {
    if (!event.payload?.path || event.payload.path === path) onChange(event.payload)
  })
  stopCurrentWatch = async () => {
    unlisten()
    await invoke('native_unwatch_file').catch(() => undefined)
  }
}

export function stopWatching(): void {
  const stop = stopCurrentWatch
  stopCurrentWatch = null
  if (stop) void stop()
}

export async function getGitDiff(path: string): Promise<{ diff: string; root: string }> {
  return invoke<{ diff: string; root: string }>('native_git_diff', { path })
}

export async function showInFolder(path: string): Promise<void> {
  await invoke('native_show_in_folder', { path })
}

/** Open an http(s) URL in the user's default browser. */
export async function openExternalUrl(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return
  if (isTauri()) {
    await invoke('native_open_external', { url })
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function nativeFileModified(path: string): Promise<number | null> {
  try {
    return await invoke<number>('native_file_modified', { path })
  } catch {
    return null
  }
}

/** Whether plugins.updater.pubkey is filled in (desktop builds only). */
export async function isUpdaterConfigured(): Promise<boolean> {
  if (!isTauri()) return false
  return invoke<boolean>('native_updater_configured').catch(() => false)
}
