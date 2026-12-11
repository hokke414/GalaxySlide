import {
  Copy,
  Palette,
  StickyNote,
  Trash2,
  Type as TypeIcon,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { BACKGROUND_PRESETS, THEME_PRESETS, resolveTheme } from '../model/theme'
import type { DeckTheme } from '../model/types'
import { ColorField, Field, NumberField, Section, Slider } from './ui'

const THEME_COLORS: { key: keyof DeckTheme; label: string }[] = [
  { key: 'background', label: '背景' },
  { key: 'surface', label: 'サーフェス' },
  { key: 'text', label: '文字' },
  { key: 'muted', label: '補助文字' },
  { key: 'accent', label: 'アクセント' },
  { key: 'accent2', label: 'アクセント2' },
  { key: 'border', label: 'ボーダー' },
]

export function SlideProperties() {
  const deck = useEditor((s) => s.deck)
  const slide = useEditor((s) => s.deck.slides.find((x) => x.id === s.currentSlideId))
  const updateTheme = useEditor((s) => s.updateTheme)
  const applyThemePreset = useEditor((s) => s.applyThemePreset)
  const updateSlide = useEditor((s) => s.updateSlide)
  const setTitle = useEditor((s) => s.setTitle)
  const setDescription = useEditor((s) => s.setDeckDescription)
  const setAuthor = useEditor((s) => s.setAuthor)
  const setInspectorTab = useEditor((s) => s.setInspectorTab)
  const duplicateSlide = useEditor((s) => s.duplicateSlide)
  const deleteSlide = useEditor((s) => s.deleteSlide)
  const setExportOpen = useEditor((s) => s.setExportOpen)

  if (!slide) return null
  const theme = deck.theme
  const currentBg = slide.background ?? ''
  const activePreset = THEME_PRESETS.find(
    (p) => p.theme.accent === theme.accent && p.theme.background === theme.background,
  )

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            display: 'grid',
            placeItems: 'center',
            background: 'var(--panel-2)',
            color: 'var(--muted)',
            border: '1px solid var(--line-soft)',
          }}
        >
          <Palette size={14} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>スライド設定</div>
          <div style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>
            {deck.size.width} × {deck.size.height} · {deck.slides.length} slides
          </div>
        </div>
        <button className="icon-btn sm" title="スライドを複製" onClick={() => duplicateSlide()}>
          <Copy size={13} />
        </button>
        <button className="icon-btn sm" title="スライドを削除" onClick={() => deleteSlide()}>
          <Trash2 size={13} />
        </button>
      </div>

      <Section title="スライド">
        <Field label="スライド名">
          <input
            className="input"
            value={slide.name ?? ''}
            placeholder={`スライド ${deck.slides.indexOf(slide) + 1}`}
            onChange={(e) =>
              updateSlide(slide.id, { name: e.target.value }, { key: `slide-name-${slide.id}` })
            }
          />
        </Field>
        <button
          className="btn sm"
          style={{ marginTop: 8, width: '100%' }}
          onClick={() => setInspectorTab('notes')}
        >
          <StickyNote size={13} /> スピーカーノートを書く
        </button>
      </Section>

      <Section title="背景">
        <div className="bg-grid">
          {BACKGROUND_PRESETS.map((preset) => {
            const active = currentBg === preset.value
            return (
              <button
                key={preset.label}
                className={`bg-option ${active ? 'active' : ''}`}
                style={{ background: preset.value || resolveTheme('$background', theme) }}
                title={preset.label}
                onClick={() =>
                  updateSlide(
                    slide.id,
                    { background: preset.value || undefined },
                    { history: true },
                  )
                }
              >
                <span>{preset.label}</span>
              </button>
            )
          })}
        </div>
        <div style={{ marginTop: 9 }}>
          <Field label="カスタム背景（CSSグラデーション可）">
            <ColorField
              value={currentBg}
              resolved={resolveTheme(slide.background, theme, theme.background)}
              onChange={(v) =>
                updateSlide(slide.id, { background: v || undefined }, {
                  key: `slide-bg-${slide.id}`,
                })
              }
              placeholder="テーマ背景"
            />
          </Field>
        </div>
      </Section>

      <Section title="ドキュメント">
        <Field label="タイトル">
          <input
            className="input"
            value={deck.meta.title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <div style={{ height: 8 }} />
        <Field label="著者">
          <input
            className="input"
            value={deck.meta.author ?? ''}
            placeholder="Your name"
            onChange={(e) => setAuthor(e.target.value)}
          />
        </Field>
        <div style={{ height: 8 }} />
        <Field label="説明">
          <textarea
            className="textarea"
            value={deck.meta.description ?? ''}
            placeholder="このプレゼンの概要（AIエージェント向けの文脈にもなります）"
            style={{ minHeight: 56 }}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
      </Section>

      <Section
        title="テーマ"
        action={
          <span style={{ fontSize: 9.5, color: 'var(--muted-2)', textTransform: 'none', letterSpacing: 0 }}>
            全スライド
          </span>
        }
      >
        <div className="theme-presets">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className={`theme-card ${activePreset?.id === preset.id ? 'active' : ''}`}
              onClick={() => applyThemePreset({ ...preset.theme })}
              title={preset.label}
            >
              <span
                className="theme-swatch"
                style={{
                  background: `linear-gradient(135deg, ${preset.theme.background} 0 46%, ${preset.theme.accent} 46% 74%, ${preset.theme.accent2} 74%)`,
                }}
              />
              <span className="name">{preset.label}</span>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 10, display: 'grid', gap: 7 }}>
          {THEME_COLORS.map(({ key, label }) => (
            <Field key={key} label={label}>
              <ColorField
                value={String(theme[key])}
                resolved={resolveTheme(String(theme[key]), theme)}
                onChange={(v) =>
                  updateTheme(
                    { [key]: v || String(theme[key]) } as Partial<DeckTheme>,
                    { key: `theme-${key}`, coalesce: 'time' },
                  )
                }
              />
            </Field>
          ))}
          <Field label="基準の角丸">
            <Slider
              value={theme.radius}
              min={0}
              max={48}
              step={1}
              format={(v) => `${Math.round(v)}px`}
              onChange={(v) => updateTheme({ radius: v }, { key: 'theme-radius', coalesce: 'time' })}
            />
          </Field>
        </div>
      </Section>

      <Section
        title="フォント"
        action={<TypeIcon size={12} style={{ color: 'var(--muted-2)' }} />}
      >
        <div style={{ display: 'grid', gap: 8 }}>
          <Field label="本文">
            <input
              className="input mono"
              value={theme.font}
              onChange={(e) => updateTheme({ font: e.target.value }, { key: 'theme-font' })}
            />
          </Field>
          <Field label="見出し">
            <input
              className="input mono"
              value={theme.headingFont}
              onChange={(e) => updateTheme({ headingFont: e.target.value }, { key: 'theme-heading-font' })}
            />
          </Field>
          <Field label="等幅">
            <input
              className="input mono"
              value={theme.monoFont}
              onChange={(e) => updateTheme({ monoFont: e.target.value }, { key: 'theme-mono-font' })}
            />
          </Field>
        </div>
      </Section>

      <Section title="発表">
        <button className="btn" style={{ width: '100%' }} onClick={() => setExportOpen(true)}>
          書き出し（PDF / PNG / HTML / PPTX）
        </button>
        <div
          style={{
            marginTop: 8,
            fontSize: 10,
            color: 'var(--muted-2)',
            lineHeight: 1.6,
          }}
        >
          .glx はHTML風のプレーンテキストです。そのままGitにコミットしたり、AIエージェントに渡して編集させられます。
        </div>
      </Section>
    </>
  )
}
