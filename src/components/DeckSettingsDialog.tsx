import { Type as TypeIcon } from 'lucide-react'
import { useEditor } from '../store/editor'
import { THEME_PRESETS, resolveTheme } from '../model/theme'
import type { DeckTheme } from '../model/types'
import { ColorField, Field, Modal, Section, Slider } from './ui'

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="settings-switch-row">
      <span className="settings-switch-copy">
        <span className="settings-switch-label">{label}</span>
        {hint ? <span className="settings-switch-hint">{hint}</span> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="settings-switch-input"
        aria-checked={checked}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="settings-switch-track" aria-hidden="true">
        <span className="settings-switch-thumb" />
      </span>
    </label>
  )
}

const THEME_COLORS: { key: keyof DeckTheme; label: string }[] = [
  { key: 'background', label: '背景' },
  { key: 'surface', label: 'サーフェス' },
  { key: 'text', label: '文字' },
  { key: 'muted', label: '補助文字' },
  { key: 'accent', label: 'アクセント' },
  { key: 'accent2', label: 'アクセント2' },
  { key: 'border', label: 'ボーダー' },
]

export function DeckSettingsDialog() {
  const open = useEditor((s) => s.deckSettingsOpen)
  const setOpen = useEditor((s) => s.setDeckSettingsOpen)
  const deck = useEditor((s) => s.deck)
  const updateTheme = useEditor((s) => s.updateTheme)
  const applyThemePreset = useEditor((s) => s.applyThemePreset)
  const setTitle = useEditor((s) => s.setTitle)
  const setDescription = useEditor((s) => s.setDeckDescription)
  const setAuthor = useEditor((s) => s.setAuthor)
  const setExportOpen = useEditor((s) => s.setExportOpen)
  const showSlideNames = useEditor((s) => s.showSlideNames)
  const setShowSlideNames = useEditor((s) => s.setShowSlideNames)

  if (!open) return null
  const theme = deck.theme
  const activePreset = THEME_PRESETS.find(
    (p) => p.theme.accent === theme.accent && p.theme.background === theme.background,
  )
  const close = () => setOpen(false)

  return (
    <Modal
      title="全体のスライド設定"
      description="すべてのスライドに共通するテーマ・フォント・表示などの設定です。"
      size="lg"
      onClose={close}
      footer={
        <button className="btn primary" onClick={close}>
          閉じる
        </button>
      }
    >
      <div className="deck-settings">
        <Section title="ドキュメント">
          <div className="grid-2">
            <Field label="タイトル">
              <input
                className="input"
                value={deck.meta.title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            <Field label="著者">
              <input
                className="input"
                value={deck.meta.author ?? ''}
                placeholder="Your name"
                onChange={(e) => setAuthor(e.target.value)}
              />
            </Field>
          </div>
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
            <span
              style={{
                fontSize: 9.5,
                color: 'var(--muted-2)',
                textTransform: 'none',
                letterSpacing: 0,
              }}
            >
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
            <div className="grid-2">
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
            </div>
            <Field label="基準の角丸">
              <Slider
                value={theme.radius}
                min={0}
                max={48}
                step={1}
                format={(v) => `${Math.round(v)}px`}
                onChange={(v) =>
                  updateTheme({ radius: v }, { key: 'theme-radius', coalesce: 'time' })
                }
              />
            </Field>
          </div>
        </Section>

        <Section
          title="フォント"
          action={<TypeIcon size={12} style={{ color: 'var(--muted-2)' }} />}
        >
          <div className="grid-3">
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
                onChange={(e) =>
                  updateTheme({ headingFont: e.target.value }, { key: 'theme-heading-font' })
                }
              />
            </Field>
            <Field label="等幅">
              <input
                className="input mono"
                value={theme.monoFont}
                onChange={(e) =>
                  updateTheme({ monoFont: e.target.value }, { key: 'theme-mono-font' })
                }
              />
            </Field>
          </div>
        </Section>

        <Section title="表示">
          <SwitchRow
            label="左サイドバーにスライド名を表示"
            hint="オフの場合は番号とサムネイルだけを表示します"
            checked={showSlideNames}
            onChange={setShowSlideNames}
          />
        </Section>

        <Section title="書き出し">
          <button
            className="btn"
            style={{ width: '100%' }}
            onClick={() => {
              close()
              setExportOpen(true)
            }}
          >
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
      </div>
    </Modal>
  )
}
