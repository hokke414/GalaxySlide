import type { CSSProperties } from 'react'
import type { Deck, Slide } from '../model/types'
import { resolveTheme } from '../model/theme'
import { ElementView } from './ElementView'

export interface SlideViewProps {
  deck: Deck
  slide: Slide
  /** Enable data attributes and pointer events for the editor. */
  interactive?: boolean
  className?: string
  style?: CSSProperties
}

/**
 * Pure slide renderer. Used by the editor canvas, thumbnails, presenter,
 * PNG/PDF export and the static HTML/CLI renderer — one source of truth for
 * what a .glx slide looks like.
 */
export function SlideView({ deck, slide, interactive, className, style }: SlideViewProps) {
  const { theme, size } = deck
  const background = resolveTheme(slide.background, theme, theme.background)
  return (
    <div
      className={className}
      data-glx-slide={interactive ? slide.id : undefined}
      style={{
        position: 'relative',
        width: size.width,
        height: size.height,
        flex: 'none',
        overflow: 'hidden',
        background,
        color: theme.text,
        fontFamily: theme.font,
        WebkitFontSmoothing: 'antialiased',
        textRendering: 'optimizeLegibility',
        ...style,
      }}
    >
      {slide.elements.map((element) => (
        <ElementView
          key={element.id}
          element={element}
          theme={theme}
          interactive={interactive}
        />
      ))}
    </div>
  )
}
