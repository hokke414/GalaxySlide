import { useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Sparkles,
  Square,
  Table2,
  Type,
  Unlock,
} from 'lucide-react'
import type { Element } from '../model/types'
import { useEditor } from '../store/editor'

const ICONS: Record<Element['type'], React.ReactNode> = {
  text: <Type size={11} />,
  shape: <Square size={11} />,
  image: <ImageIcon size={11} />,
  code: <Code2 size={11} />,
  icon: <Sparkles size={11} />,
  table: <Table2 size={11} />,
}

const LABEL: Record<Element['type'], string> = {
  text: 'テキスト',
  shape: '図形',
  image: '画像',
  code: 'コード',
  icon: 'アイコン',
  table: '表',
}

export function LayersPanel() {
  const slide = useEditor((s) => s.deck.slides.find((x) => x.id === s.currentSlideId))
  const selection = useEditor((s) => s.selection)
  const select = useEditor((s) => s.select)
  const updateElement = useEditor((s) => s.updateElement)
  const reorderSelection = useEditor((s) => s.reorderSelection)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  if (!slide) return null
  const layers = [...slide.elements].reverse()

  const commitRename = (el: Element) => {
    const name = draft.trim()
    if (name && name !== el.name) {
      updateElement(el.id, { name }, { history: true })
    }
    setRenaming(null)
  }

  return (
    <div className="panel-body flush">
      <div
        style={{
          padding: '9px 12px',
          fontSize: 10,
          color: 'var(--muted-2)',
          borderBottom: '1px solid var(--line-soft)',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>上にあるほど前面</span>
        <span>{slide.elements.length} layers</span>
      </div>
      <div className="layers">
        {layers.length === 0 && (
          <div style={{ padding: '24px 10px', textAlign: 'center', color: 'var(--muted-2)', fontSize: 11 }}>
            要素がありません
          </div>
        )}
        {layers.map((el) => {
          const active = selection.includes(el.id)
          return (
            <div
              key={el.id}
              className={`layer-row ${active ? 'active' : ''} ${el.hidden ? 'is-hidden' : ''}`}
              onClick={(e) => select([el.id], e.shiftKey)}
              onDoubleClick={(e) => {
                e.stopPropagation()
                setRenaming(el.id)
                setDraft(el.name ?? '')
              }}
            >
              <span className="layer-icon">{ICONS[el.type]}</span>
              {renaming === el.id ? (
                <input
                  className="input"
                  autoFocus
                  style={{ height: 22, fontSize: 10.5, padding: '0 5px' }}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => commitRename(el)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') commitRename(el)
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <>
                  <span className="layer-name" title={el.name || LABEL[el.type]}>
                    {el.name || LABEL[el.type]}
                  </span>
                  <span className="layer-badge">{el.type}</span>
                </>
              )}
              <button
                className={`icon-btn sm ${el.hidden ? 'on' : ''}`}
                title={el.hidden ? '表示' : '非表示'}
                onClick={(e) => {
                  e.stopPropagation()
                  updateElement(el.id, { hidden: !el.hidden }, { history: true })
                }}
              >
                {el.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
              </button>
              <button
                className={`icon-btn sm ${el.locked ? 'on' : ''}`}
                title={el.locked ? 'ロック解除' : 'ロック'}
                onClick={(e) => {
                  e.stopPropagation()
                  updateElement(el.id, { locked: !el.locked }, { history: true })
                }}
              >
                {el.locked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
              {active && (
                <>
                  <button
                    className="icon-btn sm"
                    title="前面へ"
                    onClick={(e) => {
                      e.stopPropagation()
                      select([el.id])
                      reorderSelection('forward')
                    }}
                  >
                    <ChevronUp size={11} />
                  </button>
                  <button
                    className="icon-btn sm"
                    title="背面へ"
                    onClick={(e) => {
                      e.stopPropagation()
                      select([el.id])
                      reorderSelection('backward')
                    }}
                  >
                    <ChevronDown size={11} />
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>
      <div style={{ padding: '10px 14px 20px', fontSize: 10, color: 'var(--muted-2)', lineHeight: 1.7 }}>
        ダブルクリックで名前を変更。要素を選択すると、キャンバス上でドラッグ・回転できます。
      </div>
    </div>
  )
}
