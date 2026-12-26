'use client'

import { useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

/**
 * Computer: a click on a row shows it beside the list (`?open=id`). The page
 * reads `open` and draws the panel. `clear` lists params that belong to the
 * previous panel and must not carry over.
 */
export function useOpenBeside(selectedId, clear = []) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isOpening, start] = useTransition()
  const [clicked, setClicked] = useState(null)
  const openId = isOpening ? clicked : selectedId

  function open(id) {
    if (id === openId || !window.matchMedia('(min-width: 1024px)').matches) return
    const params = new URLSearchParams(searchParams.toString())
    for (const k of clear) params.delete(k)
    params.set('open', id)
    setClicked(id)
    start(() => router.replace(`${pathname}?${params}`, { scroll: false }))
  }
  return { openId, isOpening, open }
}
