import {
  Activity,
  GitCompareArrows,
  PanelLeft,
  PanelRight,
  ShieldCheck,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { isTauri } from '../lib/native'

export function StatusBar() {
  const deck = useEditor((s) => s.deck)
  const currentSlideId = useEditor((s) => s.currentSlideId)
  const selection = useEditor((s) => s.selection)
  const dirty = useEditor((s) => s.dirty)
  const savedAt = useEditor((s) => s.savedAt)
  const filePath = useEditor((s) => s.filePath)
  const fileName = useEditor((s) => s.fileName)
  const leftOpen = useEditor((s) => s.leftOpen)
  const rightOpen = useEditor((s) => s.rightOpen)
  const toggleLeft = useEditor((s) => s.toggleLeft)
  const toggleRight = useEditor((s) => s.toggleRight)
  const setGitDiffOpen = useEditor((s) => s.setGitDiffOpen)

  const index = deck.slides.findIndex((s) => s.id === currentSlideId)
  const elementCount = deck.slides[index]?.elements.length ?? 0
  const native = isTauri()

  return (
    <footer className="statusbar">
      <span className={dirty ? '' : 'dot'} style={dirty ? { background: 'var(--warning)' } : undefined} />
      <span>{dirty ? '未保存の変更' : savedAt ? '保存済み' : '新規ドキュメント'}</span>
      {savedAt && !dirty && (
        <span style={{ color: 'var(--muted-2)' }}>
          {new Date(savedAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
      {filePath && native && (
        <>
          <span className="sep" />
          <span className="row" style={{ gap: 4 }} title={filePath}>
            <Activity size={11} style={{ color: 'var(--success)' }} /> 監視中
          </span>
        </>
      )}
      <span className="sep" />
      <span title={filePath ?? fileName ?? undefined} style={{ maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {filePath ?? fileName ?? '未保存'}
      </span>
      <span className="sep" />
      <span>
        スライド {index + 1} / {deck.slides.length}
      </span>
      <span style={{ color: 'var(--muted-2)' }}>{elementCount} 要素</span>
      {selection.length > 1 && (
        <span style={{ color: 'var(--accent-ink)' }}>{selection.length} 個選択</span>
      )}

      <div className="right">
        <span className="row" style={{ gap: 4 }} title=".glx はプレーンテキストです">
          <ShieldCheck size={11} /> offline
        </span>
        {native && (
          <button
            className="btn ghost sm"
            onClick={() => setGitDiffOpen(true)}
            title={filePath ? 'Git差分を表示' : '保存後に利用できます'}
            disabled={!filePath}
          >
            <GitCompareArrows size={12} /> Git差分
          </button>
        )}
        <button
          className={`icon-btn sm ${leftOpen ? 'active' : ''}`}
          title="スライドパネル"
          onClick={toggleLeft}
        >
          <PanelLeft size={12} />
        </button>
        <button
          className={`icon-btn sm ${rightOpen ? 'active' : ''}`}
          title="インスペクター"
          onClick={toggleRight}
        >
          <PanelRight size={12} />
        </button>
      </div>
    </footer>
  )
}
