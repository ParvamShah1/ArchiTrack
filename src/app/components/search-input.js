'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { Search } from 'lucide-react'

/**
 * URL-driven debounced search box. Writes to a `paramKey` query string key
 * (default: `q`) and resets the associated `pageParam` (default: `page`) to 1
 * whenever the query changes.
 */
export default function SearchInput({
  placeholder = 'Search...',
  paramKey = 'q',
  pageParam = 'page',
  className = '',
  debounceMs = 300,
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [value, setValue] = useState(searchParams.get(paramKey) || '')
  const timerRef = useRef(null)
  const lastUrlValueRef = useRef(searchParams.get(paramKey) || '')

  // Sync the input if the URL value changes externally (e.g. back/forward)
  useEffect(() => {
    const urlValue = searchParams.get(paramKey) || ''
    if (urlValue !== lastUrlValueRef.current) {
      lastUrlValueRef.current = urlValue
      setValue(urlValue)
    }
  }, [searchParams, paramKey])

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      if (value === lastUrlValueRef.current) return
      lastUrlValueRef.current = value
      const params = new URLSearchParams(searchParams.toString())
      params.delete(pageParam)
      if (value) params.set(paramKey, value)
      else params.delete(paramKey)
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, debounceMs)
    return () => clearTimeout(timerRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <label className={`search ${className}`}>
      <Search size={20} className="shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  )
}
