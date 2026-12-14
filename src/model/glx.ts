/**
 * GalaxySlide `.glx` markup format.
 *
 * The on-disk format is intentionally HTML-like: one tag per block, CSS-ish
 * attributes for position/style, and text content inside the tag. It is meant
 * to be readable and safely editable by both humans and external AI agents.
 *
 * Example:
 *
 *   <deck width="1280" height="720" title="Hello">
 *     <slide name="Title" background="#0A0C16">
 *       <text left="88" top="120" width="900" height="120"
 *             font-size="72" color="$text">Hello, .glx</text>
 *     </slide>
 *   </deck>
 */

import type {
  CodeElement,
  Deck,
  DeckTheme,
  Element,
  IconElement,
  ImageElement,
  ShadowKind,
  ShapeElement,
  ShapeKind,
  Slide,
  TableElement,
  TextAlign,
  TextElement,
  TextValign,
} from './types'
import { GLX_FORMAT, GLX_VERSION } from './types'
import {
  DEFAULT_SIZE,
  makeCode,
  makeIcon,
  makeImage,
  makeShape,
  makeTable,
  makeText,
  newId,
} from './defaults'
import { DEFAULT_THEME } from './theme'
import { normalizeDeck, type Issue, type NormalizeResult } from './schema'

/* ---------------------------------------------------------------- parser */

export interface GlxParseResult {
  deck: Deck
  errors: Issue[]
  warnings: Issue[]
  ok: boolean
}

class GlxParseError extends Error {
  line: number
  constructor(message: string, line: number) {
    super(message)
    this.line = line
  }
}

interface XmlNode {
  tag: string
  attrs: Record<string, string>
  children: XmlNode[]
  text: string
  line: number
}

const ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = parseInt(body.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (body.startsWith('#')) {
      const code = parseInt(body.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    return ENTITY_MAP[body.toLowerCase()] ?? match
  })
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '&#10;')
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

class XmlReader {
  private src: string
  private pos = 0
  private tagRe = /^<([A-Za-z][A-Za-z0-9:_-]*)/

  constructor(src: string) {
    this.src = src.replace(/^\uFEFF/, '')
  }

  private lineAt(pos: number): number {
    let line = 1
    for (let i = 0; i < pos && i < this.src.length; i++) if (this.src[i] === '\n') line++
    return line
  }

  private fail(message: string, pos = this.pos): never {
    throw new GlxParseError(message, this.lineAt(pos))
  }

  private skipWhitespace() {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos])) this.pos++
  }

  private skipComment() {
    const end = this.src.indexOf('-->', this.pos + 4)
    if (end < 0) this.fail('コメントが閉じられていません')
    this.pos = end + 3
  }

  private skipDoctype() {
    const end = this.src.indexOf('>', this.pos)
    if (end < 0) this.fail('DOCTYPE が閉じられていません')
    this.pos = end + 1
  }

  parse(): XmlNode {
    this.skipWhitespace()
    if (this.src.startsWith('<?xml', this.pos) || this.src.startsWith('<?XML', this.pos)) {
      const end = this.src.indexOf('?>', this.pos)
      if (end < 0) this.fail('XML宣言が閉じられていません')
      this.pos = end + 2
      this.skipWhitespace()
    }
    while (this.src.startsWith('<!--', this.pos)) {
      this.skipComment()
      this.skipWhitespace()
    }
    if (this.src.startsWith('<!DOCTYPE', this.pos) || this.src.startsWith('<!doctype', this.pos)) {
      this.skipDoctype()
      this.skipWhitespace()
    }
    if (!this.src.startsWith('<', this.pos)) this.fail('ルート要素 <deck> が見つかりません')
    const root = this.parseElement()
    this.skipWhitespace()
    while (this.src.startsWith('<!--', this.pos)) {
      this.skipComment()
      this.skipWhitespace()
    }
    if (this.pos < this.src.length) {
      this.fail('ルート要素の後に不要な文字があります')
    }
    return root
  }

  private parseName(): string {
    const match = /^[A-Za-z][A-Za-z0-9:_.-]*/.exec(this.src.slice(this.pos))
    if (!match) this.fail('タグ名が不正です')
    this.pos += match[0].length
    return match[0]
  }

  private parseAttributes(): Record<string, string> {
    const attrs: Record<string, string> = {}
    for (;;) {
      this.skipWhitespace()
      if (this.pos >= this.src.length) this.fail('タグが閉じられていません')
      if (this.src.startsWith('/>', this.pos) || this.src[this.pos] === '>') return attrs

      const nameMatch = /^[^\s=/>]+/.exec(this.src.slice(this.pos))
      if (!nameMatch) this.fail('属性名が不正です')
      const name = nameMatch[0]
      this.pos += name.length
      this.skipWhitespace()
      let value = 'true'
      if (this.src[this.pos] === '=') {
        this.pos++
        this.skipWhitespace()
        const quote = this.src[this.pos]
        if (quote === '"' || quote === "'") {
          this.pos++
          const end = this.src.indexOf(quote, this.pos)
          if (end < 0) this.fail(`属性 ${name} の引用符が閉じられていません`)
          value = this.src.slice(this.pos, end)
          this.pos = end + 1
        } else {
          const valueMatch = /^[^\s>]+/.exec(this.src.slice(this.pos))
          if (!valueMatch) this.fail(`属性 ${name} の値がありません`)
          value = valueMatch[0]
          this.pos += value.length
        }
      }
      attrs[name] = decodeEntities(value)
    }
  }

  private parseElement(): XmlNode {
    const start = this.pos
    if (this.src[this.pos] !== '<') this.fail('要素の開始 < がありません')
    const tagMatch = this.tagRe.exec(this.src.slice(this.pos))
    if (!tagMatch) this.fail('タグ名が不正です')
    this.pos += tagMatch[0].length
    const tag = tagMatch[1].toLowerCase()
    const attrs = this.parseAttributes()
    const node: XmlNode = { tag, attrs, children: [], text: '', line: this.lineAt(start) }

    if (this.src.startsWith('/>', this.pos)) {
      this.pos += 2
      return node
    }
    if (this.src[this.pos] !== '>') this.fail(`タグ <${tag}> が閉じられていません`)
    this.pos++

    for (;;) {
      if (this.pos >= this.src.length) {
        this.fail(`タグ <${tag}> が閉じられていません`)
      }
      if (this.src.startsWith('</', this.pos)) {
        this.pos += 2
        const closeName = this.parseName().toLowerCase()
        this.skipWhitespace()
        if (this.src[this.pos] !== '>') this.fail('閉じタグが不正です')
        this.pos++
        if (closeName !== tag) {
          this.fail(`閉じタグ </${closeName}> が <${tag}> と一致しません`, this.pos - closeName.length)
        }
        return node
      }
      if (this.src.startsWith('<!--', this.pos)) {
        this.skipComment()
        continue
      }
      if (this.src.startsWith('<?', this.pos)) {
        const end = this.src.indexOf('?>', this.pos + 2)
        if (end < 0) this.fail('処理命令が閉じられていません')
        this.pos = end + 2
        continue
      }
      if (this.src.startsWith('<![CDATA[', this.pos)) {
        const startCdata = this.pos + 9
        const end = this.src.indexOf(']]>', startCdata)
        if (end < 0) this.fail('CDATA が閉じられていません')
        node.text += this.src.slice(startCdata, end)
        this.pos = end + 3
        continue
      }
      if (this.src[this.pos] === '<') {
        node.children.push(this.parseElement())
        continue
      }
      const next = this.src.indexOf('<', this.pos)
      const end = next < 0 ? this.src.length : next
      const raw = this.src.slice(this.pos, end)
      node.text += decodeEntities(raw)
      this.pos = end
    }
  }
}

/* --------------------------------------------------------------- values */

const num = (value: unknown, fallback: number): number => {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  const n = Number(String(value).replace(/(px|deg|%)\s*$/i, ''))
  return Number.isFinite(n) ? n : fallback
}

const bool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return /^(true|1|yes|on)$/i.test(value)
}

const oneOf = <T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T =>
  value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

const SHADOWS: readonly ShadowKind[] = ['none', 'sm', 'md', 'lg', 'glow']
const SHAPES: readonly ShapeKind[] = ['rect', 'ellipse', 'triangle', 'line', 'arrow']
const ALIGNS: readonly TextAlign[] = ['left', 'center', 'right']
const VALIGNS: readonly TextValign[] = ['top', 'middle', 'bottom']

const own = (node: XmlNode, ...names: string[]): string | undefined => {
  for (const name of names) {
    if (node.attrs[name] !== undefined) return node.attrs[name]
  }
  return undefined
}

const cleanBlockText = (value: string): string => {
  let text = value.replace(/\r\n/g, '\n')
  text = text.replace(/^\s*\n/, '')
  text = text.replace(/\n\s*$/, '')
  return text
}

const cleanData = (value: string): string => value.replace(/\s+/g, '')

const childText = (node: XmlNode, tag: string): string => {
  const child = findChild(node, tag)
  return child ? cleanBlockText(child.text) : ''
}

const findChild = (node: XmlNode, tag: string): XmlNode | undefined =>
  node.children.find((child) => child.tag === tag)

const childrenOf = (node: XmlNode, tag: string): XmlNode[] =>
  node.children.filter((child) => child.tag === tag)

/* ----------------------------------------------------------- parse deck */

function parseText(node: XmlNode, issues: Issue[]): TextElement {
  const element = makeText({
    id: node.attrs.id || newId('el'),
    name: node.attrs.name || undefined,
    text: cleanBlockText(node.text),
  })
  applyBase(element, node)
  element.text = cleanBlockText(node.text)

  const size = num(own(node, 'font-size', 'fontSize'), element.style.fontSize)
  element.style = {
    ...element.style,
    fontSize: size,
    fontWeight: num(own(node, 'font-weight', 'fontWeight'), element.style.fontWeight),
    color: own(node, 'color') ?? element.style.color,
    align: oneOf(own(node, 'text-align', 'align'), ALIGNS, element.style.align),
    valign: oneOf(own(node, 'vertical-align', 'valign'), VALIGNS, element.style.valign),
    lineHeight: num(own(node, 'line-height', 'lineHeight'), element.style.lineHeight),
    ...(own(node, 'letter-spacing', 'letterSpacing') !== undefined && {
      letterSpacing: num(own(node, 'letter-spacing', 'letterSpacing'), 0),
    }),
    ...(own(node, 'font-style', 'fontStyle') === 'italic' && { italic: true }),
    ...(own(node, 'text-decoration', 'textDecoration') === 'underline' && { underline: true }),
    ...(own(node, 'font-family', 'fontFamily') !== undefined && {
      fontFamily: own(node, 'font-family', 'fontFamily'),
    }),
  }
  if (node.attrs.fill !== undefined) element.fill = node.attrs.fill
  if (node.attrs.background !== undefined) element.fill = node.attrs.background
  if (node.attrs['border-color'] !== undefined) element.stroke = node.attrs['border-color']
  if (node.attrs['border-width'] !== undefined) element.strokeWidth = num(node.attrs['border-width'], 1)
  if (node.attrs['border-radius'] !== undefined) element.radius = num(node.attrs['border-radius'], 0)
  if (node.attrs.padding !== undefined) element.padding = num(node.attrs.padding, 0)
  if (node.text.trim() === '' && node.children.length) {
    issues.push({
      path: `slide.element[${node.line}]`,
      message: 'テキスト要素に内容がありません',
      severity: 'warning',
    })
  }
  return element
}

function applyBase(element: Element, node: XmlNode): void {
  element.x = num(own(node, 'left', 'x'), element.x)
  element.y = num(own(node, 'top', 'y'), element.y)
  element.w = Math.max(1, num(own(node, 'width', 'w'), element.w))
  element.h = Math.max(1, num(own(node, 'height', 'h'), element.h))
  element.rotation = num(own(node, 'rotate', 'rotation'), element.rotation ?? 0)
  element.opacity = num(node.attrs.opacity, element.opacity ?? 1)
  if (element.opacity > 1) element.opacity = element.opacity / 100
  if (node.attrs.blur !== undefined) element.blur = num(node.attrs.blur, 0)
  if (node.attrs.locked !== undefined) element.locked = bool(node.attrs.locked, false)
  if (node.attrs.hidden !== undefined) element.hidden = bool(node.attrs.hidden, false)
  if (node.attrs.id) element.id = node.attrs.id
  if (node.attrs.name) element.name = node.attrs.name
}

function parseShape(node: XmlNode, tag: string): ShapeElement {
  const kind = oneOf(
    tag === 'shape' ? own(node, 'kind', 'shape') : tag,
    SHAPES,
    'rect',
  )
  const element = makeShape(kind, { id: node.attrs.id || newId('el') })
  applyBase(element, node)
  if (node.attrs.name) element.name = node.attrs.name
  element.shape = kind
  if (kind === 'line' || kind === 'arrow') {
    element.fill = node.attrs.color ?? node.attrs.background ?? node.attrs.fill ?? '$accent'
    element.strokeWidth = 0
    element.stroke = undefined
  } else {
    element.fill = node.attrs.background ?? node.attrs.fill ?? 'transparent'
    element.stroke = node.attrs['border-color'] ?? node.attrs.stroke
    element.strokeWidth = num(
      node.attrs['border-width'] ?? node.attrs['stroke-width'],
      0,
    )
    element.radius = num(node.attrs['border-radius'] ?? node.attrs.radius, 0)
  }
  if (node.attrs.dash !== undefined) element.dash = bool(node.attrs.dash, false)
  if (node.attrs.shadow !== undefined) element.shadow = oneOf(node.attrs.shadow, SHADOWS, 'none')
  return element
}

function parseImage(node: XmlNode): ImageElement {
  const element = makeImage({ id: node.attrs.id || newId('el') })
  applyBase(element, node)
  if (node.attrs.name) element.name = node.attrs.name
  const data = findChild(node, 'data')
  if (data) {
    const mime = data.attrs.mime || 'image/png'
    const payload = cleanData(data.text)
    if (payload) element.src = `data:${mime};base64,${payload}`
  } else if (node.attrs.src !== undefined) {
    element.src = node.attrs.src
  }
  element.fit = oneOf(own(node, 'fit'), ['cover', 'contain'] as const, 'cover')
  element.radius = num(node.attrs['border-radius'] ?? node.attrs.radius, 0)
  element.shadow = oneOf(node.attrs.shadow, SHADOWS, 'none')
  if (node.attrs.alt !== undefined) element.alt = node.attrs.alt
  if (node.attrs.background !== undefined) element.fill = node.attrs.background
  return element
}

function parseCode(node: XmlNode): CodeElement {
  const element = makeCode({ id: node.attrs.id || newId('el'), code: cleanBlockText(node.text) })
  applyBase(element, node)
  if (node.attrs.name) element.name = node.attrs.name
  element.code = cleanBlockText(node.text)
  element.language = node.attrs.language ?? 'text'
  element.fontSize = num(own(node, 'font-size', 'fontSize'), element.fontSize ?? 18)
  if (node.attrs.background !== undefined) element.fill = node.attrs.background
  if (node.attrs.color !== undefined) element.color = node.attrs.color
  if (node.attrs['border-color'] !== undefined) element.stroke = node.attrs['border-color']
  if (node.attrs['border-width'] !== undefined) element.strokeWidth = num(node.attrs['border-width'], 1)
  if (node.attrs['border-radius'] !== undefined) element.radius = num(node.attrs['border-radius'], 0)
  if (node.attrs.padding !== undefined) element.padding = num(node.attrs.padding, 0)
  element.lineNumbers = bool(node.attrs['line-numbers'], false)
  element.wrap = bool(node.attrs.wrap, false)
  if (node.attrs.shadow !== undefined) element.shadow = oneOf(node.attrs.shadow, SHADOWS, 'none')
  return element
}

function parseIcon(node: XmlNode): IconElement {
  const element = makeIcon({
    id: node.attrs.id || newId('el'),
    icon: node.attrs.icon ?? 'sparkles',
  })
  applyBase(element, node)
  if (node.attrs.name) element.name = node.attrs.name
  if (node.attrs.color !== undefined) element.color = node.attrs.color
  if (node.attrs['stroke-width'] !== undefined) element.strokeWidth = num(node.attrs['stroke-width'], 1.8)
  if (node.attrs.background !== undefined) element.fill = node.attrs.background
  if (node.attrs.padding !== undefined) element.padding = num(node.attrs.padding, 0)
  if (node.attrs['border-radius'] !== undefined) element.radius = num(node.attrs['border-radius'], 0)
  if (node.attrs.shadow !== undefined) element.shadow = oneOf(node.attrs.shadow, SHADOWS, 'none')
  return element
}

function parseTable(node: XmlNode, issues: Issue[]): TableElement {
  const element = makeTable({ id: node.attrs.id || newId('el') })
  applyBase(element, node)
  if (node.attrs.name) element.name = node.attrs.name
  const rows: string[][] = []
  for (const row of childrenOf(node, 'tr')) {
    const cells: string[] = []
    for (const cell of row.children) {
      if (cell.tag === 'td' || cell.tag === 'th') {
        cells.push(cleanBlockText(cell.text))
      }
    }
    rows.push(cells)
  }
  if (!rows.length) {
    issues.push({
      path: `slide.table[${node.line}]`,
      message: '表に <tr><td> 行がありません',
      severity: 'warning',
    })
  }
  element.rows = rows.length ? rows : [['']]
  element.header = node.attrs.header !== undefined ? bool(node.attrs.header, true) : true
  element.fontSize = num(own(node, 'font-size', 'fontSize'), element.fontSize ?? 20)
  if (node.attrs.background !== undefined) element.fill = node.attrs.background
  if (node.attrs.color !== undefined) element.color = node.attrs.color
  if (node.attrs['header-background'] !== undefined) element.headerFill = node.attrs['header-background']
  if (node.attrs['header-color'] !== undefined) element.headerColor = node.attrs['header-color']
  if (node.attrs['border-color'] !== undefined) element.borderColor = node.attrs['border-color']
  if (node.attrs['border-width'] !== undefined) element.borderWidth = num(node.attrs['border-width'], 1)
  if (node.attrs['cell-padding'] !== undefined) element.cellPadding = num(node.attrs['cell-padding'], 12)
  if (node.attrs['border-radius'] !== undefined) element.radius = num(node.attrs['border-radius'], 0)
  if (node.attrs.align !== undefined) element.align = oneOf(node.attrs.align, ALIGNS, 'left')
  return element
}

function parseSlide(node: XmlNode, index: number, issues: Issue[], usedIds: Set<string>): Slide {
  let id = node.attrs.id || newId('sl')
  if (usedIds.has(id)) {
    const replacement = newId('sl')
    issues.push({
      path: `slide[${index}].id`,
      message: `スライドID "${id}" が重複しています（${replacement} を割り当てました）`,
      severity: 'warning',
    })
    id = replacement
  }
  usedIds.add(id)

  const elements: Element[] = []
  for (const child of node.children) {
    if (child.tag === 'notes') continue
    if (child.tag === 'meta' || child.tag === 'theme') continue
    switch (child.tag) {
      case 'text':
        elements.push(parseText(child, issues))
        break
      case 'rect':
      case 'ellipse':
      case 'triangle':
      case 'line':
      case 'arrow':
      case 'shape':
        elements.push(parseShape(child, child.tag))
        break
      case 'image':
        elements.push(parseImage(child))
        break
      case 'code':
        elements.push(parseCode(child))
        break
      case 'icon':
        elements.push(parseIcon(child))
        break
      case 'table':
        elements.push(parseTable(child, issues))
        break
      default:
        issues.push({
          path: `slide[${index}].${child.tag}`,
          message: `未知の要素 <${child.tag}> をスキップしました`,
          severity: 'warning',
        })
    }
  }

  return {
    id,
    ...(node.attrs.name && { name: node.attrs.name }),
    ...(node.attrs.background && { background: node.attrs.background }),
    ...(node.attrs.transition && {
      transition: oneOf(node.attrs.transition, ['none', 'fade'] as const, 'fade'),
    }),
    notes: childText(node, 'notes'),
    elements,
  }
}

export function parseGlx(text: string): GlxParseResult {
  const trimmed = text.trimStart()
  // Backward compatibility with the earlier JSON-based prototype.
  if (trimmed.startsWith('{')) {
    const normalized = normalizeDeck(text)
    return {
      deck: normalized.deck,
      errors: normalized.issues.filter((i) => i.severity === 'error'),
      warnings: normalized.issues.filter((i) => i.severity === 'warning'),
      ok: normalized.ok,
    }
  }

  let root: XmlNode
  try {
    root = new XmlReader(text).parse()
  } catch (err) {
    const e = err as GlxParseError
    const issue: Issue = {
      path: e.line ? `line ${e.line}` : '$',
      message: e.message,
      severity: 'error',
    }
    return { deck: emptyDeck(), errors: [issue], warnings: [], ok: false }
  }

  const issues: Issue[] = []
  if (root.tag !== 'deck') {
    issues.push({
      path: `line ${root.line}`,
      message: `ルート要素は <deck> である必要があります（<${root.tag}> が見つかりました）`,
      severity: 'error',
    })
    return { deck: emptyDeck(), errors: issues, warnings: [], ok: false }
  }

  const width = num(root.attrs.width, DEFAULT_SIZE.width)
  const height = num(root.attrs.height, DEFAULT_SIZE.height)
  const metaNode = findChild(root, 'meta')
  const themeNode = findChild(root, 'theme')

  const theme: DeckTheme = { ...DEFAULT_THEME }
  if (themeNode) {
    const themeMap: [keyof DeckTheme, string[]][] = [
      ['background', ['background']],
      ['surface', ['surface']],
      ['text', ['text']],
      ['muted', ['muted']],
      ['accent', ['accent']],
      ['accent2', ['accent-2', 'accent2']],
      ['border', ['border']],
      ['font', ['font']],
      ['headingFont', ['heading-font', 'headingFont']],
      ['monoFont', ['mono-font', 'monoFont']],
    ]
    for (const [key, names] of themeMap) {
      const value = own(themeNode, ...names)
      if (value) (theme as unknown as Record<string, string>)[key] = value
    }
    theme.radius = num(themeNode.attrs.radius, theme.radius)
  } else {
    issues.push({ path: 'deck', message: '<theme> がないため既定テーマを使用します', severity: 'warning' })
  }

  const usedIds = new Set<string>()
  const slides: Slide[] = []
  for (const [index, node] of childrenOf(root, 'slide').entries()) {
    slides.push(parseSlide(node, index, issues, usedIds))
  }

  if (!slides.length) {
    issues.push({
      path: 'deck',
      message: 'スライドが1枚もありません（エディタで追加できます）',
      severity: 'warning',
    })
  }

  const now = new Date().toISOString()
  const author = root.attrs.author ?? metaNode?.attrs.author
  const deck: Deck = {
    format: GLX_FORMAT,
    version: num(root.attrs.version, GLX_VERSION),
    meta: {
      title: root.attrs.title || 'Untitled deck',
      ...(author && { author }),
      ...(metaNode && cleanBlockText(metaNode.text) && { description: cleanBlockText(metaNode.text) }),
      createdAt: now,
      updatedAt: now,
    },
    theme,
    size: {
      width: Math.max(100, width),
      height: Math.max(100, height),
    },
    slides,
  }

  const normalized = normalizeDeck(deck)
  const warnings = [...issues.filter((i) => i.severity === 'warning'), ...normalized.issues.filter((i) => i.severity === 'warning')]
  const errors = [
    ...issues.filter((i) => i.severity === 'error'),
    ...normalized.issues.filter((i) => i.severity === 'error'),
  ]
  return {
    deck: normalized.deck,
    errors,
    warnings,
    ok: errors.length === 0,
  }
}

function emptyDeck(): Deck {
  return {
    format: GLX_FORMAT,
    version: GLX_VERSION,
    meta: {
      title: 'Untitled deck',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    theme: { ...DEFAULT_THEME },
    size: { ...DEFAULT_SIZE },
    slides: [],
  }
}

/* -------------------------------------------------------------- serializer */

const GENERIC_NAMES = new Set([
  'テキスト',
  '図形',
  '画像',
  'コード',
  'アイコン',
  '表',
  'rect',
  'ellipse',
  'triangle',
  'line',
  'arrow',
])

const customId = (id: string, prefix: string): boolean => !id.startsWith(`${prefix}_`)

interface Attr {
  name: string
  value: string
}

const attr = (name: string, value: string | number | boolean | undefined | null): Attr | null => {
  if (value === undefined || value === null) return null
  if (typeof value === 'boolean') return value ? { name, value: 'true' } : null
  const text = String(value)
  if (text === '') return null
  return { name, value: text }
}

const attrList = (...items: (Attr | null)[]): Attr[] =>
  items.filter((a): a is Attr => a !== null)

const baseAttrs = (element: Element): Attr[] =>
  attrList(
    attr('id', customId(element.id, 'el') ? element.id : undefined),
    attr('name', element.name && !GENERIC_NAMES.has(element.name) ? element.name : undefined),
    attr('left', round(element.x)),
    attr('top', round(element.y)),
    attr('width', round(element.w)),
    attr('height', round(element.h)),
    element.rotation ? attr('rotate', round(element.rotation)) : null,
    element.opacity !== undefined && element.opacity !== 1 ? attr('opacity', round(element.opacity, 2)) : null,
    element.blur ? attr('blur', round(element.blur)) : null,
    element.locked ? attr('locked', true) : null,
    element.hidden ? attr('hidden', true) : null,
  )

const round = (n: number, digits = 2): number => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

function formatTag(
  indent: string,
  tag: string,
  attrs: Attr[],
  opts: { selfClosing?: boolean; content?: string; children?: string[]; forceBlock?: boolean } = {},
): string {
  const parts = attrs.map((a) => `${a.name}="${escapeAttr(a.value)}"`)
  const head = `${indent}<${tag}`
  const max = 108
  const lines: string[] = []

  let current = head
  for (const part of parts) {
    if (current.length + part.length + 1 > max && current !== head) {
      lines.push(current)
      current = `${indent}      ${part}`
    } else {
      current += ` ${part}`
    }
  }

  if (opts.selfClosing) {
    lines.push(`${current} />`)
    return lines.join('\n')
  }

  if (opts.content !== undefined) {
    const inline = current + `>${opts.content}</${tag}>`
    if (inline.length <= max + 20 || !opts.content.includes('\n')) {
      lines.push(inline)
      return lines.join('\n')
    }
    lines.push(`${current}>${opts.content}</${tag}>`)
    return lines.join('\n')
  }

  if (opts.children && opts.children.length) {
    lines.push(`${current}>`)
    lines.push(...opts.children)
    lines.push(`${indent}</${tag}>`)
    return lines.join('\n')
  }

  lines.push(`${current}></${tag}>`)
  return lines.join('\n')
}

function textContent(value: string, forceCdata = false): string {
  if (!value) return ''
  const needsCdata =
    forceCdata ||
    value.includes('\n') ||
    value.includes('<') ||
    value.includes('&') ||
    /^\s|\s$/.test(value)
  if (needsCdata) return cdata(value)
  return escapeText(value)
}

function cdata(value: string): string {
  return `<![CDATA[${value.split(']]>').join(']]]]><![CDATA[>')}]]>`
}

function wrapBase64(value: string): string {
  const chunks: string[] = []
  for (let i = 0; i < value.length; i += 100) chunks.push(value.slice(i, i + 100))
  return chunks.join('\n')
}

function imageChildren(element: ImageElement): string[] {
  const src = element.src
  if (!src.startsWith('data:')) return []
  const comma = src.indexOf(',')
  if (comma < 0) return []
  const header = src.slice(5, comma)
  const payload = src.slice(comma + 1)
  if (!header.includes(';base64')) {
    // Convert URL-encoded SVG/text payloads to base64 so the file stays simple.
    try {
      const text = decodeURIComponent(payload)
      const bytes = new TextEncoder().encode(text)
      let binary = ''
      bytes.forEach((b) => {
        binary += String.fromCharCode(b)
      })
      const base64 = btoa(binary)
      const mime = header.split(';')[0] || 'application/octet-stream'
      return [
        `<data mime="${escapeAttr(mime)}">${wrapBase64(base64)}</data>`,
      ]
    } catch {
      return []
    }
  }
  const mime = header.split(';')[0] || 'application/octet-stream'
  return [
    `<data mime="${escapeAttr(mime)}">${wrapBase64(payload)}</data>`,
  ]
}

const shadowAttr = (element: { shadow?: ShadowKind }): Attr | null =>
  element.shadow && element.shadow !== 'none' ? attr('shadow', element.shadow) : null

function elementMarkup(element: Element, indent: string): string {
  if (element.type === 'text') {
    const s = element.style
    const attrs = attrList(
      ...baseAttrs(element),
      attr('font-size', round(s.fontSize)),
      s.fontWeight !== 400 ? attr('font-weight', s.fontWeight) : null,
      attr('color', s.color),
      s.align !== 'left' ? attr('text-align', s.align) : null,
      s.valign !== 'top' ? attr('vertical-align', s.valign) : null,
      s.lineHeight !== 1.35 ? attr('line-height', round(s.lineHeight, 2)) : null,
      s.letterSpacing ? attr('letter-spacing', round(s.letterSpacing, 2)) : null,
      s.fontFamily ? attr('font-family', s.fontFamily) : null,
      s.italic ? attr('font-style', 'italic') : null,
      s.underline ? attr('text-decoration', 'underline') : null,
      element.fill ? attr('background', element.fill) : null,
      element.stroke ? attr('border-color', element.stroke) : null,
      element.strokeWidth ? attr('border-width', round(element.strokeWidth)) : null,
      element.radius ? attr('border-radius', round(element.radius)) : null,
      element.padding ? attr('padding', round(element.padding)) : null,
    )
    return formatTag(indent, 'text', attrs, { content: textContent(element.text) })
  }

  if (element.type === 'shape') {
    const attrs = attrList(
      ...baseAttrs(element),
      element.shape === 'line' || element.shape === 'arrow'
        ? attr('color', element.fill ?? '$accent')
        : attr('background', element.fill),
      element.shape !== 'line' && element.shape !== 'arrow' && element.strokeWidth
        ? attr('border-color', element.stroke)
        : null,
      element.shape !== 'line' && element.shape !== 'arrow' && element.strokeWidth
        ? attr('border-width', round(element.strokeWidth))
        : null,
      element.shape !== 'line' && element.shape !== 'arrow' && element.radius
        ? attr('border-radius', round(element.radius))
        : null,
      element.dash ? attr('dash', true) : null,
      shadowAttr(element),
    )
    const tag = element.shape === 'rect' && element.radius ? 'rect' : element.shape
    return formatTag(indent, tag, attrs, { selfClosing: true })
  }

  if (element.type === 'image') {
    const attrs = attrList(
      ...baseAttrs(element),
      !element.src.startsWith('data:') ? attr('src', element.src) : null,
      element.fit && element.fit !== 'cover' ? attr('fit', element.fit) : null,
      element.radius ? attr('border-radius', round(element.radius)) : null,
      element.fill ? attr('background', element.fill) : null,
      element.alt ? attr('alt', element.alt) : null,
      shadowAttr(element),
    )
    const children = imageChildren(element)
    if (children.length) {
      const inner = children.map((c) => `${indent}  ${c}`)
      return formatTag(indent, 'image', attrs, { children: inner })
    }
    return formatTag(indent, 'image', attrs, { selfClosing: true })
  }

  if (element.type === 'code') {
    const attrs = attrList(
      ...baseAttrs(element),
      attr('language', element.language ?? 'text'),
      attr('font-size', round(element.fontSize ?? 18)),
      element.lineNumbers ? attr('line-numbers', true) : null,
      element.wrap ? attr('wrap', true) : null,
      element.fill ? attr('background', element.fill) : null,
      element.color ? attr('color', element.color) : null,
      element.stroke ? attr('border-color', element.stroke) : null,
      element.strokeWidth ? attr('border-width', round(element.strokeWidth)) : null,
      element.radius ? attr('border-radius', round(element.radius)) : null,
      element.padding !== undefined ? attr('padding', round(element.padding)) : null,
      shadowAttr(element),
    )
    return formatTag(indent, 'code', attrs, { content: textContent(element.code, true) })
  }

  if (element.type === 'icon') {
    const attrs = attrList(
      ...baseAttrs(element),
      attr('icon', element.icon),
      attr('color', element.color ?? '$accent'),
      element.strokeWidth !== 1.8 ? attr('stroke-width', round(element.strokeWidth ?? 1.8, 2)) : null,
      element.fill ? attr('background', element.fill) : null,
      element.padding ? attr('padding', round(element.padding)) : null,
      element.radius ? attr('border-radius', round(element.radius)) : null,
      shadowAttr(element),
    )
    return formatTag(indent, 'icon', attrs, { selfClosing: true })
  }

  const attrs = attrList(
    ...baseAttrs(element),
    // `header` defaults to true. False must be written as the string "false":
    // attr() drops boolean false, which would turn the header back on at save.
    element.header === false ? { name: 'header', value: 'false' } : null,
    attr('font-size', round(element.fontSize ?? 20)),
    element.align && element.align !== 'left' ? attr('align', element.align) : null,
    element.fill ? attr('background', element.fill) : null,
    element.color ? attr('color', element.color) : null,
    element.headerFill ? attr('header-background', element.headerFill) : null,
    element.headerColor ? attr('header-color', element.headerColor) : null,
    element.borderColor ? attr('border-color', element.borderColor) : null,
    element.borderWidth !== 1 ? attr('border-width', round(element.borderWidth ?? 1)) : null,
    element.cellPadding !== 16 ? attr('cell-padding', round(element.cellPadding ?? 16)) : null,
    element.radius ? attr('border-radius', round(element.radius)) : null,
  )
  const rows = element.rows.map((row) => {
    const cells = row
      .map((cell) => `<td>${textContent(cell) || ''}</td>`)
      .join('')
    return `${indent}  <tr>${cells}</tr>`
  })
  return formatTag(indent, 'table', attrs, { children: rows })
}

const themeMarkup = (theme: DeckTheme): string =>
  formatTag('  ', 'theme', [
    { name: 'background', value: theme.background },
    { name: 'surface', value: theme.surface },
    { name: 'text', value: theme.text },
    { name: 'muted', value: theme.muted },
    { name: 'accent', value: theme.accent },
    { name: 'accent-2', value: theme.accent2 },
    { name: 'border', value: theme.border },
    { name: 'font', value: theme.font },
    { name: 'heading-font', value: theme.headingFont },
    { name: 'mono-font', value: theme.monoFont },
    { name: 'radius', value: String(theme.radius) },
  ], { selfClosing: true })

const HEADER = `<!--
  GalaxySlide presentation (.glx) — plain text, designed for humans and AI.
  Canvas coordinates are slide units. Attributes use CSS-like names
  (left, top, width, height, color, background, font-size, border-radius…).
  Colors may be CSS values or $theme tokens ($text, $accent, …).
  Format guide: docs/glx-format.md
-->`

export function serializeGlx(deck: Deck): string {
  const { width, height } = deck.size
  const parts: string[] = [HEADER]

  const deckAttrs = attrList(
    attr('version', deck.version || GLX_VERSION),
    attr('width', round(width)),
    attr('height', round(height)),
    attr('title', deck.meta.title || 'Untitled deck'),
  )
  const theme = themeMarkup(deck.theme)
  const metaAttrs = attrList(deck.meta.author ? attr('author', deck.meta.author) : null)
  const meta =
    deck.meta.author || deck.meta.description
      ? formatTag('  ', 'meta', metaAttrs, {
          content: deck.meta.description ? textContent(deck.meta.description) : '',
        })
      : ''

  const slideMarkup = deck.slides.map((slide, index) => {
    const attrs = attrList(
      attr('id', customId(slide.id, 'sl') ? slide.id : undefined),
      attr('name', slide.name),
      slide.background ? attr('background', slide.background) : null,
      slide.transition && slide.transition !== 'fade' ? attr('transition', slide.transition) : null,
    )
    const children: string[] = []
    if (slide.notes) {
      children.push(formatTag('    ', 'notes', [], { content: textContent(slide.notes) }))
    }
    for (const element of slide.elements) {
      children.push(elementMarkup(element, '    '))
    }
    return formatTag('  ', 'slide', attrs, {
      children,
      // Force block form so every slide is easy to scan.
      forceBlock: true,
    })
  })

  parts.push(
    formatTag('', 'deck', deckAttrs, {
      children: [meta, theme, ...slideMarkup].filter(Boolean),
      forceBlock: true,
    }),
  )
  return `${parts.join('\n\n')}\n`
}

export function deckToGlx(deck: Deck): string {
  return serializeGlx(deck)
}

export const GLX_HEADER_COMMENT = HEADER
