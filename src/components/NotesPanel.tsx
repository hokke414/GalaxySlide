import { StickyNote } from 'lucide-react'
import { useEditor } from '../store/editor'

export function NotesPanel() {
  const slide = useEditor((s) => s.deck.slides.find((x) => x.id === s.currentSlideId))
  const updateSlide = useEditor((s) => s.updateSlide)

  if (!slide) return null
  const notes = slide.notes ?? ''

  return (
    <div className="panel-body flush" style={{ display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid var(--line-soft)',
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          fontSize: 10.5,
          color: 'var(--muted)',
        }}
      >
        <StickyNote size={12} /> スピーカーノート
        <span style={{ marginLeft: 'auto', color: 'var(--muted-2)' }}>{notes.length} 文字</span>
      </div>
      <textarea
        className="notes-area"
        value={notes}
        placeholder={'発表者用のメモを書きます。\nスライドには表示されません。\n\n例:\n・ここでデモを開く\n・数字の根拠を説明\n・30秒で次へ'}
        onChange={(e) =>
          updateSlide(slide.id, { notes: e.target.value }, { key: `notes-${slide.id}` })
        }
      />
      <div
        style={{
          padding: '10px 14px 18px',
          fontSize: 10,
          color: 'var(--muted-2)',
          lineHeight: 1.7,
          borderTop: '1px solid var(--line-soft)',
        }}
      >
        発表画面で <span className="kbd">N</span> を押すとノートを表示できます。
        ノートは .glx の <code style={{ color: 'var(--accent-ink)' }}>notes</code> フィールドにそのまま保存されます。
      </div>
    </div>
  )
}
