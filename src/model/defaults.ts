import { nanoid } from 'nanoid'
import type {
  CodeElement,
  Deck,
  DeckMeta,
  DeckSize,
  Element,
  IconElement,
  ImageElement,
  ShapeElement,
  ShapeKind,
  Slide,
  TableElement,
  TextElement,
} from './types'
import { GLX_FORMAT, GLX_VERSION } from './types'
import { DEFAULT_THEME, getThemePreset } from './theme'

export const newId = (prefix: string) => `${prefix}_${nanoid(7)}`

export const DEFAULT_SIZE: DeckSize = { width: 1280, height: 720 }

export const SLIDE_SIZES: { id: string; label: string; size: DeckSize }[] = [
  { id: '16:9', label: '16:9 ワイド (1280×720)', size: { width: 1280, height: 720 } },
  { id: 'fhd', label: '16:9 フルHD (1920×1080)', size: { width: 1920, height: 1080 } },
  { id: '4:3', label: '4:3 (1024×768)', size: { width: 1024, height: 768 } },
  { id: 'a4', label: 'A4 横 (1123×794)', size: { width: 1123, height: 794 } },
  { id: 'story', label: '縦 9:16 (720×1280)', size: { width: 720, height: 1280 } },
]

export const TEXT_DEFAULTS = {
  fontSize: 30,
  fontWeight: 400,
  color: '$text',
  align: 'left' as const,
  valign: 'top' as const,
  lineHeight: 1.35,
}

export function makeText(props: Partial<TextElement> = {}): TextElement {
  return {
    id: newId('el'),
    type: 'text',
    name: 'テキスト',
    x: 120,
    y: 240,
    w: 640,
    h: 120,
    rotation: 0,
    opacity: 1,
    text: 'テキストを入力',
    ...props,
    style: { ...TEXT_DEFAULTS, ...(props.style ?? {}) },
  }
}

export function makeShape(
  shape: ShapeKind = 'rect',
  props: Partial<ShapeElement> = {},
): ShapeElement {
  const base: ShapeElement = {
    id: newId('el'),
    type: 'shape',
    name: shape,
    shape,
    x: 160,
    y: 200,
    w: 320,
    h: 220,
    rotation: 0,
    opacity: 1,
    fill: '$surface',
    stroke: '$border',
    strokeWidth: 1,
    radius: shape === 'rect' ? 18 : 0,
  }
  if (shape === 'ellipse') {
    base.w = 240
    base.h = 240
  }
  if (shape === 'triangle') {
    base.w = 240
    base.h = 220
    base.strokeWidth = 0
  }
  if (shape === 'line' || shape === 'arrow') {
    base.w = 360
    base.h = shape === 'arrow' ? 24 : 4
    base.fill = '$accent'
    base.strokeWidth = 0
    base.stroke = undefined
    base.radius = 0
  }
  return { ...base, ...props }
}

export function makeImage(props: Partial<ImageElement> = {}): ImageElement {
  return {
    id: newId('el'),
    type: 'image',
    name: '画像',
    x: 300,
    y: 180,
    w: 600,
    h: 400,
    rotation: 0,
    opacity: 1,
    src: '',
    fit: 'cover',
    radius: 20,
    shadow: 'md',
    ...props,
  }
}

export function makeCode(props: Partial<CodeElement> = {}): CodeElement {
  return {
    id: newId('el'),
    type: 'code',
    name: 'コード',
    x: 140,
    y: 220,
    w: 720,
    h: 360,
    rotation: 0,
    opacity: 1,
    code: 'const hello = (name: string) => {\n  return `Hello, ${name}!`\n}\n\nhello("GalaxySlide")',
    language: 'ts',
    fontSize: 18,
    fill: '#0D1120',
    color: '#E6E9F5',
    stroke: '$border',
    strokeWidth: 1,
    radius: 16,
    padding: 28,
    lineNumbers: true,
    ...props,
  }
}

export function makeIcon(props: Partial<IconElement> = {}): IconElement {
  return {
    id: newId('el'),
    type: 'icon',
    name: 'アイコン',
    x: 200,
    y: 200,
    w: 96,
    h: 96,
    rotation: 0,
    opacity: 1,
    icon: 'sparkles',
    color: '$accent',
    strokeWidth: 1.8,
    ...props,
  }
}

export function makeTable(props: Partial<TableElement> = {}): TableElement {
  return {
    id: newId('el'),
    type: 'table',
    name: '表',
    x: 140,
    y: 220,
    w: 760,
    h: 280,
    rotation: 0,
    opacity: 1,
    rows: [
      ['項目', 'Before', 'After'],
      ['制作時間', '3時間', '20分'],
      ['修正コスト', '高い', 'ほぼゼロ'],
    ],
    header: true,
    fontSize: 20,
    color: '$text',
    headerColor: '$text',
    fill: 'transparent',
    headerFill: '$surface',
    borderColor: '$border',
    borderWidth: 1,
    cellPadding: 16,
    radius: 12,
    align: 'left',
    ...props,
  }
}

/** Factory used by toolbar, command palette and keyboard shortcuts. */
export function makeElement(
  type: 'text' | 'shape' | 'image' | 'code' | 'icon' | 'table',
  shape: ShapeKind = 'rect',
): Element {
  switch (type) {
    case 'shape':
      return makeShape(shape)
    case 'image':
      return makeImage()
    case 'code':
      return makeCode()
    case 'icon':
      return makeIcon()
    case 'table':
      return makeTable()
    default:
      return makeText()
  }
}

export function makeSlide(props: Partial<Slide> = {}): Slide {
  return {
    id: newId('sl'),
    elements: [],
    transition: 'fade',
    ...props,
  }
}

export function blankSlide(index = 1): Slide {
  return makeSlide({
    name: `スライド ${index}`,
    elements: [
      makeText({
        x: 120,
        y: 140,
        w: 760,
        h: 90,
        text: 'New slide',
        style: {
          ...TEXT_DEFAULTS,
          fontSize: 56,
          fontWeight: 700,
          fontFamily: '$headingFont',
        },
      }),
    ],
  })
}

export function newDeckMeta(title = 'Untitled deck'): DeckMeta {
  const now = new Date().toISOString()
  return { title, createdAt: now, updatedAt: now }
}

export function createDeck(opts: {
  title?: string
  themeId?: string
  size?: DeckSize
  slides?: Slide[]
} = {}): Deck {
  const title = opts.title?.trim() || 'Untitled deck'
  return {
    format: GLX_FORMAT,
    version: GLX_VERSION,
    meta: newDeckMeta(title),
    theme: { ...getThemePreset(opts.themeId ?? 'midnight').theme },
    size: opts.size ?? { ...DEFAULT_SIZE },
    slides: opts.slides ?? [],
  }
}

export function createBlankDeck(title = 'Untitled deck'): Deck {
  return createDeck({ title, slides: [blankSlide(1)] })
}

export function titleFromFileName(name: string): string {
  return name.replace(/\.glx$/i, '').replace(/[_-]+/g, ' ').trim() || 'Untitled deck'
}

export const NEW_DECK_TITLE = '無題のスライド'

/** Default theme exported for convenience. */
export { DEFAULT_THEME }
