import { useState, type CSSProperties, type ReactNode } from 'react'
import type {
  CodeElement,
  DeckTheme,
  Element,
  IconElement,
  ImageElement,
  ShapeElement,
  TableElement,
  TextElement,
} from '../model/types'
import { resolveTheme, shadowCss } from '../model/theme'
import { getIcon } from './icons'
import { highlightCode } from './highlight'

export interface ElementViewProps {
  element: Element
  theme: DeckTheme
  /** Add data attributes used by the editor for hit-testing. */
  interactive?: boolean
}

const safeImageSrc = (src: string): string =>
  /^\s*(javascript:|vbscript:|data:text\/html)/i.test(src) ? '' : src

const fontFor = (value: string | undefined, theme: DeckTheme): string =>
  resolveTheme(value ?? '$font', theme, theme.font)

const borderOf = (
  stroke: string | undefined,
  width: number | undefined,
  theme: DeckTheme,
): string | undefined => {
  if (!stroke || !width) return undefined
  const color = resolveTheme(stroke, theme)
  if (color === 'transparent' || color === 'none') return undefined
  return `${width}px solid ${color}`
}

function baseStyle(element: Element, theme: DeckTheme): CSSProperties {
  return {
    position: 'absolute',
    left: element.x,
    top: element.y,
    width: element.w,
    height: element.h,
    opacity: element.opacity ?? 1,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
    transformOrigin: 'center center',
    filter: element.blur ? `blur(${element.blur}px)` : undefined,
    pointerEvents: 'auto',
  }
}

function TextBox({ element, theme }: { element: TextElement; theme: DeckTheme }) {
  const s = element.style
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent:
          s.valign === 'middle' ? 'center' : s.valign === 'bottom' ? 'flex-end' : 'flex-start',
        background: resolveTheme(element.fill, theme, 'transparent'),
        border: borderOf(element.stroke, element.strokeWidth, theme),
        borderRadius: element.radius ?? 0,
        padding: element.padding ?? 0,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: '100%',
          color: resolveTheme(s.color, theme, theme.text),
          fontFamily: fontFor(s.fontFamily, theme),
          fontSize: s.fontSize,
          fontWeight: s.fontWeight,
          lineHeight: s.lineHeight,
          letterSpacing: s.letterSpacing ? `${s.letterSpacing}px` : undefined,
          textAlign: s.align,
          fontStyle: s.italic ? 'italic' : undefined,
          textDecoration: s.underline ? 'underline' : undefined,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
          textWrap: 'balance',
        }}
      >
        {element.text}
      </div>
    </div>
  )
}

function ShapeBox({ element, theme }: { element: ShapeElement; theme: DeckTheme }) {
  const { shape } = element
  const fill = resolveTheme(element.fill, theme, 'transparent')
  const stroke = borderOf(element.stroke, element.strokeWidth, theme)
  const shadow = shadowCss(element.shadow, theme)

  if (shape === 'line' || shape === 'arrow') {
    const color = resolveTheme(element.fill ?? element.stroke, theme, theme.accent)
    const dash = element.dash ? '10 8' : undefined
    const w = Math.max(1, element.w)
    const h = Math.max(1, element.h)
    const mid = h / 2
    const thickness = Math.max(2, Math.min(h, shape === 'line' ? h : 4))
    const head = Math.min(w * 0.25, Math.max(10, h * 0.9), 26)
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        style={{ display: 'block', overflow: 'visible' }}
      >
        <line
          x1={0}
          y1={mid}
          x2={shape === 'arrow' ? Math.max(0, w - head) : w}
          y2={mid}
          stroke={color}
          strokeWidth={thickness}
          strokeDasharray={dash}
          strokeLinecap="round"
        />
        {shape === 'arrow' && (
          <polygon
            points={`${w},${mid} ${Math.max(0, w - head)},${mid - head * 0.55} ${Math.max(0, w - head)},${mid + head * 0.55}`}
            fill={color}
          />
        )}
      </svg>
    )
  }

  if (shape === 'triangle') {
    const solid = !/gradient|url\(/i.test(fill) ? fill : resolveTheme('$accent', theme)
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: solid,
          clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
        }}
      />
    )
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: fill,
        border: stroke,
        borderRadius: shape === 'ellipse' ? '50%' : element.radius ?? 0,
        boxShadow: shadow,
        boxSizing: 'border-box',
      }}
    />
  )
}

function ImageBox({ element, theme }: { element: ImageElement; theme: DeckTheme }) {
  const radius = element.radius ?? 0
  const shadow = shadowCss(element.shadow, theme)
  const fill = resolveTheme(element.fill, theme, 'transparent')
  const src = safeImageSrc(element.src)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = !src || failedSrc === src
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        borderRadius: radius,
        overflow: 'hidden',
        boxShadow: shadow,
        background: fill,
        border: radius > 0 ? `1px solid ${resolveTheme('$border', theme)}` : 'none',
        boxSizing: 'border-box',
        position: 'relative',
      }}
    >
      {!failed ? (
        <img
          src={src}
          alt={element.alt ?? ''}
          draggable={false}
          onError={() => setFailedSrc(src)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: element.fit ?? 'cover',
            display: 'block',
          }}
        />
      ) : (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            color: resolveTheme('$muted', theme),
            background: resolveTheme('$surface', theme),
            fontFamily: theme.font,
            fontSize: 15,
            border: `1px dashed ${resolveTheme('$border', theme)}`,
          }}
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-5-5L5 21" />
          </svg>
          <span>{element.src ? '画像を読み込めません' : '画像を選択'}</span>
        </div>
      )}
    </div>
  )
}

function CodeBox({ element, theme }: { element: CodeElement; theme: DeckTheme }) {
  const html = highlightCode(element.code, element.language ?? 'text')
  const lineCount = Math.max(1, element.code.split('\n').length)
  const fontSize = element.fontSize ?? 18
  const padding = element.padding ?? 24
  const showNumbers = element.lineNumbers ?? false
  const codeColor = resolveTheme(element.color, theme, theme.text)
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n')
  return (
    <div
      className="glx-code"
      style={{
        width: '100%',
        height: '100%',
        background: resolveTheme(element.fill, theme, theme.surface),
        border: borderOf(element.stroke, element.strokeWidth, theme),
        borderRadius: element.radius ?? 0,
        boxShadow: shadowCss(element.shadow, theme),
        boxSizing: 'border-box',
        padding,
        overflow: 'hidden',
        display: 'flex',
        gap: showNumbers ? 20 : 0,
        color: codeColor,
        fontFamily: theme.monoFont,
        fontSize,
        lineHeight: 1.6,
      }}
    >
      {showNumbers && (
        <pre
          aria-hidden
          style={{
            margin: 0,
            fontFamily: 'inherit',
            fontSize: 'inherit',
            lineHeight: 'inherit',
            color: resolveTheme('$muted', theme),
            opacity: 0.55,
            textAlign: 'right',
            userSelect: 'none',
            flex: '0 0 auto',
          }}
        >
          {lineNumbers}
        </pre>
      )}
      <pre
        style={{
          margin: 0,
          flex: 1,
          fontFamily: 'inherit',
          fontSize: 'inherit',
          lineHeight: 'inherit',
          whiteSpace: element.wrap ? 'pre-wrap' : 'pre',
          overflow: 'hidden',
          color: codeColor,
        }}
      >
        <code
          className="hljs"
          style={{ fontFamily: 'inherit', background: 'transparent', padding: 0 }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </pre>
    </div>
  )
}

function IconBox({ element, theme }: { element: IconElement; theme: DeckTheme }) {
  const Icon = getIcon(element.icon)
  const color = resolveTheme(element.color, theme, theme.accent)
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: resolveTheme(element.fill, theme, 'transparent'),
        borderRadius: element.radius ?? 0,
        padding: element.padding ?? 0,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: shadowCss(element.shadow, theme),
      }}
    >
      <Icon
        width="100%"
        height="100%"
        color={color}
        strokeWidth={element.strokeWidth ?? 1.8}
        style={{ display: 'block' }}
        aria-hidden
      />
    </div>
  )
}

function TableBox({ element, theme }: { element: TableElement; theme: DeckTheme }) {
  const borderWidth = element.borderWidth ?? 1
  const borderColor = resolveTheme(element.borderColor, theme, theme.border)
  const fill = resolveTheme(element.fill, theme, 'transparent')
  const headerFill = resolveTheme(element.headerFill, theme, 'transparent')
  const cellPadding = element.cellPadding ?? 12
  const fontSize = element.fontSize ?? 20
  const align = element.align ?? 'left'
  const border = borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : undefined
  const rows = element.rows.length ? element.rows : [['']]
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        borderRadius: element.radius ?? 0,
        overflow: 'hidden',
        background: fill,
        border,
        boxSizing: 'border-box',
      }}
    >
      <table
        style={{
          width: '100%',
          height: '100%',
          borderCollapse: 'collapse',
          tableLayout: 'fixed',
          fontFamily: theme.font,
          fontSize,
          color: resolveTheme(element.color, theme, theme.text),
          textAlign: align,
        }}
      >
        <tbody>
          {rows.map((row, ri) => {
            const isHeader = element.header !== false && ri === 0
            return (
              <tr key={ri} style={{ background: isHeader ? headerFill : undefined }}>
                {row.map((cell, ci) => {
                  const Cell = isHeader ? 'th' : 'td'
                  return (
                    <Cell
                      key={ci}
                      style={{
                        border: borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : undefined,
                        padding: cellPadding,
                        fontWeight: isHeader ? 650 : 400,
                        color: isHeader
                          ? resolveTheme(element.headerColor, theme, theme.text)
                          : resolveTheme(element.color, theme, theme.text),
                        textAlign: align,
                        verticalAlign: 'middle',
                        overflow: 'hidden',
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {cell}
                    </Cell>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function ElementView({ element, theme, interactive }: ElementViewProps) {
  if (element.hidden) return null
  let content: ReactNode
  switch (element.type) {
    case 'text':
      content = <TextBox element={element} theme={theme} />
      break
    case 'shape':
      content = <ShapeBox element={element} theme={theme} />
      break
    case 'image':
      content = <ImageBox element={element} theme={theme} />
      break
    case 'code':
      content = <CodeBox element={element} theme={theme} />
      break
    case 'icon':
      content = <IconBox element={element} theme={theme} />
      break
    case 'table':
      content = <TableBox element={element} theme={theme} />
      break
    default:
      content = null
  }
  return (
    <div
      style={baseStyle(element, theme)}
      data-glx-element={interactive ? element.id : undefined}
      data-glx-locked={interactive && element.locked ? 'true' : undefined}
    >
      {content}
    </div>
  )
}
