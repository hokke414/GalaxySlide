// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const nativeMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  nativeReadText: vi.fn(),
  nativeSaveGlx: vi.fn(),
  nativeOpenGlx: vi.fn(),
  watchFile: vi.fn(async () => undefined),
  stopWatching: vi.fn(),
  basename: vi.fn((path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path),
}))

vi.mock('./native', () => ({
  isTauri: nativeMocks.isTauri,
  nativeReadText: nativeMocks.nativeReadText,
  nativeSaveGlx: nativeMocks.nativeSaveGlx,
  nativeOpenGlx: nativeMocks.nativeOpenGlx,
  watchFile: nativeMocks.watchFile,
  stopWatching: nativeMocks.stopWatching,
  basename: nativeMocks.basename,
}))

import { useEditor } from '../store/editor'
import { createDeckFromTemplate } from '../model/templates'
import { serializeGlx } from '../model/glx'
import {
  autosaveCurrentDeck,
  resumeSession,
  saveCurrentDeck,
  stopFileWatch,
} from './fileActions'

beforeEach(() => {
  useEditor.getState().goHome()
  stopFileWatch()
  vi.clearAllMocks()
  nativeMocks.isTauri.mockReturnValue(true)
  nativeMocks.nativeReadText.mockReset()
  nativeMocks.nativeSaveGlx.mockReset()
  nativeMocks.watchFile.mockReset()
  nativeMocks.watchFile.mockResolvedValue(undefined)
  nativeMocks.stopWatching.mockReset()
})

describe('resumeSession', () => {
  it('resumes clean and starts watching when disk matches the session', async () => {
    const deck = createDeckFromTemplate('cover', 'Same')
    const text = serializeGlx(deck)
    nativeMocks.nativeReadText.mockResolvedValue(text)

    await resumeSession({
      deck,
      fileName: 'same.glx',
      filePath: '/tmp/same.glx',
      savedAt: new Date().toISOString(),
    })

    const state = useEditor.getState()
    expect(state.session).toBe('editor')
    expect(state.filePath).toBe('/tmp/same.glx')
    expect(state.dirty).toBe(false)
    expect(state.diskText).toBe(text)
    expect(nativeMocks.watchFile).toHaveBeenCalledWith('/tmp/same.glx', expect.any(Function))
  })

  it('treats semantically identical disk markup as clean', async () => {
    const deck = createDeckFromTemplate('cover', 'Semantic')
    const text = serializeGlx(deck)
    nativeMocks.nativeReadText.mockResolvedValue(`${text}\n\n`)

    await resumeSession({
      deck,
      fileName: 'semantic.glx',
      filePath: '/tmp/semantic.glx',
      savedAt: new Date().toISOString(),
    })

    const state = useEditor.getState()
    expect(state.dirty).toBe(false)
    expect(state.diskText).toBe(`${text}\n\n`)
  })

  it('keeps resumed unsaved edits dirty when disk differs', async () => {
    const local = createDeckFromTemplate('cover', 'Local edits')
    const disk = createDeckFromTemplate('cover', 'Disk version')
    const diskText = serializeGlx(disk)
    nativeMocks.nativeReadText.mockResolvedValue(diskText)

    await resumeSession({
      deck: local,
      fileName: 'local.glx',
      filePath: '/tmp/local.glx',
      savedAt: new Date().toISOString(),
    })

    const state = useEditor.getState()
    expect(state.deck.meta.title).toBe('Local edits')
    expect(state.filePath).toBe('/tmp/local.glx')
    expect(state.dirty).toBe(true)
    expect(state.diskText).toBe(diskText)
    expect(nativeMocks.watchFile).toHaveBeenCalledWith('/tmp/local.glx', expect.any(Function))
  })

  it('opens as unlinked dirty edits and notifies when disk read fails', async () => {
    const deck = createDeckFromTemplate('cover', 'Missing file')
    nativeMocks.nativeReadText.mockRejectedValue(new Error('not found'))

    await resumeSession({
      deck,
      fileName: 'missing.glx',
      filePath: '/tmp/missing.glx',
      savedAt: new Date().toISOString(),
    })

    const state = useEditor.getState()
    expect(state.session).toBe('editor')
    expect(state.filePath).toBeNull()
    expect(state.dirty).toBe(true)
    expect(state.toast?.kind).toBe('error')
    expect(state.toast?.message).toContain('missing.glx')
    expect(nativeMocks.watchFile).not.toHaveBeenCalled()
    expect(nativeMocks.stopWatching).toHaveBeenCalled()
  })
})

describe('autosaveCurrentDeck', () => {
  it('does not overwrite external disk changes and surfaces a conflict', async () => {
    const local = createDeckFromTemplate('cover', 'Local')
    const base = createDeckFromTemplate('cover', 'Base')
    const external = createDeckFromTemplate('cover', 'External')
    useEditor.getState().openDeck(local, {
      fileName: 'deck.glx',
      filePath: '/tmp/deck.glx',
      markClean: false,
      diskText: serializeGlx(base),
    })
    nativeMocks.nativeReadText.mockResolvedValue(serializeGlx(external))

    await autosaveCurrentDeck()

    const state = useEditor.getState()
    expect(nativeMocks.nativeSaveGlx).not.toHaveBeenCalled()
    expect(state.externalChange).toBeTruthy()
    expect(state.externalChange?.path).toBe('/tmp/deck.glx')
    expect(state.externalChange?.deck.meta.title).toBe('External')
    expect(state.dirty).toBe(true)
  })

  it('saves normally when the disk still matches diskText', async () => {
    const local = createDeckFromTemplate('cover', 'Local')
    const baseText = serializeGlx(createDeckFromTemplate('cover', 'Base'))
    useEditor.getState().openDeck(local, {
      fileName: 'deck.glx',
      filePath: '/tmp/deck.glx',
      markClean: false,
      diskText: baseText,
    })
    nativeMocks.nativeReadText.mockResolvedValue(baseText)
    nativeMocks.nativeSaveGlx.mockResolvedValue({ path: '/tmp/deck.glx', fileName: 'deck.glx' })

    await autosaveCurrentDeck()

    const state = useEditor.getState()
    const expected = serializeGlx(local)
    expect(nativeMocks.nativeSaveGlx).toHaveBeenCalledWith('/tmp/deck.glx', expected, 'deck.glx')
    expect(state.dirty).toBe(false)
    expect(state.diskText).toBe(expected)
    expect(state.externalChange).toBeNull()
  })
})

describe('saveCurrentDeck document guard', () => {
  it('does not clobber a newer document opened while a save dialog was pending', async () => {
    let resolveSave: (value: { path: string; fileName: string }) => void = () => undefined
    const savePromise = new Promise<{ path: string; fileName: string }>((resolve) => {
      resolveSave = resolve
    })
    nativeMocks.nativeSaveGlx.mockReturnValue(savePromise)
    const deckA = createDeckFromTemplate('cover', 'Deck A')
    useEditor.getState().openDeck(deckA, {
      fileName: 'a.glx',
      filePath: '/tmp/a.glx',
      markClean: false,
    })

    const pending = saveCurrentDeck(false)
    await Promise.resolve()

    const deckB = createDeckFromTemplate('cover', 'Deck B')
    useEditor.getState().openDeck(deckB, {
      fileName: 'b.glx',
      filePath: '/tmp/b.glx',
      markClean: false,
    })
    resolveSave({ path: '/tmp/a.glx', fileName: 'a.glx' })
    await pending

    const state = useEditor.getState()
    expect(state.fileName).toBe('b.glx')
    expect(state.filePath).toBe('/tmp/b.glx')
    expect(state.dirty).toBe(true)
    expect(nativeMocks.watchFile).not.toHaveBeenCalled()
  })
})
