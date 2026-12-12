// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { UpdateDialog } from './UpdateDialog'
import { useEditor } from '../store/editor'
import {
  UpdaterError,
  type AvailableUpdate,
  type UpdateProgress,
  type UpdaterClient,
} from '../lib/updater'

const makeClient = (overrides: Partial<UpdaterClient> = {}): UpdaterClient => ({
  currentVersion: async () => '0.1.1',
  check: async () => null,
  ...overrides,
})

const openDialog = () => {
  useEditor.getState().setUpdateOpen(true)
}

afterEach(() => {
  cleanup()
  useEditor.getState().setUpdateOpen(false)
})

describe('UpdateDialog', () => {
  it('renders nothing while closed and does not call the updater', async () => {
    const factory = vi.fn(async () => makeClient())
    render(<UpdateDialog createClient={factory} />)
    await Promise.resolve()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(factory).not.toHaveBeenCalled()
  })

  it('shows the checking state, then up-to-date, and closes', async () => {
    let resolveClient: (client: UpdaterClient) => void = () => undefined
    const pending = new Promise<UpdaterClient>((resolve) => {
      resolveClient = resolve
    })

    openDialog()
    render(<UpdateDialog createClient={() => pending} />)

    expect(screen.getByText('最新版を確認しています…')).toBeTruthy()

    resolveClient(makeClient())
    expect(await screen.findByText('最新版をお使いです')).toBeTruthy()
    expect(screen.getByText(/v0\.1\.1/)).toBeTruthy()

    fireEvent.click(screen.getByText('閉じる'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows an available update with notes and a download button', async () => {
    const installAndRelaunch = vi.fn(
      async (_onProgress: (progress: UpdateProgress) => void) => undefined,
    )
    const update: AvailableUpdate = {
      version: '0.2.0',
      notes: '・新機能A\n・不具合修正',
      installAndRelaunch,
    }

    openDialog()
    render(
      <UpdateDialog createClient={async () => makeClient({ check: async () => update })} />,
    )

    expect(await screen.findByText('新しいバージョン v0.2.0 があります')).toBeTruthy()
    expect(screen.getByText(/新機能A/)).toBeTruthy()

    fireEvent.click(screen.getByText('ダウンロードして再起動'))
    expect(installAndRelaunch).toHaveBeenCalledOnce()
  })

  it('shows download progress, then replaces it with the next event', async () => {
    let resolveInstall: () => void = () => undefined
    const installAndRelaunch = vi.fn((onProgress: (progress: UpdateProgress) => void) => {
      onProgress({ downloaded: 5 * 1024 * 1024, total: 10 * 1024 * 1024, percent: 50 })
      return new Promise<void>((resolve) => {
        resolveInstall = resolve
      })
    })
    const update: AvailableUpdate = {
      version: '0.2.0',
      notes: '',
      installAndRelaunch,
    }

    openDialog()
    render(
      <UpdateDialog createClient={async () => makeClient({ check: async () => update })} />,
    )

    fireEvent.click(await screen.findByText('ダウンロードして再起動'))
    expect(await screen.findByText(/50%/)).toBeTruthy()
    expect(screen.getByText(/ダウンロードしています/)).toBeTruthy()
    // Closing is blocked while the download is running.
    fireEvent.click(screen.getByText('閉じる'))
    expect(screen.queryByRole('dialog')).not.toBeNull()

    resolveInstall()
  })

  it('shows a friendly error with a GitHub Releases link', async () => {
    openDialog()
    render(
      <UpdateDialog
        createClient={async () => {
          throw new UpdaterError('signature', 'signature verification failed')
        }}
      />,
    )

    expect(await screen.findByText('署名を検証できませんでした')).toBeTruthy()
    expect(screen.getByText(/安全のためインストールを中止/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'GitHub Releases' }).getAttribute('href')).toBe(
      'https://github.com/hokke414/GalaxySlide/releases',
    )
    expect(screen.getByText('GitHub Releases を開く')).toBeTruthy()
    expect(screen.getByText('再試行')).toBeTruthy()
  })

  it('falls back to the desktop-only error outside Tauri without crashing', async () => {
    openDialog()
    render(<UpdateDialog />)

    expect(await screen.findByText('デスクトップ版でのみ利用できます')).toBeTruthy()
    expect(screen.getByText(/ブラウザ版では確認できません/)).toBeTruthy()
  })
})
