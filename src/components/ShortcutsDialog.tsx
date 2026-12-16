import { Modal } from './ui'
import { useEditor } from '../store/editor'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'

const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: 'コマンドパレット', keys: [MOD, 'K'] },
  { label: '保存（現在のファイルに上書き）', keys: [MOD, 'S'] },
  { label: '別名で保存（書き出し）', keys: [MOD, '⇧', 'S'] },
  { label: '.glx を開く', keys: [MOD, 'O'] },
  { label: '元に戻す', keys: [MOD, 'Z'] },
  { label: 'やり直す', keys: [MOD, '⇧', 'Z'] },
  { label: '複製', keys: [MOD, 'D'] },
  { label: 'すべて選択', keys: [MOD, 'A'] },
  { label: 'コピー / 貼り付け', keys: [MOD, 'C', '/', MOD, 'V'] },
  { label: '削除', keys: ['Delete'] },
  { label: '1px / 10px 移動', keys: ['←', '↑', '↓', '→'] },
  { label: '前面へ / 背面へ', keys: [']', '/', '['] },
  { label: '選択ツール', keys: ['V'] },
  { label: 'テキスト', keys: ['T'] },
  { label: '四角形', keys: ['R'] },
  { label: '円', keys: ['O'] },
  { label: '線', keys: ['L'] },
  { label: '画像を挿入', keys: ['I'] },
  { label: 'コードブロック', keys: ['C'] },
  { label: '表', keys: ['B'] },
  { label: '選択要素を編集', keys: ['Enter'] },
  { label: '発表を開始', keys: ['F5'] },
  { label: 'スピーカーノート（発表中）', keys: ['N'] },
  { label: '全画面表示（発表中）', keys: ['F'] },
  { label: '全体を表示', keys: [MOD, '0'] },
  { label: 'ズーム', keys: [MOD, '+ スクロール'] },
  { label: '一時的にパン', keys: ['Space', '+ ドラッグ'] },
  { label: '選択解除 / 終了', keys: ['Esc'] },
]

export function ShortcutsDialog() {
  const { open, setOpen } = useShortcuts()

  if (!open) return null

  return (
    <Modal
      title="キーボードショートカット"
      description="効率よく編集するための一覧です。"
      onClose={() => setOpen(false)}
      size="lg"
    >
      <div className="shortcuts-list">
        {SHORTCUTS.map((s) => (
          <div className="shortcut-row" key={s.label}>
            <span>{s.label}</span>
            <span className="keys">
              {s.keys.map((k, i) =>
                k === '/' ? (
                  <span key={i} style={{ color: 'var(--muted-2)' }}>
                    /
                  </span>
                ) : (
                  <kbd className="kbd" key={i}>
                    {k}
                  </kbd>
                ),
              )}
            </span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14, fontSize: 10.5, color: 'var(--muted-2)', lineHeight: 1.7 }}>
        ヒント: 保存済みのファイルを開いている間は1分ごとに自動保存されます。
        スライド上の要素をダブルクリックするとテキストを直接編集できます。
        回転ハンドルを使うときは Shift で15°刻み、リサイズ時は Shift で比率を固定します。
      </div>
    </Modal>
  )
}

function useShortcuts() {
  const open = useEditor((s) => s.shortcutsOpen)
  const setOpen = useEditor((s) => s.setShortcutsOpen)
  return { open, setOpen }
}
