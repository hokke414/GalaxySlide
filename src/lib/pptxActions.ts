import { useEditor } from '../store/editor'
import { importPptx, looksLikePptx } from './pptxImport'
import { buildDeckPptx, pptxFileName } from './pptxExport'
import { downloadBlob } from './persistence'
import { isTauri, nativeOpenPptx, nativeSavePptx } from './native'
import { stopFileWatch } from './fileActions'
import type { ExportProgress } from './exportDeck'

const base64ToBuffer = (base64: string): ArrayBuffer => {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result)
      resolve(text.slice(text.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('変換に失敗しました'))
    reader.readAsDataURL(blob)
  })

function pickPptxInBrowser(): Promise<{ name: string; buffer: ArrayBuffer } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) {
        resolve(null)
        return
      }
      resolve({ name: file.name, buffer: await file.arrayBuffer() })
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

export async function openPptxFromDisk(): Promise<void> {
  const state = useEditor.getState()
  if (!state) return
  if (state.dirty && state.session === 'editor') {
    const ok = window.confirm('未保存の変更があります。PPTXを読み込むと現在の編集は置き換わります。続けますか？')
    if (!ok) return
  }

  try {
    let name: string
    let buffer: ArrayBuffer
    if (isTauri()) {
      const file = await nativeOpenPptx()
      if (!file) return
      name = file.name
      buffer = base64ToBuffer(file.base64)
    } else {
      const file = await pickPptxInBrowser()
      if (!file) return
      name = file.name
      buffer = file.buffer
    }
    if (!looksLikePptx(name)) {
      state.notify('.pptx ファイルを選択してください', 'error')
      return
    }
    state.notify('PPTXを変換しています…', 'info')
    const result = await importPptx(buffer, name)
    stopFileWatch()
    useEditor.getState().openDeck(result.deck, {
      fileName: name.replace(/\.pptx$/i, '.glx'),
      filePath: undefined,
      fileHandle: null,
      markClean: false,
      diskText: undefined,
    })
    const warning =
      result.warnings.length > 0
        ? `（${result.warnings.length}件の要素は簡略化されました）`
        : ''
    useEditor
      .getState()
      .notify(
        `${name} を ${result.deck.slides.length} 枚のスライドとして読み込みました${warning}`,
        'success',
      )
  } catch (err) {
    useEditor.getState().notify(`PPTXを読み込めませんでした: ${(err as Error).message}`, 'error')
  }
}

export async function savePptxBlob(blob: Blob, deckFileName: string): Promise<boolean> {
  if (isTauri()) {
    const base64 = await blobToBase64(blob)
    const path = await nativeSavePptx(base64, deckFileName)
    if (!path) return false
    useEditor.getState().notify(`${path.split(/[\\/]/).pop()} を書き出しました`, 'success')
    return true
  }
  downloadBlob(blob, deckFileName)
  useEditor.getState().notify(`${deckFileName} をダウンロードしました`, 'success')
  return true
}

export async function exportDeckToPptx(
  onProgress?: (progress: ExportProgress) => void,
): Promise<void> {
  const state = useEditor.getState()
  try {
    const blob = await buildDeckPptx(state.deck, onProgress)
    await savePptxBlob(blob, pptxFileName(state.deck))
  } catch (err) {
    state.notify(`PPTXの書き出しに失敗しました: ${(err as Error).message}`, 'error')
  }
}
