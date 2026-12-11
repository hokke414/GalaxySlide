import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { clamp, round } from '../lib/geometry'

export function Section({
  title,
  action,
  children,
  className,
}: {
  title?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`insp-section ${className ?? ''}`}>
      {title && (
        <div className="insp-title">
          <span>{title}</span>
          {action}
        </div>
      )}
      {children}
    </div>
  )
}

export function Field({
  label,
  children,
  hint,
}: {
  label?: string
  children: ReactNode
  hint?: string
}) {
  return (
    <div className="field" title={hint}>
      {label && <label>{label}</label>}
      {children}
    </div>
  )
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  prefix,
  disabled,
  compact,
  ariaLabel,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  prefix?: string
  disabled?: boolean
  compact?: boolean
  ariaLabel?: string
}) {
  const [text, setText] = useState(() => String(round(value, 2)))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(String(round(value, 2)))
  }, [value])

  return (
    <div className="number-input" style={compact ? { width: '100%' } : undefined}>
      {prefix && <span className="prefix">{prefix}</span>}
      <input
        className="input mono"
        aria-label={ariaLabel}
        type="number"
        value={text}
        step={step}
        min={min}
        max={max}
        disabled={disabled}
        onFocus={() => {
          focused.current = true
        }}
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          const parsed = Number(next)
          if (next.trim() !== '' && Number.isFinite(parsed)) {
            onChange(clamp(parsed, min ?? -Infinity, max ?? Infinity))
          }
        }}
        onBlur={() => {
          focused.current = false
          const parsed = Number(text)
          if (text.trim() === '' || !Number.isFinite(parsed)) {
            setText(String(round(value, 2)))
          } else {
            const clamped = clamp(parsed, min ?? -Infinity, max ?? Infinity)
            if (clamped !== value) onChange(clamped)
            setText(String(round(clamped, 2)))
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
    </div>
  )
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  format,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  format?: (value: number) => string
}) {
  return (
    <div className="range-row">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="value">{format ? format(value) : round(value, 2)}</span>
    </div>
  )
}

const toHex = (value: string): string => {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim())
  if (match) return `#${match[1]}`
  const short = /^#([0-9a-f]{3})$/i.exec(value.trim())
  if (short) {
    const [r, g, b] = short[1].split('')
    return `#${r}${r}${g}${g}${b}${b}`
  }
  const rgb = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(value)
  if (rgb) {
    const hex = [rgb[1], rgb[2], rgb[3]]
      .map((n) => Number(n).toString(16).padStart(2, '0'))
      .join('')
    return `#${hex}`
  }
  return '#000000'
}

export function ColorField({
  value,
  resolved,
  onChange,
  placeholder = 'transparent',
}: {
  value: string
  resolved: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  const [text, setText] = useState(value)
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(value)
  }, [value])

  const commit = (next: string) => {
    setText(next)
    onChange(next)
  }

  return (
    <div className="color-field">
      <div className="color-swatch" title={value || placeholder}>
        <span className="fill" style={{ background: resolved }} />
        <input
          type="color"
          value={toHex(resolved)}
          onChange={(e) => commit(e.target.value)}
          aria-label="色を選択"
        />
      </div>
      <input
        className="input"
        value={text}
        spellCheck={false}
        onFocus={() => {
          focused.current = true
        }}
        onChange={(e) => {
          setText(e.target.value)
          onChange(e.target.value)
        }}
        onBlur={() => {
          focused.current = false
          if (!text) {
            setText('')
            onChange('')
          }
        }}
        placeholder={placeholder}
      />
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T
  options: { value: T; label?: string; icon?: ReactNode; title?: string }[]
  onChange: (value: T) => void
  ariaLabel?: string
}) {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          title={opt.title}
          className={value === opt.value ? 'active' : ''}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon}
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  title,
  description,
  children,
  footer,
  onClose,
  size = 'md',
  closeOnBackdrop = true,
}: {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  onClose: () => void
  size?: 'sm' | 'md' | 'lg'
  closeOnBackdrop?: boolean
}) {
  const titleId = useId()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return createPortal(
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`modal ${size === 'sm' ? 'sm' : size === 'lg' ? '' : 'md'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={size === 'lg' ? { width: 'min(860px, 100%)' } : undefined}
      >
        <div className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label?: string
}) {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        cursor: 'pointer',
        fontSize: 11.5,
        color: 'var(--text-dim)',
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ accentColor: 'var(--accent)', width: 14, height: 14 }}
      />
      {label}
    </label>
  )
}

export function EmptyHint({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children?: ReactNode
}) {
  return (
    <div className="inspector-empty">
      <div className="big-icon">{icon}</div>
      <div style={{ color: 'var(--text-dim)', fontSize: 12.5, fontWeight: 550 }}>{title}</div>
      {children && <div style={{ marginTop: 4 }}>{children}</div>}
    </div>
  )
}

export const overlayStyle = (style: CSSProperties): CSSProperties => style
