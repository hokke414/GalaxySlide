import type { DeckTheme, ShadowKind, ThemeKey } from './types'

export const DEFAULT_THEME: DeckTheme = {
  background: '#0A0B10',
  surface: '#151821',
  text: '#F1F2F7',
  muted: '#9AA1AF',
  accent: '#8B9CFF',
  accent2: '#E8C98B',
  border: '#2A2D38',
  font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, -apple-system, sans-serif",
  headingFont:
    "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, -apple-system, sans-serif",
  monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
  radius: 18,
}

export interface ThemePreset {
  id: string
  label: string
  dark: boolean
  theme: DeckTheme
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'midnight',
    label: 'Midnight',
    dark: true,
    theme: DEFAULT_THEME,
  },
  {
    id: 'abyss',
    label: 'Abyss',
    dark: true,
    theme: {
      background: '#04121A',
      surface: '#0A2230',
      text: '#ECFEFF',
      muted: '#8FB6C4',
      accent: '#2DD4BF',
      accent2: '#38BDF8',
      border: '#164456',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 14,
    },
  },
  {
    id: 'ember',
    label: 'Ember',
    dark: true,
    theme: {
      background: '#140D0B',
      surface: '#241512',
      text: '#FFF7ED',
      muted: '#C4A79A',
      accent: '#FB923C',
      accent2: '#F43F5E',
      border: '#46281F',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 20,
    },
  },
  {
    id: 'paper',
    label: 'Paper',
    dark: false,
    theme: {
      background: '#F6F3EC',
      surface: '#FFFFFF',
      text: '#171A21',
      muted: '#6E7280',
      accent: '#4F46E5',
      accent2: '#D946EF',
      border: '#E2DED2',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 16,
    },
  },
  {
    id: 'graphite',
    label: 'Graphite',
    dark: false,
    theme: {
      background: '#FFFFFF',
      surface: '#F4F4F5',
      text: '#111113',
      muted: '#6B6B74',
      accent: '#111113',
      accent2: '#F59E0B',
      border: '#E4E4E7',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 4,
    },
  },
  {
    id: 'ivory',
    label: 'Ivory',
    dark: false,
    theme: {
      background: '#FBF9F4',
      surface: '#FFFFFF',
      text: '#1F1D1A',
      muted: '#6E6960',
      accent: '#245B78',
      accent2: '#B07B2C',
      border: '#E6E0D4',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 10,
    },
  },
  {
    id: 'slate',
    label: 'Slate',
    dark: false,
    theme: {
      background: '#F6F8FA',
      surface: '#FFFFFF',
      text: '#141B26',
      muted: '#5F6B7A',
      accent: '#2F4B6E',
      accent2: '#2E7D6B',
      border: '#DDE3EA',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 8,
    },
  },
  {
    id: 'sand',
    label: 'Sand',
    dark: false,
    theme: {
      background: '#F6F2E9',
      surface: '#FFFDF8',
      text: '#2A241E',
      muted: '#756A5C',
      accent: '#8A5335',
      accent2: '#4F6B58',
      border: '#E4DACB',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 12,
    },
  },
  {
    id: 'mist',
    label: 'Mist',
    dark: false,
    theme: {
      background: '#F3F7FA',
      surface: '#FFFFFF',
      text: '#1A2433',
      muted: '#5D6B7E',
      accent: '#35618E',
      accent2: '#7B5E8C',
      border: '#D9E3EC',
      font: "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      headingFont:
        "'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif",
      monoFont: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
      radius: 12,
    },
  },
]

export function getThemePreset(id: string): ThemePreset {
  return THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0]
}

/** Resolve `$token` values against the deck theme. */
export function resolveTheme(
  value: string | undefined,
  theme: DeckTheme,
  fallback = 'transparent',
): string {
  if (!value) return fallback
  let resolved = value
  if (value.startsWith('$')) {
    const key = value.slice(1) as ThemeKey
    const token = theme[key]
    if (typeof token === 'string') resolved = token
  } else if (value.includes('$')) {
    // Allow tokens inside gradients, e.g. linear-gradient($accent, $accent2).
    resolved = value.replace(/\$([a-zA-Z0-9]+)/g, (match, rawKey: string) => {
      const token = theme[rawKey as ThemeKey]
      return typeof token === 'string' ? token : match
    })
  }
  // .glx is data, not executable CSS. Block remote resource loading and
  // legacy script vectors while still allowing gradients and normal colors.
  if (/url\s*\(|@import|expression\s*\(|behavior\s*:/i.test(resolved)) return fallback
  return resolved
}

export function isDarkTheme(theme: DeckTheme): boolean {
  const bg = theme.background
  const hex = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(bg)
  if (!hex) return true
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(hex[i], 16))
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.55
}

/** Add alpha to a hex/rgb color. Falls back to color-mix for other formats. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([a-f\d]{3,8})$/i.exec(color.trim())
  if (hex) {
    let h = hex[1]
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    if (h.length === 6) {
      const r = parseInt(h.slice(0, 2), 16)
      const g = parseInt(h.slice(2, 4), 16)
      const b = parseInt(h.slice(4, 6), 16)
      return `rgba(${r}, ${g}, ${b}, ${alpha})`
    }
    if (h.length === 8) {
      const r = parseInt(h.slice(0, 2), 16)
      const g = parseInt(h.slice(2, 4), 16)
      const b = parseInt(h.slice(4, 6), 16)
      return `rgba(${r}, ${g}, ${b}, ${alpha})`
    }
  }
  return `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`
}

export function shadowCss(kind: ShadowKind | undefined, theme: DeckTheme): string {
  switch (kind) {
    case 'sm':
      return '0 1px 2px rgba(0,0,0,.18), 0 2px 8px rgba(0,0,0,.12)'
    case 'md':
      return '0 12px 32px -12px rgba(0,0,0,.45)'
    case 'lg':
      return '0 32px 80px -24px rgba(0,0,0,.6)'
    case 'glow':
      return `0 0 70px -10px ${withAlpha(resolveTheme('$accent', theme), 0.55)}`
    default:
      return 'none'
  }
}

/** Ready-made slide backgrounds that work with any theme. */
export const BACKGROUND_PRESETS: { label: string; value: string; swatch: string }[] = [
  { label: 'Theme', value: '', swatch: 'linear-gradient(135deg,#0A0B10,#151821)' },
  {
    label: 'Aurora',
    value:
      'radial-gradient(1100px 600px at 12% -10%, #3B2B7A 0%, transparent 55%), radial-gradient(900px 600px at 100% 110%, #0E4C63 0%, transparent 55%), #0A0C16',
    swatch: 'linear-gradient(135deg,#3B2B7A,#0E4C63)',
  },
  {
    label: 'Nebula',
    value:
      'radial-gradient(900px 500px at 100% 0%, #4C1D95 0%, transparent 60%), radial-gradient(800px 600px at 0% 100%, #831843 0%, transparent 55%), #0A0A12',
    swatch: 'linear-gradient(135deg,#4C1D95,#831843)',
  },
  {
    label: 'Dawn',
    value:
      'linear-gradient(135deg, #FFE9D6 0%, #F7D9E3 45%, #DDE4FF 100%)',
    swatch: 'linear-gradient(135deg,#FFE9D6,#DDE4FF)',
  },
  {
    label: 'Paper',
    value: 'linear-gradient(180deg, #FFFFFF 0%, #F3F0E7 100%)',
    swatch: 'linear-gradient(180deg,#FFFFFF,#F3F0E7)',
  },
  {
    label: 'Grid',
    value:
      'linear-gradient(rgba(139,156,255,.14) 1px, transparent 1px), linear-gradient(90deg, rgba(139,156,255,.14) 1px, transparent 1px), #0A0B10',
    swatch: 'repeating-linear-gradient(0deg,#222,#222 2px,#0A0B10 2px,#0A0B10 8px)',
  },
  {
    label: 'Mesh',
    value:
      'radial-gradient(at 20% 20%, #8B9CFF66 0px, transparent 50%), radial-gradient(at 80% 10%, #E8C98B55 0px, transparent 50%), radial-gradient(at 70% 90%, #B9C3FF44 0px, transparent 50%), #0A0B10',
    swatch: 'linear-gradient(135deg,#8B9CFF,#E8C98B,#B9C3FF)',
  },
]
