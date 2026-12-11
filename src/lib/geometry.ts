export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export interface Guide {
  axis: 'x' | 'y'
  position: number
}

export interface SlideSize {
  width: number
  height: number
}

export const boundsOf = (rects: Rect[]): Rect => {
  if (!rects.length) return { x: 0, y: 0, w: 0, h: 0 }
  const minX = Math.min(...rects.map((r) => r.x))
  const minY = Math.min(...rects.map((r) => r.y))
  const maxX = Math.max(...rects.map((r) => r.x + r.w))
  const maxY = Math.max(...rects.map((r) => r.y + r.h))
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export const rectIntersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

export const rectContains = (outer: Rect, inner: Rect): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h

const targetLines = (targets: Rect[], slide: SlideSize, axis: 'x' | 'y') => {
  const lines: number[] = axis === 'x' ? [0, slide.width / 2, slide.width] : [0, slide.height / 2, slide.height]
  for (const t of targets) {
    if (axis === 'x') lines.push(t.x, t.x + t.w / 2, t.x + t.w)
    else lines.push(t.y, t.y + t.h / 2, t.y + t.h)
  }
  return lines
}

interface BestSnap {
  delta: number
  line: number | null
  distance: number
}

function bestSnap(
  movingLines: number[],
  targets: number[],
  threshold: number,
): BestSnap {
  let best: BestSnap = { delta: 0, line: null, distance: Infinity }
  for (const m of movingLines) {
    for (const t of targets) {
      const d = Math.abs(t - m)
      if (d <= threshold && d < best.distance) {
        best = { delta: t - m, line: t, distance: d }
      }
    }
  }
  return best
}

/**
 * Snap a moving selection to element edges/centres and slide edges/centre.
 * Returns the offset to apply plus guide lines to draw.
 */
export function snapMove(
  rect: Rect,
  targets: Rect[],
  slide: SlideSize,
  threshold: number,
): { dx: number; dy: number; guides: Guide[] } {
  const guides: Guide[] = []
  const xSnap = bestSnap(
    [rect.x, rect.x + rect.w / 2, rect.x + rect.w],
    targetLines(targets, slide, 'x'),
    threshold,
  )
  const ySnap = bestSnap(
    [rect.y, rect.y + rect.h / 2, rect.y + rect.h],
    targetLines(targets, slide, 'y'),
    threshold,
  )
  if (xSnap.line !== null) guides.push({ axis: 'x', position: xSnap.line })
  if (ySnap.line !== null) guides.push({ axis: 'y', position: ySnap.line })
  return { dx: xSnap.delta, dy: ySnap.delta, guides }
}

export function resizeRect(
  start: Rect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  preserveAspect = false,
): Rect {
  let left = start.x
  let top = start.y
  let right = start.x + start.w
  let bottom = start.y + start.h

  if (handle.includes('w')) left += dx
  if (handle.includes('e')) right += dx
  if (handle.includes('n')) top += dy
  if (handle.includes('s')) bottom += dy

  const MIN = 8
  if (right - left < MIN) {
    if (handle.includes('w')) left = right - MIN
    else right = left + MIN
  }
  if (bottom - top < MIN) {
    if (handle.includes('n')) top = bottom - MIN
    else bottom = top + MIN
  }

  if (preserveAspect && handle.length === 2) {
    const ar = start.w / Math.max(1, start.h)
    let w = right - left
    let h = bottom - top
    if (w / ar > h) h = w / ar
    else w = h * ar
    if (handle.includes('w')) left = right - w
    else right = left + w
    if (handle.includes('n')) top = bottom - h
    else bottom = top + h
  }

  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** Snap only the edges that the active resize handle moves. */
export function snapResize(
  rect: Rect,
  handle: ResizeHandle,
  targets: Rect[],
  slide: SlideSize,
  threshold: number,
): { rect: Rect; guides: Guide[] } {
  const guides: Guide[] = []
  let { x, y, w, h } = rect
  const xTargets = targetLines(targets, slide, 'x')
  const yTargets = targetLines(targets, slide, 'y')

  if (handle.includes('w')) {
    const snap = bestSnap([x], xTargets, threshold)
    if (snap.line !== null) {
      const nx = snap.line
      if (x + w - nx >= 8) {
        w = x + w - nx
        x = nx
        guides.push({ axis: 'x', position: snap.line })
      }
    }
  }
  if (handle.includes('e')) {
    const snap = bestSnap([x + w], xTargets, threshold)
    if (snap.line !== null && snap.line - x >= 8) {
      w = snap.line - x
      guides.push({ axis: 'x', position: snap.line })
    }
  }
  if (handle.includes('n')) {
    const snap = bestSnap([y], yTargets, threshold)
    if (snap.line !== null) {
      const ny = snap.line
      if (y + h - ny >= 8) {
        h = y + h - ny
        y = ny
        guides.push({ axis: 'y', position: snap.line })
      }
    }
  }
  if (handle.includes('s')) {
    const snap = bestSnap([y + h], yTargets, threshold)
    if (snap.line !== null && snap.line - y >= 8) {
      h = snap.line - y
      guides.push({ axis: 'y', position: snap.line })
    }
  }
  return { rect: { x, y, w, h }, guides }
}

export const rotatePoint = (point: Point, center: Point, degrees: number): Point => {
  const rad = (degrees * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = point.x - center.x
  const dy = point.y - center.y
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  }
}

export const elementCenter = (rect: Rect): Point => ({
  x: rect.x + rect.w / 2,
  y: rect.y + rect.h / 2,
})

export const round = (n: number, digits = 1): number => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

export const clamp = (n: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, n))
