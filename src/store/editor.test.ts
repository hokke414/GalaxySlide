import { describe, expect, it } from 'vitest'
import { useEditor } from './editor'
import { getTemplate } from '../model/templates'
import { getThemePreset } from '../model/theme'
import type { ImageElement } from '../model/types'

describe('editor store', () => {
  it('addSlide inherits the current deck theme for template slides', () => {
    const state = useEditor.getState()
    state.startNewDeck('cover', 'Theme test')
    const ivory = getThemePreset('ivory').theme
    useEditor.getState().applyThemePreset(ivory)

    for (const templateId of ['cover', 'section', 'quote', 'closing']) {
      useEditor.getState().addSlide(templateId)
      const current = useEditor.getState()
      const added = current.deck.slides.find((s) => s.id === current.currentSlideId)
      expect(added).toBeTruthy()

      const background = added!.elements.find(
        (el): el is ImageElement => el.type === 'image' && el.name === '背景',
      )
      const expected = getTemplate(templateId)
        .create({ theme: ivory })[0]
        .elements.find((el): el is ImageElement => el.type === 'image' && el.name === '背景')
      expect(background).toBeTruthy()
      expect(expected).toBeTruthy()
      expect(background!.src).toBe(expected!.src)
    }
  })
})
