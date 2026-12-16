// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { marqueeHitIds } from './Canvas'
import { makeImage, makeText } from '../model/defaults'

describe('Canvas marquee selection', () => {
  it('excludes locked and hidden elements from marquee hits', () => {
    const lockedBackground = makeImage({
      x: 0,
      y: 0,
      w: 1280,
      h: 720,
      name: '背景',
      locked: true,
    })
    const normal = makeText({ x: 100, y: 100, w: 200, h: 80, text: 'Hello' })
    const hidden = makeText({ x: 120, y: 120, w: 200, h: 80, text: 'Hidden', hidden: true })
    const outside = makeText({ x: 1500, y: 900, w: 100, h: 50, text: 'Outside' })

    expect(
      marqueeHitIds(
        [lockedBackground, normal, hidden, outside],
        { x: 0, y: 0, w: 1280, h: 720 },
      ),
    ).toEqual([normal.id])
  })
})
