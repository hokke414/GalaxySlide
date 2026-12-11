import { useEffect, useRef, useState } from 'react'
import type { Deck, Slide } from '../model/types'
import { SlideView } from '../render/SlideView'

/**
 * Aspect-correct, auto-scaling slide preview. Renders the real SlideView at
 * full resolution and scales it with CSS, so thumbnails always match the deck.
 */
export function SlideThumb({
  deck,
  slide,
  className,
  fit = 'width',
  style,
}: {
  deck: Deck
  slide: Slide
  className?: string
  fit?: 'width' | 'height'
  style?: React.CSSProperties
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const scale =
    fit === 'width'
      ? box.w / deck.size.width
      : box.h / deck.size.height

  return (
    <div
      ref={ref}
      className={className ?? 'thumb-wrap'}
      style={{
        aspectRatio: `${deck.size.width} / ${deck.size.height}`,
        ...style,
      }}
    >
      {box.w > 0 && (
        <div
          className="thumb-scale"
          style={{ transform: `scale(${scale})`, width: deck.size.width, height: deck.size.height }}
        >
          <SlideView deck={deck} slide={slide} />
        </div>
      )}
    </div>
  )
}
