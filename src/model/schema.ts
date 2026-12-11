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
  TextElement,
  TextStyle,
} from './types'
import { GLX_FORMAT, GLX_VERSION } from './types'
import { DEFAULT_SIZE, makeSlide, newId } from './defaults'
import { DEFAULT_THEME } from './theme'

export type Severity = 'error' | 'warning'

export interface Issue {
  path: string
  message: string
  severity: Severity
}

export interface NormalizeResult {
  deck: Deck
  issues: Issue[]
  /** True when there are no error-level issues. */
  ok: boolean
}

export interface ValidateResult {
  ok: boolean
  errors: Issue[]
  warnings: Issue[]
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const num = (
  v: unknown,
  fallback: number,
  opts: { min?: number; max?: number } = {},
): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  if (!Number.isFinite(n)) return fallback
  if (opts.min !== undefined && n < opts.min) return opts.min
  if (opts.max !== undefined && n > opts.max) return opts.max
  return n
}

const bool = (v: unknown, fallback: boolean): boolean =>
  typeof v === 'boolean' ? v : fallback

const str = (v: unknown, fallback: string): string =>
  typeof v === 'string' ? v : fallback

const optionalStr = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length > 0 ? v : undefined

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback

const SHAPES: readonly ShapeKind[] = ['rect', 'ellipse', 'triangle', 'line', 'arrow']
const ALIGNS = ['left', 'center', 'right'] as const
const VALIGNS = ['top', 'middle', 'bottom'] as const
const SHADOWS: readonly ShadowKind[] = ['none', 'sm', 'md', 'lg', 'glow']
const TRANSITIONS = ['none', 'fade'] as const

export const ELEMENT_TYPES = ['text', 'shape', 'image', 'code', 'icon', 'table'] as const

function normalizeTextStyle(raw: unknown, path: string, issues: Issue[]): TextStyle {
  const s = isRecord(raw) ? raw : {}
  if (raw !== undefined && !isRecord(raw)) {
    issues.push({ path, message: 'style はオブジェクトである必要があります', severity: 'warning' })
  }
  const color = s.color
  if (color !== undefined && typeof color !== 'string') {
    issues.push({ path: `${path}.color`, message: 'color は文字列である必要があります', severity: 'warning' })
  }
  return {
    fontSize: num(s.fontSize, 30, { min: 4, max: 1000 }),
    fontWeight: Math.round(num(s.fontWeight, 400, { min: 100, max: 950 })),
    color: optionalStr(color) ?? '$text',
    align: oneOf(s.align, ALIGNS, 'left'),
    valign: oneOf(s.valign, VALIGNS, 'top'),
    lineHeight: num(s.lineHeight, 1.35, { min: 0.4, max: 5 }),
    ...(s.letterSpacing !== undefined && { letterSpacing: num(s.letterSpacing, 0, { min: -100, max: 200 }) }),
    ...(s.italic !== undefined && { italic: bool(s.italic, false) }),
    ...(s.underline !== undefined && { underline: bool(s.underline, false) }),
    ...(s.fontFamily !== undefined && {
      fontFamily: optionalStr(s.fontFamily) ?? '$font',
    }),
  }
}

interface BaseOut {
  id: string
  x: number
  y: number
  w: number
  h: number
  rotation: number
  opacity: number
  blur?: number
  locked: boolean
  hidden: boolean
  name?: string
}

function normalizeBase(raw: Record<string, unknown>, path: string, issues: Issue[]): BaseOut {
  const x = num(raw.x, 0)
  const y = num(raw.y, 0)
  const w = num(raw.w, 400, { min: 1, max: 20000 })
  const h = num(raw.h, 200, { min: 1, max: 20000 })
  if (typeof raw.w !== 'number' || typeof raw.h !== 'number') {
    issues.push({
      path: `${path}.w/h`,
      message: 'w と h は数値で指定してください（自動補正しました）',
      severity: 'warning',
    })
  }
  return {
    id: str(raw.id, ''),
    x,
    y,
    w,
    h,
    rotation: num(raw.rotation, 0, { min: -3600, max: 3600 }),
    opacity: num(raw.opacity, 1, { min: 0, max: 1 }),
    ...(raw.blur !== undefined && { blur: num(raw.blur, 0, { min: 0, max: 400 }) }),
    locked: bool(raw.locked, false),
    hidden: bool(raw.hidden, false),
    ...(optionalStr(raw.name) && { name: optionalStr(raw.name) }),
  }
}

function normalizeElement(
  raw: unknown,
  path: string,
  issues: Issue[],
  usedIds: Set<string>,
): Element | null {
  if (!isRecord(raw)) {
    issues.push({ path, message: '要素はオブジェクトである必要があります', severity: 'error' })
    return null
  }
  const type = raw.type
  if (typeof type !== 'string' || !(ELEMENT_TYPES as readonly string[]).includes(type)) {
    issues.push({
      path: `${path}.type`,
      message: `未知の要素タイプです: ${String(type)}（text / shape / image / code / icon / table）`,
      severity: 'error',
    })
    return null
  }

  const base = normalizeBase(raw, path, issues)
  if (!base.id) {
    base.id = newId('el')
    issues.push({
      path: `${path}.id`,
      message: `要素IDがありません（${base.id} を割り当てました）`,
      severity: 'warning',
    })
  }
  if (usedIds.has(base.id)) {
    const replacement = newId('el')
    issues.push({
      path: `${path}.id`,
      message: `重複した要素ID "${base.id}" を "${replacement}" に置き換えました`,
      severity: 'warning',
    })
    base.id = replacement
  }
  usedIds.add(base.id)

  switch (type) {
    case 'text': {
      const text = raw.text
      if (text !== undefined && typeof text !== 'string') {
        issues.push({ path: `${path}.text`, message: 'text は文字列である必要があります', severity: 'warning' })
      }
      return {
        ...raw,
        ...base,
        type: 'text',
        text: typeof text === 'string' ? text : String(text ?? ''),
        style: normalizeTextStyle(raw.style, `${path}.style`, issues),
        ...(raw.fill !== undefined && { fill: str(raw.fill, 'transparent') }),
        ...(raw.stroke !== undefined && { stroke: str(raw.stroke, 'transparent') }),
        ...(raw.strokeWidth !== undefined && { strokeWidth: num(raw.strokeWidth, 0, { min: 0, max: 100 }) }),
        ...(raw.radius !== undefined && { radius: num(raw.radius, 0, { min: 0, max: 1000 }) }),
        ...(raw.padding !== undefined && { padding: num(raw.padding, 0, { min: 0, max: 500 }) }),
      } satisfies TextElement
    }
    case 'shape': {
      const shape = raw.shape
      if (typeof shape !== 'string' || !SHAPES.includes(shape as ShapeKind)) {
        issues.push({
          path: `${path}.shape`,
          message: `shape は ${SHAPES.join(' / ')} のいずれかです`,
          severity: 'warning',
        })
      }
      return {
        ...raw,
        ...base,
        type: 'shape',
        shape: oneOf(shape, SHAPES, 'rect'),
        ...(raw.fill !== undefined && { fill: str(raw.fill, 'transparent') }),
        ...(raw.stroke !== undefined && { stroke: str(raw.stroke, 'transparent') }),
        ...(raw.strokeWidth !== undefined && { strokeWidth: num(raw.strokeWidth, 0, { min: 0, max: 100 }) }),
        ...(raw.radius !== undefined && { radius: num(raw.radius, 0, { min: 0, max: 1000 }) }),
        ...(raw.dash !== undefined && { dash: bool(raw.dash, false) }),
        ...(raw.shadow !== undefined && { shadow: oneOf(raw.shadow, SHADOWS, 'none') }),
      } satisfies ShapeElement
    }
    case 'image': {
      if (typeof raw.src !== 'string') {
        issues.push({ path: `${path}.src`, message: 'src は文字列である必要があります', severity: 'warning' })
      }
      return {
        ...raw,
        ...base,
        type: 'image',
        src: str(raw.src, ''),
        fit: oneOf(raw.fit, ['cover', 'contain'] as const, 'cover'),
        ...(raw.radius !== undefined && { radius: num(raw.radius, 0, { min: 0, max: 1000 }) }),
        ...(raw.shadow !== undefined && { shadow: oneOf(raw.shadow, SHADOWS, 'none') }),
        ...(raw.alt !== undefined && { alt: str(raw.alt, '') }),
        ...(raw.fill !== undefined && { fill: str(raw.fill, 'transparent') }),
      } satisfies ImageElement
    }
    case 'code': {
      if (typeof raw.code !== 'string') {
        issues.push({ path: `${path}.code`, message: 'code は文字列である必要があります', severity: 'warning' })
      }
      return {
        ...raw,
        ...base,
        type: 'code',
        code: str(raw.code, ''),
        language: str(raw.language, 'text'),
        fontSize: num(raw.fontSize, 18, { min: 6, max: 120 }),
        ...(raw.fill !== undefined && { fill: str(raw.fill, 'transparent') }),
        ...(raw.color !== undefined && { color: str(raw.color, '$text') }),
        ...(raw.stroke !== undefined && { stroke: str(raw.stroke, 'transparent') }),
        ...(raw.strokeWidth !== undefined && { strokeWidth: num(raw.strokeWidth, 0, { min: 0, max: 100 }) }),
        ...(raw.radius !== undefined && { radius: num(raw.radius, 0, { min: 0, max: 1000 }) }),
        ...(raw.padding !== undefined && { padding: num(raw.padding, 0, { min: 0, max: 500 }) }),
        lineNumbers: bool(raw.lineNumbers, false),
        wrap: bool(raw.wrap, false),
        ...(raw.shadow !== undefined && { shadow: oneOf(raw.shadow, SHADOWS, 'none') }),
      } satisfies CodeElement
    }
    case 'icon': {
      if (typeof raw.icon !== 'string' || !raw.icon) {
        issues.push({ path: `${path}.icon`, message: 'icon.icon は必須です', severity: 'warning' })
      }
      return {
        ...raw,
        ...base,
        type: 'icon',
        icon: str(raw.icon, 'sparkles'),
        ...(raw.color !== undefined && { color: str(raw.color, '$accent') }),
        ...(raw.strokeWidth !== undefined && { strokeWidth: num(raw.strokeWidth, 1.8, { min: 0.25, max: 6 }) }),
        ...(raw.fill !== undefined && { fill: str(raw.fill, 'transparent') }),
        ...(raw.radius !== undefined && { radius: num(raw.radius, 0, { min: 0, max: 1000 }) }),
        ...(raw.padding !== undefined && { padding: num(raw.padding, 0, { min: 0, max: 500 }) }),
        ...(raw.shadow !== undefined && { shadow: oneOf(raw.shadow, SHADOWS, 'none') }),
      } satisfies IconElement
    }
    case 'table': {
      let rows: string[][] = []
      if (Array.isArray(raw.rows)) {
        rows = raw.rows.map((row, ri) => {
          if (!Array.isArray(row)) {
            issues.push({
              path: `${path}.rows[${ri}]`,
              message: '行は文字列の配列である必要があります',
              severity: 'warning',
            })
            return []
          }
          return row.map((cell) => (typeof cell === 'string' ? cell : String(cell ?? '')))
        })
      } else {
        issues.push({ path: `${path}.rows`, message: 'rows は二次元配列である必要があります', severity: 'error' })
      }
      return {
        ...raw,
        ...base,
        type: 'table',
        rows,
        header: bool(raw.header, true),
        fontSize: num(raw.fontSize, 20, { min: 6, max: 120 }),
        ...(raw.color !== undefined && { color: str(raw.color, '$text') }),
        ...(raw.headerColor !== undefined && { headerColor: str(raw.headerColor, '$text') }),
        ...(raw.fill !== undefined && { fill: str(raw.fill, 'transparent') }),
        ...(raw.headerFill !== undefined && { headerFill: str(raw.headerFill, 'transparent') }),
        ...(raw.borderColor !== undefined && { borderColor: str(raw.borderColor, '$border') }),
        ...(raw.borderWidth !== undefined && { borderWidth: num(raw.borderWidth, 1, { min: 0, max: 20 }) }),
        ...(raw.cellPadding !== undefined && { cellPadding: num(raw.cellPadding, 12, { min: 0, max: 100 }) }),
        ...(raw.radius !== undefined && { radius: num(raw.radius, 0, { min: 0, max: 1000 }) }),
        align: oneOf(raw.align, ALIGNS, 'left'),
      } satisfies TableElement
    }
  }
  return null
}

function normalizeSlide(
  raw: unknown,
  index: number,
  issues: Issue[],
  usedIds: Set<string>,
): Slide | null {
  const path = `slides[${index}]`
  if (!isRecord(raw)) {
    issues.push({ path, message: 'スライドはオブジェクトである必要があります', severity: 'error' })
    return null
  }
  let id = str(raw.id, '')
  if (!id) {
    id = newId('sl')
    issues.push({ path: `${path}.id`, message: `スライドIDがありません（${id} を割り当てました）`, severity: 'warning' })
  }
  if (usedIds.has(id)) {
    const replacement = newId('sl')
    issues.push({
      path: `${path}.id`,
      message: `重複したスライドID "${id}" を "${replacement}" に置き換えました`,
      severity: 'warning',
    })
    id = replacement
  }
  usedIds.add(id)

  if (!Array.isArray(raw.elements)) {
    issues.push({ path: `${path}.elements`, message: 'elements は配列である必要があります', severity: 'error' })
    return null
  }

  const elements: Element[] = []
  raw.elements.forEach((el, ei) => {
    const normalized = normalizeElement(el, `${path}.elements[${ei}]`, issues, usedIds)
    if (normalized) elements.push(normalized)
  })

  return {
    ...raw,
    id,
    ...(optionalStr(raw.name) && { name: optionalStr(raw.name) }),
    ...(raw.background !== undefined && { background: str(raw.background, '$background') }),
    ...(raw.notes !== undefined && { notes: str(raw.notes, '') }),
    elements,
    transition: oneOf(raw.transition, TRANSITIONS, 'fade'),
  } satisfies Slide
}

function normalizeTheme(raw: unknown, issues: Issue[]): DeckTheme {
  const t = isRecord(raw) ? raw : {}
  if (raw !== undefined && !isRecord(raw)) {
    issues.push({ path: 'theme', message: 'theme はオブジェクトである必要があります', severity: 'warning' })
  }
  const theme: DeckTheme = { ...DEFAULT_THEME }
  for (const key of Object.keys(DEFAULT_THEME) as (keyof DeckTheme)[]) {
    const value = t[key]
    if (key === 'radius') {
      theme.radius = num(value, DEFAULT_THEME.radius, { min: 0, max: 200 })
    } else if (typeof value === 'string' && value.length > 0) {
      theme[key] = value
    }
  }
  return theme
}

/**
 * Parse/repair an arbitrary JSON value into a valid Deck. Never throws for
 * bad field values: structural problems are reported as error issues.
 */
export function normalizeDeck(raw: unknown): NormalizeResult {
  const issues: Issue[] = []
  let value = raw

  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch (err) {
      issues.push({
        path: '$',
        message: `JSONとして解析できません: ${(err as Error).message}`,
        severity: 'error',
      })
      return { deck: emptyDeck(), issues, ok: false }
    }
  }

  if (!isRecord(value)) {
    issues.push({ path: '$', message: 'Root must be an object', severity: 'error' })
    return { deck: emptyDeck(), issues, ok: false }
  }

  if (value.format !== undefined && value.format !== GLX_FORMAT) {
    issues.push({
      path: 'format',
      message: `format は "${GLX_FORMAT}" を指定してください（検出値: ${JSON.stringify(value.format)}）`,
      severity: 'warning',
    })
  }
  const version = num(value.version, GLX_VERSION, { min: 1 })
  if (version > GLX_VERSION) {
    issues.push({
      path: 'version',
      message: `ファイルのバージョン ${version} はこのアプリより新しい可能性があります`,
      severity: 'warning',
    })
  }

  const sizeRaw = isRecord(value.size) ? value.size : {}
  const size = {
    width: num(sizeRaw.width, DEFAULT_SIZE.width, { min: 100, max: 10000 }),
    height: num(sizeRaw.height, DEFAULT_SIZE.height, { min: 100, max: 10000 }),
  }

  const metaRaw = isRecord(value.meta) ? value.meta : {}
  const now = new Date().toISOString()
  const meta = {
    title: str(metaRaw.title, 'Untitled deck') || 'Untitled deck',
    ...(optionalStr(metaRaw.author) && { author: optionalStr(metaRaw.author) }),
    ...(optionalStr(metaRaw.description) && { description: optionalStr(metaRaw.description) }),
    createdAt: str(metaRaw.createdAt, now),
    updatedAt: str(metaRaw.updatedAt, now),
  }

  const theme = normalizeTheme(value.theme, issues)

  if (!Array.isArray(value.slides)) {
    issues.push({ path: 'slides', message: 'slides は配列である必要があります', severity: 'error' })
    return {
      deck: {
        format: GLX_FORMAT,
        version: GLX_VERSION,
        meta,
        theme,
        size,
        slides: [],
      },
      issues,
      ok: false,
    }
  }

  const usedIds = new Set<string>()
  const slides: Slide[] = []
  value.slides.forEach((s, i) => {
    const normalized = normalizeSlide(s, i, issues, usedIds)
    if (normalized) slides.push(normalized)
  })

  const deck: Deck = {
    format: GLX_FORMAT,
    version: GLX_VERSION,
    meta,
    theme,
    size,
    slides,
  }
  return { deck, issues, ok: !issues.some((i) => i.severity === 'error') }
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

export function validateDeck(raw: unknown): ValidateResult {
  const { issues } = normalizeDeck(raw)
  const errors = issues.filter((i) => i.severity === 'error')
  const warnings = issues.filter((i) => i.severity === 'warning')
  return { ok: errors.length === 0, errors, warnings }
}

/** Canonical serialization: stable key order + 2-space indentation. */
export function deckToJson(deck: Deck): string {
  return `${JSON.stringify(deck, null, 2)}\n`
}

export function parseGlx(text: string): NormalizeResult {
  return normalizeDeck(text)
}

export function isGlxFile(name: string): boolean {
  return /\.glx$/i.test(name)
}

export function makeEmptyDeck(): Deck {
  return {
    ...emptyDeck(),
    slides: [makeSlide({ name: 'スライド 1' })],
  }
}
