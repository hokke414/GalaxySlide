import { describe, expect, it } from 'vitest'
import { createDemoDeck, createDeckFromTemplate } from './templates'
import { parseGlx, serializeGlx } from './glx'
import { THEME_PRESETS } from './theme'
import { makeImage, makeSlide, makeTable, makeText } from './defaults'
import { createDeck, makeCode } from './defaults'

describe('.glx markup', () => {
  it('round-trips the demo deck', () => {
    const deck = createDemoDeck()
    const text = serializeGlx(deck)
    expect(text).toContain('<deck')
    expect(text).toContain('<slide')
    expect(text).toContain('<text')
    expect(text).toContain('<theme')

    const parsed = parseGlx(text)
    expect(parsed.ok).toBe(true)
    expect(parsed.deck.size).toEqual(deck.size)
    expect(parsed.deck.meta.title).toBe(deck.meta.title)
    expect(parsed.deck.slides).toHaveLength(deck.slides.length)
    expect(parsed.deck.theme.accent).toBe(deck.theme.accent)
    for (let i = 0; i < deck.slides.length; i++) {
      expect(parsed.deck.slides[i].elements).toHaveLength(deck.slides[i].elements.length)
      expect(parsed.deck.slides[i].name).toBe(deck.slides[i].name)
    }
  })

  it('preserves multiline text, entities and CDATA terminators', () => {
    const deck = createDeck({
      title: 'A & B <test>',
      slides: [
        makeSlide({
          name: 'Text',
          elements: [
            makeText({
              text: 'Line 1 & <tag>\nLine 2 ]]> done',
              x: 10.5,
              y: 20,
              w: 500,
              h: 100,
              style: {
                fontSize: 42,
                fontWeight: 750,
                color: '$accent',
                align: 'center',
                valign: 'middle',
                lineHeight: 1.2,
                letterSpacing: 2,
                fontFamily: '$headingFont',
              },
            }),
          ],
        }),
      ],
    })
    const text = serializeGlx(deck)
    expect(text).toContain('A &amp; B &lt;test&gt;')
    const parsed = parseGlx(text)
    expect(parsed.ok).toBe(true)
    const el = parsed.deck.slides[0].elements[0]
    expect(el.type).toBe('text')
    if (el.type !== 'text') throw new Error('expected text')
    expect(el.text).toBe('Line 1 & <tag>\nLine 2 ]]> done')
    expect(el.x).toBe(10.5)
    expect(el.style.fontSize).toBe(42)
    expect(el.style.fontWeight).toBe(750)
    expect(el.style.color).toBe('$accent')
    expect(el.style.align).toBe('center')
    expect(el.style.valign).toBe('middle')
    expect(el.style.lineHeight).toBe(1.2)
    expect(el.style.letterSpacing).toBe(2)
    expect(el.style.fontFamily).toBe('$headingFont')
  })

  it('round-trips images, tables and markup attributes', () => {
    const image = makeImage({
      src: 'data:image/svg+xml;base64,PHN2Zy8+',
      x: 20,
      y: 30,
      w: 400,
      h: 300,
      radius: 18,
      shadow: 'lg',
      alt: 'A "quoted" alt',
    })
    const table = makeTable({
      rows: [
        ['A', 'B'],
        ['1 < 2', 'x & y'],
      ],
      header: true,
      x: 40,
      y: 300,
    })
    const deck = createDeck({ title: 'Media', slides: [makeSlide({ elements: [image, table] })] })
    const text = serializeGlx(deck)
    expect(text).toContain('<data mime="image/svg+xml">')
    expect(text).toContain('<tr><td>')
    const parsed = parseGlx(text)
    expect(parsed.ok).toBe(true)
    const [img, tbl] = parsed.deck.slides[0].elements
    expect(img.type).toBe('image')
    if (img.type !== 'image') throw new Error('expected image')
    expect(img.src).toBe(image.src)
    expect(img.alt).toBe('A "quoted" alt')
    expect(img.shadow).toBe('lg')
    expect(tbl.type).toBe('table')
    if (tbl.type !== 'table') throw new Error('expected table')
    expect(tbl.rows[1]).toEqual(['1 < 2', 'x & y'])
  })

  it('round-trips gradients and filesystem images', () => {
    const deck = createDeckFromTemplate('cover', 'Gradient')
    deck.slides[0].background =
      'radial-gradient(1100px 600px at 12% -10%, #3B2B7A 0%, transparent 55%), #0A0C16'
    deck.slides[0].elements.push(
      makeImage({ src: 'assets/hero.png', x: 10, y: 10, w: 100, h: 100 }),
    )
    const parsed = parseGlx(serializeGlx(deck))
    expect(parsed.ok).toBe(true)
    expect(parsed.deck.slides[0].background).toBe(deck.slides[0].background)
    const img = parsed.deck.slides[0].elements.find(
      (e) => e.type === 'image' && e.src === 'assets/hero.png',
    )
    expect(img).toBeTruthy()
  })

  it('bakes template background decoration into one locked image', () => {
    for (const id of ['cover', 'section', 'quote', 'closing']) {
      const deck = createDeckFromTemplate(id, 'Background')
      const slide = deck.slides[0]
      const bg = slide.elements[0]
      expect(bg.type).toBe('image')
      if (bg.type !== 'image') throw new Error('expected background image')
      expect(bg.locked).toBe(true)
      expect(bg.name).toBe('背景')
      expect(bg.src).toMatch(/^data:image\/svg\+xml/)
      expect(bg.x).toBe(0)
      expect(bg.y).toBe(0)
      expect(bg.w).toBe(1280)
      expect(bg.h).toBe(720)
      expect(slide.elements.some((e) => e.type === 'shape' && e.name === 'グロー')).toBe(false)
    }

    const themed = createDeckFromTemplate('cover', 'Ivory', 'ivory')
    const ivyBg = themed.slides[0].elements[0]
    if (ivyBg.type !== 'image') throw new Error('expected background image')
    const svg = decodeURIComponent(ivyBg.src)
    expect(svg).toContain('#245B78')

    const parsed = parseGlx(serializeGlx(themed))
    expect(parsed.ok).toBe(true)
    const roundTrip = parsed.deck.slides[0].elements[0]
    expect(roundTrip.type).toBe('image')
    if (roundTrip.type !== 'image') throw new Error('expected background image')
    expect(roundTrip.locked).toBe(true)
    expect(roundTrip.src.startsWith('data:image/svg+xml')).toBe(true)
    expect(atob(roundTrip.src.split(',')[1])).toContain('#245B78')
  })

  it('ships nine official themes including calm light options', () => {
    expect(THEME_PRESETS).toHaveLength(9)
    expect(new Set(THEME_PRESETS.map((p) => p.id)).size).toBe(9)
    for (const id of ['ivory', 'slate', 'sand', 'mist']) {
      const preset = THEME_PRESETS.find((p) => p.id === id)
      expect(preset?.dark).toBe(false)
    }
  })

  it('reports malformed markup with a line number', () => {
    const parsed = parseGlx('<deck><slide><text>Hello</slide></deck>')
    expect(parsed.ok).toBe(false)
    expect(parsed.errors[0].message).toMatch(/一致しません/)
    expect(parsed.errors[0].path).toMatch(/line/)
  })

  it('accepts the legacy JSON prototype format', () => {
    const deck = createDeckFromTemplate('cover', 'Legacy')
    const parsed = parseGlx(JSON.stringify(deck))
    expect(parsed.ok).toBe(true)
    expect(parsed.deck.slides).toHaveLength(1)
    expect(parsed.deck.slides[0].elements.length).toBe(deck.slides[0].elements.length)
  })

  it('is idempotent and preserves code/image defaults', () => {
    const deck = createDemoDeck()
    const once = serializeGlx(deck)
    const parsed = parseGlx(once)
    expect(parsed.ok).toBe(true)
    const twice = serializeGlx(parsed.deck)
    expect(twice).toBe(once)

    const custom = createDeck({
      title: 'Defaults',
      slides: [
        makeSlide({
          elements: [
            makeCode({ code: 'const x = 1', lineNumbers: false }),
            makeImage({ src: 'data:image/png;base64,AAAA', shadow: 'none' }),
          ],
        }),
      ],
    })
    const reparsed = parseGlx(serializeGlx(custom))
    expect(reparsed.ok).toBe(true)
    const code = reparsed.deck.slides[0].elements[0]
    const image = reparsed.deck.slides[0].elements[1]
    expect(code.type === 'code' ? code.lineNumbers : true).toBe(false)
    expect(image.type === 'image' ? image.shadow : 'md').toBe('none')
  })

  it('round-trips a table with the header turned off', () => {
    const table = makeTable({
      rows: [
        ['A', 'B'],
        ['1', '2'],
      ],
      header: false,
      cellPadding: 12,
      x: 88,
      y: 200,
      w: 800,
      h: 200,
    })
    const deck = createDeck({ title: 'Header', slides: [makeSlide({ elements: [table] })] })
    const text = serializeGlx(deck)
    expect(text).toContain('header="false"')
    expect(text).toContain('cell-padding="12"')
    const parsed = parseGlx(text)
    expect(parsed.ok).toBe(true)
    const el = parsed.deck.slides[0].elements[0]
    expect(el.type).toBe('table')
    if (el.type !== 'table') throw new Error('expected table')
    expect(el.header).toBe(false)
    expect(el.cellPadding).toBe(12)
    expect(serializeGlx(parsed.deck)).toBe(text)
  })

  it('preserves explicitly provided ids', () => {
    const deck = createDeckFromTemplate('cover', 'Ids')
    deck.slides[0].id = 'cover-slide'
    deck.slides[0].elements[0].id = 'bg-one'
    const parsed = parseGlx(serializeGlx(deck))
    expect(parsed.deck.slides[0].id).toBe('cover-slide')
    expect(parsed.deck.slides[0].elements[0].id).toBe('bg-one')
  })

})