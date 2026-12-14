import { useEffect, useRef, useState } from 'react'
import {
  Circle,
  Code2,
  Grid3X3,
  Image as ImageIcon,
  Maximize,
  MousePointer2,
  Minus,
  MoveUpRight,
  Square,
  Sparkles,
  Table2,
  TextCursorInput,
  Triangle,
  WandSparkles,
} from 'lucide-react'
import { useEditor } from '../store/editor'
import type { ShapeKind } from '../model/types'
import { pickAndInsertImage, insertIcon } from '../lib/insert'
import { IconPicker } from './IconPicker'

const SHAPES: { shape: ShapeKind; label: string; icon: React.ReactNode }[] = [
  { shape: 'rect', label: '四角形', icon: <Square size={15} /> },
  { shape: 'ellipse', label: '円', icon: <Circle size={15} /> },
  { shape: 'triangle', label: '三角形', icon: <Triangle size={15} /> },
  { shape: 'line', label: '線', icon: <Minus size={15} /> },
  { shape: 'arrow', label: '矢印', icon: <MoveUpRight size={15} /> },
]

export function Toolbar() {
  const tool = useEditor((s) => s.tool)
  const setTool = useEditor((s) => s.setTool)
  const grid = useEditor((s) => s.grid)
  const snap = useEditor((s) => s.snap)
  const toggleGrid = useEditor((s) => s.toggleGrid)
  const toggleSnap = useEditor((s) => s.toggleSnap)
  const requestFit = useEditor((s) => s.requestFit)
  const [shapeMenu, setShapeMenu] = useState(false)
  const [iconOpen, setIconOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!shapeMenu) return
    const close = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShapeMenu(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShapeMenu(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [shapeMenu])

  const toolButton = (
    type: 'text' | 'code' | 'table',
    label: string,
    icon: React.ReactNode,
    shortcut: string,
  ) => (
    <button
      className={`tool-btn ${tool.type === type ? 'active' : ''}`}
      title={`${label} (${shortcut})`}
      onClick={() => setTool({ type, shape: tool.shape })}
    >
      {icon}
    </button>
  )

  return (
    <>
      <div className="canvas-toolbar">
        <button
          className={`tool-btn ${tool.type === 'select' ? 'active' : ''}`}
          title="選択 (V)"
          onClick={() => setTool({ type: 'select', shape: tool.shape })}
        >
          <MousePointer2 size={16} />
        </button>
        <div className="toolbar-sep" />
        {toolButton('text', 'テキスト', <TextCursorInput size={16} />, 'T')}
        <div ref={menuRef} style={{ position: 'relative' }}>
          <button
            className={`tool-btn ${tool.type === 'shape' ? 'active' : ''}`}
            title="図形 (R)"
            onClick={() => setShapeMenu((v) => !v)}
          >
            <Square size={16} />
            <span
              style={{
                position: 'absolute',
                right: 3,
                bottom: 3,
                fontSize: 7,
                color: 'var(--muted-2)',
              }}
            >
              ▾
            </span>
          </button>
          {shapeMenu && (
            <div className="toolbar-menu">
              {SHAPES.map((s) => (
                <button
                  key={s.shape}
                  className={`palette-item ${tool.type === 'shape' && tool.shape === s.shape ? 'active' : ''}`}
                  onClick={() => {
                    setTool({ type: 'shape', shape: s.shape })
                    setShapeMenu(false)
                  }}
                >
                  <span className="pi-icon">{s.icon}</span>
                  <span className="pi-label">{s.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          className="tool-btn"
          title="画像を挿入 (I)"
          onClick={() => void pickAndInsertImage()}
        >
          <ImageIcon size={16} />
        </button>
        {toolButton('code', 'コードブロック', <Code2 size={16} />, 'C')}
        <button className="tool-btn" title="アイコン" onClick={() => setIconOpen(true)}>
          <Sparkles size={16} />
        </button>
        {toolButton('table', '表', <Table2 size={16} />, 'B')}
        <div className="toolbar-sep" />
        <button
          className={`tool-btn ${grid ? 'active' : ''}`}
          title="グリッドを表示"
          onClick={toggleGrid}
        >
          <Grid3X3 size={15} />
        </button>
        <button
          className={`tool-btn ${snap ? 'active' : ''}`}
          title="スナップ（吸着）"
          onClick={toggleSnap}
        >
          <WandSparkles size={15} />
        </button>
        <button className="tool-btn" title="全体を表示 (⌘0)" onClick={requestFit}>
          <Maximize size={15} />
        </button>
      </div>
      <IconPicker
        open={iconOpen}
        onClose={() => setIconOpen(false)}
        onPick={(name) => {
          insertIcon(name)
          useEditor.getState().setTool({ type: 'select', shape: tool.shape })
        }}
      />
    </>
  )
}
