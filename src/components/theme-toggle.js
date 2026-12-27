'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from './theme-provider'

export default function ThemeToggle({ className = '' }) {
  const { toggle } = useTheme()

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle theme"
      title="Toggle theme"
      className={`relative inline-flex items-center justify-center shrink-0 w-11 h-11 rounded-xl border border-neutral-200 bg-white text-neutral-950 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-50 dark:hover:bg-white/5 transition-colors ${className}`}
    >
      {/* Icon visibility driven by CSS .dark variant on <html> — keeps SSR/CSR markup identical */}
      <Sun
        size={20}
        className="absolute transition-all duration-300 opacity-100 rotate-0 scale-100 dark:opacity-0 dark:rotate-90 dark:scale-50"
      />
      <Moon
        size={20}
        className="absolute transition-all duration-300 opacity-0 -rotate-90 scale-50 dark:opacity-100 dark:rotate-0 dark:scale-100"
      />
    </button>
  )
}

/** Dark mode as a full-width card with a switch (Account screen). */
export function DarkModeSwitch() {
  const { theme, toggle } = useTheme()

  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme === 'dark'}
      onClick={toggle}
      className="card flex items-center justify-between gap-3.5 w-full min-h-[60px] max-md:min-h-[54px] px-4 py-2 text-left"
    >
      <span className="row-title">Dark mode</span>
      {/* Position driven by the .dark class, so it is right before hydration too */}
      <span aria-hidden="true" className="shrink-0 w-[54px] h-8 p-1 rounded-full bg-[#8B8B92] dark:bg-brand transition-colors">
        <span className="block w-6 h-6 rounded-full bg-white dark:bg-brand-contrast dark:translate-x-[22px] transition-transform" />
      </span>
    </button>
  )
}
