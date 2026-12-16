// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { Presenter } from './Presenter'
import { useEditor } from '../store/editor'

afterEach(() => {
  cleanup()
  useEditor.getState().stopPresentation()
  vi.restoreAllMocks()
})

describe('Presenter', () => {
  it('opens speaker notes in a popup window and closes it with N', async () => {
    useEditor.getState().startNewDeck('cover', 'Test deck')
    useEditor.getState().startPresentation(0)

    const popup = {
      closed: false,
      focus: vi.fn(),
      close: vi.fn(() => {
        popup.closed = true
      }),
    }
    const openSpy = vi
      .spyOn(window, 'open')
      .mockReturnValue(popup as unknown as Window)

    render(<Presenter />)
    expect(document.querySelector('.presenter')).toBeTruthy()
    expect(document.querySelector('.presenter-notes')).toBeNull()

    fireEvent.keyDown(window, { key: 'n' })
    await new Promise((r) => setTimeout(r, 20))
    expect(openSpy).toHaveBeenCalledWith(
      'notes.html',
      'galaxyslide-notes',
      expect.stringContaining('popup=yes'),
    )

    fireEvent.keyDown(window, { key: 'n' })
    expect(popup.close).toHaveBeenCalled()
  })

  it('exits presentation with Escape', async () => {
    useEditor.getState().startNewDeck('cover', 'Test deck')
    useEditor.getState().startPresentation(0)
    render(<Presenter />)
    fireEvent.keyDown(window, { key: 'Escape' })
    await new Promise((r) => setTimeout(r, 10))
    expect(useEditor.getState().presenting).toBe(false)
  })
})
