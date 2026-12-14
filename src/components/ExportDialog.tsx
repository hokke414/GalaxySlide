import { useState } from 'react'
import {
  Braces,
  Copy,
  FileArchive,
  FileImage,
  FileJson,
  FileText,
  Presentation,
  Save,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import { Modal } from './ui'
import { serializeGlx } from '../model/glx'
import { downloadText, suggestedFileName } from '../lib/persistence'
import { slugify } from '../store/editor'
import type { ExportProgress } from '../lib/exportDeck'
import { downloadBlob } from '../lib/persistence'
import { saveCurrentDeck } from '../lib/fileActions'
import { copyText } from '../lib/clipboard'

export function ExportDialog() {
  const open = useEditor((s) => s.exportOpen)
  const setOpen = useEditor((s) => s.setExportOpen)
  const deck = useEditor((s) => s.deck)
  const currentSlideId = useEditor((s) => s.currentSlideId)
  const notify = useEditor((s) => s.notify)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [busy, setBusy] = useState(false)

  if (!open) return null

  const base = slugify(deck.meta.title)
  const currentIndex = Math.max(
    0,
    deck.slides.findIndex((s) => s.id === currentSlideId),
  )

  const run = async (
    title: string,
    task: (report: (p: ExportProgress) => void) => Promise<boolean | void>,
  ) => {
    if (busy) return
    setBusy(true)
    setProgress({ current: 0, total: 1, label: '準備中' })
    try {
      const result = await task(setProgress)
      if (result === false) return
      notify(`${title} を書き出しました`, 'success')
      setOpen(false)
    } catch (err) {
      notify(`書き出しに失敗しました: ${(err as Error).message}`, 'error')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const exportPngCurrent = () =>
    run('PNG', async () => {
      const { renderSlidePng } = await import('../lib/exportDeck')
      const dataUrl = await renderSlidePng(deck, deck.slides[currentIndex], 2)
      const blob = await (await fetch(dataUrl)).blob()
      downloadBlob(blob, `${base}-${String(currentIndex + 1).padStart(2, '0')}.png`)
    })

  return (
    <Modal
      title="書き出し"
      description="すべてブラウザ内で処理されます。ファイルはどこにも送信されません。"
      onClose={() => {
        if (!busy) setOpen(false)
      }}
      size="md"
    >
      <div className="export-grid">
        <button
          className="export-option"
          disabled={busy}
          onClick={() => {
            downloadText(serializeGlx(deck), suggestedFileName(null, deck.meta.title), 'text/plain')
            notify('.glx を書き出しました', 'success')
          }}
        >
          <span className="eo-icon">
            <FileJson size={17} />
          </span>
          <span>
            <span className="eo-title">.glx ファイル</span>
            <span className="eo-desc">HTML風のプレーンテキスト。AIやGitでそのまま編集できます。</span>
          </span>
        </button>

        <button
          className="export-option"
          disabled={busy}
          onClick={() =>
            void run('HTML', async () => {
              const { buildStandaloneHtml } = await import('../lib/exportHtml')
              const html = buildStandaloneHtml(deck)
              downloadText(html, `${base}.html`, 'text/html')
            })
          }
        >
          <span className="eo-icon">
            <FileText size={17} />
          </span>
          <span>
            <span className="eo-title">単一HTMLプレゼン</span>
            <span className="eo-desc">依存ゼロ。オフラインでそのまま発表できます。</span>
          </span>
        </button>

        <button
          className="export-option"
          disabled={busy}
          onClick={() =>
            void run('PDF', async (report) => {
              const { exportDeckPdf } = await import('../lib/exportDeck')
              await exportDeckPdf(deck, report)
            })
          }
        >
          <span className="eo-icon">
            <FileText size={17} />
          </span>
          <span>
            <span className="eo-title">PDF（全スライド）</span>
            <span className="eo-desc">配布用。各スライドを高解像度で描画します。</span>
          </span>
        </button>

        <button
          className="export-option"
          disabled={busy}
          onClick={() =>
            void run('PNG（全スライド）', async (report) => {
              const { exportSlidesPngZip } = await import('../lib/exportDeck')
              await exportSlidesPngZip(
                deck,
                deck.slides.map((_, i) => i),
                report,
              )
            })
          }
        >
          <span className="eo-icon">
            <FileArchive size={17} />
          </span>
          <span>
            <span className="eo-title">PNG（ZIP・全スライド）</span>
            <span className="eo-desc">2倍解像度。資料やサムネイル用途に。</span>
          </span>
        </button>

        <button
          className="export-option"
          disabled={busy}
          onClick={() =>
            void run('PPTX', async (report) => {
              const [{ buildDeckPptx, pptxFileName }, { savePptxBlob }] = await Promise.all([
                import('../lib/pptxExport'),
                import('../lib/pptxActions'),
              ])
              const blob = await buildDeckPptx(deck, report)
              return await savePptxBlob(blob, pptxFileName(deck))
            })
          }
        >
          <span className="eo-icon">
            <Presentation size={17} />
          </span>
          <span>
            <span className="eo-title">PowerPoint（.pptx）</span>
            <span className="eo-desc">PowerPointで開ける形式に変換。テキスト・図形・表・画像を保持します。</span>
          </span>
        </button>

        <button className="export-option" disabled={busy} onClick={() => void exportPngCurrent()}>
          <span className="eo-icon">
            <FileImage size={17} />
          </span>
          <span>
            <span className="eo-title">現在のスライドをPNG</span>
            <span className="eo-desc">スライド {currentIndex + 1} を画像として保存。</span>
          </span>
        </button>

        <button
          className="export-option"
          disabled={busy}
          onClick={() => {
            setOpen(false)
            void saveCurrentDeck(true)
          }}
        >
          <span className="eo-icon">
            <Save size={17} />
          </span>
          <span>
            <span className="eo-title">.glx を別名で保存</span>
            <span className="eo-desc">保存先を選択します。</span>
          </span>
        </button>
      </div>

      <div
        style={{
          marginTop: 14,
          padding: 12,
          borderRadius: 10,
          border: '1px solid var(--line-soft)',
          background: 'var(--accent-soft)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Braces size={14} style={{ color: 'var(--accent-ink)' }} />
          <span style={{ fontSize: 11.5, fontWeight: 600 }}>AIエージェントに渡す</span>
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--muted-2)', lineHeight: 1.7 }}>
          .glx をそのまま渡すか、テキストをコピーしてチャットに貼り付けます。
          <code style={{ marginLeft: 5, color: 'var(--accent-ink)' }}>AGENTS.md</code> に編集ルールがあります。
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button
            className="btn sm"
            onClick={() => {
              void copyText(serializeGlx(deck)).then((ok) =>
                notify(ok ? '.glx をコピーしました' : 'コピーできませんでした', ok ? 'success' : 'error'),
              )
            }}
          >
            <Copy size={12} /> .glx をコピー
          </button>
          <button
            className="btn sm"
            onClick={() => {
              downloadText(serializeGlx(deck), suggestedFileName(null, deck.meta.title), 'text/plain')
              notify('.glx を書き出しました', 'success')
            }}
          >
            <FileJson size={12} /> .glx をダウンロード
          </button>
        </div>
      </div>

      {progress && (
        <div className="export-progress">
          <div className="progress-track">
            <div
              className="progress-bar"
              style={{
                width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%`,
              }}
            />
          </div>
          <span className="label">
            {progress.label} {progress.current}/{progress.total}
          </span>
        </div>
      )}
    </Modal>
  )
}
