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
      className={`relative inline-flex items-center justify-center shrink-0 w-11 h-11 rounded-full border border-neutral-200 bg-white text-neutral-950 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-50 dark:hover:bg-white/5 transition-colors ${className}`}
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
