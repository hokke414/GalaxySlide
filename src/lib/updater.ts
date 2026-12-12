/**
 * Update checks through the official Tauri updater plugin (plugin-updater).
 *
 * The plugin modules are imported lazily, and only when the app really runs in
 * Tauri. In a browser or under vitest the default client reports a friendly
 * "desktop only" error instead of touching native code, so nothing crashes.
 *
 * The UI never talks to the plugin directly: it goes through `UpdaterClient`,
 * which tests can replace with a fake (see `UpdateDialog`'s `createClient`).
 */
import { isTauri, isUpdaterConfigured } from './native'

export const GITHUB_RELEASES_URL = 'https://github.com/hokke414/GalaxySlide/releases'

export type UpdaterErrorKind =
  | 'not-tauri'
  | 'not-configured'
  | 'offline'
  | 'signature'
  | 'unknown'

export class UpdaterError extends Error {
  readonly kind: UpdaterErrorKind

  constructor(kind: UpdaterErrorKind, message: string) {
    super(message)
    this.name = 'UpdaterError'
    this.kind = kind
  }
}

export interface UpdateProgress {
  /** Bytes downloaded so far. */
  downloaded: number
  /** Total bytes, when the server reports a Content-Length. */
  total: number | null
  /** 0–100 while `total` is known, otherwise null (indeterminate). */
  percent: number | null
}

export interface AvailableUpdate {
  version: string
  notes: string
  date?: string
  /**
   * Download and install the update, then restart the app.
   * `onProgress` is called as chunks arrive.
   */
  installAndRelaunch: (onProgress: (progress: UpdateProgress) => void) => Promise<void>
  /** Release the native update handle (e.g. when the user closes the dialog). */
  close?: () => Promise<void>
}

export interface UpdaterClient {
  /** The version currently running. */
  currentVersion: () => Promise<string>
  /** Resolves to `null` when the app is already up to date. */
  check: () => Promise<AvailableUpdate | null>
}

export type UpdaterClientFactory = () => Promise<UpdaterClient>

export type UpdateCheckResult =
  | { state: 'up-to-date'; currentVersion: string }
  | { state: 'available'; currentVersion: string; update: AvailableUpdate }
  | { state: 'error'; kind: UpdaterErrorKind; message: string; detail?: string }

/** Human-readable Japanese text for each failure kind. */
export const UPDATER_ERROR_MESSAGES: Record<UpdaterErrorKind, string> = {
  'not-tauri':
    'アップデートはデスクトップ版（Windows アプリ）でのみ利用できます。ブラウザ版では確認できません。',
  'not-configured':
    'このビルドではアップデートが設定されていません（署名用の公開鍵が未設定です）。お手数ですが GitHub Releases から最新版をダウンロードしてください。',
  offline:
    'ネットワークに接続できないため、アップデートを確認できませんでした。オフラインでも編集はそのまま使えます。接続を確認して、もう一度お試しください。',
  signature:
    'アップデートの署名を検証できませんでした。安全のためインストールを中止しました。公式の GitHub Releases から手動でダウンロードしてください。',
  unknown: 'アップデートの確認中に問題が発生しました。時間をおいて、もう一度お試しください。',
}

/** Map a raw plugin/Rust error string to a user-facing failure kind. */
export function categorizeUpdaterError(error: unknown): UpdaterErrorKind {
  if (error instanceof UpdaterError) return error.kind
  const text = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase()

  if (/signature|署名|verify|verification|minisign/.test(text)) return 'signature'
  if (
    /pubkey|public key|publickey|not configured|not-configured|missing.*key|invalid.*key|endpoint/.test(
      text,
    )
  ) {
    return 'not-configured'
  }
  if (
    /network|offline|fetch|dns|connect|connection|timed? ?out|timeout|socket|econn|unreachable|request|tls|certificate|proxy/.test(
      text,
    )
  ) {
    return 'offline'
  }
  return 'unknown'
}

export function describeUpdaterError(error: unknown): {
  kind: UpdaterErrorKind
  message: string
  detail?: string
} {
  const kind = categorizeUpdaterError(error)
  const detail =
    error instanceof Error && error.message && error.message !== UPDATER_ERROR_MESSAGES[kind]
      ? error.message
      : undefined
  return { kind, message: UPDATER_ERROR_MESSAGES[kind], detail }
}

const toProgress = (downloaded: number, total: number | null): UpdateProgress => ({
  downloaded,
  total,
  percent: total && total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null,
})

/**
 * Default client: official Tauri plugins, loaded on demand.
 * Throws `UpdaterError('not-tauri')` outside the desktop app.
 */
export const tauriUpdaterClient: UpdaterClientFactory = async () => {
  if (!isTauri()) {
    throw new UpdaterError('not-tauri', UPDATER_ERROR_MESSAGES['not-tauri'])
  }

  if (!(await isUpdaterConfigured())) {
    throw new UpdaterError('not-configured', UPDATER_ERROR_MESSAGES['not-configured'])
  }

  const [{ check }, { getVersion }, processPlugin] = await Promise.all([
    import('@tauri-apps/plugin-updater'),
    import('@tauri-apps/api/app'),
    import('@tauri-apps/plugin-process'),
  ])

  return {
    currentVersion: () => getVersion(),
    async check() {
      const update = await check()
      if (!update) return null

      return {
        version: update.version,
        notes: update.body ?? '',
        date: update.date,
        close: () => update.close(),
        async installAndRelaunch(onProgress) {
          let downloaded = 0
          let total: number | null = null

          await update.downloadAndInstall((event) => {
            if (event.event === 'Started') {
              total = event.data.contentLength ?? total
              onProgress(toProgress(0, total))
            } else if (event.event === 'Progress') {
              downloaded += event.data.chunkLength
              onProgress(toProgress(downloaded, total))
            } else {
              onProgress(toProgress(total ?? downloaded, total))
            }
          })

          // On Windows the installer restarts the app by itself; on other
          // platforms we relaunch explicitly. Either way a failure here must
          // not be reported as a failed download.
          await processPlugin.relaunch().catch(() => undefined)
        },
      }
    },
  }
}

/**
 * Check for an update. Never throws: every failure is returned as an
 * `error` result the dialog can render.
 */
export async function checkForUpdate(
  createClient: UpdaterClientFactory = tauriUpdaterClient,
): Promise<UpdateCheckResult> {
  try {
    const client = await createClient()
    const currentVersion = await client.currentVersion()
    const update = await client.check()
    if (!update) return { state: 'up-to-date', currentVersion }
    return { state: 'available', currentVersion, update }
  } catch (error) {
    return { state: 'error', ...describeUpdaterError(error) }
  }
}
