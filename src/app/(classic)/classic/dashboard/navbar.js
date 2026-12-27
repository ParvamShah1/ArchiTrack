'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import ThemeToggle from '@/classic/components/theme-toggle'

export default function Navbar({ tenantName = 'SwatikPly', logoUrl }) {
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()

  const links = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/dashboard/customers', label: 'Customers' },
    { href: '/dashboard/sites', label: 'Site Details' },
    { href: '/dashboard/inventory', label: 'Inventory' },
    { href: '/dashboard/code-to-code', label: 'Code to Code' },
    { href: '/dashboard/challans', label: 'Challans' },
    { href: '/dashboard/settings', label: 'Settings' }
  ]

  const isActive = (href) => {
    if (href === '/dashboard' && pathname === '/dashboard') return true
    if (href !== '/dashboard' && pathname.startsWith(href)) return true
    return false
  }

  return (
    <nav className="bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-50 print:hidden shadow-sm dark:shadow-none transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          {/* Logo Section */}
          <div className="flex-shrink-0 flex items-center md:hidden">
            <div className="flex items-center gap-3">
              <div className="relative w-10 h-10 rounded-full border-2 border-brand overflow-hidden bg-white">
                <img src={logoUrl || '/logo.jpg'} alt="Logo" className="w-full h-full object-cover" />
              </div>
              <span className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">{tenantName}</span>
            </div>
          </div>

          {/* Desktop Menu */}
          <div className="hidden md:flex md:gap-x-1 items-center">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive(link.href)
                    ? 'bg-brand text-brand-contrast'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-brand dark:hover:text-brand hover:bg-neutral-50 dark:hover:bg-white/5'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Mobile actions */}
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle />
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="inline-flex items-center justify-center p-2 rounded-md text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/5 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand"
              aria-expanded={isOpen}
            >
              <span className="sr-only">Open main menu</span>
              {isOpen ? <X className="block h-6 w-6" /> : <Menu className="block h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      <div className={`md:hidden ${isOpen ? 'block' : 'hidden'} border-t border-neutral-100 dark:border-neutral-800`}>
        <div className="px-2 pt-2 pb-3 space-y-1 bg-white dark:bg-neutral-900 shadow-lg">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setIsOpen(false)}
              className={`block px-3 py-2 rounded-md text-base font-medium ${
                isActive(link.href)
                  ? 'bg-brand text-brand-contrast'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-brand dark:hover:text-brand hover:bg-neutral-50 dark:hover:bg-white/5'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}
