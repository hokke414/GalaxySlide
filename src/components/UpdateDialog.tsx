import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  ExternalLink,
  Github,
  RefreshCw,
} from 'lucide-react'
import { Modal } from './ui'
import { useEditor } from '../store/editor'
import {
  GITHUB_RELEASES_URL,
  checkForUpdate,
  describeUpdaterError,
  type AvailableUpdate,
  type UpdateProgress,
  type UpdaterClientFactory,
  type UpdaterErrorKind,
} from '../lib/updater'
import { openExternalUrl } from '../lib/native'

type DialogState =
  | { kind: 'checking' }
  | { kind: 'up-to-date'; version: string }
  | { kind: 'available'; version: string; update: AvailableUpdate }
  | { kind: 'downloading'; version: string; update: AvailableUpdate; progress: UpdateProgress | null }
  | { kind: 'error'; errorKind: UpdaterErrorKind; message: string; detail?: string }

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const errorTitle: Record<UpdaterErrorKind, string> = {
  'not-tauri': 'デスクトップ版でのみ利用できます',
  'not-configured': 'アップデートが設定されていません',
  offline: 'オフラインのようです',
  signature: '署名を検証できませんでした',
  unknown: 'アップデートを確認できませんでした',
}

/**
 * In-app update dialog. It only talks to the updater when the user opens it —
 * there is no background check on startup.
 *
 * `createClient` is injectable so tests can run every state without Tauri.
 */
export function UpdateDialog({ createClient }: { createClient?: UpdaterClientFactory }) {
  const open = useEditor((s) => s.updateOpen)
  const setOpen = useEditor((s) => s.setUpdateOpen)
  const [state, setState] = useState<DialogState>({ kind: 'checking' })
  const runId = useRef(0)

  const downloading = state.kind === 'downloading'

  const close = () => {
    if (downloading) return
    if (state.kind === 'available') void state.update.close?.()
    setOpen(false)
  }

  const check = useCallback(async () => {
    const id = ++runId.current
    setState({ kind: 'checking' })
    const result = await checkForUpdate(createClient)
    if (runId.current !== id) return
    if (result.state === 'up-to-date') {
      setState({ kind: 'up-to-date', version: result.currentVersion })
    } else if (result.state === 'available') {
      setState({
        kind: 'available',
        version: result.currentVersion,
        update: result.update,
      })
    } else {
      setState({
        kind: 'error',
        errorKind: result.kind,
        message: result.message,
        detail: result.detail,
      })
    }
  }, [createClient])

  useEffect(() => {
    if (!open) {
      // Invalidate any in-flight check so a late result cannot reopen content.
      runId.current += 1
      return
    }
    void check()
  }, [open, check])

  if (!open) return null

  const install = async (update: AvailableUpdate, version: string) => {
    setState({ kind: 'downloading', version, update, progress: null })
    try {
      await update.installAndRelaunch((progress) => {
        setState({ kind: 'downloading', version, update, progress })
      })
      // On Windows the installer takes over and restarts the app. If we get
      // here on another platform, the relaunch is already in flight.
    } catch (error) {
      void update.close?.()
      const info = describeUpdaterError(error)
      setState({
        kind: 'error',
        errorKind: info.kind,
        message: info.message,
        detail: info.detail,
      })
    }
  }

  return (
    <Modal
      title="アップデートを確認"
      description="GitHub Releases に最新版があるか確認します。確認はこの操作をしたときだけ行われます。"
      size="md"
      onClose={close}
      footer={
        <>
          {state.kind === 'error' && (
            <button className="btn" onClick={() => void openExternalUrl(GITHUB_RELEASES_URL)}>
              <Github size={13} /> GitHub Releases を開く
            </button>
          )}
          {downloading && (
            <span style={{ marginRight: 'auto', fontSize: 10.5, color: 'var(--muted-2)' }}>
              ダウンロード中はアプリを閉じないでください。
            </span>
          )}
          <button className="btn" onClick={close} disabled={downloading}>
            閉じる
          </button>
          {state.kind === 'error' && (
            <button className="btn" onClick={() => void check()}>
              <RefreshCw size={13} /> 再試行
            </button>
          )}
          {state.kind === 'available' && (
            <button
              className="btn primary"
              onClick={() => void install(state.update, state.version)}
            >
              <ArrowUpCircle size={14} /> ダウンロードして再起動
            </button>
          )}
        </>
      }
    >
      {state.kind === 'checking' && (
        <div className="update-state">
          <RefreshCw size={22} className="spin" style={{ color: 'var(--accent-2)' }} />
          <div>
            <div className="update-state-title">最新版を確認しています…</div>
            <p className="update-state-text">数秒で終わります。</p>
          </div>
        </div>
      )}

      {state.kind === 'up-to-date' && (
        <div className="update-state">
          <CheckCircle2 size={22} style={{ color: 'var(--success, #34d399)' }} />
          <div>
            <div className="update-state-title">最新版をお使いです</div>
            <p className="update-state-text">
              現在のバージョンは <strong>v{state.version}</strong> です。
            </p>
          </div>
        </div>
      )}

      {state.kind === 'available' && (
        <div>
          <div className="update-state" style={{ marginBottom: 14 }}>
            <ArrowUpCircle size={22} style={{ color: 'var(--accent-2)' }} />
            <div>
              <div className="update-state-title">
                新しいバージョン v{state.update.version} があります
              </div>
              <p className="update-state-text">
                現在のバージョンは v{state.version} です。ダウンロード後に自動で再起動します。
              </p>
            </div>
          </div>
          <div className="update-notes-label">リリースノート</div>
          <div className="update-notes">
            {state.update.notes.trim() ? (
              <pre>{state.update.notes.trim()}</pre>
            ) : (
              <span style={{ color: 'var(--muted-2)' }}>リリースノートはありません。</span>
            )}
          </div>
        </div>
      )}

      {state.kind === 'downloading' && (
        <div>
          <div className="update-state" style={{ marginBottom: 14 }}>
            <RefreshCw size={22} className="spin" style={{ color: 'var(--accent-2)' }} />
            <div>
              <div className="update-state-title">
                アップデート v{state.version} をダウンロードしています…
              </div>
              <p className="update-state-text">
                完了すると自動でインストールされ、アプリが再起動します。
              </p>
            </div>
          </div>
          <div className="progress-track" style={{ height: 6 }}>
            <div
              className="progress-bar"
              style={{
                width:
                  state.progress?.percent != null ? `${state.progress.percent}%` : '35%',
              }}
            />
          </div>
          <div className="update-progress-label">
            {state.progress?.percent != null
              ? `${state.progress.percent}% · ${formatBytes(state.progress.downloaded)}${
                  state.progress.total ? ` / ${formatBytes(state.progress.total)}` : ''
                }`
              : '受信中…'}
          </div>
        </div>
      )}

      {state.kind === 'error' && (
        <div>
          <div className="update-state">
            <AlertTriangle size={22} style={{ color: 'var(--danger, #fb7185)' }} />
            <div>
              <div className="update-state-title">{errorTitle[state.errorKind]}</div>
              <p className="update-state-text">{state.message}</p>
            </div>
          </div>
          <div className="update-error-help">
            <ExternalLink size={13} />
            <span>
              最新版は{' '}
              <a
                href={GITHUB_RELEASES_URL}
                onClick={(e) => {
                  e.preventDefault()
                  void openExternalUrl(GITHUB_RELEASES_URL)
                }}
              >
                GitHub Releases
              </a>{' '}
              からダウンロードできます。インストーラ版（Setup.exe）のみ自動更新に対応しています。
            </span>
          </div>
          {state.detail && (
            <details className="update-error-detail">
              <summary>詳細なエラー情報</summary>
              <pre>{state.detail}</pre>
            </details>
          )}
        </div>
      )}
    </Modal>
  )
}
