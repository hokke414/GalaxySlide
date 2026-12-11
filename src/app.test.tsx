// @vitest-environment jsdom
import { describe, expect, it, beforeAll, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
})

describe('app shell', () => {
  it('renders the start screen and opens a new deck', async () => {
    render(<App />)
    expect(screen.getAllByText('GalaxySlide').length).toBeGreaterThan(0)
    expect(screen.getByText(/スライドは、/)).toBeTruthy()

    fireEvent.click(screen.getByText('新しいスライドを作る'))
    await new Promise((r) => setTimeout(r, 50))
    expect(document.body.textContent).toContain('発表')
    expect(document.body.textContent).toContain('デザイン')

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
    fireEvent.keyDown(window, { key: 'Escape' })
  })
})
