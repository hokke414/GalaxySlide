import { describe, expect, it, vi } from 'vitest'
import {
  UpdaterError,
  categorizeUpdaterError,
  checkForUpdate,
  describeUpdaterError,
  tauriUpdaterClient,
  type AvailableUpdate,
  type UpdaterClient,
} from './updater'

const makeClient = (overrides: Partial<UpdaterClient> = {}): UpdaterClient => ({
  currentVersion: async () => '0.1.1',
  check: async () => null,
  ...overrides,
})

const availableUpdate = (overrides: Partial<AvailableUpdate> = {}): AvailableUpdate => ({
  version: '0.2.0',
  notes: '新機能を追加しました。',
  installAndRelaunch: async () => undefined,
  ...overrides,
})

describe('checkForUpdate', () => {
  it('reports up-to-date with the current version', async () => {
    const result = await checkForUpdate(async () => makeClient())
    expect(result).toEqual({ state: 'up-to-date', currentVersion: '0.1.1' })
  })

  it('reports an available update and forwards download progress', async () => {
    const progress: number[] = []
    const installAndRelaunch = vi.fn(
      async (onProgress: (p: { downloaded: number; total: number | null; percent: number | null }) => void) => {
        onProgress({ downloaded: 0, total: 100, percent: 0 })
        onProgress({ downloaded: 50, total: 100, percent: 50 })
      },
    )
    const update = availableUpdate({ installAndRelaunch })

    const result = await checkForUpdate(async () =>
      makeClient({ check: async () => update }),
    )

    expect(result.state).toBe('available')
    if (result.state !== 'available') return
    expect(result.currentVersion).toBe('0.1.1')
    expect(result.update.version).toBe('0.2.0')
    expect(result.update.notes).toContain('新機能')

    await result.update.installAndRelaunch((p) => progress.push(p.percent ?? -1))
    expect(installAndRelaunch).toHaveBeenCalledOnce()
    expect(progress).toEqual([0, 50])
  })

  it('turns network failures into an offline error', async () => {
    const result = await checkForUpdate(async () => {
      throw new Error('error sending request for url: dns error')
    })
    expect(result.state).toBe('error')
    if (result.state !== 'error') return
    expect(result.kind).toBe('offline')
    expect(result.message).toContain('ネットワーク')
  })

  it('turns signature failures into a signature error', async () => {
    const result = await checkForUpdate(async () => {
      throw new Error('signature verification failed')
    })
    expect(result.state).toBe('error')
    if (result.state !== 'error') return
    expect(result.kind).toBe('signature')
    expect(result.message).toContain('署名')
  })

  it('turns a missing public key into a not-configured error', async () => {
    const result = await checkForUpdate(async () => {
      throw new Error('Updater is not configured: public key is missing')
    })
    expect(result.state).toBe('error')
    if (result.state !== 'error') return
    expect(result.kind).toBe('not-configured')
  })

  it('keeps the original message as a detail for unknown errors', async () => {
    const result = await checkForUpdate(async () => {
      throw new Error('something odd happened')
    })
    expect(result.state).toBe('error')
    if (result.state !== 'error') return
    expect(result.kind).toBe('unknown')
    expect(result.detail).toBe('something odd happened')
  })

  it('does not crash outside Tauri', async () => {
    const result = await checkForUpdate()
    expect(result.state).toBe('error')
    if (result.state !== 'error') return
    expect(result.kind).toBe('not-tauri')
    expect(result.message).toContain('デスクトップ版')
  })
})

describe('tauriUpdaterClient', () => {
  it('throws a not-tauri UpdaterError in a browser-like environment', async () => {
    await expect(tauriUpdaterClient()).rejects.toBeInstanceOf(UpdaterError)
    await expect(tauriUpdaterClient()).rejects.toMatchObject({ kind: 'not-tauri' })
  })
})

describe('error helpers', () => {
  it('categorizes common plugin errors', () => {
    expect(categorizeUpdaterError(new Error('pubkey is empty'))).toBe('not-configured')
    expect(categorizeUpdaterError(new Error('request timed out'))).toBe('offline')
    expect(categorizeUpdaterError(new Error('invalid signature'))).toBe('signature')
    expect(categorizeUpdaterError(new Error('boom'))).toBe('unknown')
  })

  it('keeps an explicit UpdaterError kind', () => {
    expect(categorizeUpdaterError(new UpdaterError('not-configured', 'x'))).toBe('not-configured')
  })

  it('describes errors without leaking the raw text into the user message', () => {
    const described = describeUpdaterError(new Error('dns error'))
    expect(described.kind).toBe('offline')
    expect(described.message).toContain('ネットワーク')
    expect(described.detail).toBe('dns error')
  })
})
