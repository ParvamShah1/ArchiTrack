'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

// The build this tab was loaded from. Empty in local dev, which switches the
// updater off.
const LOADED = process.env.NEXT_PUBLIC_BUILD_ID || ''
const CHECK_EVERY = 10 * 60 * 1000
const MIN_GAP = 60 * 1000
// Remembers the build we already reloaded for, so a reload that still lands
// on the old build can't loop.
const TRIED_KEY = 'app-update-tried'

/**
 * Keeps an open tab (or the installed app) on the latest deploy.
 *
 * It asks /version.json which build is live when the window comes back into
 * view, when the connection returns, and every 10 minutes while in view. When
 * a newer build is live it reloads, but never over something the user has
 * typed: with typed input on the page it shows a small "Update" button
 * instead and reloads at the next page change.
 */
export default function AppUpdater() {
  const pathname = usePathname()
  const [waiting, setWaiting] = useState(false)
  const newer = useRef(false)
  const typed = useRef(false)
  const lastCheck = useRef(0)

  const reload = useCallback(() => {
    window.location.reload()
  }, [])

  const check = useCallback(async (canReloadNow) => {
    if (!LOADED) return
    if (!newer.current) {
      const now = Date.now()
      if (now - lastCheck.current < MIN_GAP) return
      lastCheck.current = now
      try {
        const res = await fetch(`/version.json?t=${now}`, { cache: 'no-store' })
        if (!res.ok) return
        const { id } = await res.json()
        if (!id || id === LOADED) return
        if (sessionStorage.getItem(TRIED_KEY) === id) return
        sessionStorage.setItem(TRIED_KEY, id)
        newer.current = true
      } catch {
        return // offline or mid-deploy: try again later
      }
    }
    if (canReloadNow && !typed.current) reload()
    else setWaiting(true)
  }, [reload])

  // Anything typed on this page counts as unsaved work until the page changes.
  useEffect(() => {
    const onInput = () => { typed.current = true }
    document.addEventListener('input', onInput, true)
    return () => document.removeEventListener('input', onInput, true)
  }, [])

  // A page change is a safe moment: nothing typed is carried over.
  useEffect(() => {
    typed.current = false
    if (newer.current) reload()
  }, [pathname, reload])

  useEffect(() => {
    if (!LOADED) return
    const onVisible = () => { if (document.visibilityState === 'visible') check(true) }
    const onFocus = () => check(true)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onFocus)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') check(false)
    }, CHECK_EVERY)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onFocus)
      clearInterval(timer)
    }
  }, [check])

  if (!waiting) return null

  return (
    <button
      type="button"
      onClick={reload}
      className="fixed left-1/2 z-[60] flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-neutral-900 px-4 text-sm font-medium text-white shadow-lg ring-1 ring-white/15 dark:bg-white dark:text-neutral-900 print:hidden"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}
    >
      <RefreshCw size={15} />
      New version ready · Update
    </button>
  )
}
