'use client'

import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'

/**
 * Search box in the kit's look. Works like the shared SearchInput: writes the
 * text to ?q= (debounced) and goes back to page 1 when it changes.
 */
export default function QuotationSearch() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [value, setValue] = useState(searchParams.get('q') || '')
  const lastUrlValueRef = useRef(searchParams.get('q') || '')

  // Follow the URL when it changes from outside (back / forward)
  useEffect(() => {
    const urlValue = searchParams.get('q') || ''
    if (urlValue !== lastUrlValueRef.current) {
      lastUrlValueRef.current = urlValue
      setValue(urlValue)
    }
  }, [searchParams])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (value === lastUrlValueRef.current) return
      lastUrlValueRef.current = value
      const params = new URLSearchParams(searchParams.toString())
      params.delete('page')
      if (value) params.set('q', value)
      else params.delete('q')
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <label className="search">
      <Search size={20} />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Number, customer or phone"
        aria-label="Search quotations"
      />
    </label>
  )
}
