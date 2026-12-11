import { useEffect } from 'react'
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { useEditor } from '../store/editor'

export function Toast() {
  const toast = useEditor((s) => s.toast)
  const clear = useEditor((s) => s.clearToast)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(clear, 2800)
    return () => clearTimeout(t)
  }, [toast, clear])

  if (!toast) return null
  const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? XCircle : Info
  return (
    <div className={`toast ${toast.kind}`} role="status">
      <span className="toast-dot" />
      <Icon size={14} style={{ opacity: 0.8 }} />
      <span>{toast.message}</span>
    </div>
  )
}
