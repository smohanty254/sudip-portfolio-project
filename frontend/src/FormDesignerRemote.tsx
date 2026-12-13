import { useEffect, useRef, useState } from 'react'

export default function FormDesignerRemote() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    let unmount: (() => void) | undefined

    import('form_designer/mount')
      .then(({ mount }) => {
        if (cancelled || !containerRef.current) return
        unmount = mount(containerRef.current)
        setStatus('ready')
      })
      .catch((error: unknown) => {
        console.error('Unable to load the form designer microfrontend', error)
        if (!cancelled) setStatus('error')
      })

    return () => {
      cancelled = true
      unmount?.()
    }
  }, [])

  return (
    <>
      {status === 'loading' && <p role="status">Loading form designer…</p>}
      {status === 'error' && (
        <div role="alert">
          The form designer could not be loaded. Check that the remote is running, then reload this page.
        </div>
      )}
      <div ref={containerRef} />
    </>
  )
}
