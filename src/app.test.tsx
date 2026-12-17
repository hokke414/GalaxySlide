// @vitest-environment jsdom
import { describe, expect, it, beforeAll, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from './App'
import { useEditor } from './store/editor'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  ;(globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver =
    ResizeObserverStub
  if (!window.matchMedia) {
    // @ts-expect-error test shim
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  }
})

afterEach(() => {
  cleanup()
  useEditor.getState().goHome()
  useEditor.getState().setShortcutsOpen(false)
  useEditor.getState().setShowSlideNames(false)
})

describe('app shell', () => {
  it('renders the start screen and opens a new deck', async () => {
    render(<App />)
    expect(screen.getAllByText('GalaxySlide').length).toBeGreaterThan(0)
    expect(screen.getByText('スライドをはじめる')).toBeTruthy()
    expect(screen.getByText('テンプレート')).toBeTruthy()

    fireEvent.click(screen.getByText('新しいスライド'))
    await new Promise((r) => setTimeout(r, 50))
    expect(document.body.textContent).toContain('デザイン')
    // Slide names are hidden in the sidebar by default.
    expect(document.querySelector('.slide-name')).toBeNull()

    // Global deck settings live behind the entry at the top of the left panel.
    fireEvent.click(screen.getByText('全体のスライド設定'))
    expect(screen.getByRole('dialog', { name: '全体のスライド設定' })).toBeTruthy()
    expect(document.body.textContent).toContain('テーマ')
    expect(document.body.textContent).toContain('書き出し')

    // Toggling the display setting shows slide names again.
    const nameToggle = screen.getByRole('switch', {
      name: /左サイドバーにスライド名を表示/,
    })
    expect(nameToggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(nameToggle)
    expect(document.querySelector('.slide-name')).toBeTruthy()
    fireEvent.click(nameToggle)
    expect(document.querySelector('.slide-name')).toBeNull()

    fireEvent.click(screen.getByText('閉じる'))
    expect(screen.queryByRole('dialog', { name: '全体のスライド設定' })).toBeNull()

    // Create and undo a slide.
    fireEvent.click(screen.getByTitle('スライドを追加'))
    await new Promise((r) => setTimeout(r, 20))
    expect(document.querySelectorAll('.slide-item').length).toBe(2)
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    await new Promise((r) => setTimeout(r, 20))
    expect(document.querySelectorAll('.slide-item').length).toBe(1)

    // Command palette opens from the global shortcut.
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    await new Promise((r) => setTimeout(r, 20))
    expect(document.querySelector('.palette')).toBeTruthy()
    fireEvent.click(screen.getByText('全体のスライド設定を開く'))
    expect(screen.getByRole('dialog', { name: '全体のスライド設定' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
  })

  it('does not open the shortcuts dialog at startup and closes it from the close button', () => {
    act(() => useEditor.getState().setShortcutsOpen(false))
    render(<App />)

    // The dialog must stay hidden in its initial (closed) state.
    expect(screen.queryByRole('dialog', { name: 'キーボードショートカット' })).toBeNull()

    // Opening it from the store shows the dialog.
    act(() => useEditor.getState().setShortcutsOpen(true))
    expect(screen.getByRole('dialog', { name: 'キーボードショートカット' })).toBeTruthy()

    // The close (×) button hides it again.
    fireEvent.click(screen.getByRole('button', { name: '閉じる' }))
    expect(screen.queryByRole('dialog', { name: 'キーボードショートカット' })).toBeNull()
    expect(useEditor.getState().shortcutsOpen).toBe(false)
  })
})
