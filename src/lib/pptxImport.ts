/**
 * Minimal, dependency-light PPTX importer.
 *
 * It reads the OOXML package with JSZip and converts the common constructs
 * (text boxes, basic shapes, pictures, tables, connectors and speaker notes)
 * into GalaxySlide's internal model. Complex charts, SmartArt and effects are
 * intentionally skipped.
 */

import JSZip from 'jszip'
import type {
  Deck,
  Element,
  Slide,
  TableElement,
  TextAlign,
  TextValign,
} from '../model/types'
import { DEFAULT_THEME } from '../model/theme'
import {
  createDeck,
  makeImage,
  makeShape,
  makeSlide,
  makeTable,
  makeText,
  newId,
} from '../model/defaults'
import { normalizeDeck } from '../model/schema'

const EMU_PER_PX = 9525
const EMU_PER_DEG = 60000

type XEl = globalThis.Element

const parseXml = (text: string): Document =>
  new DOMParser().parseFromString(text, 'application/xml')

const kids = (el: XEl | null | undefined, local: string): XEl[] =>
  el ? (Array.from(el.children).filter((c) => c.localName === local) as XEl[]) : []

const kid = (el: XEl | null | undefined, local: string): XEl | null =>
  kids(el, local)[0] ?? null

const nkids = (el: XEl | null | undefined, local: string): XEl[] =>
  el ? (Array.from(el.getElementsByTagNameNS('*', local)) as XEl[]) : []

const attr = (el: XEl | null | undefined, name: string): string | undefined =>
  el?.getAttribute(name) ?? undefined

const numAttr = (el: XEl | null | undefined, name: string, fallback = 0): number => {
  const value = attr(el, name)
  const n = value === undefined ? NaN : Number(value)
  return Number.isFinite(n) ? n : fallback
}

const textOf = (el: XEl | null | undefined): string => el?.textContent ?? ''

function resolvePath(baseDir: string, target: string): string {
  const cleaned = target.replace(/\\/g, '/')
  const parts = cleaned.startsWith('/') ? cleaned.slice(1) : `${baseDir}/${cleaned}`
  const out: string[] = []
  for (const part of parts.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

function dirname(path: string): string {
  const index = path.lastIndexOf('/')
  return index >= 0 ? path.slice(0, index) : ''
}

function basename(path: string): string {
  return path.split('/').pop() ?? path
}

function relsPathFor(filePath: string): string {
  const dir = dirname(filePath)
  const name = basename(filePath)
  return `${dir}/_rels/${name}.rels`
}

interface Rel {
  target: string
  type: string
}

async function readRels(zip: JSZip, filePath: string): Promise<Map<string, Rel>> {
  const map = new Map<string, Rel>()
  const file = zip.file(relsPathFor(filePath))
  if (!file) return map
  const doc = parseXml(await file.async('text'))
  for (const rel of nkids(doc.documentElement, 'Relationship')) {
    const id = attr(rel, 'Id')
    const target = attr(rel, 'Target')
    if (!id || !target) continue
    map.set(id, {
      target: resolvePath(dirname(filePath), target),
      type: attr(rel, 'Type') ?? '',
    })
  }
  return map
}

interface ImportedTheme {
  scheme: Record<string, string>
  majorFont?: string
  minorFont?: string
}

async function readTheme(zip: JSZip): Promise<ImportedTheme> {
  const scheme: Record<string, string> = {
    dk1: '#000000',
    lt1: '#FFFFFF',
    dk2: '#1F1F1F',
    lt2: '#E7E6E6',
    accent1: '#4472C4',
    accent2: '#ED7D31',
    accent3: '#A5A5A5',
    accent4: '#FFC000',
    accent5: '#5B9BD5',
    accent6: '#70AD47',
    hlink: '#0563C1',
    folHlink: '#954F72',
  }
  const file = zip.file('ppt/theme/theme1.xml')
  if (!file) return { scheme }
  const doc = parseXml(await file.async('text'))
  const clrScheme = nkids(doc.documentElement, 'clrScheme')[0]
  if (clrScheme) {
    for (const name of Object.keys(scheme)) {
      const node = kid(clrScheme, name)
      if (!node) continue
      const srgb = kid(node, 'srgbClr')
      const sys = kid(node, 'sysClr')
      const value = attr(srgb, 'val') ?? attr(sys, 'lastClr')
      if (value) scheme[name] = `#${value}`
    }
  }
  const major = nkids(doc.documentElement, 'majorFont')[0]
  const minor = nkids(doc.documentElement, 'minorFont')[0]
  return {
    scheme,
    majorFont: attr(kid(major, 'latin'), 'typeface') || undefined,
    minorFont: attr(kid(minor, 'latin'), 'typeface') || undefined,
  }
}

function colorOf(parent: XEl | null | undefined, scheme: Record<string, string>): string | undefined {
  if (!parent) return undefined
  if (kid(parent, 'noFill')) return 'transparent'
  const solid = kid(parent, 'solidFill')
  if (solid) {
    const srgb = kid(solid, 'srgbClr')
    if (srgb && attr(srgb, 'val')) return `#${attr(srgb, 'val')}`
    const sys = kid(solid, 'sysClr')
    if (sys && attr(sys, 'lastClr')) return `#${attr(sys, 'lastClr')}`
    const schemeClr = kid(solid, 'schemeClr')
    const schemeName = attr(schemeClr, 'val')
    if (schemeName && scheme[schemeName]) return scheme[schemeName]
    const prst = kid(solid, 'prstClr')
    if (prst && attr(prst, 'val')) return attr(prst, 'val')!
  }
  const grad = kid(parent, 'gradFill')
  if (grad) {
    const stop = nkids(grad, 'gs')[0]
    if (stop) {
      const srgb = kid(stop, 'srgbClr')
      if (srgb && attr(srgb, 'val')) return `#${attr(srgb, 'val')}`
      const schemeClr = kid(stop, 'schemeClr')
      const schemeName = attr(schemeClr, 'val')
      if (schemeName && scheme[schemeName]) return scheme[schemeName]
    }
  }
  return undefined
}

function lineOf(
  spPr: XEl | null,
  scheme: Record<string, string>,
): { color?: string; width?: number } {
  const ln = kid(spPr, 'ln')
  if (!ln) return {}
  const width = numAttr(ln, 'w', 0) / EMU_PER_PX
  return {
    color: colorOf(ln, scheme),
    width: width > 0 ? width : undefined,
  }
}

interface Xfrm {
  x: number
  y: number
  w: number
  h: number
  rot: number
  flipH: boolean
  flipV: boolean
  chOffX: number
  chOffY: number
  chW: number
  chH: number
}

function readXfrm(el: XEl | null): Xfrm | null {
  if (!el) return null
  const off = kid(el, 'off')
  const ext = kid(el, 'ext')
  if (!off || !ext) return null
  const chOff = kid(el, 'chOff')
  const chExt = kid(el, 'chExt')
  return {
    x: numAttr(off, 'x'),
    y: numAttr(off, 'y'),
    w: numAttr(ext, 'cx'),
    h: numAttr(ext, 'cy'),
    rot: numAttr(el, 'rot') / EMU_PER_DEG,
    flipH: attr(el, 'flipH') === '1',
    flipV: attr(el, 'flipV') === '1',
    chOffX: numAttr(chOff, 'x'),
    chOffY: numAttr(chOff, 'y'),
    chW: numAttr(chExt, 'cx'),
    chH: numAttr(chExt, 'cy'),
  }
}

interface Transform {
  ox: number
  oy: number
  sx: number
  sy: number
  cx: number
  cy: number
}

const IDENTITY: Transform = { ox: 0, oy: 0, sx: 1, sy: 1, cx: 0, cy: 0 }

const mapX = (tf: Transform, x: number) => tf.ox + (x - tf.cx) * tf.sx
const mapY = (tf: Transform, y: number) => tf.oy + (y - tf.cy) * tf.sy

interface RectPx {
  x: number
  y: number
  w: number
  h: number
}

function mapRect(tf: Transform, xfrm: Xfrm): RectPx {
  return {
    x: mapX(tf, xfrm.x) / EMU_PER_PX,
    y: mapY(tf, xfrm.y) / EMU_PER_PX,
    w: (xfrm.w * tf.sx) / EMU_PER_PX,
    h: (xfrm.h * tf.sy) / EMU_PER_PX,
  }
}

interface TextInfo {
  text: string
  fontSize: number
  bold: boolean
  italic: boolean
  underline: boolean
  color?: string
  font?: string
  align: TextAlign
  valign: TextValign
}

const ALIGN_MAP: Record<string, TextAlign> = {
  l: 'left',
  ctr: 'center',
  r: 'right',
  just: 'left',
  dist: 'left',
}
const VALIGN_MAP: Record<string, TextValign> = {
  t: 'top',
  ctr: 'middle',
  b: 'bottom',
}

function extractText(txBody: XEl | null, scheme: Record<string, string>): TextInfo {
  const paragraphs = kids(txBody, 'p')
  let text = ''
  let info: Omit<TextInfo, 'text'> = {
    fontSize: 24,
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    valign: 'top',
  }
  let hasStyle = false

  for (const [pi, paragraph] of paragraphs.entries()) {
    const pPr = kid(paragraph, 'pPr')
    const align = ALIGN_MAP[attr(pPr, 'algn') ?? ''] ?? 'left'
    if (!hasStyle) info.align = align

    let line = ''
    const runs = Array.from(paragraph.children).filter((c) =>
      ['r', 'fld', 'br'].includes(c.localName),
    ) as XEl[]
    for (const run of runs) {
      if (run.localName === 'br') {
        line += '\n'
        continue
      }
      line += textOf(kid(run, 't'))
      if (hasStyle) continue
      const rPr = kid(run, 'rPr') ?? kid(paragraph, 'endParaRPr')
      if (!rPr) continue
      const sz = numAttr(rPr, 'sz', 0)
      info = {
        ...info,
        fontSize: sz > 0 ? (sz / 100) * (96 / 72) : info.fontSize,
        bold: attr(rPr, 'b') === '1' || attr(rPr, 'b') === 'true',
        italic: attr(rPr, 'i') === '1' || attr(rPr, 'i') === 'true',
        underline: !!attr(rPr, 'u') && attr(rPr, 'u') !== 'none',
        color: colorOf(rPr, scheme),
        font: attr(kid(rPr, 'latin'), 'typeface') || undefined,
        align,
      }
      hasStyle = true
    }
    text += (pi > 0 ? '\n' : '') + line
  }

  const bodyPr = kid(txBody, 'bodyPr')
  info.valign = VALIGN_MAP[attr(bodyPr, 'anchor') ?? 't'] ?? 'top'

  return { ...info, text }
}

function nameOf(node: XEl): string | undefined {
  const props = kid(node, 'nvSpPr') ?? kid(node, 'nvPicPr') ?? kid(node, 'nvGraphicFramePr')
  const cNvPr = props ? kid(props, 'cNvPr') : null
  const name = attr(cNvPr, 'name')
  return name || undefined
}

function shapeGeometry(spPr: XEl | null): string {
  const prst = kid(spPr, 'prstGeom')
  return attr(prst, 'prst') ?? 'rect'
}

function lineToElement(
  node: XEl,
  rect: RectPx,
  xfrm: Xfrm,
  spPr: XEl | null,
  scheme: Record<string, string>,
): Element | null {
  const ln = kid(spPr, 'ln')
  const line = lineOf(spPr, scheme)
  const color = line.color ?? colorOf(spPr, scheme) ?? scheme.accent1 ?? '#7C5CFF'
  const tail = kid(ln, 'tailEnd')
  const head = kid(ln, 'headEnd')
  const tailType = attr(tail, 'type') ?? 'none'
  const headType = attr(head, 'type') ?? 'none'
  const arrowAtEnd = tailType !== 'none'
  const arrowAtStart = headType !== 'none'
  const flipH = xfrm.flipH
  const flipV = xfrm.flipV

  const x1 = rect.x + (flipH ? rect.w : 0)
  const y1 = rect.y + (flipV ? rect.h : 0)
  const x2 = rect.x + (flipH ? 0 : rect.w)
  const y2 = rect.y + (flipV ? 0 : rect.h)
  let start = { x: x1, y: y1 }
  let end = { x: x2, y: y2 }
  if (arrowAtStart && !arrowAtEnd) {
    ;[start, end] = [end, start]
  }
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.max(1, Math.hypot(dx, dy))
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const thickness = Math.max(4, Math.min(8, line.width ?? 3))
  const cx = (start.x + end.x) / 2
  const cy = (start.y + end.y) / 2
  return makeShape(arrowAtEnd || arrowAtStart ? 'arrow' : 'line', {
    id: newId('el'),
    name: nameOf(node),
    x: cx - length / 2,
    y: cy - thickness / 2,
    w: length,
    h: thickness,
    rotation: angle,
    fill: color,
    strokeWidth: 0,
    stroke: undefined,
  })
}

function parseShapeNode(
  node: XEl,
  tf: Transform,
  scheme: Record<string, string>,
  themeText: string,
  themeFont: string,
): Element | null {
  const spPr = kid(node, 'spPr')
  const xfrm = readXfrm(kid(spPr, 'xfrm'))
  if (!xfrm) return null
  const rect = mapRect(tf, xfrm)
  if (rect.w <= 0 || rect.h <= 0) return null
  const prst = shapeGeometry(spPr)
  const isConnector = node.localName === 'cxnSp' || /line|Connector/.test(prst)
  if (isConnector) {
    return lineToElement(node, rect, xfrm, spPr, scheme)
  }

  const fill = colorOf(spPr, scheme)
  const line = lineOf(spPr, scheme)
  const txBody = kid(node, 'txBody')
  const text = txBody ? extractText(txBody, scheme) : null

  if (text && text.text.trim()) {
    const radius =
      prst === 'roundRect' ? Math.round(Math.min(rect.w, rect.h) * 0.16) : 0
    return makeText({
      id: newId('el'),
      name: nameOf(node),
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      rotation: xfrm.rot || undefined,
      text: text.text,
      fill: fill && fill !== 'transparent' ? fill : undefined,
      ...(line.color && {
        stroke: line.color,
        strokeWidth: line.width ?? 1,
      }),
      ...(radius > 0 && { radius }),
      style: {
        fontSize: Math.max(6, text.fontSize),
        fontWeight: text.bold ? 700 : 400,
        color: text.color ?? themeText,
        align: text.align,
        valign: text.valign,
        lineHeight: 1.25,
        italic: text.italic,
        underline: text.underline,
        ...(text.font && { fontFamily: text.font }),
      },
    })
  }

  let shape: 'rect' | 'ellipse' | 'triangle' = 'rect'
  if (prst === 'ellipse' || prst === 'oval') shape = 'ellipse'
  else if (prst === 'triangle' || prst === 'rtTriangle') shape = 'triangle'

  return makeShape(shape, {
    id: newId('el'),
    name: nameOf(node),
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    rotation: xfrm.rot || undefined,
    fill: fill && fill !== 'transparent' ? fill : 'transparent',
    stroke: line.color,
    strokeWidth: line.width ?? 0,
    radius: prst === 'roundRect' ? Math.round(Math.min(rect.w, rect.h) * 0.16) : 0,
  })
}

async function parsePicture(
  node: XEl,
  tf: Transform,
  rels: Map<string, Rel>,
  zip: JSZip,
): Promise<Element | null> {
  const spPr = kid(node, 'spPr')
  const xfrm = readXfrm(kid(spPr, 'xfrm'))
  if (!xfrm) return null
  const rect = mapRect(tf, xfrm)
  if (rect.w <= 0 || rect.h <= 0) return null
  const blip = nkids(node, 'blip')[0]
  const embed = attr(blip, 'embed')
  if (!embed) return null
  const rel = rels.get(embed)
  if (!rel) return null
  const file = zip.file(rel.target)
  if (!file) return null
  const ext = rel.target.split('.').pop()?.toLowerCase() ?? 'png'
  if (['wmf', 'emf', 'emz', 'wmz'].includes(ext)) return null
  const mime =
    ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'gif'
        ? 'image/gif'
        : ext === 'svg'
          ? 'image/svg+xml'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/png'
  const base64 = await file.async('base64')
  return makeImage({
    id: newId('el'),
    name: nameOf(node),
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    rotation: xfrm.rot || undefined,
    src: `data:${mime};base64,${base64}`,
    fit: 'cover',
    radius: 0,
    shadow: 'none',
  })
}

function parseTableNode(
  node: XEl,
  tf: Transform,
  scheme: Record<string, string>,
  themeText: string,
): TableElement | null {
  const xfrmEl = kid(node, 'xfrm')
  const xfrm = readXfrm(xfrmEl)
  if (!xfrm) return null
  const rect = mapRect(tf, xfrm)
  const tbl = nkids(node, 'tbl')[0]
  if (!tbl) return null
  const rows: string[][] = []
  let fontSize = 20
  let color: string | undefined
  for (const tr of kids(tbl, 'tr')) {
    const cells: string[] = []
    for (const tc of kids(tr, 'tc')) {
      const txBody = kid(tc, 'txBody')
      const info = txBody ? extractText(txBody, scheme) : null
      if (info && cells.length === 0) {
        fontSize = Math.max(8, info.fontSize)
        color = info.color
      }
      cells.push(info?.text ?? '')
    }
    rows.push(cells)
  }
  if (!rows.length) return null
  return makeTable({
    id: newId('el'),
    name: nameOf(node),
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    rotation: xfrm.rot || undefined,
    rows,
    header: true,
    fontSize,
    color: color ?? themeText,
    headerFill: scheme.lt2 ?? '$surface',
    borderColor: scheme.dk2 ?? '$border',
    borderWidth: 1,
    cellPadding: 12,
    radius: 0,
  })
}

async function parseSlide(
  zip: JSZip,
  slidePath: string,
  scheme: Record<string, string>,
  theme: { text: string; font: string },
): Promise<Slide> {
  const xml = await zip.file(slidePath)!.async('text')
  const doc = parseXml(xml)
  const rels = await readRels(zip, slidePath)
  const root = doc.documentElement
  const cSld = nkids(root, 'cSld')[0]
  const name = attr(cSld, 'name') || undefined

  let background: string | undefined
  const bg = nkids(root, 'bg')[0]
  if (bg) {
    const bgPr = kid(bg, 'bgPr')
    const fill = colorOf(bgPr, scheme)
    if (fill && fill !== 'transparent') background = fill
  }

  let notes = ''
  const notesRel = Array.from(rels.values()).find((r) => r.type.endsWith('/notesSlide'))
  if (notesRel && zip.file(notesRel.target)) {
    const notesDoc = parseXml(await zip.file(notesRel.target)!.async('text'))
    const lines = nkids(notesDoc.documentElement, 't')
      .map((t) => textOf(t))
      .filter(Boolean)
    notes = lines.join('\n').trim()
  }

  const elements: Element[] = []
  const spTree = cSld ? kid(cSld, 'spTree') : null
  const visit = async (node: XEl, tf: Transform) => {
    if (node.localName === 'grpSp') {
      const grpPr = kid(node, 'grpSpPr')
      const xfrmEl = kid(grpPr, 'xfrm')
      const xfrm = readXfrm(xfrmEl)
      let childTf = tf
      if (xfrm && xfrm.chW > 0 && xfrm.chH > 0) {
        childTf = {
          ox: mapX(tf, xfrm.x),
          oy: mapY(tf, xfrm.y),
          sx: tf.sx * (xfrm.w / xfrm.chW),
          sy: tf.sy * (xfrm.h / xfrm.chH),
          cx: xfrm.chOffX,
          cy: xfrm.chOffY,
        }
      }
      for (const child of Array.from(node.children) as XEl[]) {
        await visit(child, childTf)
      }
      return
    }
    if (node.localName === 'sp' || node.localName === 'cxnSp') {
      const el = parseShapeNode(node, tf, scheme, theme.text, theme.font)
      if (el) elements.push(el)
    } else if (node.localName === 'pic') {
      const el = await parsePicture(node, tf, rels, zip)
      if (el) elements.push(el)
    } else if (node.localName === 'graphicFrame') {
      if (nkids(node, 'tbl').length) {
        const el = parseTableNode(node, tf, scheme, theme.text)
        if (el) elements.push(el)
      }
    }
  }

  if (spTree) {
    for (const child of Array.from(spTree.children) as XEl[]) {
      await visit(child, IDENTITY)
    }
  }

  return makeSlide({
    id: newId('sl'),
    name,
    background,
    notes: notes || undefined,
    elements,
  })
}

export interface PptxImportResult {
  deck: Deck
  warnings: string[]
}

export async function importPptx(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<PptxImportResult> {
  const zip = await JSZip.loadAsync(buffer)
  const warnings: string[] = []
  if (!zip.file('ppt/presentation.xml')) {
    throw new Error('PPTXファイルではありません（ppt/presentation.xml が見つかりません）')
  }

  const presentationDoc = parseXml(await zip.file('ppt/presentation.xml')!.async('text'))
  const presRels = await readRels(zip, 'ppt/presentation.xml')
  const sldSz = nkids(presentationDoc.documentElement, 'sldSz')[0]
  const widthPx = sldSz ? Math.round(numAttr(sldSz, 'cx', 12192000) / EMU_PER_PX) : 1280
  const heightPx = sldSz ? Math.round(numAttr(sldSz, 'cy', 6858000) / EMU_PER_PX) : 720

  const slidePaths: string[] = []
  const sldIdLst = nkids(presentationDoc.documentElement, 'sldIdLst')[0]
  const relNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  for (const sldId of kids(sldIdLst, 'sldId')) {
    const relId = sldId.getAttributeNS(relNs, 'id')
    if (!relId) continue
    const rel = presRels.get(relId)
    if (rel) slidePaths.push(rel.target)
  }
  if (!slidePaths.length) {
    const found = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0)
        const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0)
        return na - nb
      })
    slidePaths.push(...found)
    if (found.length) warnings.push('スライド順序をファイル名から推定しました')
  }

  const importedTheme = await readTheme(zip)
  const scheme = importedTheme.scheme
  const light = luminance(scheme.lt1) > 0.55
  const theme = {
    ...DEFAULT_THEME,
    background: light ? scheme.lt1 : scheme.dk1,
    surface: light ? scheme.lt2 : scheme.dk2,
    text: light ? scheme.dk1 : scheme.lt1,
    muted: light ? scheme.dk2 : scheme.lt2,
    accent: scheme.accent1 ?? DEFAULT_THEME.accent,
    accent2: scheme.accent2 ?? DEFAULT_THEME.accent2,
    border: light ? scheme.dk2 : scheme.lt2,
    font: fontFamily(importedTheme.minorFont) ?? DEFAULT_THEME.font,
    headingFont: fontFamily(importedTheme.majorFont) ?? DEFAULT_THEME.headingFont,
  }

  let coreTitle: string | undefined
  let author: string | undefined
  let description: string | undefined
  const core = zip.file('docProps/core.xml')
  if (core) {
    const coreDoc = parseXml(await core.async('text'))
    const get = (local: string) =>
      nkids(coreDoc.documentElement, local)[0]?.textContent?.trim() || undefined
    coreTitle = get('title')
    author = get('creator') ?? get('lastModifiedBy')
    description = get('description')
  }

  const slides: Slide[] = []
  for (const [index, slidePath] of slidePaths.entries()) {
    try {
      slides.push(
        await parseSlide(zip, slidePath, scheme, { text: theme.text, font: theme.font }),
      )
    } catch (err) {
      warnings.push(`スライド ${index + 1} を変換できません: ${(err as Error).message}`)
    }
  }

  if (!slides.length) throw new Error('変換できるスライドがありませんでした')

  const title =
    coreTitle || basename(fileName).replace(/\.pptx$/i, '') || 'Imported presentation'
  const deck = createDeck({ title, slides })
  deck.size = { width: widthPx, height: heightPx }
  deck.theme = theme
  deck.meta.title = title
  deck.meta.author = author
  deck.meta.description = description

  const normalized = normalizeDeck(deck)
  return { deck: normalized.deck, warnings }
}

function luminance(hex: string): number {
  const match = /^#?([a-f\d]{6})$/i.exec(hex)
  if (!match) return 0.5
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16))
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function fontFamily(name: string | undefined): string | undefined {
  if (!name) return undefined
  return `'${name}', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif`
}

export function looksLikePptx(name: string): boolean {
  return /\.pptx$/i.test(name)
}
