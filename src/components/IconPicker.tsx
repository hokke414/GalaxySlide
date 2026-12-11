import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Modal } from './ui'
import { getIcon, ICON_NAMES } from '../render/icons'

export function IconPicker({
  open,
  current,
  onPick,
  onClose,
}: {
  open: boolean
  current?: string
  onPick: (name: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return ICON_NAMES
    return ICON_NAMES.filter((name) => name.includes(q))
  }, [query])

  if (!open) return null

  return (
    <Modal
      title="アイコンを選択"
      description={`${ICON_NAMES.length} 種類のアイコン。.glx には名前だけが保存されます。`}
      onClose={onClose}
      size="md"
    >
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <Search
          size={14}
          style={{
            position: 'absolute',
            left: 11,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--muted-2)',
          }}
        />
        <input
          className="input"
          autoFocus
          placeholder="検索（例: rocket, chart, code）"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ paddingLeft: 32, height: 34 }}
        />
      </div>
      {filtered.length === 0 ? (
        <div className="palette-empty">該当するアイコンがありません</div>
      ) : (
        <div className="icon-grid">
          {filtered.map((name) => {
            const Icon = getIcon(name)
            return (
              <button
                key={name}
                className={`icon-cell ${current === name ? 'active' : ''}`}
                title={name}
                onClick={() => {
                  onPick(name)
                  onClose()
                }}
              >
                <Icon size={18} strokeWidth={1.7} />
              </button>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
