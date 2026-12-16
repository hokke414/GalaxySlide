import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { useEditor } from '../store/editor'
import { SlideView } from '../render/SlideView'
import { SelectionLayer, rotatedBounds } from './SelectionLayer'
import { Toolbar } from './Toolbar'
import {
  boundsOf,
  clamp,
  rectIntersects,
  resizeRect,
  snapMove,
  snapResize,
  type Guide,
  type Rect,
  type ResizeHandle,
} from '../lib/geometry'
import type { Deck, Element, Slide } from '../model/types'
import { makeCode, makeShape, makeTable, makeText } from '../model/defaults'
import { resolveTheme } from '../model/theme'
import { insertImageFile, replaceElementImage } from '../lib/insert'

/** Elements selected by a marquee rectangle. Hidden and locked elements are skipped. */
export function marqueeHitIds(elements: Element[], rect: Rect): string[] {
  return elements
    .filter((el) => !el.hidden && !el.locked && rectIntersects(rotatedBounds(el), rect))
    .map((el) => el.id)
}

interface DragMoveState {
  kind: 'move'
  start: { x: number; y: number }
  bounds: Rect
  ids: string[]
  starts: { id: string; x: number; y: number }[]
  targets: Rect[]
  key: string
}

interface DragResizeState {
  kind: 'resize'
  start: { x: number; y: number }
  bounds: Rect
  handle: ResizeHandle
  starts: { id: string; x: number; y: number; w: number; h: number }[]
  targets: Rect[]
  key: string
}

interface DragRotateState {
  kind: 'rotate'
  center: { x: number; y: number }
  startAngle: number
  starts: { id: string; x: number; y: number; w: number; h: number; rotation: number }[]
  group: boolean
  key: string
}

const normRect = (a: { x: number; y: number }, b: { x: number; y: number }): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(b.x - a.x),
  h: Math.abs(b.y - a.y),
})

const isTypingTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

export function Canvas() {
  const deck = useEditor((s) => s.deck)
  const currentSlideId = useEditor((s) => s.currentSlideId)
  const selection = useEditor((s) => s.selection)
  const editingId = useEditor((s) => s.editingId)
  const tool = useEditor((s) => s.tool)
  const zoom = useEditor((s) => s.zoom)
  const pan = useEditor((s) => s.pan)
  const fitSignal = useEditor((s) => s.fitSignal)
  const grid = useEditor((s) => s.grid)
  const setZoom = useEditor((s) => s.setZoom)
  const setPan = useEditor((s) => s.setPan)
  const setEditing = useEditor((s) => s.setEditing)
  const addElement = useEditor((s) => s.addElement)
  const updateElement = useEditor((s) => s.updateElement)
  const select = useEditor((s) => s.select)
  const clearSelection = useEditor((s) => s.clearSelection)
  const addSlide = useEditor((s) => s.addSlide)
  const setTool = useEditor((s) => s.setTool)
  const setInspectorTab = useEditor((s) => s.setInspectorTab)

  const slide = deck.slides.find((s) => s.id === currentSlideId)
  const elements = slide?.elements ?? []
  const selectedElements = elements.filter((e) => selection.includes(e.id))
  const editingElement = editingId ? elements.find((e) => e.id === editingId) : undefined

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const spaceRef = useRef(false)
  const autoFitRef = useRef(true)
  const editorRef = useRef<HTMLTextAreaElement | null>(null)

  const [guides, setGuides] = useState<Guide[]>([])
  const [marquee, setMarquee] = useState<Rect | null>(null)
  const [panning, setPanning] = useState(false)
  const [dropActive, setDropActive] = useState(false)

  const { width, height } = deck.size

  const fit = useCallback(() => {
    const vp = viewportRef.current
    if (!vp) return
    const padding = 64
    const z = clamp(
      Math.min((vp.clientWidth - padding) / width, (vp.clientHeight - padding) / height),
      0.05,
      2.5,
    )
    useEditor.getState().setZoom(z)
    useEditor.getState().setPan({
      x: (vp.clientWidth - width * z) / 2,
      y: (vp.clientHeight - height * z) / 2,
    })
    autoFitRef.current = true
  }, [width, height])

  useEffect(() => {
    const id = requestAnimationFrame(fit)
    return () => cancelAnimationFrame(id)
  }, [fit])

  useEffect(() => {
    const vp = viewportRef.current
    if (!vp) return
    const ro = new ResizeObserver(() => {
      if (autoFitRef.current) fit()
    })
    ro.observe(vp)
    return () => ro.disconnect()
  }, [fit])

  useEffect(() => {
    if (fitSignal > 0) fit()
  }, [fitSignal, fit])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) spaceRef.current = true
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])

  useEffect(() => {
    const vp = viewportRef.current
    if (!vp) return
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement | null)?.closest('.text-editor')) return
      e.preventDefault()
      autoFitRef.current = false
      const state = useEditor.getState()
      if (e.ctrlKey || e.metaKey) {
        const rect = vp.getBoundingClientRect()
        const factor = Math.exp(-e.deltaY * 0.0022)
        const next = clamp(state.zoom * factor, 0.08, 4)
        const sx = (e.clientX - rect.left - state.pan.x) / state.zoom
        const sy = (e.clientY - rect.top - state.pan.y) / state.zoom
        state.setZoom(next)
        state.setPan({
          x: e.clientX - rect.left - sx * next,
          y: e.clientY - rect.top - sy * next,
        })
      } else {
        state.setPan({ x: state.pan.x - e.deltaX, y: state.pan.y - e.deltaY })
      }
    }
    vp.addEventListener('wheel', onWheel, { passive: false })
    return () => vp.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    if (!editingId) return
    const timer = setTimeout(() => {
      const el = editorRef.current
      if (el) {
        el.focus()
        el.setSelectionRange(el.value.length, el.value.length)
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [editingId])

  const toSlide = useCallback(
    (clientX: number, clientY: number) => {
      const stage = stageRef.current
      if (!stage) return { x: 0, y: 0 }
      const r = stage.getBoundingClientRect()
      return { x: (clientX - r.left) / zoom, y: (clientY - r.top) / zoom }
    },
    [zoom],
  )

  const zoomTo = (next: number) => {
    const vp = viewportRef.current
    if (!vp) return
    const state = useEditor.getState()
    const z = clamp(next, 0.08, 4)
    const c = { x: vp.clientWidth / 2, y: vp.clientHeight / 2 }
    const sx = (c.x - state.pan.x) / state.zoom
    const sy = (c.y - state.pan.y) / state.zoom
    autoFitRef.current = false
    state.setZoom(z)
    state.setPan({ x: c.x - sx * z, y: c.y - sy * z })
  }

  const onPointerDownCapture = (e: React.PointerEvent) => {
    if (e.button === 1 || (e.button === 0 && spaceRef.current)) {
      e.preventDefault()
      e.stopPropagation()
      const startClient = { x: e.clientX, y: e.clientY }
      const startPan = { ...useEditor.getState().pan }
      autoFitRef.current = false
      setPanning(true)
      const move = (ev: PointerEvent) => {
        useEditor.getState().setPan({
          x: startPan.x + ev.clientX - startClient.x,
          y: startPan.y + ev.clientY - startClient.y,
        })
      }
      const up = () => {
        setPanning(false)
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', up)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
    }
  }

  const createAt = (e: React.PointerEvent) => {
    if (!slide) return
    const p = toSlide(e.clientX, e.clientY)
    const state = useEditor.getState()
    const place = (el: Element) => {
      const x = clamp(p.x - el.w / 2, 0, width - el.w)
      const y = clamp(p.y - el.h / 2, 0, height - el.h)
      el.x = x
      el.y = y
    }
    if (tool.type === 'text') {
      const el = makeText({
        x: clamp(p.x, 0, width - 520),
        y: clamp(p.y, 0, height - 100),
        w: Math.min(560, width - clamp(p.x, 0, width - 520) - 16),
        h: 110,
        text: 'テキストを入力',
        name: 'テキスト',
        style: {
          fontSize: 40,
          fontWeight: 600,
          color: '$text',
          align: 'left',
          valign: 'top',
          lineHeight: 1.3,
          fontFamily: '$headingFont',
        },
      })
      addElement(el)
      setEditing(el.id)
      return
    }
    if (tool.type === 'shape') {
      const el = makeShape(tool.shape)
      place(el)
      addElement(el)
      return
    }
    if (tool.type === 'code') {
      const el = makeCode()
      place(el)
      addElement(el)
      return
    }
    if (tool.type === 'table') {
      const el = makeTable()
      place(el)
      addElement(el)
      return
    }
    state.setTool({ type: 'select', shape: tool.shape })
  }

  const startMarquee = (e: React.PointerEvent) => {
    if (!slide) return
    const startPoint = toSlide(e.clientX, e.clientY)
    const additive = e.shiftKey
    if (!additive) clearSelection()
    setMarquee({ x: startPoint.x, y: startPoint.y, w: 0, h: 0 })
    let moved = false
    const move = (ev: PointerEvent) => {
      const cur = toSlide(ev.clientX, ev.clientY)
      const rect = normRect(startPoint, cur)
      if (rect.w > 3 || rect.h > 3) moved = true
      setMarquee(rect)
    }
    const up = (ev: PointerEvent) => {
      setMarquee(null)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (!moved) return
      const cur = toSlide(ev.clientX, ev.clientY)
      const rect = normRect(startPoint, cur)
      const elements =
        useEditor
          .getState()
          .deck.slides.find((s) => s.id === currentSlideId)
          ?.elements ?? []
      const hits = marqueeHitIds(elements, rect)
      if (hits.length) select(hits, additive)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const startMove = (e: React.PointerEvent, ids: string[]) => {
    if (!slide) return
    const els = slide.elements.filter((el) => ids.includes(el.id) && !el.locked && !el.hidden)
    if (!els.length) return
    const startPoint = toSlide(e.clientX, e.clientY)
    const bounds = boundsOf(els.map(rotatedBounds))
    const targets = slide.elements
      .filter((el) => !ids.includes(el.id) && !el.hidden)
      .map(rotatedBounds)
    const state: DragMoveState = {
      kind: 'move',
      start: startPoint,
      bounds,
      ids,
      starts: els.map((el) => ({ id: el.id, x: el.x, y: el.y })),
      targets,
      key: `move-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    }

    const move = (ev: PointerEvent) => {
      const p = toSlide(ev.clientX, ev.clientY)
      let dx = p.x - startPoint.x
      let dy = p.y - startPoint.y
      const live = useEditor.getState()
      if (live.snap) {
        const res = snapMove(
          { ...bounds, x: bounds.x + dx, y: bounds.y + dy },
          targets,
          useEditor.getState().deck.size,
          6 / live.zoom,
        )
        dx += res.dx
        dy += res.dy
        setGuides(res.guides)
      } else {
        setGuides([])
      }
      live.updateElements(
        state.starts.map((s) => ({ id: s.id, patch: { x: s.x + dx, y: s.y + dy } as Partial<Element> })),
        { key: state.key, coalesce: 'always' },
      )
    }
    const up = () => {
      setGuides([])
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const startResize = (handle: ResizeHandle, e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    if (!slide) return
    const state = useEditor.getState()
    const els = slide.elements.filter((el) => state.selection.includes(el.id) && !el.locked)
    if (!els.length) return
    const single = els.length === 1
    const bounds = single
      ? { x: els[0].x, y: els[0].y, w: els[0].w, h: els[0].h }
      : boundsOf(els.map(rotatedBounds))
    if (bounds.w < 1 || bounds.h < 1) return
    const startPoint = toSlide(e.clientX, e.clientY)
    const targets = slide.elements
      .filter((el) => !state.selection.includes(el.id) && !el.hidden)
      .map(rotatedBounds)
    const drag: DragResizeState = {
      kind: 'resize',
      start: startPoint,
      bounds,
      handle,
      starts: els.map((el) => ({ id: el.id, x: el.x, y: el.y, w: el.w, h: el.h })),
      targets,
      key: `resize-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    }

    const move = (ev: PointerEvent) => {
      const p = toSlide(ev.clientX, ev.clientY)
      let rect = resizeRect(
        bounds,
        handle,
        p.x - startPoint.x,
        p.y - startPoint.y,
        ev.shiftKey,
      )
      const live = useEditor.getState()
      if (live.snap && !ev.shiftKey) {
        const snapped = snapResize(
          rect,
          handle,
          targets,
          live.deck.size,
          6 / live.zoom,
        )
        rect = snapped.rect
        setGuides(snapped.guides)
      } else {
        setGuides([])
      }
      if (single) {
        live.updateElements(
          [{ id: els[0].id, patch: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } }],
          { key: drag.key, coalesce: 'always' },
        )
      } else {
        const sx = rect.w / bounds.w
        const sy = rect.h / bounds.h
        live.updateElements(
          drag.starts.map((s) => ({
            id: s.id,
            patch: {
              x: rect.x + (s.x - bounds.x) * sx,
              y: rect.y + (s.y - bounds.y) * sy,
              w: Math.max(8, s.w * sx),
              h: Math.max(8, s.h * sy),
            } as Partial<Element>,
          })),
          { key: drag.key, coalesce: 'always' },
        )
      }
    }
    const up = () => {
      setGuides([])
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const startRotate = (e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    if (!slide) return
    const state = useEditor.getState()
    const els = slide.elements.filter((el) => state.selection.includes(el.id) && !el.locked)
    if (!els.length) return
    const group = els.length > 1
    const bounds = group
      ? boundsOf(els.map(rotatedBounds))
      : { x: els[0].x, y: els[0].y, w: els[0].w, h: els[0].h }
    const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }
    const p = toSlide(e.clientX, e.clientY)
    const startAngle = Math.atan2(p.y - center.y, p.x - center.x)
    const drag: DragRotateState = {
      kind: 'rotate',
      center,
      startAngle,
      group,
      starts: els.map((el) => ({
        id: el.id,
        x: el.x,
        y: el.y,
        w: el.w,
        h: el.h,
        rotation: el.rotation ?? 0,
      })),
      key: `rotate-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    }

    const move = (ev: PointerEvent) => {
      const pt = toSlide(ev.clientX, ev.clientY)
      const angle = Math.atan2(pt.y - center.y, pt.x - center.x)
      let delta = ((angle - startAngle) * 180) / Math.PI
      if (ev.shiftKey) delta = Math.round(delta / 15) * 15
      const live = useEditor.getState()
      live.updateElements(
        drag.starts.map((s) => {
          if (!drag.group) {
            const rotation = ev.shiftKey ? Math.round((s.rotation + delta) / 15) * 15 : s.rotation + delta
            return { id: s.id, patch: { rotation } as Partial<Element> }
          }
          const rad = (delta * Math.PI) / 180
          const cos = Math.cos(rad)
          const sin = Math.sin(rad)
          const ec = { x: s.x + s.w / 2, y: s.y + s.h / 2 }
          const dx = ec.x - center.x
          const dy = ec.y - center.y
          const nc = {
            x: center.x + dx * cos - dy * sin,
            y: center.y + dx * sin + dy * cos,
          }
          return {
            id: s.id,
            patch: {
              rotation: s.rotation + delta,
              x: nc.x - s.w / 2,
              y: nc.y - s.h / 2,
            } as Partial<Element>,
          }
        }),
        { key: drag.key, coalesce: 'always' },
      )
    }
    const up = () => {
      setGuides([])
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const onHitPointerDown = (e: React.PointerEvent, element: Element) => {
    e.stopPropagation()
    if (e.button !== 0 || spaceRef.current) return
    e.preventDefault()
    const state = useEditor.getState()
    if (element.locked) {
      select([element.id])
      return
    }
    let ids: string[]
    if (e.shiftKey) {
      if (state.selection.includes(element.id)) {
        ids = state.selection.filter((id) => id !== element.id)
        select(ids)
        return
      }
      ids = [...state.selection, element.id]
    } else if (state.selection.includes(element.id)) {
      ids = state.selection
    } else {
      ids = [element.id]
    }
    ids = ids.filter((id) => {
      const el = slide?.elements.find((x) => x.id === id)
      return el && !el.locked && !el.hidden
    })
    if (!ids.length) return
    select(ids)
    startMove(e, ids)
  }

  const onHitDoubleClick = (e: React.MouseEvent, element: Element) => {
    e.stopPropagation()
    if (element.locked) return
    if (element.type === 'text' || element.type === 'code') {
      setEditing(element.id)
    } else if (element.type === 'image') {
      void replaceElementImage(element.id)
    } else if (element.type === 'table') {
      select([element.id])
      setInspectorTab('design')
    }
  }

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || spaceRef.current) return
    const target = e.target as HTMLElement
    if (target.closest('.canvas-toolbar, .canvas-zoom, .canvas-hint, .modal-backdrop')) return
    const inside = !!target.closest('.slide-shell')
    if (!inside) {
      if (tool.type === 'select') clearSelection()
      return
    }
    if (tool.type === 'select') {
      startMarquee(e)
    } else {
      createAt(e)
    }
  }

  const addSlideHere = () => addSlide()

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDropActive(false)
    if (!slide) return
    const files = Array.from(e.dataTransfer.files ?? [])
    if (!files.length) return
    const point = toSlide(e.clientX, e.clientY)
    let offset = 0
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        try {
          await insertImageFile(file, {
            x: clamp(point.x + offset, 0, width),
            y: clamp(point.y + offset, 0, height),
          })
          offset += 28
        } catch (err) {
          useEditor.getState().notify((err as Error).message, 'error')
        }
      } else if (/\.(glx|json)$/i.test(file.name)) {
        if (useEditor.getState().dirty) {
          const ok = window.confirm('未保存の変更があります。ドロップしたファイルを開きますか？')
          if (!ok) continue
        }
        const text = await file.text()
        const ok = useEditor.getState().importDeckText(text, { fileName: file.name })
        if (ok) useEditor.getState().notify(`${file.name} を開きました`, 'success')
      } else if (/\.pptx$/i.test(file.name)) {
        if (useEditor.getState().dirty) {
          const ok = window.confirm('未保存の変更があります。PPTXを読み込みますか？')
          if (!ok) continue
        }
        try {
          const [{ importPptx }, { stopFileWatch }] = await Promise.all([
            import('../lib/pptxImport'),
            import('../lib/fileActions'),
          ])
          const result = await importPptx(await file.arrayBuffer(), file.name)
          stopFileWatch()
          useEditor.getState().openDeck(result.deck, {
            fileName: file.name.replace(/\.pptx$/i, '.glx'),
            fileHandle: null,
            markClean: false,
          })
          useEditor.getState().notify(`${file.name} を読み込みました`, 'success')
        } catch (err) {
          useEditor.getState().notify(`PPTXを読み込めませんでした: ${(err as Error).message}`, 'error')
        }
      } else {
        useEditor.getState().notify('画像 / .glx / .pptx をドロップしてください', 'error')
      }
    }
  }

  if (!slide) {
    return (
      <div className="canvas-area">
        <div className="empty-canvas">
          <div style={{ textAlign: 'center' }}>
            <div style={{ color: 'var(--muted)', marginBottom: 12, fontSize: 13 }}>
              スライドがありません
            </div>
            <button className="btn primary" onClick={addSlideHere}>
              <Plus size={14} /> スライドを追加
            </button>
          </div>
        </div>
      </div>
    )
  }

  const theme = deck.theme
  const visibleSlide: Slide = editingElement
    ? { ...slide, elements: slide.elements.filter((el) => el.id !== editingElement.id) }
    : slide

  const editingStyle = editingElement ? textEditorStyle(editingElement, deck) : null

  return (
    <div
      className={`canvas-area ${dropActive ? 'dragging-file' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDropActive(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDropActive(false)
      }}
      onDrop={(e) => void handleDrop(e)}
    >
      <div
        className={`canvas-viewport ${panning ? 'panning' : ''}`}
        ref={viewportRef}
        onPointerDownCapture={onPointerDownCapture}
        onPointerDown={onCanvasPointerDown}
        style={{
          cursor: spaceRef.current ? 'grab' : tool.type === 'select' ? 'default' : 'crosshair',
        }}
      >
        <div
          className="stage"
          ref={stageRef}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <div
            className={`slide-shell ${grid ? 'grid-on' : ''}`}
            style={{ width, height }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) {
                e.stopPropagation()
                onCanvasPointerDown(e)
              }
            }}
          >
            <SlideView deck={deck} slide={visibleSlide} />

            <div className="hits" style={{ pointerEvents: 'none' }}>
              {slide.elements
                .filter((el) => !el.hidden)
                .map((el) => {
                  // Locked images (template backgrounds) stay selectable from the
                  // layers panel but do not intercept canvas clicks.
                  const lockedImage = !!el.locked && el.type === 'image'
                  return (
                    <div
                      key={el.id}
                      className={`hit ${el.locked ? 'locked' : ''}`}
                      data-element-id={el.id}
                      style={{
                        left: el.x,
                        top: el.y,
                        width: el.w,
                        height: el.h,
                        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                        pointerEvents: tool.type === 'select' && !lockedImage ? 'auto' : 'none',
                      }}
                      onPointerDown={(e) => onHitPointerDown(e, el)}
                      onDoubleClick={(e) => onHitDoubleClick(e, el)}
                    />
                  )
                })}
            </div>

            <SelectionLayer
              elements={editingId ? [] : selectedElements}
              zoom={zoom}
              onResizeStart={startResize}
              onRotateStart={startRotate}
            />

            {editingElement && editingStyle && (
              <div
                style={editingStyle.wrapper}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <textarea
                  ref={editorRef}
                  style={editingStyle.textarea}
                  value={
                    editingElement.type === 'text'
                      ? editingElement.text
                      : editingElement.type === 'code'
                        ? editingElement.code
                        : ''
                  }
                  spellCheck={false}
                  wrap={editingElement.type === 'code' ? 'off' : 'soft'}
                  onChange={(e) => {
                    const value = e.target.value
                    if (editingElement.type === 'text') {
                      updateElement(
                        editingElement.id,
                        { text: value } as Partial<Element>,
                        { key: `text-${editingElement.id}` },
                      )
                    } else if (editingElement.type === 'code') {
                      updateElement(
                        editingElement.id,
                        { code: value } as Partial<Element>,
                        { key: `code-${editingElement.id}` },
                      )
                    }
                  }}
                  onBlur={() => setEditing(null)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
                      e.preventDefault()
                      setEditing(null)
                    }
                  }}
                />
              </div>
            )}

            {guides.map((g, i) =>
              g.axis === 'x' ? (
                <div
                  key={`gx-${i}`}
                  className="sel-guide v"
                  style={{ left: g.position, width: 1 / zoom }}
                />
              ) : (
                <div
                  key={`gy-${i}`}
                  className="sel-guide h"
                  style={{ top: g.position, height: 1 / zoom }}
                />
              ),
            )}

            {marquee && (
              <div
                className="marquee"
                style={{
                  left: marquee.x,
                  top: marquee.y,
                  width: marquee.w,
                  height: marquee.h,
                  borderWidth: 1 / zoom,
                }}
              />
            )}
          </div>
        </div>

        <Toolbar />

        <div className="canvas-zoom">
          <button
            className="icon-btn sm"
            title="縮小"
            onClick={() => zoomTo(useEditor.getState().zoom / 1.2)}
          >
            <Minus size={14} />
          </button>
          <span className="zoom-value" title="クリックで全体表示" onClick={() => fit()}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            className="icon-btn sm"
            title="拡大"
            onClick={() => zoomTo(useEditor.getState().zoom * 1.2)}
          >
            <Plus size={14} />
          </button>
          <div className="toolbar-sep" />
          <button className="icon-btn sm" title="全体表示 (⌘0)" onClick={() => fit()}>
            <Maximize2 size={13} />
          </button>
        </div>

        <div className="canvas-hint">
          <span>Space ドラッグで移動</span>
          <span>⌘ / Ctrl + スクロールでズーム</span>
        </div>
      </div>
    </div>
  )
}

function textEditorStyle(element: Element, deck: Deck) {
  const theme = deck.theme
  const base: CSSProperties = {
    position: 'absolute',
    left: element.x,
    top: element.y,
    width: element.w,
    height: element.h,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
    transformOrigin: 'center center',
    zIndex: 8,
    boxSizing: 'border-box',
    border: '1px solid var(--accent)',
    borderRadius: element.type === 'text' ? element.radius ?? 0 : element.type === 'code' ? element.radius ?? 0 : 0,
    background:
      element.type === 'text'
        ? resolveTheme(element.fill, theme, 'transparent')
        : element.type === 'code'
          ? resolveTheme(element.fill, theme, theme.surface)
          : 'transparent',
    boxShadow: '0 0 0 3px rgba(139,156,255,.16)',
    display: 'flex',
    overflow: 'hidden',
  }

  if (element.type === 'text') {
    const s = element.style
    return {
      wrapper: base,
      textarea: {
        flex: 1,
        width: '100%',
        height: '100%',
        resize: 'none',
        border: 0,
        outline: 'none',
        background: 'transparent',
        padding: element.padding ?? 0,
        color: resolveTheme(s.color, theme, theme.text),
        fontFamily: resolveTheme(s.fontFamily ?? '$font', theme),
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        fontStyle: s.italic ? 'italic' : undefined,
        textDecoration: s.underline ? 'underline' : undefined,
        lineHeight: s.lineHeight,
        letterSpacing: s.letterSpacing ? `${s.letterSpacing}px` : undefined,
        textAlign: s.align,
        overflow: 'auto',
        boxSizing: 'border-box',
      } as CSSProperties,
    }
  }

  if (element.type === 'code') {
    return {
      wrapper: base,
      textarea: {
        flex: 1,
        width: '100%',
        height: '100%',
        resize: 'none',
        border: 0,
        outline: 'none',
        background: 'transparent',
        padding: element.padding ?? 24,
        color: resolveTheme(element.color, theme, theme.text),
        fontFamily: theme.monoFont,
        fontSize: element.fontSize ?? 18,
        lineHeight: 1.6,
        whiteSpace: 'pre',
        overflow: 'auto',
        boxSizing: 'border-box',
      } as CSSProperties,
    }
  }

  return {
    wrapper: base,
    textarea: {
      flex: 1,
      resize: 'none',
      border: 0,
      outline: 'none',
      background: 'transparent',
    } as CSSProperties,
  }
}
