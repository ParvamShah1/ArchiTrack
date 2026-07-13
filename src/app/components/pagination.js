'use client'

import Link from 'next/link'
import { useSearchParams, usePathname } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * URL-driven pagination. Reads/writes a `pageParam` query string key
 * (default: `page`) so multiple paginated lists can coexist on one route.
 */
export default function Pagination({ currentPage, totalCount, pageSize, pageParam = 'page' }) {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const totalPages = Math.max(1, Math.ceil((totalCount || 0) / pageSize))

  if (totalPages <= 1) return null

  function pageUrl(page) {
    const params = new URLSearchParams(searchParams.toString())
    if (page === 1) params.delete(pageParam)
    else params.set(pageParam, String(page))
    const qs = params.toString()
    return qs ? `${pathname}?${qs}` : pathname
  }

  // Build a windowed page list: 1, ..., current-1, current, current+1, ..., last
  const items = []
  const showStart = Math.max(2, currentPage - 1)
  const showEnd = Math.min(totalPages - 1, currentPage + 1)
  items.push(1)
  if (showStart > 2) items.push('start-gap')
  for (let i = showStart; i <= showEnd; i++) items.push(i)
  if (showEnd < totalPages - 1) items.push('end-gap')
  if (totalPages > 1) items.push(totalPages)

  const from = (currentPage - 1) * pageSize + 1
  const to = Math.min(currentPage * pageSize, totalCount)

  const btn = 'inline-flex items-center justify-center min-w-11 h-11 sm:min-w-9 sm:h-9 px-3 text-sm rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors'
  const active = 'inline-flex items-center justify-center min-w-11 h-11 sm:min-w-9 sm:h-9 px-3 text-sm rounded-lg bg-brand text-brand-contrast font-medium'

  return (
    <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between mt-4">
      <p className="text-sm text-neutral-500 dark:text-neutral-400">
        Showing <span className="font-medium text-neutral-700 dark:text-neutral-300">{from}–{to}</span> of{' '}
        <span className="font-medium text-neutral-700 dark:text-neutral-300">{totalCount}</span>
      </p>
      <div className="flex gap-1 flex-wrap">
        {currentPage > 1 ? (
          <Link href={pageUrl(currentPage - 1)} aria-label="Previous page" className={btn}>
            <ChevronLeft size={16} />
          </Link>
        ) : (
          <span className={`${btn} opacity-40 cursor-not-allowed`}><ChevronLeft size={16} /></span>
        )}
        {items.map((item, i) =>
          item === 'start-gap' || item === 'end-gap' ? (
            <span key={item + i} className="inline-flex items-center justify-center min-w-9 h-9 text-neutral-400">…</span>
          ) : (
            <Link
              key={item}
              href={pageUrl(item)}
              aria-current={item === currentPage ? 'page' : undefined}
              className={item === currentPage ? active : btn}
            >
              {item}
            </Link>
          )
        )}
        {currentPage < totalPages ? (
          <Link href={pageUrl(currentPage + 1)} aria-label="Next page" className={btn}>
            <ChevronRight size={16} />
          </Link>
        ) : (
          <span className={`${btn} opacity-40 cursor-not-allowed`}><ChevronRight size={16} /></span>
        )}
      </div>
    </div>
  )
}
