import { renderToStaticMarkup } from 'react-dom/server'
import type { Deck } from '../model/types'
import { SlideView } from '../render/SlideView'
import { CODE_TOKEN_CSS } from '../render/highlight'

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export const BASE_SLIDE_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: #05060c;
  color: #fff;
  font-family: 'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif;
  overflow: hidden;
}
#stage {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
#frame {
  position: relative;
  flex: none;
  transform-origin: center center;
  box-shadow: 0 40px 120px rgba(0,0,0,.65);
}
.slide {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity .28s ease;
}
.slide.active { opacity: 1; pointer-events: auto; }
.slide > div { width: 100% !important; height: 100% !important; }
#hud {
  position: fixed;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 999px;
  background: rgba(12,14,24,.82);
  border: 1px solid rgba(255,255,255,.12);
  backdrop-filter: blur(14px);
  opacity: 0;
  transition: opacity .2s ease;
  z-index: 20;
  font-size: 12px;
}
#stage:hover #hud, #hud:focus-within { opacity: 1; }
#hud button {
  appearance: none;
  border: 0;
  background: rgba(255,255,255,.08);
  color: #fff;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  cursor: pointer;
  font-size: 14px;
  display: grid;
  place-items: center;
}
#hud button:hover { background: rgba(255,255,255,.2); }
#hud .counter { padding: 0 8px; color: #cbd2e8; font-variant-numeric: tabular-nums; }
#notes {
  position: fixed;
  right: 20px;
  top: 20px;
  width: 320px;
  max-height: calc(100vh - 40px);
  overflow: auto;
  padding: 18px 20px;
  border-radius: 16px;
  background: rgba(12,14,24,.92);
  border: 1px solid rgba(255,255,255,.12);
  color: #dfe3f2;
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  backdrop-filter: blur(16px);
  z-index: 30;
  display: none;
}
#notes.visible { display: block; }
#notes h4 {
  margin: 0 0 8px;
  font-size: 10px;
  letter-spacing: .18em;
  text-transform: uppercase;
  color: #8b93ad;
  font-weight: 600;
}
#progress {
  position: fixed;
  left: 0;
  bottom: 0;
  height: 3px;
  background: linear-gradient(90deg, #7c5cff, #22d3ee);
  width: 0;
  transition: width .25s ease;
  z-index: 25;
}
#hint {
  position: fixed;
  left: 22px;
  bottom: 26px;
  color: rgba(255,255,255,.35);
  font-size: 11px;
  font-family: monospace;
  z-index: 20;
}
@media print {
  @page { margin: 0; }
  body { background: #fff; overflow: visible; }
  #stage { position: static; display: block; overflow: visible; }
  #frame { transform: none !important; width: auto !important; height: auto !important; box-shadow: none; }
  .slide {
    position: relative !important;
    inset: auto !important;
    opacity: 1 !important;
    pointer-events: auto;
    page-break-after: always;
    transform: none !important;
  }
  .slide > div { width: 100vw !important; height: calc(100vw * var(--ratio)) !important; }
  #hud, #notes, #progress, #hint { display: none !important; }
}
`

export interface HtmlExportOptions {
  /** Extra CSS, e.g. imported fonts. */
  css?: string
}

/**
 * Build a self-contained, dependency-free presentation. All slides are
 * pre-rendered with the same React renderer as the editor.
 */
export function buildStandaloneHtml(deck: Deck, opts: HtmlExportOptions = {}): string {
  const { width, height } = deck.size
  const slides = deck.slides
  const slidesMarkup = slides
    .map((slide, index) => {
      const markup = renderToStaticMarkup(<SlideView deck={deck} slide={slide} />)
      return `<section class="slide${index === 0 ? ' active' : ''}" data-index="${index}" data-notes="${escapeHtml(
        slide.notes ?? '',
      )}">${markup}</section>`
    })
    .join('\n')

  const notes = slides.map((s) => s.notes ?? '').join('\n---\n')
  const title = escapeHtml(deck.meta.title)
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
:root { --ratio: ${(height / width).toFixed(6)}; }
${BASE_SLIDE_CSS}
${CODE_TOKEN_CSS}
${opts.css ?? ''}
</style>
</head>
<body>
<div id="stage">
  <div id="frame" style="width:${width}px;height:${height}px">
${slidesMarkup}
  </div>
</div>
<aside id="notes" aria-live="polite"><h4>Speaker notes</h4><div id="notes-body"></div></aside>
<div id="progress"></div>
<div id="hud">
  <button id="prev" title="前へ (←)">‹</button>
  <span class="counter"><span id="current">1</span> / ${slides.length}</span>
  <button id="next" title="次へ (→)">›</button>
  <button id="toggle-notes" title="ノート (N)">N</button>
  <button id="fs" title="全画面 (F)">⛶</button>
</div>
<div id="hint">← → / space · N notes · F fullscreen</div>
<script>
(function () {
  const W = ${width}, H = ${height};
  const notes = ${JSON.stringify(notes).replace(/</g, '\\u003c')};
  const slides = Array.from(document.querySelectorAll('.slide'));
  const frame = document.getElementById('frame');
  const current = document.getElementById('current');
  const progress = document.getElementById('progress');
  const notesEl = document.getElementById('notes');
  const notesBody = document.getElementById('notes-body');
  let index = 0;

  function resize() {
    const scale = Math.min((innerWidth - 48) / W, (innerHeight - 48) / H, 2.5);
    frame.style.transform = 'scale(' + Math.max(0.1, scale) + ')';
  }

  function show(next, push) {
    index = Math.max(0, Math.min(slides.length - 1, next));
    slides.forEach((s, i) => s.classList.toggle('active', i === index));
    current.textContent = String(index + 1);
    progress.style.width = ((index + 1) / slides.length * 100) + '%';
    notesBody.textContent = notes.split('\\n---\\n')[index] || 'No notes for this slide.';
    if (push !== false) history.replaceState(null, '', '#' + (index + 1));
  }

  document.getElementById('prev').onclick = function (e) { e.stopPropagation(); show(index - 1); };
  document.getElementById('next').onclick = function (e) { e.stopPropagation(); show(index + 1); };
  document.getElementById('toggle-notes').onclick = function (e) { e.stopPropagation(); notesEl.classList.toggle('visible'); };
  document.getElementById('fs').onclick = function (e) {
    e.stopPropagation();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  };

  addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); show(index + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); show(index - 1); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(slides.length - 1); }
    else if (e.key.toLowerCase() === 'n') notesEl.classList.toggle('visible');
    else if (e.key.toLowerCase() === 'f') document.getElementById('fs').click();
    else if (e.key === 'Escape') notesEl.classList.remove('visible');
  });

  addEventListener('click', function (e) {
    if (e.target.closest('button') || e.target.closest('#notes')) return;
    if (e.clientX > innerWidth * 0.55) show(index + 1);
    else if (e.clientX < innerWidth * 0.45) show(index - 1);
  });

  let startX = null;
  addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', function (e) {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  });

  addEventListener('resize', resize);
  resize();
  const hash = parseInt(location.hash.replace('#', ''), 10);
  show(Number.isFinite(hash) ? hash - 1 : 0, false);
})();
</script>
</body>
</html>`
}
