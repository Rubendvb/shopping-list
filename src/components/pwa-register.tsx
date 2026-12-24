'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const isSupported = () => 'serviceWorker' in navigator && process.env.NODE_ENV === 'production'

export function PwaRegister() {
  const pathname = usePathname()

  useEffect(() => {
    if (!isSupported()) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* SW registration is best-effort */
    })
  }, [])

  // Navigation inside the app never requests the page's HTML, which is what opens it offline
  useEffect(() => {
    if (!isSupported()) return
    navigator.serviceWorker.ready.then((registration) =>
      registration.active?.postMessage({ type: 'CACHE_PAGE', url: pathname })
    )
  }, [pathname])

  return null
}
