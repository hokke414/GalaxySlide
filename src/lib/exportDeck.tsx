import { renderToStaticMarkup } from 'react-dom/server'
import { toPng } from 'html-to-image'
import JSZip from 'jszip'
import { jsPDF } from 'jspdf'
import type { Deck, Slide } from '../model/types'
import { SlideView } from '../render/SlideView'
import { buildStandaloneHtml } from './exportHtml'
import { saveBlobFile, saveTextFile } from './persistence'
import { slugify } from '../store/editor'

export interface ExportProgress {
  current: number
  total: number
  label: string
}

function createSlideNode(deck: Deck, slide: Slide): { host: HTMLDivElement; node: HTMLElement } {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = [
    'position:fixed',
    'left:-100000px',
    'top:0',
    `width:${deck.size.width}px`,
    `height:${deck.size.height}px`,
    'pointer-events:none',
    'z-index:-1',
  ].join(';')
  host.innerHTML = renderToStaticMarkup(<SlideView deck={deck} slide={slide} />)
  document.body.appendChild(host)
  const node = host.firstElementChild as HTMLElement | null
  if (!node) {
    host.remove()
    throw new Error('スライドのレンダリングに失敗しました')
  }
  return { host, node }
}

async function waitForImages(node: HTMLElement): Promise<void> {
  const images = Array.from(node.querySelectorAll('img'))
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve()
            return
          }
          img.onload = () => resolve()
          img.onerror = () => resolve()
        }),
    ),
  )
}

export async function renderSlidePng(
  deck: Deck,
  slide: Slide,
  pixelRatio = 2,
): Promise<string> {
  if (document.fonts?.ready) await document.fonts.ready
  const { host, node } = createSlideNode(deck, slide)
  try {
    await waitForImages(node)
    return await toPng(node, {
      pixelRatio,
      width: deck.size.width,
      height: deck.size.height,
      cacheBust: true,
    })
  } finally {
    host.remove()
  }
}

export async function exportSlidesPngZip(
  deck: Deck,
  indices: number[],
  onProgress?: (p: ExportProgress) => void,
): Promise<boolean> {
  const zip = new JSZip()
  const base = slugify(deck.meta.title)
  for (let i = 0; i < indices.length; i++) {
    const slide = deck.slides[indices[i]]
    if (!slide) continue
    onProgress?.({ current: i + 1, total: indices.length, label: 'スライドを画像化' })
    const dataUrl = await renderSlidePng(deck, slide, 2)
    const blob = await (await fetch(dataUrl)).blob()
    zip.file(`${base}-${String(indices[i] + 1).padStart(2, '0')}.png`, blob)
  }
  onProgress?.({ current: indices.length, total: indices.length, label: 'ZIPを作成' })
  const blob = await zip.generateAsync({ type: 'blob' })
  return saveBlobFile(blob, `${base}-png.zip`)
}

export async function exportDeckPdf(
  deck: Deck,
  onProgress?: (p: ExportProgress) => void,
): Promise<boolean> {
  const { width, height } = deck.size
  const orientation = width >= height ? 'landscape' : 'portrait'
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [width, height],
    hotfixes: ['px_scaling'],
    compress: true,
  })
  for (let i = 0; i < deck.slides.length; i++) {
    onProgress?.({ current: i + 1, total: deck.slides.length, label: 'スライドを描画' })
    const dataUrl = await renderSlidePng(deck, deck.slides[i], 2)
    if (i > 0) pdf.addPage([width, height], orientation)
    pdf.addImage(dataUrl, 'PNG', 0, 0, width, height, undefined, 'FAST')
  }
  onProgress?.({ current: deck.slides.length, total: deck.slides.length, label: 'PDFを保存' })
  return saveBlobFile(pdf.output('blob'), `${slugify(deck.meta.title)}.pdf`)
}

export async function exportStandaloneHtml(deck: Deck): Promise<boolean> {
  const html = buildStandaloneHtml(deck)
  return saveTextFile(html, `${slugify(deck.meta.title)}.html`, 'text/html')
}
