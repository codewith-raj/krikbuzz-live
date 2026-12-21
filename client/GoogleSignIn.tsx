import { useEffect, useRef, useState } from 'react'
import { request, explain, type Session } from './live.ts'
type Identity = {
  initialize(options: {
    client_id: string
    nonce: string
    auto_select: boolean
    callback: (response: { credential: string }) => void
  }): void
  renderButton(element: HTMLElement, options: Record<string, string | number>): void
  prompt(): void
  cancel(): void
  disableAutoSelect(): void
}
const identity = () =>
  (window as Window & { google?: { accounts?: { id?: Identity } } }).google?.accounts?.id
let loading: Promise<void> | undefined
function load() {
  if (identity()) return Promise.resolve()
  if (!loading)
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      const fail = () => {
        clearTimeout(timer)
        script.remove()
        loading = undefined
        reject(new Error('Google unavailable'))
      }
      const timer = setTimeout(fail, 10000)
      script.onload = () => {
        clearTimeout(timer)
        resolve()
      }
      script.onerror = fail
      document.head.append(script)
    })
  return loading
}
export function disableGoogleAutoSelect() {
  identity()?.disableAutoSelect()
  sessionStorage.setItem('googleSignedOut', '1')
}
export function GoogleSignIn({
  onSuccess,
  online,
}: {
  onSuccess: (account: Session) => void
  online: boolean
}) {
  const host = useRef<HTMLDivElement>(null),
    callback = useRef(onSuccess)
  callback.current = onSuccess
  const [state, setState] = useState<'hidden' | 'ready' | 'failed'>('hidden'),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true,
      started = false,
      submitting = false
    const element = host.current
    if (!online || !element) return
    void (async () => {
      const { clientId, nonce } = await request<{ clientId: string | null; nonce: string }>(
        '/auth/google/config',
      )
      if (!clientId || !active) return
      await load()
      const id = identity()
      if (!active || !id) return
      started = true
      id.initialize({
        client_id: clientId,
        nonce,
        auto_select: !sessionStorage.getItem('googleSignedOut'),
        callback: async ({ credential }) => {
          if (!active || submitting) return
          submitting = true
          setError('')
          try {
            const account = await request<Session>('/auth/google', { credential })
            if (active) {
              sessionStorage.removeItem('googleSignedOut')
              callback.current(account)
            }
          } catch (e) {
            if (active) setError(explain(e))
          } finally {
            submitting = false
          }
        },
      })
      id.renderButton(element, {
        type: 'standard',
        theme: 'outline',
        text: 'continue_with',
        size: 'large',
        shape: 'pill',
        width: Math.min(360, element.clientWidth),
      })
      setState('ready')
      if (!sessionStorage.getItem('googleSignedOut')) id.prompt()
    })().catch(() => {
      if (active) setState('failed')
    })
    return () => {
      active = false
      if (started) identity()?.cancel()
      element.replaceChildren()
    }
  }, [online])
  return (
    <>
      <div className="google-button" ref={host} />
      {online && state === 'ready' && <div className="email-divider">or use email</div>}
      {online && state === 'failed' && (
        <p className="note">Google is unavailable. Continue with email.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
