'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { Search } from 'lucide-react'

/**
 * Search box for the customer list. Writes the `q` query key after a short
 * pause and goes back to page 1, the same way the shared SearchInput does.
 */
export default function CustomerSearch({ placeholder = 'Name, phone, area, city or station' }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlValue = searchParams.get('q') || ''
  const [value, setValue] = useState(urlValue)
  const [seenUrl, setSeenUrl] = useState(urlValue)
  // What this box last wrote to the URL, so its own change is not read back over newer typing
  const [written, setWritten] = useState(urlValue)
  const timerRef = useRef(null)

  // Back/forward changes the URL from outside
  if (urlValue !== seenUrl) {
    setSeenUrl(urlValue)
    if (urlValue !== written) {
      setWritten(urlValue)
      setValue(urlValue)
    }
  }

  function onChange(e) {
    const next = e.target.value
    setValue(next)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      if (next === urlValue) return
      setWritten(next)
      const params = new URLSearchParams(searchParams.toString())
      params.delete('page')
      if (next) params.set('q', next)
      else params.delete('q')
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, 300)
  }

  useEffect(() => () => clearTimeout(timerRef.current), [])

  return (
    <label className="search">
      <Search size={20} />
      <input
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        aria-label="Search by name, phone, email, area, city or station"
      />
    </label>
  )
}
