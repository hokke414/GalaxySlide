import {
  Copy,
  Palette,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { BACKGROUND_PRESETS, resolveTheme } from '../model/theme'
import { ColorField, Field, Section } from './ui'

export function SlideProperties() {
  const deck = useEditor((s) => s.deck)
  const slide = useEditor((s) => s.deck.slides.find((x) => x.id === s.currentSlideId))
  const updateSlide = useEditor((s) => s.updateSlide)
  const setInspectorTab = useEditor((s) => s.setInspectorTab)
  const duplicateSlide = useEditor((s) => s.duplicateSlide)
  const deleteSlide = useEditor((s) => s.deleteSlide)

  if (!slide) return null
  const theme = deck.theme
  const currentBg = slide.background ?? ''
  const index = deck.slides.indexOf(slide)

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
            スライド {index + 1} / {deck.slides.length}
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
            placeholder={`スライド ${index + 1}`}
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
    </>
  )
}
