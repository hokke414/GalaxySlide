import { renderToStaticMarkup } from 'react-dom/server'
import type {
  CodeElement,
  Deck,
  DeckTheme,
  Element,
  IconElement,
  ImageElement,
  ShapeElement,
  TableElement,
  TextElement,
} from '../model/types'
import { resolveTheme } from '../model/theme'
import { getIcon } from '../render/icons'
import type { ExportProgress } from './exportDeck'
import { slugify } from '../store/editor'

const PX_PER_INCH = 96
const px = (value: number) => value / PX_PER_INCH
const pt = (value: number) => value * 0.75

const toHex = (value: string | undefined, fallback = '#000000'): string => {
  const text = value ?? ''
  const hex = /#([0-9a-f]{3,8})\b/i.exec(text)
  if (hex) {
    let h = hex[1]
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    return h.slice(0, 6).toUpperCase()
  }
  const rgb = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(text)
  if (rgb) {
    return [rgb[1], rgb[2], rgb[3]]
      .map((n) => Number(n).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  }
  return toHex(fallback, '#000000')
}

const alphaOf = (value: string | undefined): number => {
  const rgba = /rgba?\([^)]*,\s*([\d.]+)\s*\)/i.exec(value ?? '')
  if (rgba) return Math.round((1 - Number(rgba[1])) * 100)
  return 0
}

const isTransparent = (value: string | undefined): boolean => {
  if (!value) return true
  const v = value.trim().toLowerCase()
  return v === 'transparent' || v === 'none'
}

const fillOf = (value: string | undefined, theme: DeckTheme, fallback?: string) => {
  if (isTransparent(value)) return undefined
  const resolved = resolveTheme(value, theme, fallback ?? 'transparent')
  if (isTransparent(resolved)) return undefined
  return { color: toHex(resolved, fallback ?? '#000000'), transparency: alphaOf(resolved) }
}

const lineOf = (
  color: string | undefined,
  width: number | undefined,
  theme: DeckTheme,
  fallback?: string,
) => {
  if (isTransparent(color) || !width) return undefined
  return {
    color: toHex(resolveTheme(color, theme, fallback ?? theme.border)),
    width: Math.max(0.25, pt(width)),
    transparency: alphaOf(resolveTheme(color, theme, fallback ?? theme.border)),
  }
}

const firstFont = (value: string): string =>
  value
    .split(',')[0]
    .replace(/["']/g, '')
    .trim() || 'Arial'

const fontFor = (value: string | undefined, theme: DeckTheme, kind: 'body' | 'heading' | 'mono'): string => {
  const css =
    kind === 'mono' ? theme.monoFont : kind === 'heading' ? theme.headingFont : theme.font
  return firstFont(resolveTheme(value, theme, css))
}

const shadowFor = (kind: string | undefined) => {
  switch (kind) {
    case 'sm':
      return { type: 'outer' as const, opacity: 0.2, blur: 4, angle: 45, offset: 2, color: '000000' }
    case 'md':
      return { type: 'outer' as const, opacity: 0.28, blur: 12, angle: 45, offset: 5, color: '000000' }
    case 'lg':
      return { type: 'outer' as const, opacity: 0.35, blur: 24, angle: 45, offset: 9, color: '000000' }
    case 'glow':
      return { type: 'outer' as const, opacity: 0.35, blur: 24, angle: 0, offset: 0, color: '7C5CFF' }
    default:
      return undefined
  }
}

async function svgToPng(svg: string, width: number, height: number): Promise<string | null> {
  try {
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('SVGを変換できません'))
      image.src = url
      if (image.complete) {
        if (image.naturalWidth > 0) resolve()
        else reject(new Error('SVGを変換できません'))
      }
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(8, Math.round(width * 2))
    canvas.height = Math.max(8, Math.round(height * 2))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

async function imageDataForExport(src: string): Promise<string | null> {
  if (!src) return null
  if (!src.startsWith('data:')) return null
  if (!src.startsWith('data:image/svg')) return src
  // Rasterise SVG so PowerPoint has the most compatible image possible.
  const image = new Image()
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('SVGを変換できません'))
      image.src = src
      if (image.complete && image.naturalWidth > 0) resolve()
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(8, image.naturalWidth || 800)
    canvas.height = Math.max(8, image.naturalHeight || 600)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

interface PptxLike {
  ShapeType: Record<string, string>
  addSlide: () => any
  write: (opts: { outputType: string }) => Promise<unknown>
}

async function addText(slide: any, e: TextElement, theme: DeckTheme) {
  const s = e.style
  const options: Record<string, unknown> = {
    x: px(e.x),
    y: px(e.y),
    w: px(e.w),
    h: px(e.h),
    fontSize: pt(s.fontSize),
    fontFace: fontFor(s.fontFamily, theme, 'body'),
    color: toHex(resolveTheme(s.color, theme, theme.text)),
    bold: s.fontWeight >= 600,
    italic: !!s.italic,
    underline: !!s.underline,
    align: s.align,
    valign: s.valign === 'middle' ? 'mid' : s.valign,
    lineSpacingMultiple: s.lineHeight,
    charSpacing: s.letterSpacing ? pt(s.letterSpacing) : undefined,
    margin: e.padding ? pt(e.padding) : 0,
    rotate: e.rotation || undefined,
    fit: 'shrink',
    fill: fillOf(e.fill, theme),
    line: lineOf(e.stroke, e.strokeWidth, theme),
    transparency: e.opacity !== undefined && e.opacity !== 1 ? Math.round((1 - e.opacity) * 100) : undefined,
  }
  slide.addText(e.text, options)
}

async function addShape(slide: any, pptx: PptxLike, e: ShapeElement, theme: DeckTheme) {
  const Shape = pptx.ShapeType
  const isLine = e.shape === 'line' || e.shape === 'arrow'
  const shapeName = isLine
    ? Shape.line
    : e.shape === 'ellipse'
      ? Shape.ellipse
      : e.shape === 'triangle'
        ? Shape.triangle
        : e.radius
          ? Shape.roundRect
          : Shape.rect
  const options: Record<string, unknown> = {
    x: px(e.x),
    y: px(e.y),
    w: px(e.w),
    h: px(e.h),
    rotate: e.rotation || undefined,
  }
  if (isLine) {
    const color = e.fill ?? e.stroke ?? '$accent'
    options.line = {
      color: toHex(resolveTheme(color, theme, theme.accent)),
      width: Math.max(0.75, pt(Math.max(2, Math.min(e.h, 6)))),
      dashType: e.dash ? 'dash' : 'solid',
      ...(e.shape === 'arrow' ? { endArrowType: 'triangle' } : {}),
    }
  } else {
    options.fill = fillOf(e.fill, theme, theme.surface) ?? { color: 'FFFFFF', transparency: 100 }
    options.line = lineOf(e.stroke, e.strokeWidth, theme) ?? { color: 'FFFFFF', transparency: 100 }
    if (e.radius) options.rectRadius = Math.min(0.5, e.radius / Math.max(1, Math.min(e.w, e.h)))
    if (e.shadow && e.shadow !== 'none') options.shadow = shadowFor(e.shadow)
  }
  if (e.opacity !== undefined && e.opacity !== 1 && options.fill) {
    ;(options.fill as { transparency?: number }).transparency = Math.round((1 - e.opacity) * 100)
  }
  slide.addShape(shapeName, options)
}

async function addImage(slide: any, e: ImageElement) {
  const data = await imageDataForExport(e.src)
  if (!data) return
  slide.addImage({
    data,
    x: px(e.x),
    y: px(e.y),
    w: px(e.w),
    h: px(e.h),
    rotate: e.rotation || undefined,
    sizing: {
      type: e.fit === 'contain' ? 'contain' : 'cover',
      w: px(e.w),
      h: px(e.h),
    },
  })
}

async function addCode(slide: any, e: CodeElement, theme: DeckTheme) {
  slide.addText(e.code, {
    x: px(e.x),
    y: px(e.y),
    w: px(e.w),
    h: px(e.h),
    fontSize: pt(e.fontSize ?? 18),
    fontFace: 'Consolas',
    color: toHex(resolveTheme(e.color, theme, theme.text)),
    align: 'left',
    valign: 'top',
    margin: pt(e.padding ?? 24),
    fill: fillOf(e.fill, theme, theme.surface),
    line: lineOf(e.stroke, e.strokeWidth, theme),
    rotate: e.rotation || undefined,
    fit: 'shrink',
    breakLine: false,
  })
}

async function addIcon(slide: any, pptx: PptxLike, e: IconElement, theme: DeckTheme) {
  const Shape = pptx.ShapeType
  if (!isTransparent(e.fill)) {
    slide.addShape(Shape.roundRect, {
      x: px(e.x),
      y: px(e.y),
      w: px(e.w),
      h: px(e.h),
      fill: fillOf(e.fill, theme),
      line: { color: 'FFFFFF', transparency: 100 },
      rectRadius: e.radius ? Math.min(0.5, e.radius / Math.max(1, Math.min(e.w, e.h))) : 0,
    })
  }
  const Icon = getIcon(e.icon)
  const svg = renderToStaticMarkup(
    <Icon
      width={e.w}
      height={e.h}
      color={`#${toHex(resolveTheme(e.color, theme, theme.accent))}`}
      strokeWidth={e.strokeWidth ?? 1.8}
      style={{ display: 'block' }}
    />,
  )
  const png = await svgToPng(svg, e.w, e.h)
  if (png) {
    slide.addImage({
      data: png,
      x: px(e.x),
      y: px(e.y),
      w: px(e.w),
      h: px(e.h),
      rotate: e.rotation || undefined,
    })
  }
}

async function addTable(slide: any, e: TableElement, theme: DeckTheme) {
  const header = e.header !== false
  const fontSize = pt(e.fontSize ?? 20)
  const rows = e.rows.map((row, ri) =>
    row.map((cell) => ({
      text: cell,
      options: {
        bold: header && ri === 0,
        color: toHex(
          resolveTheme(header && ri === 0 ? e.headerColor : e.color, theme, theme.text),
        ),
        fill: fillOf(header && ri === 0 ? e.headerFill : e.fill, theme),
        fontSize,
        fontFace: fontFor(undefined, theme, 'body'),
        align: e.align ?? 'left',
        valign: 'middle',
      },
    })),
  )
  slide.addTable(rows, {
    x: px(e.x),
    y: px(e.y),
    w: px(e.w),
    h: px(e.h),
    border: {
      type: 'solid',
      pt: Math.max(0, pt(e.borderWidth ?? 1)),
      color: toHex(resolveTheme(e.borderColor, theme, theme.border)),
    },
    margin: px(e.cellPadding ?? 12),
    fontSize,
    fontFace: fontFor(undefined, theme, 'body'),
    color: toHex(resolveTheme(e.color, theme, theme.text)),
    valign: 'middle',
    autoPage: false,
    rotate: e.rotation || undefined,
  })
}

export async function buildDeckPptx(
  deck: Deck,
  onProgress?: (p: ExportProgress) => void,
): Promise<Blob> {
  const mod = await import('pptxgenjs')
  const PptxGenJS = (mod as { default?: unknown }).default ?? mod
  const pptx = new (PptxGenJS as new () => unknown)() as unknown as PptxLike & Record<string, unknown>
  const theme = deck.theme
  const total = deck.slides.length

  ;(pptx as any).defineLayout({
    name: 'GLX',
    width: px(deck.size.width),
    height: px(deck.size.height),
  })
  ;(pptx as any).layout = 'GLX'
  ;(pptx as any).author = deck.meta.author ?? 'GalaxySlide'
  ;(pptx as any).title = deck.meta.title
  ;(pptx as any).subject = deck.meta.description ?? ''

  for (let i = 0; i < deck.slides.length; i++) {
    onProgress?.({ current: i + 1, total, label: 'PPTXスライドを作成' })
    const source = deck.slides[i]
    const slide = (pptx as any).addSlide()
    const bg = resolveTheme(source.background, theme, theme.background)
    slide.background = { color: toHex(bg, theme.background) }

    for (const element of source.elements) {
      if (element.hidden) continue
      try {
        await addElement(slide, pptx, element, theme)
      } catch {
        // A single unsupported element should never abort the whole export.
      }
    }

    if (source.notes) (slide as any).addNotes(source.notes)
  }

  onProgress?.({ current: total, total, label: 'PPTXを生成' })
  const result = await (pptx as any).write({ outputType: 'blob' })
  if (result instanceof Blob) return result
  if (result instanceof Uint8Array || result instanceof ArrayBuffer) {
    const bytes = result instanceof Uint8Array ? result.buffer : result
    return new Blob([bytes as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    })
  }
  return new Blob([String(result)], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  })
}

async function addElement(
  slide: any,
  pptx: PptxLike,
  element: Element,
  theme: DeckTheme,
): Promise<void> {
  switch (element.type) {
    case 'text':
      await addText(slide, element, theme)
      break
    case 'shape':
      await addShape(slide, pptx, element, theme)
      break
    case 'image':
      await addImage(slide, element)
      break
    case 'code':
      await addCode(slide, element, theme)
      break
    case 'icon':
      await addIcon(slide, pptx, element, theme)
      break
    case 'table':
      await addTable(slide, element, theme)
      break
  }
}

export function pptxFileName(deck: Deck): string {
  return `${slugify(deck.meta.title)}.pptx`
}
