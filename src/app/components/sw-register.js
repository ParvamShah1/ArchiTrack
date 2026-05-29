'use client'

import { useEffect } from 'react'

// Registers the service worker on mount. Chrome's "Install app" menu option
// only appears once a SW is registered + the user has interacted with the page.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!('serviceWorker' in navigator)) return
    if (process.env.NODE_ENV !== 'production') return // dev HMR + SW don't mix well

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch((err) => {
        console.warn('Service worker registration failed:', err)
      })
  }, [])

  return null
}
