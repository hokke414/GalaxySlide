import type { DeckTheme, ImageElement, ShapeKind, Slide, TextElement, TextStyle } from './types'
import {
  makeCode,
  makeIcon,
  makeImage,
  makeShape,
  makeSlide,
  makeTable,
  makeText,
  newDeckMeta,
} from './defaults'
import { createDeck } from './defaults'
import { DEFAULT_THEME, getThemePreset, resolveTheme } from './theme'

/**
 * A small self-contained abstract artwork so the image template looks good
 * before the user replaces it. Embedded as an SVG data URL: .glx stays a
 * single portable file.
 */
export const SAMPLE_ART = (() => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0A0B12"/>
      <stop offset="1" stop-color="#1B2031"/>
    </linearGradient>
    <linearGradient id="a" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="#8B9CFF"/>
      <stop offset="1" stop-color="#E8C98B"/>
    </linearGradient>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F2E3C4"/>
      <stop offset="1" stop-color="#8B9CFF" stop-opacity="0"/>
    </linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="42"/></filter>
  </defs>
  <rect width="900" height="700" fill="url(#bg)"/>
  <g filter="url(#blur)">
    <circle cx="200" cy="220" r="220" fill="url(#a)" opacity=".7"/>
    <circle cx="720" cy="500" r="230" fill="url(#b)" opacity=".7"/>
    <circle cx="640" cy="120" r="120" fill="#E8C98B" opacity=".38"/>
  </g>
  <g fill="none" stroke="rgba(200,210,240,.3)">
    <ellipse cx="450" cy="360" rx="310" ry="126" transform="rotate(-18 450 360)"/>
    <ellipse cx="450" cy="360" rx="240" ry="96" transform="rotate(16 450 360)"/>
  </g>
  <circle cx="450" cy="360" r="58" fill="#0A0B12" opacity=".7"/>
  <circle cx="450" cy="360" r="26" fill="url(#a)"/>
  <circle cx="742" cy="252" r="9" fill="#FFFCF2"/>
  <circle cx="186" cy="470" r="7" fill="#E8C98B"/>
  <g fill="rgba(255,255,255,.5)" font-family="monospace" font-size="13">
    <text x="44" y="660">.glx / 1280 × 720 / plain text</text>
  </g>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
})()

const HEADING_FONT = '$headingFont'

const heading = (
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  fontSize: number,
  extra: Partial<TextStyle> = {},
  name = '見出し',
): TextElement =>
  makeText({
    x,
    y,
    w,
    h,
    text,
    name,
    style: {
      fontSize,
      fontWeight: 700,
      color: '$text',
      align: 'left',
      valign: 'top',
      lineHeight: 1.12,
      letterSpacing: -1,
      fontFamily: HEADING_FONT,
      ...extra,
    },
  })

const body = (
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  fontSize = 20,
  color = '$muted',
  extra: Partial<TextStyle> = {},
  name = '本文',
): TextElement =>
  makeText({
    x,
    y,
    w,
    h,
    text,
    name,
    style: {
      fontSize,
      fontWeight: 400,
      color,
      align: 'left',
      valign: 'top',
      lineHeight: 1.55,
      fontFamily: '$font',
      ...extra,
    },
  })

const eyebrow = (x: number, y: number, text: string, color = '$accent'): TextElement =>
  makeText({
    x,
    y,
    w: 800,
    h: 24,
    text,
    name: 'ラベル',
    style: {
      fontSize: 14,
      fontWeight: 600,
      color,
      align: 'left',
      valign: 'top',
      lineHeight: 1.2,
      letterSpacing: 4,
      fontFamily: '$monoFont',
    },
  })

const rect = (
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  extra: {
    radius?: number
    opacity?: number
    stroke?: string
    strokeWidth?: number
    blur?: number
    shadow?: 'none' | 'sm' | 'md' | 'lg' | 'glow'
    name?: string
  } = {},
) =>
  makeShape('rect', {
    x,
    y,
    w,
    h,
    fill,
    stroke: extra.stroke,
    strokeWidth: extra.strokeWidth ?? 0,
    radius: extra.radius ?? 0,
    opacity: extra.opacity,
    blur: extra.blur,
    shadow: extra.shadow,
    name: extra.name ?? '図形',
  })

const escapeSvg = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

interface BackgroundGlow {
  x: number
  y: number
  w: number
  h: number
  color: string
  opacity?: number
  blur?: number
}

interface BackgroundRect {
  x: number
  y: number
  w: number
  h: number
  fill?: string
  gradient?: [string, string, string]
  radius?: number
  opacity?: number
}

/**
 * Bake the decorative background (glows and accent bars) into one locked
 * image so template layouts cannot be broken by touching individual shapes.
 */
function templateBackground(
  theme: DeckTheme,
  spec: { glows?: BackgroundGlow[]; rects?: BackgroundRect[] },
): ImageElement {
  const defs: string[] = []
  const shapes: string[] = []
  ;(spec.glows ?? []).forEach((g, i) => {
    const blur = g.blur ?? 90
    defs.push(
      `<filter id="glow-${i}" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="${blur}"/></filter>`,
    )
    const fill = escapeSvg(resolveTheme(g.color, theme, theme.accent))
    shapes.push(
      `<ellipse cx="${g.x + g.w / 2}" cy="${g.y + g.h / 2}" rx="${g.w / 2}" ry="${g.h / 2}" fill="${fill}" opacity="${g.opacity ?? 1}" filter="url(#glow-${i})"/>`,
    )
  })
  ;(spec.rects ?? []).forEach((r, i) => {
    const attrs = [`x="${r.x}"`, `y="${r.y}"`, `width="${r.w}"`, `height="${r.h}"`]
    if (r.radius) attrs.push(`rx="${r.radius}"`)
    if (r.opacity !== undefined) attrs.push(`opacity="${r.opacity}"`)
    if (r.gradient) {
      const [start, middle, end] = r.gradient
      defs.push(
        `<linearGradient id="fill-${i}" x1="0" y1="0" x2="${r.w}" y2="0" gradientUnits="userSpaceOnUse">` +
          `<stop offset="0" stop-color="${escapeSvg(resolveTheme(start, theme, theme.accent))}"/>` +
          `<stop offset="0.55" stop-color="${escapeSvg(resolveTheme(middle, theme, theme.accent2))}"/>` +
          `<stop offset="1" stop-color="${escapeSvg(resolveTheme(end, theme, theme.text))}"/>` +
          `</linearGradient>`,
      )
      attrs.push(`fill="url(#fill-${i})"`)
    } else {
      attrs.push(`fill="${escapeSvg(resolveTheme(r.fill, theme, theme.border))}"`)
    }
    shapes.push(`<rect ${attrs.join(' ')}/>`)
  })
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">` +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    shapes.join('') +
    `</svg>`
  return makeImage({
    x: 0,
    y: 0,
    w: 1280,
    h: 720,
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    fit: 'cover',
    radius: 0,
    shadow: 'none',
    alt: '背景',
    name: '背景',
    locked: true,
  })
}

export interface TemplateContext {
  title?: string
  author?: string
  theme?: DeckTheme
}

const themeOf = (ctx: TemplateContext): DeckTheme => ctx.theme ?? DEFAULT_THEME

/* ------------------------------------------------------------------ cover */

function cover(ctx: TemplateContext = {}): Slide[] {
  const title = ctx.title ?? 'GalaxySlide'
  const year = new Date().getFullYear()
  const theme = themeOf(ctx)
  return [
    makeSlide({
      name: 'タイトル',
      background: '$background',
      notes: 'オープニング。タイトルと結論を最初に伝えます。',
      elements: [
        templateBackground(theme, {
          glows: [
            { x: -260, y: -320, w: 760, h: 760, color: '$accent', opacity: 0.28 },
            { x: 860, y: 380, w: 700, h: 700, color: '$accent2', opacity: 0.2 },
          ],
          rects: [
            {
              x: 0,
              y: 0,
              w: 1280,
              h: 6,
              gradient: ['$accent', '$accent2', '#F2E7D0'],
            },
            { x: 88, y: 92, w: 40, h: 4, fill: '$accent', radius: 2 },
            { x: 88, y: 636, w: 1104, h: 1, fill: '$border' },
          ],
        }),
        eyebrow(144, 80, 'HUMAN × AI PRESENTATION', '$text'),
        heading(80, 246, 980, 220, title, 92, { fontWeight: 800, letterSpacing: -3.5 }),
        body(
          92,
          500,
          760,
          90,
          '人とAIが、同じファイルを編集する。\nGalaxySlide はそのためのスライドフォーマットです。',
          26,
          '$muted',
          { lineHeight: 1.5 },
        ),
        body(88, 660, 600, 28, ctx.author ?? 'GalaxySlide Team', 16, '$muted', {}, '登壇者'),
        body(880, 660, 312, 28, `${year} / .glx`, 16, '$muted', { align: 'right', fontFamily: '$monoFont' }, '日付'),
        makeText({
          x: 980,
          y: 560,
          w: 220,
          h: 40,
          text: '↗  space to start',
          name: 'ヒント',
          style: {
            fontSize: 14,
            fontWeight: 500,
            color: '$muted',
            align: 'right',
            valign: 'top',
            lineHeight: 1.3,
            fontFamily: '$monoFont',
          },
          opacity: 0.7,
        }),
      ],
    }),
  ]
}

/* ----------------------------------------------------------------- agenda */

function agenda(): Slide[] {
  const items = [
    ['01', '背景', 'スライド制作は、まだ手作業が多すぎる'],
    ['02', '設計', 'AIと人間が同じファイルを編集する'],
    ['03', 'デモ', '.glx を開いて、その場で動かす'],
    ['04', '展開', 'チームの発表を、もっと速く'],
  ]
  const elements = [
    eyebrow(88, 92, 'AGENDA'),
    heading(84, 132, 800, 100, '今日話すこと', 64),
    rect(88, 252, 48, 3, '$accent', { radius: 2 }),
  ]
  items.forEach(([num, title, desc], i) => {
    const y = 300 + i * 92
    elements.push(
      makeShape('ellipse', {
        x: 88,
        y: y + 2,
        w: 48,
        h: 48,
        fill: 'transparent',
        stroke: '$border',
        strokeWidth: 1,
        name: `番号 ${num}`,
      }),
      makeText({
        x: 88,
        y: y + 2,
        w: 48,
        h: 48,
        text: num,
        name: `番号 ${num}`,
        style: {
          fontSize: 15,
          fontWeight: 600,
          color: '$accent',
          align: 'center',
          valign: 'middle',
          lineHeight: 1,
          fontFamily: '$monoFont',
        },
      }),
      heading(168, y - 4, 420, 56, title, 30, { letterSpacing: 0 }, `項目 ${num}`),
      body(600, y + 6, 560, 32, desc, 19, '$muted'),
    )
  })
  return [makeSlide({ name: 'アジェンダ', elements, notes: '4つのトピックを予告します。' })]
}

/* ---------------------------------------------------------------- section */

function section(ctx: TemplateContext = {}): Slide[] {
  const theme = themeOf(ctx)
  return [
    makeSlide({
      name: 'セクション区切り',
      elements: [
        templateBackground(theme, {
          glows: [{ x: 920, y: -200, w: 620, h: 620, color: '$accent2', opacity: 0.18 }],
          rects: [{ x: 88, y: 270, w: 48, h: 4, fill: '$accent', radius: 2 }],
        }),
        makeText({
          x: 780,
          y: 300,
          w: 460,
          h: 300,
          text: '02',
          name: '章番号',
          style: {
            fontSize: 240,
            fontWeight: 800,
            color: '$border',
            align: 'right',
            valign: 'middle',
            lineHeight: 1,
            fontFamily: '$headingFont',
            letterSpacing: -10,
          },
          opacity: 0.7,
        }),
        eyebrow(88, 236, 'SECTION 02'),
        heading(84, 300, 720, 190, '設計原則', 76, { fontWeight: 800, letterSpacing: -2 }),
        body(88, 500, 620, 80, 'ひとつのファイル。\nふたつの編集者。', 26, '$muted', { lineHeight: 1.5 }),
        body(88, 660, 500, 24, 'GalaxySlide / .glx format', 14, '$muted', { fontFamily: '$monoFont' }),
      ],
    }),
  ]
}

/* --------------------------------------------------------------- two col */

function twoColumn(): Slide[] {
  const card = (
    x: number,
    icon: string,
    title: string,
    text: string,
    accent: string,
  ) => [
    rect(x, 268, 520, 336, '$surface', {
      radius: 24,
      stroke: '$border',
      strokeWidth: 1,
      shadow: 'sm',
      name: `カード ${title}`,
    }),
    makeIcon({ x: x + 40, y: 304, w: 56, h: 56, icon, color: accent, strokeWidth: 1.6 }),
    heading(x + 40, 386, 430, 60, title, 30, { letterSpacing: -0.5 }, `カード見出し ${title}`),
    body(x + 40, 448, 430, 130, text, 19, '$muted', { lineHeight: 1.6 }),
  ]
  return [
    makeSlide({
      name: '2カラム',
      elements: [
        eyebrow(88, 92, 'PROBLEM / SOLUTION'),
        heading(84, 132, 900, 90, 'AI時代のスライド制作', 56),
        ...card(
          88,
          'mouse-pointer-click',
          'いままでの課題',
          'デザインツールは人間向け。\nコードエディタはAI向け。\n同じ資料を、別々に管理していた。',
          '$muted',
        ),
        ...card(
          672,
          'sparkles',
          'GalaxySlide の答え',
          '構造はテキスト、見た目はWYSIWYG。\n人もAIも、同じ .glx を\n直接読み書きできる。',
          '$accent',
        ),
        body(88, 644, 1104, 24, 'One source of truth for every slide.', 14, '$muted', {
          fontFamily: '$monoFont',
        }),
      ],
    }),
  ]
}

/* ------------------------------------------------------------------ quote */

function quote(ctx: TemplateContext = {}): Slide[] {
  const theme = themeOf(ctx)
  return [
    makeSlide({
      name: '引用',
      elements: [
        templateBackground(theme, {
          glows: [{ x: -220, y: 340, w: 640, h: 640, color: '$accent', opacity: 0.16 }],
          rects: [{ x: 214, y: 570, w: 56, h: 2, fill: '$accent' }],
        }),
        makeText({
          x: 88,
          y: 40,
          w: 300,
          h: 300,
          text: '“',
          name: '引用符',
          style: {
            fontSize: 280,
            fontWeight: 700,
            color: '$accent',
            align: 'left',
            valign: 'top',
            lineHeight: 1,
            fontFamily: "Georgia, 'Times New Roman', serif",
          },
          opacity: 0.9,
        }),
        makeText({
          x: 210,
          y: 250,
          w: 930,
          h: 280,
          text: '良いスライドは、\n完成させるものではなく、\n育てるものだ。',
          name: '引用文',
          style: {
            fontSize: 54,
            fontWeight: 600,
            color: '$text',
            align: 'left',
            valign: 'top',
            lineHeight: 1.28,
            letterSpacing: -1,
            fontFamily: '$headingFont',
          },
        }),
        body(214, 594, 700, 28, 'GalaxySlide Design Principles — 2026', 16, '$muted', {
          fontFamily: '$monoFont',
        }),
      ],
    }),
  ]
}

/* ------------------------------------------------------------------- code */

function code(): Slide[] {
  return [
    makeSlide({
      name: 'コード',
      elements: [
        eyebrow(88, 84, 'CODE / PLAIN TEXT'),
        heading(84, 122, 1000, 80, 'AIは、.glx を直接編集する', 52),
        body(88, 214, 900, 34, '開いて、直して、保存する。特別なAPIは不要です。', 19, '$muted'),
        makeCode({
          x: 88,
          y: 276,
          w: 1104,
          h: 372,
          name: 'サンプルコード',
          language: 'xml',
          fontSize: 18,
          code: `<!-- talk.glx -->
<deck width="1280" height="720" title="My talk">
  <slide name="Demo" background="#0A0C16">
    <text left="88" top="120" width="900" height="120"
          font-size="64" color="#F4F6FF">
      AI can edit this slide.
    </text>
  </slide>
</deck>

$ glx validate talk.glx
✓ talk.glx — 1 slide, 1 element`,
        }),
        body(88, 668, 1104, 22, '$ npm run glx -- validate talk.glx', 14, '$accent', {
          fontFamily: '$monoFont',
        }),
      ],
    }),
  ]
}

/* ------------------------------------------------------------------ stats */

function stats(): Slide[] {
  const cards = [
    ['3.2×', '制作スピード', '下書きから発表まで', '$accent'],
    ['12k', '編集可能な要素', '1ファイルあたり平均', '$accent2'],
    ['98%', 'AI下書きの採用率', '人間が最終編集した割合', '$text'],
  ] as const
  const elements = [
    eyebrow(88, 92, 'TRACTION'),
    heading(84, 132, 900, 90, '数字で見るGalaxySlide', 56),
    rect(88, 246, 48, 3, '$accent', { radius: 2 }),
  ]
  cards.forEach(([value, label, note, color], i) => {
    const x = 88 + i * 380
    elements.push(
      rect(x, 300, 344, 258, '$surface', {
        radius: 24,
        stroke: '$border',
        strokeWidth: 1,
        shadow: 'sm',
        name: `統計カード ${i + 1}`,
      }),
      makeText({
        x: x + 32,
        y: 332,
        w: 280,
        h: 104,
        text: value,
        name: `数値 ${label}`,
        style: {
          fontSize: 72,
          fontWeight: 800,
          color,
          align: 'left',
          valign: 'middle',
          lineHeight: 1,
          letterSpacing: -3,
          fontFamily: '$headingFont',
        },
      }),
      heading(x + 32, 452, 280, 34, label, 20, { fontWeight: 600, letterSpacing: 0 }, `ラベル ${label}`),
      body(x + 32, 492, 280, 40, note, 15, '$muted'),
    )
  })
  elements.push(
    body(88, 650, 1104, 24, 'Source: internal beta, 2026 Q4', 13, '$muted', {
      fontFamily: '$monoFont',
    }),
  )
  return [makeSlide({ name: '数値ハイライト', elements })]
}

/* ------------------------------------------------------------------ image */

function imageSlide(): Slide[] {
  return [
    makeSlide({
      name: '画像 + テキスト',
      elements: [
        eyebrow(88, 110, 'ONE CANVAS'),
        heading(84, 152, 470, 130, 'コードも、\nデザインも。', 58, { lineHeight: 1.12 }),
        body(
          88,
          314,
          450,
          100,
          '同じキャンバスで、AIと人間が協働する。\n生成も、微調整も、同じファイル上で。',
          20,
          '$muted',
        ),
        ...[
          ['AIは .glx を直接編集', 'HTML風のテキストなので、生成も一括変更も得意。'],
          ['人間はドラッグ&ドロップ', 'PowerPointのように直感的に、その場で整える。'],
          ['どちらも同じ .glx を保存', 'Gitで差分をレビューできる、プレーンなテキスト。'],
        ].flatMap(([t, d], i) => {
          const y = 448 + i * 66
          return [
            makeShape('ellipse', {
              x: 92,
              y: y + 9,
              w: 8,
              h: 8,
              fill: '$accent',
              strokeWidth: 0,
              name: '箇条書きマーカー',
            }),
            heading(116, y, 420, 26, t, 18, { fontWeight: 600, letterSpacing: 0 }, `ポイント ${i + 1}`),
            body(116, y + 26, 440, 30, d, 14, '$muted', { lineHeight: 1.4 }),
          ]
        }),
        makeImage({
          x: 620,
          y: 120,
          w: 572,
          h: 480,
          src: SAMPLE_ART,
          fit: 'cover',
          radius: 28,
          shadow: 'lg',
          name: 'ビジュアル',
          alt: 'GalaxySlide abstract artwork',
        }),
        body(620, 620, 572, 24, 'Replace this image from the inspector → Image.', 13, '$muted', {
          fontFamily: '$monoFont',
        }),
      ],
    }),
  ]
}

/* ------------------------------------------------------------------ table */

function tableSlide(): Slide[] {
  return [
    makeSlide({
      name: '表',
      elements: [
        eyebrow(88, 92, 'BEFORE / AFTER'),
        heading(84, 132, 900, 90, '制作フローの変化', 56),
        makeTable({
          x: 88,
          y: 272,
          w: 1104,
          h: 330,
          name: '比較表',
          fontSize: 21,
          rows: [
            ['工程', 'Before', 'After', '削減'],
            ['構成づくり', '60分', '5分（AI下書き）', '−92%'],
            ['デザイン調整', '120分', '20分（GUI編集）', '−83%'],
            ['修正・レビュー', '45分', '3分（Git差分）', '−93%'],
            ['合計', '225分', '28分', '−88%'],
          ],
          cellPadding: 18,
        }),
        body(88, 630, 1104, 24, '数値はβ版チームの平均値です。', 13, '$muted'),
      ],
    }),
  ]
}

/* ---------------------------------------------------------------- closing */

function closing(ctx: TemplateContext = {}): Slide[] {
  const theme = themeOf(ctx)
  return [
    makeSlide({
      name: 'クロージング',
      elements: [
        templateBackground(theme, {
          glows: [
            { x: 380, y: 120, w: 620, h: 620, color: '$accent', opacity: 0.24 },
            { x: 760, y: 300, w: 460, h: 460, color: '$accent2', opacity: 0.16 },
          ],
          rects: [{ x: 590, y: 520, w: 100, h: 3, fill: '$accent', radius: 2 }],
        }),
        makeText({
          x: 140,
          y: 214,
          w: 1000,
          h: 170,
          text: 'Thank you.',
          name: 'クロージング見出し',
          style: {
            fontSize: 110,
            fontWeight: 800,
            color: '$text',
            align: 'center',
            valign: 'middle',
            lineHeight: 1.05,
            letterSpacing: -4,
            fontFamily: '$headingFont',
          },
        }),
        body(240, 404, 800, 60, '次は、あなたの番です。\nGalaxySlide で、発表の作り方を変えましょう。', 24, '$muted', {
          align: 'center',
          lineHeight: 1.6,
        }),
        body(240, 552, 800, 30, 'hello@galaxyslide.dev   ·   github.com/hokke414/GalaxySlide', 15, '$muted', {
          align: 'center',
          fontFamily: '$monoFont',
        }),
        body(240, 640, 800, 20, 'Press Esc to return to the editor', 12, '$muted', {
          align: 'center',
          fontFamily: '$monoFont',
        }, 'ヒント'),
      ],
    }),
  ]
}

/* -------------------------------------------------------------- templates */

export interface TemplateDef {
  id: string
  label: string
  hint: string
  create: (ctx?: TemplateContext) => Slide[]
}

export const TEMPLATES: TemplateDef[] = [
  { id: 'cover', label: 'タイトル', hint: '表紙・オープニング', create: cover },
  { id: 'agenda', label: 'アジェンダ', hint: '4つのトピック', create: agenda },
  { id: 'section', label: 'セクション', hint: '章の区切り', create: section },
  { id: 'two-col', label: '2カラム', hint: '課題と解決策', create: twoColumn },
  { id: 'quote', label: '引用', hint: '大きな言葉を1つ', create: quote },
  { id: 'code', label: 'コード', hint: '開発者向け', create: code },
  { id: 'stats', label: '数値', hint: '3つの指標', create: stats },
  { id: 'image', label: '画像', hint: 'ビジュアル + 文章', create: imageSlide },
  { id: 'table', label: '表', hint: '比較・料金表', create: tableSlide },
  { id: 'closing', label: 'クロージング', hint: '締めのスライド', create: closing },
]

export function getTemplate(id: string): TemplateDef {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]
}

export function createDeckFromTemplate(
  templateId: string,
  title = 'Untitled deck',
  themeId = 'midnight',
): ReturnType<typeof createDeck> {
  const template = getTemplate(templateId)
  const theme = getThemePreset(themeId).theme
  const slides = template.create({ title, theme })
  const deck = createDeck({ title, themeId, slides })
  deck.meta = { ...newDeckMeta(title), title }
  return deck
}

/** A complete demo deck used by `npm run glx -- new demo.glx --demo`. */
export function createDemoDeck(themeId = 'midnight'): ReturnType<typeof createDeck> {
  const title = 'GalaxySlide — 人とAIのスライド制作'
  const theme = getThemePreset(themeId).theme
  const slides = [
    ...cover({ title: 'GalaxySlide', author: 'hokke414', theme }),
    ...agenda(),
    ...section({ theme }),
    ...twoColumn(),
    ...stats(),
    ...code(),
    ...quote({ theme }),
    ...imageSlide(),
    ...closing({ theme }),
  ]
  const deck = createDeck({ title, themeId, slides })
  deck.meta = {
    ...newDeckMeta(title),
    title,
    author: 'hokke414',
    description:
      'A presentation about GalaxySlide: a visual slide editor whose .glx source is plain, HTML-like text editable by humans and AI agents.',
  }
  // Make the demo deck's section slide read naturally.
  const sectionSlide = deck.slides.find((s) => s.name === 'セクション区切り')
  if (sectionSlide) {
    const h = sectionSlide.elements.find((e) => e.type === 'text' && e.name === '見出し')
    if (h && h.type === 'text') h.text = '設計原則'
  }
  // Drop the "sample image" caption from the demo image slide.
  const imgSlide = deck.slides.find((s) => s.name === '画像 + テキスト')
  if (imgSlide) {
    imgSlide.elements = imgSlide.elements.filter(
      (e) => !(e.type === 'text' && e.text.startsWith('Replace this image')),
    )
  }
  return deck
}

export const SHAPE_TOOL_ORDER: { shape: ShapeKind; label: string }[] = [
  { shape: 'rect', label: '四角形' },
  { shape: 'ellipse', label: '円' },
  { shape: 'triangle', label: '三角形' },
  { shape: 'line', label: '線' },
  { shape: 'arrow', label: '矢印' },
]

export type { DeckTheme }
