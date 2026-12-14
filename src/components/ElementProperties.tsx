import { useState, type ReactNode } from 'react'
import {
  AlignCenter,
  AlignCenterVertical,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignLeft,
  AlignRight,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  ChevronUp,
  Circle,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Italic,
  Lock,
  Minus,
  MoveUpRight,
  Plus,
  RectangleHorizontal,
  RefreshCw,
  Rows3,
  Columns3,
  Sparkles,
  Square,
  Table2,
  Trash2,
  Triangle,
  Type,
  Underline,
  Unlock,
} from 'lucide-react'
import type { Element, ShadowKind, ShapeKind, TableElement, TextAlign, TextValign } from '../model/types'
import { resolveTheme } from '../model/theme'
import { useEditor } from '../store/editor'
import { ColorField, Field, NumberField, Section, Segmented, Slider } from './ui'
import { IconPicker } from './IconPicker'
import { CODE_LANGUAGES } from '../render/highlight'
import { getIcon } from '../render/icons'
import { replaceElementImage } from '../lib/insert'

const TYPE_LABEL: Record<Element['type'], string> = {
  text: 'テキスト',
  shape: '図形',
  image: '画像',
  code: 'コード',
  icon: 'アイコン',
  table: '表',
}

const TYPE_ICON: Record<Element['type'], ReactNode> = {
  text: <Type size={13} />,
  shape: <Square size={13} />,
  image: <ImageIcon size={13} />,
  code: <Code2 size={13} />,
  icon: <Sparkles size={13} />,
  table: <Table2 size={13} />,
}

const SHADOWS: { value: ShadowKind; label: string }[] = [
  { value: 'none', label: 'なし' },
  { value: 'sm', label: '小' },
  { value: 'md', label: '中' },
  { value: 'lg', label: '大' },
  { value: 'glow', label: 'グロー' },
]

function ColorRow({
  label,
  value,
  fallback,
  onChange,
  hint,
}: {
  label: string
  value: string | undefined
  fallback: string
  onChange: (value: string) => void
  hint?: string
}) {
  const theme = useEditor((s) => s.deck.theme)
  return (
    <Field label={label} hint={hint}>
      <ColorField
        value={value ?? ''}
        resolved={resolveTheme(value, theme, fallback)}
        onChange={onChange}
      />
    </Field>
  )
}

export function ElementProperties({ elements }: { elements: Element[] }) {
  const deck = useEditor((s) => s.deck)
  const theme = deck.theme
  const updateElement = useEditor((s) => s.updateElement)
  const updateElements = useEditor((s) => s.updateElements)
  const deleteSelection = useEditor((s) => s.deleteSelection)
  const duplicateSelection = useEditor((s) => s.duplicateSelection)
  const alignSelection = useEditor((s) => s.alignSelection)
  const distributeSelection = useEditor((s) => s.distributeSelection)
  const reorderSelection = useEditor((s) => s.reorderSelection)
  const toggleLockSelection = useEditor((s) => s.toggleLockSelection)
  const toggleHiddenSelection = useEditor((s) => s.toggleHiddenSelection)
  const [iconOpen, setIconOpen] = useState(false)

  const first = elements[0]
  const multi = elements.length > 1
  const locked = elements.every((e) => e.locked)

  const patch = (value: Partial<Element>, key = 'patch') => {
    if (multi) return
    updateElement(first.id, value, {
      key: `${key}-${first.id}`,
      coalesce: 'time',
    })
  }

  const setAllOpacity = (opacity: number) => {
    updateElements(
      elements.map((e) => ({ id: e.id, patch: { opacity } as Partial<Element> })),
      { history: true },
    )
  }

  if (multi) {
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
              background: 'var(--accent-soft)',
              color: 'var(--accent-ink)',
            }}
          >
            <Square size={15} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{elements.length} 個の要素</div>
            <div style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>
              揃える・分布・整列
            </div>
          </div>
          <button className="icon-btn sm" title="複製" onClick={duplicateSelection}>
            <Copy size={13} />
          </button>
          <button className="icon-btn sm" title="削除" onClick={deleteSelection}>
            <Trash2 size={13} />
          </button>
        </div>

        <Section title="整列">
          <div className="align-grid">
            <button className="icon-btn" title="左揃え" onClick={() => alignSelection('left')}>
              <AlignLeft size={14} />
            </button>
            <button className="icon-btn" title="中央揃え（水平）" onClick={() => alignSelection('hcenter')}>
              <AlignCenter size={14} />
            </button>
            <button className="icon-btn" title="右揃え" onClick={() => alignSelection('right')}>
              <AlignRight size={14} />
            </button>
            <button className="icon-btn" title="上揃え" onClick={() => alignSelection('top')}>
              <AlignStartVertical size={14} />
            </button>
            <button className="icon-btn" title="中央揃え（垂直）" onClick={() => alignSelection('vcenter')}>
              <AlignCenterVertical size={14} />
            </button>
            <button className="icon-btn" title="下揃え" onClick={() => alignSelection('bottom')}>
              <AlignEndVertical size={14} />
            </button>
          </div>
          <div className="grid-2" style={{ marginTop: 6 }}>
            <button className="btn sm" onClick={() => distributeSelection('x')}>
              <AlignHorizontalDistributeCenter size={13} /> 水平に分布
            </button>
            <button className="btn sm" onClick={() => distributeSelection('y')}>
              <AlignVerticalDistributeCenter size={13} /> 垂直に分布
            </button>
          </div>
        </Section>

        <Section title="共通">
          <Field label="不透明度">
            <Slider
              value={Math.round((first.opacity ?? 1) * 100)}
              min={0}
              max={100}
              step={1}
              format={(v) => `${Math.round(v)}%`}
              onChange={(v) => setAllOpacity(v / 100)}
            />
          </Field>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn sm" onClick={toggleLockSelection}>
              {locked ? <Unlock size={13} /> : <Lock size={13} />}
              {locked ? 'ロック解除' : 'ロック'}
            </button>
            <button className="btn sm" onClick={toggleHiddenSelection}>
              <EyeOff size={13} /> 非表示
            </button>
            <div className="spacer" />
            <button className="icon-btn sm" title="最前面へ" onClick={() => reorderSelection('front')}>
              <ArrowUpToLine size={13} />
            </button>
            <button className="icon-btn sm" title="最背面へ" onClick={() => reorderSelection('back')}>
              <ArrowDownToLine size={13} />
            </button>
          </div>
        </Section>
      </>
    )
  }

  const element = first
  const setStyle = (partial: Record<string, unknown>, key: string) => {
    if (element.type !== 'text') return
    patch(
      { style: { ...element.style, ...partial } } as Partial<Element>,
      `style-${key}`,
    )
  }

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            display: 'grid',
            placeItems: 'center',
            background: 'var(--accent-soft)',
            color: 'var(--accent-ink)',
            flex: 'none',
          }}
        >
          {TYPE_ICON[element.type]}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>
            {element.type === 'icon' ? `アイコン · ${element.icon}` : TYPE_LABEL[element.type]}
          </div>
          <div style={{ fontSize: 10, color: 'var(--muted-2)', fontFamily: 'monospace' }}>
            {element.id}
          </div>
        </div>
        <button
          className={`icon-btn sm ${element.locked ? 'active' : ''}`}
          title={element.locked ? 'ロック解除' : 'ロック'}
          onClick={() => patch({ locked: !element.locked }, 'lock')}
        >
          {element.locked ? <Lock size={13} /> : <Unlock size={13} />}
        </button>
        <button
          className="icon-btn sm"
          title={element.hidden ? '表示' : '非表示'}
          onClick={() => patch({ hidden: !element.hidden }, 'hidden')}
        >
          {element.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
        <button className="icon-btn sm" title="複製" onClick={duplicateSelection}>
          <Copy size={13} />
        </button>
        <button className="icon-btn sm" title="削除" onClick={deleteSelection}>
          <Trash2 size={13} />
        </button>
      </div>

      <Section title="基本">
        <Field label="レイヤー名">
          <input
            className="input"
            value={element.name ?? ''}
            placeholder={TYPE_LABEL[element.type]}
            onChange={(e) => patch({ name: e.target.value }, 'name')}
          />
        </Field>
      </Section>

      <Section title="位置とサイズ">
        <div className="grid-2">
          <Field label="X">
            <NumberField value={element.x} onChange={(v) => patch({ x: v }, 'x')} />
          </Field>
          <Field label="Y">
            <NumberField value={element.y} onChange={(v) => patch({ y: v }, 'y')} />
          </Field>
          <Field label="幅 W">
            <NumberField value={element.w} min={8} onChange={(v) => patch({ w: v }, 'w')} />
          </Field>
          <Field label="高さ H">
            <NumberField value={element.h} min={8} onChange={(v) => patch({ h: v }, 'h')} />
          </Field>
          <Field label="回転">
            <NumberField
              value={element.rotation ?? 0}
              step={1}
              onChange={(v) => patch({ rotation: v }, 'rotation')}
            />
          </Field>
          <Field label="角丸">
            <NumberField
              value={element.type === 'shape' || element.type === 'text' || element.type === 'image' || element.type === 'code' || element.type === 'table' || element.type === 'icon' ? element.radius ?? 0 : 0}
              min={0}
              onChange={(v) => patch({ radius: v } as Partial<Element>, 'radius')}
            />
          </Field>
        </div>
        <Field label="不透明度" hint="0 = 透明 / 1 = 不透明">
          <Slider
            value={Math.round((element.opacity ?? 1) * 100)}
            min={0}
            max={100}
            step={1}
            format={(v) => `${Math.round(v)}%`}
            onChange={(v) => patch({ opacity: v / 100 }, 'opacity')}
          />
        </Field>
        <Field label="ぼかし">
          <Slider
            value={element.blur ?? 0}
            min={0}
            max={120}
            step={1}
            format={(v) => `${Math.round(v)}px`}
            onChange={(v) => patch({ blur: v || undefined } as Partial<Element>, 'blur')}
          />
        </Field>
      </Section>

      <Section title="整列">
        <div className="align-grid">
          <button className="icon-btn" title="左揃え（スライド基準）" onClick={() => alignSelection('left')}>
            <AlignLeft size={14} />
          </button>
          <button className="icon-btn" title="中央揃え（水平）" onClick={() => alignSelection('hcenter')}>
            <AlignCenter size={14} />
          </button>
          <button className="icon-btn" title="右揃え" onClick={() => alignSelection('right')}>
            <AlignRight size={14} />
          </button>
          <button className="icon-btn" title="上揃え" onClick={() => alignSelection('top')}>
            <AlignStartVertical size={14} />
          </button>
          <button className="icon-btn" title="中央揃え（垂直）" onClick={() => alignSelection('vcenter')}>
            <AlignCenterVertical size={14} />
          </button>
          <button className="icon-btn" title="下揃え" onClick={() => alignSelection('bottom')}>
            <AlignEndVertical size={14} />
          </button>
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <span style={{ flex: 1 }} />
          <button className="icon-btn sm" title="最前面へ" onClick={() => reorderSelection('front')}>
            <ArrowUpToLine size={13} />
          </button>
          <button className="icon-btn sm" title="一つ前へ" onClick={() => reorderSelection('forward')}>
            <ChevronUp size={13} />
          </button>
          <button className="icon-btn sm" title="一つ後ろへ" onClick={() => reorderSelection('backward')}>
            <ChevronDown size={13} />
          </button>
          <button className="icon-btn sm" title="最背面へ" onClick={() => reorderSelection('back')}>
            <ArrowDownToLine size={13} />
          </button>
        </div>
      </Section>

      {element.type === 'text' && (
        <>
          <Section title="テキスト">
            <textarea
              className="textarea"
              value={element.text}
              spellCheck={false}
              onChange={(e) => patch({ text: e.target.value } as Partial<Element>, 'text')}
              style={{ minHeight: 84 }}
            />
          </Section>

          <Section title="タイポグラフィ">
            <div className="grid-2">
              <Field label="サイズ">
                <NumberField
                  value={element.style.fontSize}
                  min={4}
                  max={500}
                  onChange={(v) => setStyle({ fontSize: v }, 'fontSize')}
                />
              </Field>
              <Field label="太さ">
                <select
                  className="select"
                  value={element.style.fontWeight}
                  onChange={(e) => setStyle({ fontWeight: Number(e.target.value) }, 'fontWeight')}
                >
                  {[300, 400, 500, 600, 700, 800, 900].map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="行間">
                <NumberField
                  value={element.style.lineHeight}
                  step={0.05}
                  min={0.5}
                  max={4}
                  onChange={(v) => setStyle({ lineHeight: v }, 'lineHeight')}
                />
              </Field>
              <Field label="字間">
                <NumberField
                  value={element.style.letterSpacing ?? 0}
                  step={0.5}
                  min={-20}
                  max={60}
                  onChange={(v) => setStyle({ letterSpacing: v || undefined }, 'letterSpacing')}
                />
              </Field>
            </div>
            <Field label="フォント">
              <select
                className="select"
                value={element.style.fontFamily ?? '$font'}
                onChange={(e) => setStyle({ fontFamily: e.target.value }, 'fontFamily')}
              >
                <option value="$font">本文フォント</option>
                <option value="$headingFont">見出しフォント</option>
                <option value="$monoFont">等幅フォント</option>
              </select>
            </Field>
            <div className="row" style={{ marginTop: 8 }}>
              <Segmented
                value={element.style.align}
                onChange={(v: TextAlign) => setStyle({ align: v }, 'align')}
                options={[
                  { value: 'left', icon: <AlignLeft size={13} />, title: '左' },
                  { value: 'center', icon: <AlignCenter size={13} />, title: '中央' },
                  { value: 'right', icon: <AlignRight size={13} />, title: '右' },
                ]}
              />
              <Segmented
                value={element.style.valign}
                onChange={(v: TextValign) => setStyle({ valign: v }, 'valign')}
                options={[
                  { value: 'top', icon: <AlignStartVertical size={13} />, title: '上' },
                  { value: 'middle', icon: <AlignCenterVertical size={13} />, title: '中央' },
                  { value: 'bottom', icon: <AlignEndVertical size={13} />, title: '下' },
                ]}
              />
            </div>
            <div className="row" style={{ marginTop: 7 }}>
              <button
                className={`btn sm ${element.style.italic ? 'primary' : ''}`}
                onClick={() => setStyle({ italic: !element.style.italic }, 'italic')}
              >
                <Italic size={13} /> 斜体
              </button>
              <button
                className={`btn sm ${element.style.underline ? 'primary' : ''}`}
                onClick={() => setStyle({ underline: !element.style.underline }, 'underline')}
              >
                <Underline size={13} /> 下線
              </button>
            </div>
            <div style={{ marginTop: 10 }}>
              <ColorRow
                label="文字色"
                value={element.style.color}
                fallback={theme.text}
                onChange={(v) => setStyle({ color: v || '$text' }, 'color')}
              />
            </div>
          </Section>

          <Section title="ボックス">
            <div className="grid-2">
              <Field label="余白">
                <NumberField
                  value={element.padding ?? 0}
                  min={0}
                  onChange={(v) => patch({ padding: v } as Partial<Element>, 'padding')}
                />
              </Field>
              <Field label="角丸">
                <NumberField
                  value={element.radius ?? 0}
                  min={0}
                  onChange={(v) => patch({ radius: v } as Partial<Element>, 'boxRadius')}
                />
              </Field>
            </div>
            <div style={{ marginTop: 8, display: 'grid', gap: 7 }}>
              <ColorRow
                label="背景"
                value={element.fill}
                fallback="transparent"
                onChange={(v) => patch({ fill: v } as Partial<Element>, 'fill')}
              />
              <ColorRow
                label="枠線"
                value={element.stroke}
                fallback="transparent"
                onChange={(v) => patch({ stroke: v } as Partial<Element>, 'stroke')}
              />
              <Field label="枠線の太さ">
                <NumberField
                  value={element.strokeWidth ?? 0}
                  min={0}
                  onChange={(v) => patch({ strokeWidth: v } as Partial<Element>, 'strokeWidth')}
                />
              </Field>
            </div>
          </Section>
        </>
      )}

      {element.type === 'shape' && (
        <>
          <Section title="図形">
            <Field label="種類">
              <div className="grid-3">
                {(
                  [
                    ['rect', '四角', <RectangleHorizontal size={13} key="r" />],
                    ['ellipse', '円', <Circle size={13} key="c" />],
                    ['triangle', '三角', <Triangle size={13} key="t" />],
                    ['line', '線', <Minus size={13} key="l" />],
                    ['arrow', '矢印', <MoveUpRight size={13} key="a" />],
                  ] as [ShapeKind, string, ReactNode][]
                ).map(([kind, label, icon]) => (
                  <button
                    key={kind}
                    className={`btn sm ${element.shape === kind ? 'primary' : ''}`}
                    style={{ padding: '0 4px', fontSize: 10 }}
                    onClick={() => patch({ shape: kind } as Partial<Element>, 'shape')}
                  >
                    {icon} {label}
                  </button>
                ))}
              </div>
            </Field>
            <div style={{ marginTop: 9, display: 'grid', gap: 7 }}>
              <ColorRow
                label={element.shape === 'line' || element.shape === 'arrow' ? '線の色' : '塗り'}
                value={element.fill}
                fallback="transparent"
                onChange={(v) => patch({ fill: v } as Partial<Element>, 'fill')}
              />
              <ColorRow
                label="枠線"
                value={element.stroke}
                fallback="transparent"
                onChange={(v) => patch({ stroke: v } as Partial<Element>, 'stroke')}
              />
              <div className="grid-2">
                <Field label="枠線">
                  <NumberField
                    value={element.strokeWidth ?? 0}
                    min={0}
                    onChange={(v) => patch({ strokeWidth: v } as Partial<Element>, 'strokeWidth')}
                  />
                </Field>
                <Field label="影">
                  <select
                    className="select"
                    value={element.shadow ?? 'none'}
                    onChange={(e) => patch({ shadow: e.target.value as ShadowKind }, 'shadow')}
                  >
                    {SHADOWS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {(element.shape === 'line' || element.shape === 'arrow') && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 11,
                    color: 'var(--text-dim)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={element.dash ?? false}
                    onChange={(e) => patch({ dash: e.target.checked } as Partial<Element>, 'dash')}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  破線
                </label>
              )}
            </div>
          </Section>
        </>
      )}

      {element.type === 'image' && (
        <Section title="画像">
          <div
            style={{
              borderRadius: 8,
              overflow: 'hidden',
              border: '1px solid var(--line)',
              marginBottom: 8,
              aspectRatio: '16 / 7',
              background: '#05060a',
            }}
          >
            {element.src ? (
              <img
                src={element.src}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <div
                style={{
                  height: '100%',
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--muted-2)',
                  fontSize: 11,
                }}
              >
                画像未設定
              </div>
            )}
          </div>
          <button className="btn" style={{ width: '100%' }} onClick={() => void replaceElementImage(element.id)}>
            <RefreshCw size={13} /> 画像を置き換える
          </button>
          <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
            <Field label="フィット">
              <Segmented
                value={element.fit ?? 'cover'}
                onChange={(v) => patch({ fit: v } as Partial<Element>, 'fit')}
                options={[
                  { value: 'cover', label: '切り抜き' },
                  { value: 'contain', label: '全体' },
                ]}
              />
            </Field>
            <Field label="代替テキスト">
              <input
                className="input"
                value={element.alt ?? ''}
                onChange={(e) => patch({ alt: e.target.value } as Partial<Element>, 'alt')}
              />
            </Field>
            <Field label="影">
              <select
                className="select"
                value={element.shadow ?? 'none'}
                onChange={(e) => patch({ shadow: e.target.value as ShadowKind }, 'shadow')}
              >
                {SHADOWS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <ColorRow
              label="背景"
              value={element.fill}
              fallback="transparent"
              onChange={(v) => patch({ fill: v } as Partial<Element>, 'fill')}
            />
          </div>
        </Section>
      )}

      {element.type === 'code' && (
        <>
          <Section title="コード">
            <textarea
              className="textarea mono"
              value={element.code}
              spellCheck={false}
              onChange={(e) => patch({ code: e.target.value } as Partial<Element>, 'code')}
              style={{ minHeight: 150, fontSize: 11, lineHeight: 1.6 }}
            />
          </Section>
          <Section title="表示設定">
            <div className="grid-2">
              <Field label="言語">
                <select
                  className="select"
                  value={element.language ?? 'text'}
                  onChange={(e) => patch({ language: e.target.value } as Partial<Element>, 'language')}
                >
                  {CODE_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="文字サイズ">
                <NumberField
                  value={element.fontSize ?? 18}
                  min={6}
                  max={80}
                  onChange={(v) => patch({ fontSize: v } as Partial<Element>, 'codeFontSize')}
                />
              </Field>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <label style={checkStyle}>
                <input
                  type="checkbox"
                  checked={element.lineNumbers ?? false}
                  onChange={(e) => patch({ lineNumbers: e.target.checked } as Partial<Element>, 'lineNumbers')}
                  style={{ accentColor: 'var(--accent)' }}
                />
                行番号
              </label>
              <label style={checkStyle}>
                <input
                  type="checkbox"
                  checked={element.wrap ?? false}
                  onChange={(e) => patch({ wrap: e.target.checked } as Partial<Element>, 'wrap')}
                  style={{ accentColor: 'var(--accent)' }}
                />
                折り返し
              </label>
            </div>
            <div style={{ marginTop: 9, display: 'grid', gap: 7 }}>
              <ColorRow
                label="背景"
                value={element.fill}
                fallback={theme.surface}
                onChange={(v) => patch({ fill: v } as Partial<Element>, 'fill')}
              />
              <ColorRow
                label="文字色"
                value={element.color}
                fallback={theme.text}
                onChange={(v) => patch({ color: v } as Partial<Element>, 'color')}
              />
              <div className="grid-2">
                <Field label="余白">
                  <NumberField
                    value={element.padding ?? 24}
                    min={0}
                    onChange={(v) => patch({ padding: v } as Partial<Element>, 'codePadding')}
                  />
                </Field>
                <Field label="枠線">
                  <NumberField
                    value={element.strokeWidth ?? 0}
                    min={0}
                    onChange={(v) => patch({ strokeWidth: v } as Partial<Element>, 'codeStroke')}
                  />
                </Field>
              </div>
              <Field label="影">
                <select
                  className="select"
                  value={element.shadow ?? 'none'}
                  onChange={(e) => patch({ shadow: e.target.value as ShadowKind }, 'shadow')}
                >
                  {SHADOWS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Section>
        </>
      )}

      {element.type === 'icon' && (
        <>
          <IconPicker
            open={iconOpen}
            current={element.icon}
            onClose={() => setIconOpen(false)}
            onPick={(name) => patch({ icon: name } as Partial<Element>, 'icon')}
          />
          <Section title="アイコン">
            <div className="row">
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 10,
                  display: 'grid',
                  placeItems: 'center',
                  background: 'var(--panel-2)',
                  border: '1px solid var(--line)',
                  color: resolveTheme(element.color, theme, theme.accent),
                }}
              >
                {(() => {
                  const Icon = getIcon(element.icon)
                  return <Icon size={26} strokeWidth={element.strokeWidth ?? 1.8} />
                })()}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 550 }}>{element.icon}</div>
                <button className="btn sm" style={{ marginTop: 5 }} onClick={() => setIconOpen(true)}>
                  <Sparkles size={12} /> アイコンを変更
                </button>
              </div>
            </div>
            <div style={{ marginTop: 10, display: 'grid', gap: 7 }}>
              <ColorRow
                label="色"
                value={element.color}
                fallback={theme.accent}
                onChange={(v) => patch({ color: v } as Partial<Element>, 'iconColor')}
              />
              <Field label="線の太さ">
                <Slider
                  value={element.strokeWidth ?? 1.8}
                  min={0.5}
                  max={3.5}
                  step={0.1}
                  format={(v) => v.toFixed(1)}
                  onChange={(v) => patch({ strokeWidth: v } as Partial<Element>, 'strokeWidth')}
                />
              </Field>
              <Field label="余白">
                <NumberField
                  value={element.padding ?? 0}
                  min={0}
                  onChange={(v) => patch({ padding: v } as Partial<Element>, 'iconPadding')}
                />
              </Field>
              <ColorRow
                label="背景"
                value={element.fill}
                fallback="transparent"
                onChange={(v) => patch({ fill: v } as Partial<Element>, 'iconFill')}
              />
            </div>
          </Section>
        </>
      )}

      {element.type === 'table' && (
        <TableProperties
          element={element}
          onPatch={(value, key = 'table') =>
            updateElement(element.id, value as Partial<Element>, {
              key: `${key}-${element.id}`,
              coalesce: 'time',
            })
          }
        />
      )}
    </>
  )
}

const checkStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 11,
  color: 'var(--text-dim)',
  cursor: 'pointer',
}

function TableProperties({
  element,
  onPatch,
}: {
  element: TableElement
  onPatch: (value: Partial<TableElement>, key?: string) => void
}) {
  const theme = useEditor((s) => s.deck.theme)
  const rows = element.rows.length ? element.rows : [['']]
  const cols = Math.max(1, ...rows.map((r) => r.length))

  const setCell = (ri: number, ci: number, value: string) => {
    const next = rows.map((row) => [...row])
    next[ri][ci] = value
    onPatch({ rows: next }, `cell-${ri}-${ci}`)
  }

  const addRow = () => {
    onPatch({ rows: [...rows, Array.from({ length: cols }, () => '')] }, 'add-row')
  }
  const addCol = () => {
    onPatch({ rows: rows.map((r) => [...r, '']) }, 'add-col')
  }
  const removeRow = () => {
    if (rows.length <= 1) return
    onPatch({ rows: rows.slice(0, -1) }, 'remove-row')
  }
  const removeCol = () => {
    if (cols <= 1) return
    onPatch({ rows: rows.map((r) => r.slice(0, -1)) }, 'remove-col')
  }

  return (
    <Section title="表">
      <div className="grid-2">
        <Field label="文字サイズ">
          <NumberField
            value={element.fontSize ?? 20}
            min={6}
            max={80}
            onChange={(v) => onPatch({ fontSize: v }, 'table-font')}
          />
        </Field>
        <Field label="セル余白">
          <NumberField
            value={element.cellPadding ?? 12}
            min={0}
            onChange={(v) => onPatch({ cellPadding: v }, 'table-padding')}
          />
        </Field>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <label style={checkStyle}>
          <input
            type="checkbox"
            checked={element.header !== false}
            onChange={(e) => onPatch({ header: e.target.checked }, 'table-header')}
            style={{ accentColor: 'var(--accent)' }}
          />
          ヘッダー行
        </label>
        <div className="spacer" />
        <button className="icon-btn sm" title="行を追加" onClick={addRow}>
          <Rows3 size={13} /> <Plus size={9} style={{ marginLeft: -4 }} />
        </button>
        <button className="icon-btn sm" title="列を追加" onClick={addCol}>
          <Columns3 size={13} /> <Plus size={9} style={{ marginLeft: -4 }} />
        </button>
        <button className="icon-btn sm" title="最後の行を削除" onClick={removeRow}>
          <Rows3 size={13} /> <Minus size={9} style={{ marginLeft: -4 }} />
        </button>
        <button className="icon-btn sm" title="最後の列を削除" onClick={removeCol}>
          <Columns3 size={13} /> <Minus size={9} style={{ marginLeft: -4 }} />
        </button>
      </div>
      <div style={{ marginTop: 8 }}>
        <Segmented
          value={element.align ?? 'left'}
          onChange={(v) => onPatch({ align: v }, 'table-align')}
          options={[
            { value: 'left', icon: <AlignLeft size={12} />, title: '左' },
            { value: 'center', icon: <AlignCenter size={12} />, title: '中央' },
            { value: 'right', icon: <AlignRight size={12} />, title: '右' },
          ]}
        />
      </div>
      <div className="table-editor" style={{ marginTop: 10, maxHeight: 220, overflow: 'auto' }}>
        {rows.map((row, ri) => (
          <div className="table-row-edit" key={ri}>
            <span className="row-num">{ri + 1}</span>
            {Array.from({ length: cols }, (_, ci) => (
              <input
                key={ci}
                className="input"
                value={row[ci] ?? ''}
                placeholder={ri === 0 ? '見出し' : ''}
                onChange={(e) => setCell(ri, ci, e.target.value)}
                style={ri === 0 && element.header !== false ? { color: 'var(--accent-2)' } : undefined}
              />
            ))}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, display: 'grid', gap: 7 }}>
        <ColorRow
          label="文字色"
          value={element.color}
          fallback={theme.text}
          onChange={(v) => onPatch({ color: v }, 'table-color')}
        />
        <ColorRow
          label="ヘッダー背景"
          value={element.headerFill}
          fallback="transparent"
          onChange={(v) => onPatch({ headerFill: v }, 'table-header-fill')}
        />
        <ColorRow
          label="枠線"
          value={element.borderColor}
          fallback={theme.border}
          onChange={(v) => onPatch({ borderColor: v }, 'table-border')}
        />
        <div className="grid-2">
          <Field label="枠線の太さ">
            <NumberField
              value={element.borderWidth ?? 1}
              min={0}
              onChange={(v) => onPatch({ borderWidth: v }, 'table-border-width')}
            />
          </Field>
          <Field label="角丸">
            <NumberField
              value={element.radius ?? 0}
              min={0}
              onChange={(v) => onPatch({ radius: v }, 'table-radius')}
            />
          </Field>
        </div>
      </div>
    </Section>
  )
}
