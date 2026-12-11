import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'
import { goHome as goHomeAction } from '../lib/fileActions'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('GalaxySlide crashed', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="start" style={{ display: 'grid', placeItems: 'center' }}>
        <div
          className="start-panel"
          style={{ maxWidth: 560, width: 'calc(100% - 48px)', padding: 28, textAlign: 'center' }}
        >
          <AlertTriangle size={30} style={{ color: 'var(--warning)', marginBottom: 10 }} />
          <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>予期しないエラーが発生しました</h2>
          <p style={{ color: 'var(--muted)', fontSize: 12, lineHeight: 1.8 }}>
            自動保存は IndexedDB に残っています。再読み込みするか、ホームに戻って続きから再開してください。
          </p>
          <pre
            style={{
              marginTop: 14,
              padding: 12,
              borderRadius: 8,
              background: '#080a12',
              border: '1px solid var(--line)',
              textAlign: 'left',
              fontSize: 10,
              color: '#fda4af',
              overflow: 'auto',
              maxHeight: 180,
            }}
          >
            {this.state.error.stack ?? this.state.error.message}
          </pre>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
            <button className="btn" onClick={() => goHomeAction()}>
              <Home size={14} /> ホームへ
            </button>
            <button className="btn primary" onClick={() => location.reload()}>
              <RefreshCw size={14} /> 再読み込み
            </button>
          </div>
        </div>
      </div>
    )
  }
}
