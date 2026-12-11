/**
 * GalaxySlide `.glx` document model.
 *
 * Internally the editor uses this typed object model. On disk, `.glx` is a
 * human/AI-friendly HTML-like markup format (see model/glx.ts). Coordinates use
 * the slide's logical coordinate space (default 1280 x 720).
 */

export const GLX_FORMAT = 'galaxyslide'
export const GLX_VERSION = 1
export const GLX_EXTENSION = '.glx'

export type ThemeKey =
  | 'background'
  | 'surface'
  | 'text'
  | 'muted'
  | 'accent'
  | 'accent2'
  | 'border'
  | 'font'
  | 'headingFont'
  | 'monoFont'

/** A value that is either a literal CSS value or `$themeKey`. */
export type ThemeValue = string

export interface DeckTheme {
  background: ThemeValue
  surface: ThemeValue
  text: ThemeValue
  muted: ThemeValue
  accent: ThemeValue
  accent2: ThemeValue
  border: ThemeValue
  /** Body font family. */
  font: ThemeValue
  /** Display font family for headings. */
  headingFont: ThemeValue
  /** Monospace font family. */
  monoFont: ThemeValue
  /** Default corner radius, used by UI affordances. */
  radius: number
}

export interface DeckMeta {
  title: string
  author?: string
  description?: string
  createdAt: string
  updatedAt: string
}

export interface DeckSize {
  width: number
  height: number
}

export interface Deck {
  format: typeof GLX_FORMAT
  version: number
  meta: DeckMeta
  theme: DeckTheme
  size: DeckSize
  slides: Slide[]
}

export interface Slide {
  id: string
  name?: string
  /** CSS background (solid, gradient, …). Defaults to `$background`. */
  background?: ThemeValue
  /** Speaker notes. Never rendered on the slide. */
  notes?: string
  elements: Element[]
  transition?: 'none' | 'fade'
}

export type ElementType =
  | 'text'
  | 'shape'
  | 'image'
  | 'code'
  | 'icon'
  | 'table'

export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'line' | 'arrow'

export type TextAlign = 'left' | 'center' | 'right'
export type TextValign = 'top' | 'middle' | 'bottom'
export type ShadowKind = 'none' | 'sm' | 'md' | 'lg' | 'glow'

export interface BaseElement {
  id: string
  type: ElementType
  /** Human/AI friendly label, shown in the layers panel. */
  name?: string
  x: number
  y: number
  w: number
  h: number
  /** Degrees, clockwise. */
  rotation?: number
  /** 0 – 1 */
  opacity?: number
  /** Gaussian blur in slide pixels. Useful for glow shapes. */
  blur?: number
  locked?: boolean
  hidden?: boolean
}

export interface TextStyle {
  fontSize: number
  fontWeight: number
  color: ThemeValue
  align: TextAlign
  valign: TextValign
  lineHeight: number
  letterSpacing?: number
  italic?: boolean
  underline?: boolean
  /** CSS family or `$themeKey`. Omit to inherit `$font`. */
  fontFamily?: ThemeValue
}

export interface TextElement extends BaseElement {
  type: 'text'
  text: string
  style: TextStyle
  fill?: ThemeValue
  stroke?: ThemeValue
  strokeWidth?: number
  radius?: number
  padding?: number
}

export interface ShapeElement extends BaseElement {
  type: 'shape'
  shape: ShapeKind
  fill?: ThemeValue
  stroke?: ThemeValue
  strokeWidth?: number
  radius?: number
  dash?: boolean
  shadow?: ShadowKind
}

export interface ImageElement extends BaseElement {
  type: 'image'
  /** Data URL or a path relative to the .glx file. */
  src: string
  fit?: 'cover' | 'contain'
  radius?: number
  shadow?: ShadowKind
  alt?: string
  /** Optional background behind transparent or contained images. */
  fill?: ThemeValue
}

export interface CodeElement extends BaseElement {
  type: 'code'
  code: string
  language?: string
  fontSize?: number
  fill?: ThemeValue
  color?: ThemeValue
  stroke?: ThemeValue
  strokeWidth?: number
  radius?: number
  padding?: number
  lineNumbers?: boolean
  wrap?: boolean
  shadow?: ShadowKind
}

export interface IconElement extends BaseElement {
  type: 'icon'
  /** A name from the GalaxySlide icon set (see docs/icons.md). */
  icon: string
  color?: ThemeValue
  strokeWidth?: number
  fill?: ThemeValue
  radius?: number
  padding?: number
  shadow?: ShadowKind
}

export interface TableElement extends BaseElement {
  type: 'table'
  rows: string[][]
  header?: boolean
  fontSize?: number
  color?: ThemeValue
  headerColor?: ThemeValue
  fill?: ThemeValue
  headerFill?: ThemeValue
  borderColor?: ThemeValue
  borderWidth?: number
  cellPadding?: number
  radius?: number
  align?: TextAlign
}

export type Element =
  | TextElement
  | ShapeElement
  | ImageElement
  | CodeElement
  | IconElement
  | TableElement

/* ---------------------------------------------------------------- helpers */

export const isText = (e: Element): e is TextElement => e.type === 'text'
export const isShape = (e: Element): e is ShapeElement => e.type === 'shape'
export const isImage = (e: Element): e is ImageElement => e.type === 'image'
export const isCode = (e: Element): e is CodeElement => e.type === 'code'
export const isIcon = (e: Element): e is IconElement => e.type === 'icon'
export const isTable = (e: Element): e is TableElement => e.type === 'table'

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

/** Element types that can be created from the toolbar. */
export const ELEMENT_LABELS: Record<ElementType, string> = {
  text: 'テキスト',
  shape: '図形',
  image: '画像',
  code: 'コード',
  icon: 'アイコン',
  table: '表',
}

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  rect: '四角形',
  ellipse: '円',
  triangle: '三角形',
  line: '線',
  arrow: '矢印',
}
