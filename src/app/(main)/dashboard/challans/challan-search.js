'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { Search } from 'lucide-react'

/**
 * Search box that writes ?q= to the URL after a pause and goes back to page 1.
 * Works the same as the shared SearchInput; only the look differs.
 */
export default function ChallanSearch({ placeholder }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [value, setValue] = useState(searchParams.get('q') || '')
  const timerRef = useRef(null)
  const lastUrlValueRef = useRef(searchParams.get('q') || '')

  // Sync the input if the URL value changes externally (e.g. back/forward)
  useEffect(() => {
    const urlValue = searchParams.get('q') || ''
    if (urlValue !== lastUrlValueRef.current) {
      lastUrlValueRef.current = urlValue
      setValue(urlValue)
    }
  }, [searchParams])

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      if (value === lastUrlValueRef.current) return
      lastUrlValueRef.current = value
      const params = new URLSearchParams(searchParams.toString())
      params.delete('page')
      if (value) params.set('q', value)
      else params.delete('q')
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, 300)
    return () => clearTimeout(timerRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <label className="search">
      <Search size={20} />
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
