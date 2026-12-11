import { useCallback, useEffect, useState } from 'react'
import {
  FolderOpen,
  GitCompareArrows,
  RefreshCw,
  Terminal,
} from 'lucide-react'
import { Modal } from './ui'
import { useEditor } from '../store/editor'
import { getGitDiff, isTauri, showInFolder } from '../lib/native'

export function GitDiffDialog() {
  const open = useEditor((s) => s.gitDiffOpen)
  const setOpen = useEditor((s) => s.setGitDiffOpen)
  const filePath = useEditor((s) => s.filePath)
  const [diff, setDiff] = useState('')
  const [root, setRoot] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!filePath || !isTauri()) return
    setLoading(true)
    setError('')
    try {
      const result = await getGitDiff(filePath)
      setDiff(result.diff)
      setRoot(result.root)
    } catch (err) {
      setError((err as Error).message)
      setDiff('')
    } finally {
      setLoading(false)
    }
  }, [filePath])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  if (!open) return null

  const lines = diff.split('\n')

  return (
    <Modal
      title="Git差分"
      description="保存済みの .glx と Git の HEAD を比較します。AIエージェントの変更をレビューするのに使えます。"
      size="lg"
      onClose={() => setOpen(false)}
      footer={
        <>
          <span style={{ marginRight: 'auto', fontSize: 10.5, color: 'var(--muted-2)' }}>
            {root ? `repo: ${root}` : ''}
          </span>
          <button
            className="btn"
            onClick={() => filePath && void showInFolder(filePath)}
            disabled={!filePath}
          >
            <FolderOpen size={13} /> フォルダを開く
          </button>
          <button className="btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'spin' : undefined} /> 再読み込み
          </button>
        </>
      }
    >
      {!isTauri() ? (
        <div className="palette-empty">
          Git差分は Windows デスクトップ版でのみ利用できます。
        </div>
      ) : !filePath ? (
        <div className="palette-empty">
          .glx を保存すると、ここに Git 差分が表示されます。
        </div>
      ) : error ? (
        <div
          style={{
            padding: 14,
            borderRadius: 10,
            border: '1px solid rgba(251,113,133,.3)',
            background: 'rgba(251,113,133,.07)',
            color: '#fda4af',
            fontSize: 11.5,
            lineHeight: 1.7,
          }}
        >
          <Terminal size={15} style={{ marginBottom: 6 }} />
          <div>{error}</div>
          <div style={{ marginTop: 6, color: 'var(--muted-2)' }}>
            Git for Windows がインストールされ、PATH に通っている必要があります。
          </div>
        </div>
      ) : loading && !diff ? (
        <div className="palette-empty">差分を取得中…</div>
      ) : (
        <pre
          style={{
            margin: 0,
            maxHeight: 460,
            overflow: 'auto',
            borderRadius: 10,
            border: '1px solid var(--line)',
            background: '#080a12',
            padding: '12px 0',
            fontSize: 10.5,
            lineHeight: 1.7,
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {lines.map((line, i) => {
            const add = line.startsWith('+') && !line.startsWith('+++')
            const del = line.startsWith('-') && !line.startsWith('---')
            const hunk = line.startsWith('@@')
            const header = line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('---') || line.startsWith('+++')
            return (
              <div
                key={i}
                style={{
                  padding: '0 14px',
                  whiteSpace: 'pre-wrap',
                  color: add
                    ? '#86efac'
                    : del
                      ? '#fda4af'
                      : hunk
                        ? '#c4b5fd'
                        : header
                          ? '#93c5fd'
                          : '#9aa2b8',
                  background: add
                    ? 'rgba(52,211,153,.07)'
                    : del
                      ? 'rgba(251,113,133,.07)'
                      : undefined,
                }}
              >
                {line || ' '}
              </div>
            )
          })}
        </pre>
      )}

      <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 7, fontSize: 10, color: 'var(--muted-2)' }}>
        <GitCompareArrows size={12} />
        変更は .glx のテキスト差分として表示されます。Git 管理下のフォルダで保存してください。
      </div>
    </Modal>
  )
}
