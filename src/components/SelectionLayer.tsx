import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Element } from '../model/types'
import { boundsOf, rotatePoint, type Rect, type ResizeHandle } from '../lib/geometry'

export function rotatedBounds(e: Element): Rect {
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  const angle = e.rotation ?? 0
  if (!angle) return { x: e.x, y: e.y, w: e.w, h: e.h }
  const corners = [
    { x: e.x, y: e.y },
    { x: e.x + e.w, y: e.y },
    { x: e.x + e.w, y: e.y + e.h },
    { x: e.x, y: e.y + e.h },
  ].map((p) => rotatePoint(p, { x: cx, y: cy }, angle))
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  }
}

const HANDLES: { handle: ResizeHandle; x: number; y: number; cursor: string }[] = [
  { handle: 'nw', x: 0, y: 0, cursor: 'nwse-resize' },
  { handle: 'n', x: 0.5, y: 0, cursor: 'ns-resize' },
  { handle: 'ne', x: 1, y: 0, cursor: 'nesw-resize' },
  { handle: 'e', x: 1, y: 0.5, cursor: 'ew-resize' },
  { handle: 'se', x: 1, y: 1, cursor: 'nwse-resize' },
  { handle: 's', x: 0.5, y: 1, cursor: 'ns-resize' },
  { handle: 'sw', x: 0, y: 1, cursor: 'nesw-resize' },
  { handle: 'w', x: 0, y: 0.5, cursor: 'ew-resize' },
]

export function SelectionLayer({
  elements,
  zoom,
  onResizeStart,
  onRotateStart,
}: {
  elements: Element[]
  zoom: number
  onResizeStart: (handle: ResizeHandle, e: ReactPointerEvent) => void
  onRotateStart: (e: ReactPointerEvent) => void
}) {
  if (!elements.length) return null
  const single = elements.length === 1
  const bbox = single ? rotatedBounds(elements[0]) : boundsOf(elements.map(rotatedBounds))
  const element = elements[0]
  const locked = elements.every((e) => e.locked)
  const rotated = single ? (element.rotation ?? 0) !== 0 : false
  const showHandles = !locked && !rotated
  const hs = 9 / zoom
  const border = 1 / zoom

  const center = { x: bbox.x + bbox.w / 2, y: bbox.y + bbox.h / 2 }
  const rotatePointPos = single
    ? rotatePoint(
        { x: element.x + element.w / 2, y: element.y - 26 / zoom },
        { x: element.x + element.w / 2, y: element.y + element.h / 2 },
        element.rotation ?? 0,
      )
    : { x: center.x, y: bbox.y - 26 / zoom }

  return (
    <div className="sel-layer">
      {!single &&
        elements.map((e) => (
          <div
            key={e.id}
            className="sel-box"
            style={{
              left: e.x,
              top: e.y,
              width: e.w,
              height: e.h,
              borderWidth: border,
              transform: e.rotation ? `rotate(${e.rotation}deg)` : undefined,
              opacity: 0.55,
            }}
          />
        ))}

      {single ? (
        <div
          className="sel-box"
          style={{
            left: element.x,
            top: element.y,
            width: element.w,
            height: element.h,
            borderWidth: border,
            borderColor: locked ? '#fbbf24' : undefined,
            transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
          }}
        />
      ) : (
        <div
          className="sel-box multi"
          style={{
            left: bbox.x,
            top: bbox.y,
            width: bbox.w,
            height: bbox.h,
            borderWidth: border,
            borderColor: locked ? '#fbbf24' : undefined,
          }}
        />
      )}

      {showHandles &&
        HANDLES.map((h) => (
          <div
            key={h.handle}
            className="sel-handle"
            style={{
              left: bbox.x + bbox.w * h.x,
              top: bbox.y + bbox.h * h.y,
              width: hs,
              height: hs,
              borderWidth: border,
              transform: 'translate(-50%, -50%)',
              cursor: h.cursor,
            }}
            onPointerDown={(e) => onResizeStart(h.handle, e)}
          />
        ))}

      {!locked && (
        <div
          className="sel-rotate"
          title="回転（Shiftで15°刻み）"
          style={{
            left: rotatePointPos.x,
            top: rotatePointPos.y,
            width: 12 / zoom,
            height: 12 / zoom,
            borderWidth: border,
          }}
          onPointerDown={(e) => onRotateStart(e)}
        />
      )}
    </div>
  )
}
