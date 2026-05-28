'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext({ theme: 'light', toggle: () => {}, set: () => {} })

const STORAGE_KEY = 'architrack-theme'

export function ThemeProvider({ children }) {
  // Always init to 'light' so server-rendered HTML matches the first client render.
  // The pre-paint script in <head> sets `.dark` on <html> before hydration; we sync to it in effect.
  const [theme, setTheme] = useState('light')

  const applyTheme = useCallback((next) => {
    setTheme(next)
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (next === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    try { localStorage.setItem(STORAGE_KEY, next) } catch {}
  }, [])

  // Toggle reads the DOM directly so it flips correctly even on the very
  // first click (before the post-mount sync effect has run).
  const toggle = useCallback(() => {
    const currentlyDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
    applyTheme(currentlyDark ? 'light' : 'dark')
  }, [applyTheme])

  // Sync state to whatever the pre-paint script applied
  useEffect(() => {
    const actual = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
    setTheme(prev => (prev === actual ? prev : actual))
  }, [])

  // Sync across tabs
  useEffect(() => {
    function onStorage(e) {
      if (e.key !== STORAGE_KEY || !e.newValue) return
      applyTheme(e.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [applyTheme])

  return (
    <ThemeContext.Provider value={{ theme, toggle, set: applyTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}

// Inline script that runs before React hydrates, so the dashboard renders
// with the correct theme on first paint (no light→dark flash).
export const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('${STORAGE_KEY}');
    var dark = stored === 'dark' || (!stored && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`
