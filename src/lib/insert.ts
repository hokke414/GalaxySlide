import type { Point } from '../model/types'
import { makeIcon, makeImage } from '../model/defaults'
import { useEditor } from '../store/editor'
import { fitImageBox, pickImageFile, processImageFile, type PickedImage } from './images'

export function insertPickedImage(image: PickedImage, at?: Point): void {
  const state = useEditor.getState()
  const maxW = Math.min(760, state.deck.size.width * 0.72)
  const maxH = Math.min(500, state.deck.size.height * 0.7)
  const box = fitImageBox(image, maxW, maxH)
  const element = makeImage({
    src: image.src,
    w: box.w,
    h: box.h,
    x: 0,
    y: 0,
    name: image.name.replace(/\.[^.]+$/, '') || '画像',
    alt: image.name,
  })
  state.addElement(element, { at })
}

export async function pickAndInsertImage(at?: Point): Promise<void> {
  const image = await pickImageFile()
  if (image) insertPickedImage(image, at)
}

export async function insertImageFile(file: File, at?: Point): Promise<void> {
  const image = await processImageFile(file)
  insertPickedImage(image, at)
}

export function insertIcon(icon: string, at?: Point): void {
  const state = useEditor.getState()
  const element = makeIcon({
    icon,
    x: 0,
    y: 0,
    w: 88,
    h: 88,
    name: icon,
    color: '$accent',
  })
  state.addElement(element, { at })
  state.notify(`アイコン「${icon}」を追加しました`, 'success')
}

export async function replaceElementImage(id: string): Promise<void> {
  const state = useEditor.getState()
  const image = await pickImageFile()
  if (!image) return
  state.updateElement(
    id,
    { src: image.src, alt: image.name, name: image.name.replace(/\.[^.]+$/, '') } as never,
    { history: true },
  )
  state.notify('画像を置き換えました', 'success')
}
