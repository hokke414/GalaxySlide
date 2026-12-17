import { create } from 'zustand'
import { produce, type Draft } from 'immer'
import type {
  Deck,
  Element,
  ShapeKind,
  Slide,
} from '../model/types'
import { makeSlide, newId } from '../model/defaults'
import { createDeckFromTemplate, getTemplate } from '../model/templates'
import { parseGlx } from '../model/glx'

export type ToolType = 'select' | 'text' | 'shape' | 'image' | 'code' | 'icon' | 'table'
export type SelectionTool = 'select' | Exclude<ToolType, 'select'>

export interface ToolState {
  type: ToolType
  shape: ShapeKind
}

export type InspectorTab = 'design' | 'layers' | 'notes'
export type AlignKind = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

export interface Toast {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
}

export interface HistoryOpts {
  /** false disables history for this change. */
  history?: boolean
  /** Coalesce consecutive changes with the same key. */
  key?: string
  coalesce?: 'time' | 'always'
}

export interface OpenOptions {
  fileName?: string
  filePath?: string
  fileHandle?: FileSystemFileHandle | null
  markClean?: boolean
  diskText?: string
}

export interface ExternalChange {
  deck: Deck
  text: string
  fileName: string | null
  path: string
}

interface EditorState {
  session: 'home' | 'editor'
  deck: Deck
  currentSlideId: string
  selection: string[]
  editingId: string | null
  tool: ToolState
  inspectorTab: InspectorTab
  view: 'canvas' | 'grid'
  zoom: number
  pan: { x: number; y: number }
  fitSignal: number
  past: Deck[]
  future: Deck[]
  fileName: string | null
  filePath: string | null
  fileHandle: FileSystemFileHandle | null
  dirty: boolean
  savedAt: string | null
  /** The exact .glx text last read from / written to disk. */
  diskText: string | null
  /** Increments whenever a different document is opened. Guards async saves. */
  documentSeq: number
  externalChange: ExternalChange | null
  presenting: boolean
  presentIndex: number
  paletteOpen: boolean
  shortcutsOpen: boolean
  exportOpen: boolean
  deckSettingsOpen: boolean
  gitDiffOpen: boolean
  updateOpen: boolean
  importError: string | null
  toast: Toast | null
  clipboard: Element[]
  leftOpen: boolean
  rightOpen: boolean
  showSlideNames: boolean
  snap: boolean
  grid: boolean

  /* session */
  startNewDeck: (templateId?: string, title?: string) => void
  openDeck: (deck: Deck, opts?: OpenOptions) => void
  importDeckText: (text: string, opts?: OpenOptions) => boolean
  reloadFromDisk: (deck: Deck, opts?: OpenOptions) => void
  setExternalChange: (change: ExternalChange | null) => void
  resolveExternalChange: (mode: 'reload' | 'keep') => void
  goHome: () => void

  /* history */
  undo: () => void
  redo: () => void

  /* slides */
  setCurrentSlide: (id: string) => void
  addSlide: (templateId?: string, index?: number) => void
  duplicateSlide: (id?: string) => void
  deleteSlide: (id?: string) => void
  moveSlide: (from: number, to: number) => void
  updateSlide: (id: string, patch: Partial<Slide>, opts?: HistoryOpts) => void
  setSlideNotes: (id: string, notes: string) => void

  /* elements */
  addElement: (element: Element, opts?: { select?: boolean; slideId?: string; at?: { x: number; y: number } }) => void
  updateElement: (id: string, patch: Partial<Element>, opts?: HistoryOpts) => void
  updateElements: (updates: { id: string; patch: Partial<Element> }[], opts?: HistoryOpts) => void
  deleteSelection: () => void
  duplicateSelection: () => void
  copySelection: () => void
  paste: () => void
  select: (ids: string[], additive?: boolean) => void
  selectAll: () => void
  clearSelection: () => void
  setEditing: (id: string | null) => void
  reorderSelection: (dir: 'front' | 'back' | 'forward' | 'backward') => void
  nudgeSelection: (dx: number, dy: number, opts?: HistoryOpts) => void
  alignSelection: (kind: AlignKind) => void
  distributeSelection: (axis: 'x' | 'y') => void
  toggleLockSelection: () => void
  toggleHiddenSelection: () => void

  /* deck */
  setTitle: (title: string) => void
  updateTheme: (patch: Partial<Deck['theme']>, opts?: HistoryOpts) => void
  applyThemePreset: (theme: Deck['theme']) => void
  setDeckDescription: (description: string) => void
  setAuthor: (author: string) => void

  /* ui */
  setTool: (tool: ToolState) => void
  setInspectorTab: (tab: InspectorTab) => void
  setView: (view: 'canvas' | 'grid') => void
  setZoom: (zoom: number) => void
  setPan: (pan: { x: number; y: number }) => void
  requestFit: () => void
  toggleGrid: () => void
  toggleSnap: () => void
  toggleLeft: () => void
  toggleRight: () => void
  setShowSlideNames: (show: boolean) => void
  setPaletteOpen: (open: boolean) => void
  setShortcutsOpen: (open: boolean) => void
  setExportOpen: (open: boolean) => void
  setDeckSettingsOpen: (open: boolean) => void
  setGitDiffOpen: (open: boolean) => void
  setUpdateOpen: (open: boolean) => void
  startPresentation: (index?: number) => void
  stopPresentation: () => void
  setPresentIndex: (index: number) => void

  /* file */
  setFileName: (name: string | null) => void
  setFilePath: (path: string | null) => void
  setFileHandle: (handle: FileSystemFileHandle | null) => void
  markSaved: (savedAt?: string, diskText?: string, opts?: { keepDirty?: boolean }) => void
  setDiskText: (text: string | null) => void
  setImportError: (message: string | null) => void
  notify: (message: string, kind?: Toast['kind']) => void
  clearToast: () => void
}

const MAX_HISTORY = 120
let lastHistoryKey: string | null = null
let lastHistoryAt = 0
let toastSeq = 0

const SHOW_SLIDE_NAMES_KEY = 'galaxyslide:showSlideNames'

const readBoolPref = (key: string, fallback: boolean): boolean => {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : raw === '1'
  } catch {
    return fallback
  }
}

const writeBoolPref = (key: string, value: boolean): void => {
  try {
    localStorage.setItem(key, value ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
}

const initialDeck = createDeckFromTemplate('cover', 'Untitled deck')

const findSlide = (deck: Deck, id: string): Slide | undefined =>
  deck.slides.find((s) => s.id === id)

const validSlideId = (deck: Deck, id: string): string => {
  if (deck.slides.some((s) => s.id === id)) return id
  return deck.slides[0]?.id ?? ''
}

const selectedElements = (deck: Deck, slideId: string, ids: string[]): Element[] => {
  const slide = findSlide(deck, slideId)
  if (!slide) return []
  return slide.elements.filter((e) => ids.includes(e.id))
}

export const useEditor = create<EditorState>((set, get) => {
  /** Core mutation helper: applies an immer recipe and records history. */
  const commit = (
    recipe: (draft: Draft<Deck>) => void,
    opts: HistoryOpts = {},
    extra?: Partial<EditorState>,
  ) => {
    set((state) => {
      const now = Date.now()
      const shouldHistory =
        opts.history !== false &&
        (opts.key === undefined ||
          opts.key !== lastHistoryKey ||
          (opts.coalesce !== 'always' && now - lastHistoryAt > 800))

      const nextDeck = produce(state.deck, (draft) => {
        recipe(draft)
        draft.meta.updatedAt = new Date(now).toISOString()
      })

      const past = shouldHistory
        ? [...state.past, state.deck].slice(-MAX_HISTORY)
        : state.past
      if (shouldHistory) {
        lastHistoryKey = opts.key ?? null
        lastHistoryAt = now
      } else if (opts.key) {
        lastHistoryAt = now
      }

      return {
        deck: nextDeck,
        past,
        future: shouldHistory ? [] : state.future,
        dirty: true,
        ...extra,
      }
    })
  }
  return {
    session: 'home',
    deck: initialDeck,
    currentSlideId: initialDeck.slides[0]?.id ?? '',
    selection: [],
    editingId: null,
    tool: { type: 'select', shape: 'rect' },
    inspectorTab: 'design',
    view: 'canvas',
    zoom: 1,
    pan: { x: 0, y: 0 },
    fitSignal: 0,
    past: [],
    future: [],
    fileName: null,
    filePath: null,
    fileHandle: null,
    dirty: false,
    savedAt: null,
    diskText: null,
    documentSeq: 0,
    externalChange: null,
    presenting: false,
    presentIndex: 0,
    paletteOpen: false,
    shortcutsOpen: false,
    exportOpen: false,
    deckSettingsOpen: false,
    gitDiffOpen: false,
    updateOpen: false,
    importError: null,
    toast: null,
    clipboard: [],
    leftOpen: true,
    rightOpen: true,
    showSlideNames: readBoolPref(SHOW_SLIDE_NAMES_KEY, false),
    snap: true,
    grid: false,

    startNewDeck: (templateId = 'cover', title = 'Untitled deck') => {
      const deck = createDeckFromTemplate(templateId, title)
      set((state) => ({
        session: 'editor',
        deck,
        documentSeq: state.documentSeq + 1,
        currentSlideId: deck.slides[0]?.id ?? '',
        selection: [],
        editingId: null,
        past: [],
        future: [],
        fileName: `${slugify(title)}.glx`,
        filePath: null,
        fileHandle: null,
        dirty: false,
        savedAt: null,
        diskText: null,
        externalChange: null,
      }))
      lastHistoryKey = null
    },

    openDeck: (deck, opts = {}) => {
      const first = deck.slides[0]?.id ?? ''
      set((state) => ({
        session: 'editor',
        deck,
        documentSeq: state.documentSeq + 1,
        currentSlideId: first,
        selection: [],
        editingId: null,
        past: [],
        future: [],
        fileName: opts.fileName ?? null,
        filePath: opts.filePath ?? null,
        fileHandle: opts.fileHandle ?? null,
        dirty: opts.markClean === false,
        savedAt: opts.markClean === false ? null : new Date().toISOString(),
        diskText: opts.diskText ?? null,
        externalChange: null,
        deckSettingsOpen: false,
        view: 'canvas',
        importError: null,
      }))
      lastHistoryKey = null
    },

    importDeckText: (text, opts = {}) => {
      const result = parseGlx(text)
      if (!result.ok) {
        const first = result.errors[0]
        set({
          importError: first
            ? `${first.path}: ${first.message}`
            : 'ファイルを読み込めませんでした。',
        })
        return false
      }
      get().openDeck(result.deck, { ...opts, markClean: true, diskText: text })
      if (result.warnings.length) {
        get().notify(`${result.warnings.length}件の項目を自動補正しました`, 'info')
      }
      return true
    },

    reloadFromDisk: (deck, opts = {}) => {
      set((state) => {
        const now = new Date().toISOString()
        const oldIndex = state.deck.slides.findIndex((s) => s.id === state.currentSlideId)
        const keepId = deck.slides.some((s) => s.id === state.currentSlideId)
          ? state.currentSlideId
          : deck.slides[Math.max(0, Math.min(oldIndex, deck.slides.length - 1))]?.id ?? ''
        return {
          deck,
          documentSeq: state.documentSeq + 1,
          past: [],
          future: [],
          currentSlideId: keepId,
          selection: [],
          editingId: null,
          dirty: false,
          savedAt: now,
          diskText: opts.diskText ?? state.diskText,
          fileName: opts.fileName ?? state.fileName,
          filePath: opts.filePath ?? state.filePath,
          externalChange: null,
          importError: null,
        }
      })
      lastHistoryKey = null
    },

    setExternalChange: (change) => set({ externalChange: change }),

    resolveExternalChange: (mode) => {
      const state = get()
      const change = state.externalChange
      if (!change) return
      if (mode === 'keep') {
        set({ externalChange: null })
        get().setDiskText(change.text)
        get().notify('外部の変更を保留しました。保存すると上書きされます', 'info')
        return
      }
      get().reloadFromDisk(change.deck, {
        fileName: change.fileName ?? undefined,
        filePath: change.path,
        diskText: change.text,
      })
      get().notify('外部の変更を読み込みました', 'success')
    },

    goHome: () => {
      set((state) => ({
        session: 'home',
        documentSeq: state.documentSeq + 1,
        presenting: false,
        paletteOpen: false,
        deckSettingsOpen: false,
        externalChange: null,
      }))
      lastHistoryKey = null
    },

    undo: () =>
      set((state) => {
        if (!state.past.length) return {}
        const previous = state.past[state.past.length - 1]
        return {
          deck: previous,
          past: state.past.slice(0, -1),
          future: [state.deck, ...state.future].slice(0, MAX_HISTORY),
          selection: [],
          editingId: null,
          dirty: true,
          currentSlideId: validSlideId(previous, state.currentSlideId),
        }
      }),

    redo: () =>
      set((state) => {
        if (!state.future.length) return {}
        const next = state.future[0]
        return {
          deck: next,
          past: [...state.past, state.deck].slice(-MAX_HISTORY),
          future: state.future.slice(1),
          selection: [],
          editingId: null,
          dirty: true,
          currentSlideId: validSlideId(next, state.currentSlideId),
        }
      }),

    setCurrentSlide: (id) => {
      if (!findSlide(get().deck, id)) return
      set({ currentSlideId: id, selection: [], editingId: null })
    },

    addSlide: (templateId, index) => {
      const state = get()
      const slide =
        templateId && templateId !== 'blank'
          ? getTemplate(templateId).create({ theme: state.deck.theme })[0] ?? makeSlide({ elements: [] })
          : makeSlide({ name: `スライド ${state.deck.slides.length + 1}`, elements: [] })
      slide.id = newId('sl')
      const slides = [...state.deck.slides]
      const insertAt =
        index !== undefined
          ? Math.max(0, Math.min(index, slides.length))
          : slides.findIndex((s) => s.id === state.currentSlideId) + 1 || slides.length
      slides.splice(insertAt, 0, slide)
      commit(
        (draft) => {
          draft.slides = slides
        },
        { key: `add-slide-${slide.id}`, coalesce: 'always' },
        { currentSlideId: slide.id, selection: [], editingId: null, tool: { type: 'select', shape: 'rect' }, view: 'canvas' },
      )
      lastHistoryKey = null
    },

    duplicateSlide: (id) => {
      const state = get()
      const sourceId = id ?? state.currentSlideId
      const index = state.deck.slides.findIndex((s) => s.id === sourceId)
      if (index < 0) return
      const source = state.deck.slides[index]
      const clone: Slide = structuredClone(source)
      clone.id = newId('sl')
      clone.name = `${source.name ?? 'スライド'} のコピー`
      clone.elements = clone.elements.map((e) => ({ ...structuredClone(e), id: newId('el') }))
      commit(
        (draft) => {
          draft.slides.splice(index + 1, 0, clone)
        },
        { history: true },
        { currentSlideId: clone.id, selection: [], editingId: null },
      )
      lastHistoryKey = null
    },

    deleteSlide: (id) => {
      const state = get()
      if (state.deck.slides.length <= 1) {
        get().notify('最後のスライドは削除できません', 'info')
        return
      }
      const target = id ?? state.currentSlideId
      const index = state.deck.slides.findIndex((s) => s.id === target)
      if (index < 0) return
      const nextSlide =
        state.deck.slides[index + 1] ?? state.deck.slides[index - 1] ?? state.deck.slides[0]
      commit(
        (draft) => {
          draft.slides.splice(index, 1)
        },
        { history: true },
        {
          currentSlideId: nextSlide.id,
          selection: [],
          editingId: null,
        },
      )
      lastHistoryKey = null
    },

    moveSlide: (from, to) => {
      const { slides } = get().deck
      if (from === to || from < 0 || to < 0 || from >= slides.length || to >= slides.length)
        return
      commit(
        (draft) => {
          const [moved] = draft.slides.splice(from, 1)
          draft.slides.splice(to, 0, moved)
        },
        { history: true },
      )
      lastHistoryKey = null
    },

    updateSlide: (id, patch, opts) => {
      commit(
        (draft) => {
          const slide = draft.slides.find((s) => s.id === id)
          if (slide) Object.assign(slide, patch)
        },
        opts,
      )
    },

    setSlideNotes: (id, notes) => {
      commit(
        (draft) => {
          const slide = draft.slides.find((s) => s.id === id)
          if (slide) slide.notes = notes
        },
        { key: `notes-${id}` },
      )
    },

    addElement: (element, opts = {}) => {
      const state = get()
      const slideId = opts.slideId ?? state.currentSlideId
      const slide = findSlide(state.deck, slideId)
      if (!slide) return
      const at = opts.at
      const positioned = at
        ? { ...element, x: at.x - element.w / 2, y: at.y - element.h / 2 }
        : element
      commit(
        (draft) => {
          const target = draft.slides.find((s) => s.id === slideId)
          if (target) target.elements.push(positioned as Element)
        },
        { history: true },
        {
          selection: opts.select === false ? state.selection : [positioned.id],
          editingId: null,
          tool: { type: 'select', shape: state.tool.shape },
        },
      )
      lastHistoryKey = null
    },

    updateElement: (id, patch, opts) => {
      commit(
        (draft) => {
          for (const slide of draft.slides) {
            const el = slide.elements.find((e) => e.id === id)
            if (el) {
              Object.assign(el, patch)
              break
            }
          }
        },
        opts,
      )
    },

    updateElements: (updates, opts) => {
      commit(
        (draft) => {
          const byId = new Map(updates.map((u) => [u.id, u.patch]))
          for (const slide of draft.slides) {
            for (const el of slide.elements) {
              const patch = byId.get(el.id)
              if (patch) Object.assign(el, patch)
            }
          }
        },
        opts,
      )
    },

    deleteSelection: () => {
      const state = get()
      const ids = new Set(state.selection)
      if (!ids.size) return
      commit(
        (draft) => {
          for (const slide of draft.slides) {
            slide.elements = slide.elements.filter((e) => !ids.has(e.id) || e.locked)
          }
        },
        { history: true },
        { selection: [], editingId: null },
      )
      lastHistoryKey = null
    },

    duplicateSelection: () => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      const originals = slide.elements.filter((e) => state.selection.includes(e.id) && !e.locked)
      if (!originals.length) return
      const clones = originals.map((e) => {
        const clone = structuredClone(e)
        clone.id = newId('el')
        clone.x += 24
        clone.y += 24
        clone.name = clone.name ? `${clone.name} のコピー` : clone.name
        return clone
      })
      commit(
        (draft) => {
          const target = draft.slides.find((s) => s.id === state.currentSlideId)
          if (target) target.elements.push(...(clones as Element[]))
        },
        { history: true },
        {
          selection: clones.map((c) => c.id),
          editingId: null,
          tool: { type: 'select', shape: state.tool.shape },
        },
      )
      lastHistoryKey = null
    },

    copySelection: () => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      const elements = slide.elements.filter((e) => state.selection.includes(e.id))
      if (!elements.length) return
      set({ clipboard: structuredClone(elements) })
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard
          .writeText(
            JSON.stringify({ format: 'galaxyslide/elements', elements }, null, 2),
          )
          .catch(() => undefined)
      }
      get().notify(`${elements.length}個の要素をコピーしました`, 'success')
    },

    paste: () => {
      const state = get()
      if (!state.clipboard.length) return
      const clones = state.clipboard.map((e) => {
        const clone = structuredClone(e)
        clone.id = newId('el')
        clone.x += 32
        clone.y += 32
        clone.locked = false
        return clone
      })
      // Successive pastes cascade instead of stacking exactly.
      set({ clipboard: clones.map((e) => ({ ...structuredClone(e), x: e.x + 16, y: e.y + 16 })) })
      commit(
        (draft) => {
          const target = draft.slides.find((s) => s.id === state.currentSlideId)
          if (target) target.elements.push(...(clones as Element[]))
        },
        { history: true },
        { selection: clones.map((c) => c.id), editingId: null },
      )
      lastHistoryKey = null
    },

    select: (ids, additive = false) =>
      set((state) => {
        const selection = additive
          ? Array.from(new Set([...state.selection, ...ids]))
          : ids
        return { selection, editingId: null }
      }),

    selectAll: () => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      set({
        selection: slide.elements.filter((e) => !e.locked && !e.hidden).map((e) => e.id),
        editingId: null,
      })
    },

    clearSelection: () => set({ selection: [], editingId: null }),

    setEditing: (id) =>
      set({
        editingId: id,
        selection: id ? [id] : [],
      }),

    reorderSelection: (dir) => {
      const state = get()
      if (!state.selection.length) return
      const id = state.selection[state.selection.length - 1]
      commit(
        (draft) => {
          const slide = draft.slides.find((s) => s.id === state.currentSlideId)
          if (!slide) return
          const index = slide.elements.findIndex((e) => e.id === id)
          if (index < 0) return
          const [el] = slide.elements.splice(index, 1)
          if (dir === 'front') slide.elements.push(el)
          else if (dir === 'back') slide.elements.unshift(el)
          else if (dir === 'forward')
            slide.elements.splice(Math.min(index + 1, slide.elements.length), 0, el)
          else slide.elements.splice(Math.max(index - 1, 0), 0, el)
        },
        { history: true },
      )
      lastHistoryKey = null
    },

    nudgeSelection: (dx, dy, opts) => {
      const state = get()
      if (!state.selection.length) return
      const updates = state.deck.slides
        .flatMap((s) => s.elements)
        .filter((e) => state.selection.includes(e.id) && !e.locked)
        .map((e) => ({ id: e.id, patch: { x: e.x + dx, y: e.y + dy } as Partial<Element> }))
      if (!updates.length) return
      get().updateElements(updates, { key: `nudge-${updates.map((u) => u.id).join('-')}`, ...opts })
    },

    alignSelection: (kind) => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      const elements = slide.elements.filter((e) => state.selection.includes(e.id) && !e.locked)
      if (!elements.length) return
      const { width, height } = state.deck.size
      let minX = Math.min(...elements.map((e) => e.x))
      let maxX = Math.max(...elements.map((e) => e.x + e.w))
      let minY = Math.min(...elements.map((e) => e.y))
      let maxY = Math.max(...elements.map((e) => e.y + e.h))
      if (elements.length === 1) {
        minX = 0
        maxX = width
        minY = 0
        maxY = height
      }
      const updates = elements.map((e) => {
        let { x, y } = e
        if (kind === 'left') x = minX
        if (kind === 'right') x = maxX - e.w
        if (kind === 'hcenter') x = (minX + maxX) / 2 - e.w / 2
        if (kind === 'top') y = minY
        if (kind === 'bottom') y = maxY - e.h
        if (kind === 'vcenter') y = (minY + maxY) / 2 - e.h / 2
        return { id: e.id, patch: { x, y } as Partial<Element> }
      })
      get().updateElements(updates, { history: true })
      lastHistoryKey = null
    },

    distributeSelection: (axis) => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      const elements = slide.elements.filter((e) => state.selection.includes(e.id) && !e.locked)
      if (elements.length < 3) {
        get().notify('3つ以上選択すると等間隔に配置できます', 'info')
        return
      }
      const sorted = [...elements].sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y))
      const first = sorted[0]
      const last = sorted[sorted.length - 1]
      const start = axis === 'x' ? first.x : first.y
      const end = axis === 'x' ? last.x + last.w : last.y + last.h
      const total = sorted.reduce((sum, e) => sum + (axis === 'x' ? e.w : e.h), 0)
      const gap = (end - start - total) / (sorted.length - 1)
      let cursor = start
      const updates = sorted.map((e) => {
        const patch: Partial<Element> = axis === 'x' ? { x: cursor } : { y: cursor }
        cursor += (axis === 'x' ? e.w : e.h) + gap
        return { id: e.id, patch }
      })
      get().updateElements(updates, { history: true })
      lastHistoryKey = null
    },

    toggleLockSelection: () => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      const ids = state.selection
      if (!ids.length) return
      const anyUnlocked = slide.elements.some((e) => ids.includes(e.id) && !e.locked)
      const updates = slide.elements
        .filter((e) => ids.includes(e.id))
        .map((e) => ({ id: e.id, patch: { locked: anyUnlocked } as Partial<Element> }))
      get().updateElements(updates, { history: true })
      lastHistoryKey = null
    },

    toggleHiddenSelection: () => {
      const state = get()
      const slide = findSlide(state.deck, state.currentSlideId)
      if (!slide) return
      const ids = state.selection
      if (!ids.length) return
      const anyVisible = slide.elements.some((e) => ids.includes(e.id) && !e.hidden)
      const updates = slide.elements
        .filter((e) => ids.includes(e.id))
        .map((e) => ({ id: e.id, patch: { hidden: anyVisible } as Partial<Element> }))
      get().updateElements(updates, { history: true })
      set({ selection: anyVisible ? [] : ids })
      lastHistoryKey = null
    },

    setTitle: (title) => {
      commit(
        (draft) => {
          draft.meta.title = title
        },
        { key: 'meta-title' },
      )
    },

    updateTheme: (patch, opts) => {
      commit(
        (draft) => {
          Object.assign(draft.theme, patch)
        },
        opts ?? { key: `theme-${Object.keys(patch).join('-')}` },
      )
    },

    applyThemePreset: (theme) => {
      const state = get()
      commit(
        (draft) => {
          draft.theme = { ...theme }
        },
        { history: true },
        { selection: state.selection },
      )
      lastHistoryKey = null
    },

    setDeckDescription: (description) => {
      commit(
        (draft) => {
          draft.meta.description = description
        },
        { key: 'meta-description' },
      )
    },

    setAuthor: (author) => {
      commit(
        (draft) => {
          draft.meta.author = author || undefined
        },
        { key: 'meta-author' },
      )
    },

    setTool: (tool) => set({ tool, editingId: null }),

    setInspectorTab: (tab) => set({ inspectorTab: tab }),

    setView: (view) => set({ view, editingId: null }),

    setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(4, zoom)) }),

    setPan: (pan) => set({ pan }),

    requestFit: () => set((state) => ({ fitSignal: state.fitSignal + 1 })),

    toggleGrid: () => set((state) => ({ grid: !state.grid })),

    toggleSnap: () => set((state) => ({ snap: !state.snap })),

    toggleLeft: () => set((state) => ({ leftOpen: !state.leftOpen })),

    toggleRight: () => set((state) => ({ rightOpen: !state.rightOpen })),

    setShowSlideNames: (show) => {
      writeBoolPref(SHOW_SLIDE_NAMES_KEY, show)
      set({ showSlideNames: show })
    },

    setPaletteOpen: (open) => set({ paletteOpen: open }),

    setShortcutsOpen: (open) => set({ shortcutsOpen: open }),

    setExportOpen: (open) => set({ exportOpen: open }),

    setDeckSettingsOpen: (open) => set({ deckSettingsOpen: open }),

    setGitDiffOpen: (open) => set({ gitDiffOpen: open }),

    setUpdateOpen: (open) => set({ updateOpen: open }),

    startPresentation: (index) => {
      const state = get()
      if (!state.deck.slides.length) {
        get().notify('発表するスライドがありません', 'info')
        return
      }
      const current = Math.max(
        0,
        state.deck.slides.findIndex((s) => s.id === state.currentSlideId),
      )
      set({ presenting: true, presentIndex: index ?? current })
    },

    stopPresentation: () => set({ presenting: false }),

    setPresentIndex: (index) => {
      const max = get().deck.slides.length - 1
      set({ presentIndex: Math.max(0, Math.min(max, index)) })
    },

    setFileName: (name) => set({ fileName: name }),

    setFilePath: (path) => set({ filePath: path }),

    setFileHandle: (handle) => set({ fileHandle: handle }),

    markSaved: (savedAt, diskText, opts) => {
      const stamp = savedAt ?? new Date().toISOString()
      set((state) => ({
        dirty: opts?.keepDirty ? state.dirty : false,
        savedAt: stamp,
        diskText: diskText ?? state.diskText,
        deck: { ...state.deck, meta: { ...state.deck.meta, updatedAt: stamp } },
      }))
    },

    setDiskText: (text) => set({ diskText: text }),

    setImportError: (message) => set({ importError: message }),

    notify: (message, kind = 'info') => {
      toastSeq += 1
      set({ toast: { id: toastSeq, message, kind } })
    },

    clearToast: () => set({ toast: null }),
  }
})

export function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'untitled-deck'
  )
}

export function currentSlide(state: EditorState): Slide | undefined {
  return state.deck.slides.find((s) => s.id === state.currentSlideId)
}

export function currentSlideIndex(state: EditorState): number {
  return state.deck.slides.findIndex((s) => s.id === state.currentSlideId)
}

export function selectedElementList(state: EditorState): Element[] {
  return selectedElements(state.deck, state.currentSlideId, state.selection)
}

export function slideIndexOf(state: EditorState, id: string): number {
  return state.deck.slides.findIndex((s) => s.id === id)
}

export type { EditorState }
