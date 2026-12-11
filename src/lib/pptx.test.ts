// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import PptxGenJS from 'pptxgenjs'
import { importPptx } from './pptxImport'
import { buildDeckPptx } from './pptxExport'
import { createDeck, makeShape, makeSlide, makeTable, makeText } from '../model/defaults'

describe('PPTX import', () => {
  it('converts text, shapes, tables and speaker notes', async () => {
    const pptx = new PptxGenJS()
    pptx.defineLayout({ name: 'TEST', width: 13.333, height: 7.5 })
    pptx.layout = 'TEST'
    const slide = pptx.addSlide()
    slide.background = { color: '0A0C16' }
    slide.addText('Hello PPTX', {
      x: 1,
      y: 0.6,
      w: 8,
      h: 1,
      fontSize: 44,
      bold: true,
      color: 'F4F6FF',
    })
    slide.addShape(pptx.ShapeType.rect, {
      x: 1,
      y: 2,
      w: 3,
      h: 1,
      fill: { color: '7C5CFF' },
      line: { color: 'FFFFFF', width: 1 },
    })
    slide.addTable(
      [
        [{ text: 'A' }, { text: 'B' }],
        [{ text: '1' }, { text: '2' }],
      ],
      { x: 5, y: 2, w: 5, h: 2, border: { type: 'solid', pt: 1, color: '888888' } },
    )
    slide.addNotes('Speaker note from PPTX')

    const buffer = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
    const { deck, warnings } = await importPptx(buffer, 'sample.pptx')
    expect(deck.slides.length).toBe(1)
    expect(deck.slides[0].notes).toContain('Speaker note from PPTX')
    const firstSlide = deck.slides[0]
    const text = firstSlide.elements.find((e) => e.type === 'text')
    expect(text && text.type === 'text' ? text.text : '').toContain('Hello PPTX')
    expect(firstSlide.elements.some((e) => e.type === 'shape')).toBe(true)
    expect(firstSlide.elements.some((e) => e.type === 'table')).toBe(true)
    expect(warnings).toEqual([])
  })

  it('exports a deck to PPTX and reads it back', async () => {
    const deck = createDeck({
      title: 'Export test',
      slides: [
        makeSlide({
          name: 'One',
          notes: 'note',
          elements: [
            makeText({ text: 'Exported title', x: 80, y: 60, w: 800, h: 100, style: { fontSize: 52, fontWeight: 700, color: '#ffffff', align: 'left', valign: 'top', lineHeight: 1.2 } }),
            makeShape('rect', { x: 80, y: 220, w: 400, h: 200, fill: '#7C5CFF', stroke: '#22D3EE', strokeWidth: 2 }),
            makeTable({ x: 540, y: 220, w: 500, h: 200, rows: [['A', 'B'], ['1', '2']] }),
          ],
        }),
      ],
    })
    const blob = await buildDeckPptx(deck)
    expect(blob.size).toBeGreaterThan(1000)
    const result = await importPptx(await blob.arrayBuffer(), 'export.pptx')
    expect(result.deck.slides.length).toBe(1)
    const text = result.deck.slides[0].elements.find((e) => e.type === 'text')
    expect(text && text.type === 'text' ? text.text : '').toContain('Exported title')
    expect(result.deck.slides[0].notes).toContain('note')
  })
})
