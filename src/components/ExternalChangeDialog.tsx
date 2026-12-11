import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownToLine, Eye, FileDiff, ShieldAlert } from 'lucide-react'
import { Modal } from './ui'
import { useEditor } from '../store/editor'
import { serializeGlx } from '../model/glx'

interface DiffLine {
  type: 'same' | 'add' | 'del'
  text: string
}

function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n?/g, '\n').split('\n')
  const b = after.replace(/\r\n?/g, '\n').split('\n')

  let prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++
  }

  const ac = a.slice(prefix, a.length - suffix)
  const bc = b.slice(prefix, b.length - suffix)
  const out: DiffLine[] = a.slice(0, prefix).map((text) => ({ type: 'same' as const, text }))

  if (ac.length * bc.length > 250_000) {
    out.push(...ac.map((text) => ({ type: 'del' as const, text })))
    out.push(...bc.map((text) => ({ type: 'add' as const, text })))
  } else {
    const n = ac.length
    const m = bc.length
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = ac[i] === bc[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }
    let i = 0
    let j = 0
    while (i < n && j < m) {
      if (ac[i] === bc[j]) {
        out.push({ type: 'same', text: ac[i] })
        i++
        j++
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        out.push({ type: 'del', text: ac[i++] })
      } else {
        out.push({ type: 'add', text: bc[j++] })
      }
    }
    while (i < n) out.push({ type: 'del', text: ac[i++] })
    while (j < m) out.push({ type: 'add', text: bc[j++] })
  }

  out.push(...a.slice(a.length - suffix).map((text) => ({ type: 'same' as const, text })))
  return out
}

function DiffView({ before, after }: { before: string; after: string }) {
  const lines = useMemo(() => lineDiff(before, after), [before, after])
  const visible = lines.slice(0, 400)
  const additions = lines.filter((l) => l.type === 'add').length
  const deletions = lines.filter((l) => l.type === 'del').length

  return (
    <div>
      <div style={{ display: 'flex', gap: 14, marginBottom: 8, fontSize: 11 }}>
        <span style={{ color: 'var(--success)' }}>+{additions} 追加</span>
        <span style={{ color: 'var(--danger)' }}>−{deletions} 削除</span>
        <span style={{ color: 'var(--muted-2)' }}>外部ファイル vs 現在の編集</span>
      </div>
      <pre
        style={{
          margin: 0,
          maxHeight: 360,
          overflow: 'auto',
          borderRadius: 10,
          border: '1px solid var(--line)',
          background: '#080a12',
          padding: '10px 0',
          fontSize: 10.5,
          lineHeight: 1.65,
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        {visible.map((line, i) => (
          <div
            key={i}
            className={`diff-line ${line.type}`}
            style={{
              padding: '0 12px',
              whiteSpace: 'pre-wrap',
              color:
                line.type === 'add'
                  ? '#86efac'
                  : line.type === 'del'
                    ? '#fda4af'
                    : '#8a92ab',
              background:
                line.type === 'add'
                  ? 'rgba(52,211,153,.08)'
                  : line.type === 'del'
                    ? 'rgba(251,113,133,.08)'
                    : undefined,
            }}
          >
            {line.type === 'add' ? '+ ' : line.type === 'del' ? '− ' : '  '}
            {line.text || ' '}
          </div>
        ))}
      </pre>
      {lines.length > visible.length && (
        <div style={{ marginTop: 6, fontSize: 10, color: 'var(--muted-2)' }}>
          差分が大きいため、先頭400行のみ表示しています。
        </div>
      )}
    </div>
  )
}

export function ExternalChangeDialog() {
  const change = useEditor((s) => s.externalChange)
  const deck = useEditor((s) => s.deck)
  const resolve = useEditor((s) => s.resolveExternalChange)
  const [showDiff, setShowDiff] = useState(false)

  if (!change) return null
  const currentText = serializeGlx(deck)
  const fileName = change.fileName ?? change.path.split(/[\\/]/).pop() ?? 'presentation.glx'

  return (
    <Modal
      title="外部で .glx が変更されました"
      description={`${fileName} が AI または別のエディタによって更新されました。`}
      size="lg"
      closeOnBackdrop={false}
      onClose={() => resolve('keep')}
      footer={
        <>
          <button className="btn ghost" onClick={() => resolve('keep')}>
            自分の編集を保持
          </button>
          <button className="btn primary" onClick={() => resolve('reload')}>
            <ArrowDownToLine size={14} /> 外部の変更を読み込む
          </button>
        </>
      }
    >
      <div
        style={{
          display: 'flex',
          gap: 11,
          padding: 12,
          borderRadius: 10,
          border: '1px solid rgba(251,191,36,.28)',
          background: 'rgba(251,191,36,.07)',
          marginBottom: 14,
        }}
      >
        <ShieldAlert size={18} style={{ color: 'var(--warning)', flex: 'none', marginTop: 1 }} />
        <div style={{ fontSize: 11.5, lineHeight: 1.7, color: 'var(--text-dim)' }}>
          このドキュメントには<strong>未保存の編集</strong>があります。
          「外部の変更を読み込む」を選ぶと自分の編集は破棄されます。
          「自分の編集を保持」を選んだ場合、次に保存すると外部の変更を上書きします。
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11.5 }}>
        <FileDiff size={14} style={{ color: 'var(--muted)' }} />
        <span style={{ color: 'var(--muted)' }}>外部ファイル</span>
        <span className="kbd">{change.deck.slides.length} slides</span>
        <span style={{ color: 'var(--muted-2)' }}>／ 現在</span>
        <span className="kbd">{deck.slides.length} slides</span>
        <div className="spacer" />
        <button className="btn sm" onClick={() => setShowDiff((v) => !v)}>
          <Eye size={12} /> {showDiff ? '差分を閉じる' : '差分を見る'}
        </button>
      </div>

      {showDiff && (
        <div style={{ marginTop: 12 }}>
          <DiffView before={currentText} after={change.text} />
        </div>
      )}

      {!showDiff && (
        <div
          style={{
            marginTop: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            color: 'var(--muted-2)',
            fontSize: 10.5,
          }}
        >
          <AlertTriangle size={12} /> ファイル監視は有効なままです。選択後も外部編集を検知します。
        </div>
      )}
    </Modal>
  )
}
